"""PrintHub API — FastAPI + PostgreSQL (VPS) account/device service.

Scope: accounts only. Documents, print jobs' files, billing and editing stay
on the shop computer (local SQLite/filesystem in the desktop app). This API
stores users, linked identities (multiple Google/email accounts per user),
linked devices, pairing codes and remote-job *metadata* — never documents.
Desktop apps never receive database credentials; pgAdmin is admin-only.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import (Boolean, DateTime, ForeignKey, JSON, String, Text,
                        create_engine, select)
from sqlalchemy.orm import (DeclarativeBase, Mapped, Session, mapped_column,
                            relationship, sessionmaker)

# ---------------------------------------------------------------- config
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./printhub-dev.db")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
ACCESS_MINUTES = int(os.environ.get("ACCESS_TOKEN_MINUTES", "60"))
REFRESH_DAYS = int(os.environ.get("REFRESH_TOKEN_DAYS", "30"))
PAIRING_MINUTES = int(os.environ.get("PAIRING_CODE_MINUTES", "10"))
CORS_ORIGINS = [o.strip() for o in os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:1420").split(",") if o.strip()]

engine = create_engine(DATABASE_URL, pool_pre_ping=True,
                       connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {})
SessionLocal = sessionmaker(bind=engine, autoflush=False)


def now() -> datetime:
    return datetime.now(timezone.utc)


def uid() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------- models
class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    display_name: Mapped[str] = mapped_column(String(200), default="")
    shop_name: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    identities: Mapped[list["UserIdentity"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    devices: Mapped[list["Device"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class UserIdentity(Base):
    """One login account (Google or email). Many identities -> one user."""
    __tablename__ = "user_identities"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20))  # google | email
    provider_subject: Mapped[str] = mapped_column(String(320), index=True)  # google sub / email
    email: Mapped[str] = mapped_column(String(320), default="")
    password_hash: Mapped[str] = mapped_column(Text, default="")  # email provider only
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    user: Mapped[User] = relationship(back_populates="identities")


class Device(Base):
    __tablename__ = "devices"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200), default="Computer")
    platform: Mapped[str] = mapped_column(String(50), default="")
    device_public_id: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    printers: Mapped[list] = mapped_column(JSON, default=list)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    user: Mapped[User] = relationship(back_populates="devices")


class DeviceSession(Base):
    __tablename__ = "device_sessions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    device_id: Mapped[str | None] = mapped_column(ForeignKey("devices.id", ondelete="CASCADE"), nullable=True)
    refresh_token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class PairingCode(Base):
    __tablename__ = "pairing_codes"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    code_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class TransferRequest(Base):
    """Metadata only — file bytes move peer-to-peer / LAN, never via this API."""
    __tablename__ = "transfer_requests"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    from_device_id: Mapped[str] = mapped_column(String(36))
    to_device_id: Mapped[str] = mapped_column(String(36))
    file_name: Mapped[str] = mapped_column(String(500), default="")
    size_bytes: Mapped[int] = mapped_column(default=0)
    status: Mapped[str] = mapped_column(String(30), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class RemotePrintJob(Base):
    """Metadata only — the document itself is transferred P2P/LAN."""
    __tablename__ = "remote_print_jobs"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    target_device_id: Mapped[str] = mapped_column(String(36))
    title: Mapped[str] = mapped_column(String(500), default="")
    options: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(30), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


Base.metadata.create_all(engine)

# ---------------------------------------------------------------- helpers
def db():
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()


def hash_pw(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 240_000)
    return f"pbkdf2${salt.hex()}${dk.hex()}"


def check_pw(pw: str, stored: str) -> bool:
    try:
        _, salt, dk = stored.split("$")
        return hmac.compare_digest(
            hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 240_000).hex(), dk)
    except Exception:
        return False


def sha256_hex(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def issue_tokens(s: Session, user: User, device_id: str | None = None) -> dict:
    access = jwt.encode(
        {"sub": user.id, "type": "access", "exp": now() + timedelta(minutes=ACCESS_MINUTES)},
        JWT_SECRET, algorithm="HS256")
    refresh = secrets.token_urlsafe(48)
    s.add(DeviceSession(user_id=user.id, device_id=device_id,
                        refresh_token_hash=sha256_hex(refresh),
                        expires_at=now() + timedelta(days=REFRESH_DAYS)))
    s.commit()
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer",
            "user": user_out(user)}


def user_out(u: User) -> dict:
    return {"id": u.id, "display_name": u.display_name, "shop_name": u.shop_name,
            "identities": [{"provider": i.provider, "email": i.email} for i in u.identities],
            "created_at": u.created_at.isoformat() if u.created_at else None}


def device_out(d: Device) -> dict:
    online = bool(d.last_seen_at and (now() - d.last_seen_at.replace(
        tzinfo=d.last_seen_at.tzinfo or timezone.utc)).total_seconds() < 180)
    return {"id": d.id, "name": d.name, "platform": d.platform,
            "device_public_id": d.device_public_id, "printers": d.printers or [],
            "online": online, "revoked": d.revoked,
            "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None}


def current_user(authorization: str = Header(default=""), s: Session = Depends(db)) -> User:
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing bearer token")
    try:
        payload = jwt.decode(authorization[7:], JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    user = s.get(User, payload.get("sub", ""))
    if not user:
        raise HTTPException(401, "User not found")
    return user


def verify_google(id_token: str) -> dict:
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(503, "Google sign-in not configured (set GOOGLE_CLIENT_ID)")
    from google.auth.transport import requests as g_requests
    from google.oauth2 import id_token as g_id_token
    try:
        return g_id_token.verify_oauth2_token(id_token, g_requests.Request(), GOOGLE_CLIENT_ID)
    except Exception:
        raise HTTPException(401, "Invalid Google ID token")


def find_identity(s: Session, provider: str, subject: str) -> UserIdentity | None:
    return s.scalar(select(UserIdentity).where(
        UserIdentity.provider == provider, UserIdentity.provider_subject == subject))


# ---------------------------------------------------------------- schemas
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    display_name: str = ""
    shop_name: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GoogleIn(BaseModel):
    id_token: str


class RefreshIn(BaseModel):
    refresh_token: str


class LinkIdentityIn(BaseModel):
    provider: str  # google | email
    id_token: str = ""
    email: EmailStr | None = None
    password: str = ""


class DeviceIn(BaseModel):
    name: str = "Computer"
    platform: str = ""
    device_public_id: str = Field(min_length=8, max_length=100)
    printers: list = []


class PairIn(BaseModel):
    code: str
    name: str = "Computer"
    platform: str = ""
    device_public_id: str = Field(min_length=8, max_length=100)
    printers: list = []


class HeartbeatIn(BaseModel):
    printers: list | None = None


# ---------------------------------------------------------------- app
app = FastAPI(title="PrintHub API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"ok": True, "service": "printhub-api"}


@app.post("/auth/register", status_code=201)
def register(body: RegisterIn, s: Session = Depends(db)):
    email = body.email.lower()
    if find_identity(s, "email", email):
        raise HTTPException(409, "Account already exists — sign in, or link it from your profile")
    user = User(display_name=body.display_name, shop_name=body.shop_name)
    user.identities.append(UserIdentity(provider="email", provider_subject=email,
                                        email=email, password_hash=hash_pw(body.password)))
    s.add(user); s.commit(); s.refresh(user)
    return issue_tokens(s, user)


@app.post("/auth/login")
def login(body: LoginIn, s: Session = Depends(db)):
    ident = find_identity(s, "email", body.email.lower())
    if not ident or not check_pw(body.password, ident.password_hash):
        raise HTTPException(401, "Invalid email or password")
    return issue_tokens(s, ident.user)


@app.post("/auth/google")
def google_login(body: GoogleIn, s: Session = Depends(db)):
    claims = verify_google(body.id_token)
    ident = find_identity(s, "google", claims["sub"])
    if ident:
        return issue_tokens(s, ident.user)
    user = User(display_name=claims.get("name", ""))
    user.identities.append(UserIdentity(provider="google", provider_subject=claims["sub"],
                                        email=claims.get("email", "")))
    s.add(user); s.commit(); s.refresh(user)
    return issue_tokens(s, user)


@app.post("/auth/refresh")
def refresh(body: RefreshIn, s: Session = Depends(db)):
    sess = s.scalar(select(DeviceSession).where(
        DeviceSession.refresh_token_hash == sha256_hex(body.refresh_token)))
    exp = sess.expires_at.replace(tzinfo=sess.expires_at.tzinfo or timezone.utc) if sess else None
    if not sess or sess.revoked or exp < now():
        raise HTTPException(401, "Refresh token invalid or expired")
    sess.revoked = True  # rotate
    return issue_tokens(s, s.get(User, sess.user_id), sess.device_id)


@app.post("/auth/link-identity")
def link_identity(body: LinkIdentityIn, user: User = Depends(current_user), s: Session = Depends(db)):
    """Link ANOTHER account (second Google / email) to the signed-in profile."""
    if body.provider == "google":
        claims = verify_google(body.id_token)
        provider, subject, email, pw_hash = "google", claims["sub"], claims.get("email", ""), ""
    elif body.provider == "email" and body.email and len(body.password) >= 8:
        provider, subject, email = "email", body.email.lower(), body.email.lower()
        pw_hash = hash_pw(body.password)
    else:
        raise HTTPException(422, "Provide google id_token, or email + password (8+ chars)")
    existing = find_identity(s, provider, subject)
    if existing:
        if existing.user_id == user.id:
            return {"ok": True, "already_linked": True, "user": user_out(user)}
        raise HTTPException(409, "That account is already linked to a different profile")
    s.add(UserIdentity(user_id=user.id, provider=provider, provider_subject=subject,
                       email=email, password_hash=pw_hash))
    s.commit(); s.refresh(user)
    return {"ok": True, "user": user_out(user)}


@app.get("/me")
def me(user: User = Depends(current_user)):
    return user_out(user)


@app.delete("/me")
def delete_me(user: User = Depends(current_user), s: Session = Depends(db)):
    s.delete(user); s.commit()
    return {"ok": True, "note": "Account deleted. Local documents stay on your computers."}


# ---------------------------------------------------------------- devices
@app.post("/devices/register", status_code=201)
def register_device(body: DeviceIn, user: User = Depends(current_user), s: Session = Depends(db)):
    dev = s.scalar(select(Device).where(Device.device_public_id == body.device_public_id))
    if dev and dev.user_id != user.id:
        raise HTTPException(409, "Device already linked to another account")
    if not dev:
        dev = Device(user_id=user.id, device_public_id=body.device_public_id)
        s.add(dev)
    dev.name, dev.platform, dev.printers = body.name, body.platform, body.printers
    dev.revoked, dev.last_seen_at = False, now()
    s.commit(); s.refresh(dev)
    return device_out(dev)


@app.get("/devices")
def list_devices(user: User = Depends(current_user), s: Session = Depends(db)):
    devs = s.scalars(select(Device).where(
        Device.user_id == user.id, Device.revoked == False)).all()  # noqa: E712
    return {"devices": [device_out(d) for d in devs]}


@app.post("/devices/pairing-code")
def pairing_code(user: User = Depends(current_user), s: Session = Depends(db)):
    """Authenticated computer creates a short-lived code; show it as QR.
    QR payload for the new computer: printhub://pair?code=<code>"""
    code = secrets.token_urlsafe(24)
    s.add(PairingCode(user_id=user.id, code_hash=sha256_hex(code),
                      expires_at=now() + timedelta(minutes=PAIRING_MINUTES)))
    s.commit()
    return {"code": code, "qr_payload": f"printhub://pair?code={code}",
            "expires_in_minutes": PAIRING_MINUTES}


@app.post("/devices/pair", status_code=201)
def pair_device(body: PairIn, s: Session = Depends(db)):
    """New computer redeems a pairing code — no password needed on it."""
    pc = s.scalar(select(PairingCode).where(PairingCode.code_hash == sha256_hex(body.code)))
    exp = pc.expires_at.replace(tzinfo=pc.expires_at.tzinfo or timezone.utc) if pc else None
    if not pc or pc.used_at or exp < now():
        raise HTTPException(401, "Pairing code invalid, used, or expired")
    pc.used_at = now()
    dev = s.scalar(select(Device).where(Device.device_public_id == body.device_public_id))
    if dev and dev.user_id != pc.user_id:
        raise HTTPException(409, "Device already linked to another account")
    if not dev:
        dev = Device(user_id=pc.user_id, device_public_id=body.device_public_id)
        s.add(dev)
    dev.name, dev.platform, dev.printers = body.name, body.platform, body.printers
    dev.revoked, dev.last_seen_at = False, now()
    s.commit(); s.refresh(dev)
    user = s.get(User, pc.user_id)
    return {"device": device_out(dev), **issue_tokens(s, user, dev.id)}


@app.post("/devices/{device_id}/heartbeat")
def heartbeat(device_id: str, body: HeartbeatIn, user: User = Depends(current_user),
              s: Session = Depends(db)):
    dev = s.get(Device, device_id)
    if not dev or dev.user_id != user.id or dev.revoked:
        raise HTTPException(404, "Device not found")
    dev.last_seen_at = now()
    if body.printers is not None:
        dev.printers = body.printers
    s.commit()
    return device_out(dev)


@app.delete("/devices/{device_id}")
def revoke_device(device_id: str, user: User = Depends(current_user), s: Session = Depends(db)):
    dev = s.get(Device, device_id)
    if not dev or dev.user_id != user.id:
        raise HTTPException(404, "Device not found")
    dev.revoked = True
    for sess in s.scalars(select(DeviceSession).where(DeviceSession.device_id == dev.id)):
        sess.revoked = True
    s.commit()
    return {"ok": True, "revoked": dev.id}
