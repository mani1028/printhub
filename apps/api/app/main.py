"""PrintHub API — FastAPI + PostgreSQL (VPS) account/device service.

Scope: accounts only. Documents, print jobs' files, billing and editing stay
on the shop computer (local SQLite/filesystem in the desktop app). This API
stores users, linked identities (multiple Google/email accounts per user),
linked devices, pairing codes, password reset tokens, private feedback, and
remote-job *metadata* — never documents.
Desktop apps never receive database credentials; pgAdmin is admin-only.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import html as html_lib
import json
import logging
import os
from pathlib import Path
import re
import secrets
import smtplib
import threading
import time
import uuid
from collections import deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, JSON, String, Text,
                        create_engine, event, func, select, update)
from sqlalchemy.orm import (DeclarativeBase, Mapped, Session, mapped_column,
                            relationship, sessionmaker)

logger = logging.getLogger("printhub.api")

# ---------------------------------------------------------------- config
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./printhub-dev.db")
JWT_SECRET = os.environ.get("JWT_SECRET", "dev-only-change-me-at-least-32-bytes-long")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
ACCESS_MINUTES = int(os.environ.get("ACCESS_TOKEN_MINUTES", "60"))
REFRESH_DAYS = int(os.environ.get("REFRESH_TOKEN_DAYS", "30"))
PAIRING_MINUTES = int(os.environ.get("PAIRING_CODE_MINUTES", "10"))
RESET_TOKEN_MINUTES = int(os.environ.get("RESET_TOKEN_MINUTES", "30"))
SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM = os.environ.get("SMTP_FROM", "no-reply@printhub.local").strip()
SMTP_USE_TLS = os.environ.get("SMTP_USE_TLS", "1").strip().lower() not in ("0", "false", "no")
PUBLIC_WEB_URL = os.environ.get("PUBLIC_WEB_URL", "http://localhost:5173").rstrip("/")
DEV_RESET_TOKEN = os.environ.get("PRINTHUB_DEV_RESET_TOKEN", "").strip().lower() in ("1", "true", "yes")
# tauri://localhost (macOS/Linux) and http(s)://tauri.localhost (Windows/Android) are the installed desktop app origins.
CORS_ORIGINS = [o.strip() for o in os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:1420,tauri://localhost,http://tauri.localhost,https://tauri.localhost").split(",") if o.strip()]

IS_SQLITE = DATABASE_URL.startswith("sqlite")
if IS_SQLITE:
    # SQLite: no QueuePool. A pooled connection limit (5 + 10 overflow) let concurrent requests that
    # already held one connection wait 30s for another and fail with "QueuePool limit ... reached".
    # NullPool opens/closes a connection per checkout (cheap for a local file) so there is no limit
    # to exhaust; lock contention is handled by WAL + busy_timeout below.
    from sqlalchemy.pool import NullPool
    engine = create_engine(DATABASE_URL, poolclass=NullPool,
                           connect_args={"check_same_thread": False, "timeout": 15})

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _record):
        cur = dbapi_conn.cursor()
        try:
            cur.execute("PRAGMA journal_mode=WAL")
            cur.execute("PRAGMA synchronous=NORMAL")
            cur.execute("PRAGMA busy_timeout=15000")
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA cache_size=-16000")
            cur.execute("PRAGMA temp_store=MEMORY")
        finally:
            cur.close()
else:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


def now() -> datetime:
    return datetime.now(timezone.utc)


def uid() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------- rate limiter
class RateLimiter:
    """In-memory sliding-window rate limiter keyed by bucket + client/subject."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._events: dict[str, deque[float]] = {}

    def check(self, key: str, limit: int, window_seconds: int, record: bool = True) -> int | None:
        """Returns Retry-After seconds if rate-limited, else None."""
        ts = time.monotonic()
        cutoff = ts - window_seconds
        with self._lock:
            q = self._events.setdefault(key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window_seconds - (ts - q[0])) + 1)
                return retry_after
            if record:
                q.append(ts)
            return None

    def record(self, key: str, window_seconds: int) -> None:
        ts = time.monotonic()
        cutoff = ts - window_seconds
        with self._lock:
            q = self._events.setdefault(key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            q.append(ts)

    def clear(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._events.clear()
            else:
                self._events.pop(key, None)


rate_limiter = RateLimiter()


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if fwd:
        return fwd
    return request.client.host if request.client else "unknown"


def enforce_rate_limit(key: str, limit: int, window_seconds: int, record: bool = True) -> None:
    retry_after = rate_limiter.check(key, limit, window_seconds, record=record)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Please wait and try again.",
            headers={"Retry-After": str(retry_after)},
        )


# ---------------------------------------------------------------- password validation
def validate_password(pw: str) -> str:
    if len(pw) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if len(pw) > 128:
        raise ValueError("Password must be 128 characters or fewer.")
    if len(set(pw)) < 3:
        raise ValueError("Password is too weak. Avoid repeating the same characters.")
    has_letter = any(c.isalpha() for c in pw)
    has_digit_or_sym = any(c.isdigit() or not c.isalnum() for c in pw)
    if not (has_letter and has_digit_or_sym):
        raise ValueError("Password must include at least one letter and one number or symbol.")
    return pw


# ---------------------------------------------------------------- models
class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    display_name: Mapped[str] = mapped_column(String(200), default="")
    shop_name: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # Admin-controlled shop fields (additive columns; see _migrate_user_columns)
    account_status: Mapped[str | None] = mapped_column(String(20), nullable=True, default="active")
    features_json: Mapped[str | None] = mapped_column(Text, nullable=True, default="")
    city: Mapped[str | None] = mapped_column(String(120), nullable=True, default="")
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True, default="")
    referral_code: Mapped[str | None] = mapped_column(String(24), nullable=True, unique=True, index=True)
    referred_by_user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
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
    # Multi-PC Shop Hub auto-discovery (additive columns; see _migrate_device_columns)
    shop_role: Mapped[str | None] = mapped_column(String(20), nullable=True, default="")
    hub_url: Mapped[str | None] = mapped_column(String(255), nullable=True, default="")
    hub_token: Mapped[str | None] = mapped_column(String(128), nullable=True, default="")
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


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(320), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class FeedbackSubmission(Base):
    """Private contact & suggestion submissions (never posted publicly)."""
    __tablename__ = "feedback_submissions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    kind: Mapped[str] = mapped_column(String(30), index=True)  # contact | suggestion
    topic: Mapped[str] = mapped_column(String(120), default="")
    name: Mapped[str] = mapped_column(String(120), default="")
    email: Mapped[str] = mapped_column(String(320), default="")
    shop_name: Mapped[str] = mapped_column(String(200), default="")
    message: Mapped[str] = mapped_column(Text, default="")
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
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




class BridgeChannel(Base):
    """Permanent per-shop Cloud Bridge slug & branding metadata (never stores files)."""
    __tablename__ = "bridge_channels"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    secret_hash: Mapped[str] = mapped_column(String(64), default="")
    shop_name: Mapped[str] = mapped_column(String(200), default="")
    max_upload_bytes: Mapped[int] = mapped_column(Integer, default=100 * 1024 * 1024)
    branding: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AdminSetting(Base):
    """Runtime admin overrides (ads switch/threshold/provider). Key/value, JSON text."""
    __tablename__ = "admin_settings"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class PlatformConfig(Base):
    """Global PrintHub feature flags / rollout settings. Key/value, JSON text, seeded from defaults."""
    __tablename__ = "platform_config"
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AdminAccount(Base):
    """Admin profile + credentials override (single row, id=1). An empty email / password_hash
    means "fall back to PRINTHUB_ADMIN_EMAIL / PRINTHUB_ADMIN_PASSWORD (or the dev defaults)"."""
    __tablename__ = "admin_accounts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    name: Mapped[str] = mapped_column(String(120), default="PrintHub Admin")
    email: Mapped[str] = mapped_column(String(320), default="")
    password_hash: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PublicShopProfile(Base):
    """Opt-in public shop directory page served at /public/shops/{slug} and rendered on website /s/{slug}."""
    __tablename__ = "public_shop_profiles"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(200), default="")
    address: Mapped[str] = mapped_column(String(400), default="")
    timings: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str] = mapped_column(String(40), default="")
    whatsapp: Mapped[str] = mapped_column(String(40), default="")
    maps_url: Mapped[str] = mapped_column(String(500), default="")
    services_json: Mapped[str] = mapped_column(Text, default="[]")
    noindex: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Suggestion(Base):
    """Shop suggestions / bug reports / feature requests shown in the Admin panel."""
    __tablename__ = "suggestions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=uid)
    type: Mapped[str] = mapped_column(String(20), default="suggestion", index=True)  # suggestion | bug | feature
    title: Mapped[str] = mapped_column(String(160), default="")
    details: Mapped[str] = mapped_column(Text, default="")
    shop_name: Mapped[str] = mapped_column(String(200), default="")
    sender_name: Mapped[str] = mapped_column(String(120), default="")
    sender_email: Mapped[str] = mapped_column(String(320), default="")
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)  # new | reviewed | done
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


Base.metadata.create_all(engine)


def _migrate_device_columns() -> None:
    """Safe additive migration: older databases lack the shop-hub columns on `devices`."""
    from sqlalchemy import inspect, text
    try:
        insp = inspect(engine)
        if "devices" not in insp.get_table_names():
            return
        have = {c["name"] for c in insp.get_columns("devices")}
        wanted = {"shop_role": "VARCHAR(20)", "hub_url": "VARCHAR(255)", "hub_token": "VARCHAR(128)"}
        with engine.begin() as conn:
            for col, ddl in wanted.items():
                if col not in have:
                    conn.execute(text(f"ALTER TABLE devices ADD COLUMN {col} {ddl} DEFAULT ''"))
    except Exception:  # never block API startup on a best-effort migration
        logging.getLogger("printhub").exception("devices column migration failed")


_migrate_device_columns()


def _migrate_user_columns() -> None:
    """Safe additive migration: older databases lack the admin-controlled shop columns on users."""
    from sqlalchemy import inspect, text
    try:
        insp = inspect(engine)
        if "users" not in insp.get_table_names():
            return
        have = {c["name"] for c in insp.get_columns("users")}
        wanted = {"account_status": ("VARCHAR(20)", "'active'"), "features_json": ("TEXT", "''"),
                  "city": ("VARCHAR(120)", "''"), "phone": ("VARCHAR(40)", "''"),
                  "referral_code": ("VARCHAR(24)", "NULL"), "referred_by_user_id": ("VARCHAR(36)", "NULL")}
        with engine.begin() as conn:
            for col, (ddl, default) in wanted.items():
                if col not in have:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col} {ddl} DEFAULT {default}"))
    except Exception:  # never block API startup on a best-effort migration
        logging.getLogger("printhub").exception("users column migration failed")


_migrate_user_columns()


# Hot lookup / polling columns. Each entry is idempotent (IF NOT EXISTS) so existing VPS databases
# gain the indexes on the next start with zero data loss. Names match SQLAlchemy's default
# ix_<table>_<column> naming where a model column is also declared index=True.
_HOT_INDEXES: tuple[tuple[str, str, str], ...] = (
    ("ix_devices_last_seen_at", "devices", "last_seen_at"),
    ("ix_devices_user_revoked", "devices", "user_id, revoked"),
    ("ix_device_sessions_device_id", "device_sessions", "device_id"),
    ("ix_device_sessions_user_revoked", "device_sessions", "user_id, revoked"),
    ("ix_device_sessions_expires_at", "device_sessions", "expires_at"),
    ("ix_user_identities_email", "user_identities", "email"),
    ("ix_pairing_codes_expires_at", "pairing_codes", "expires_at"),
    ("ix_password_reset_tokens_user_id", "password_reset_tokens", "user_id"),
    ("ix_remote_print_jobs_user_status_created", "remote_print_jobs", "user_id, status, created_at"),
    ("ix_remote_print_jobs_created_at", "remote_print_jobs", "created_at"),
    ("ix_transfer_requests_user_status", "transfer_requests", "user_id, status"),
    ("ix_suggestions_status_created", "suggestions", "status, created_at"),
    ("ix_bridge_channels_slug", "bridge_channels", "slug"),
)


def init_db() -> None:
    """Create any missing hot-path indexes (safe to run on every startup, SQLite or PostgreSQL)."""
    from sqlalchemy import inspect, text
    try:
        tables = set(inspect(engine).get_table_names())
        with engine.begin() as conn:
            for name, table, cols in _HOT_INDEXES:
                if table in tables:
                    conn.execute(text(f"CREATE INDEX IF NOT EXISTS {name} ON {table} ({cols})"))
    except Exception:  # never block API startup on a best-effort migration
        logging.getLogger("printhub").exception("index migration failed")


init_db()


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
    return "pbkdf2$" + salt.hex() + "$" + dk.hex()


def check_pw(pw: str, stored: str) -> bool:
    try:
        _, salt, dk = stored.split("$")
        return hmac.compare_digest(
            hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 240_000).hex(), dk)
    except Exception:
        return False


def sha256_hex(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def send_reset_email(to_email: str, token: str) -> bool:
    if not SMTP_HOST:
        return False
    msg = EmailMessage()
    msg["Subject"] = "Reset your PrintHub password"
    msg["From"] = SMTP_FROM
    msg["To"] = to_email
    reset_link = f"{PUBLIC_WEB_URL}/login?reset_token={token}"
    msg.set_content(
        "You requested a password reset for your PrintHub account.\n\n"
        f"Reset code: {token}\n"
        f"Or open this link: {reset_link}\n\n"
        f"This code expires in {RESET_TOKEN_MINUTES} minutes and can only be used once.\n"
        "If you did not request this, you can safely ignore this email.\n"
    )
    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as smtp:
            if SMTP_USE_TLS:
                smtp.starttls()
            if SMTP_USER:
                smtp.login(SMTP_USER, SMTP_PASSWORD)
            smtp.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Failed to send reset email: %s", exc)
        return False


def issue_tokens(s: Session, user: User, device_id: str | None = None) -> dict:
    if (user.account_status or "active") == "suspended":
        raise HTTPException(403, "This shop account is suspended. Please contact PrintHub support.")
    refresh = secrets.token_urlsafe(48)
    sess = DeviceSession(
        user_id=user.id,
        device_id=device_id,
        refresh_token_hash=sha256_hex(refresh),
        expires_at=now() + timedelta(days=REFRESH_DAYS),
    )
    s.add(sess)
    s.flush()
    claims: dict = {
        "sub": user.id,
        "sid": sess.id,
        "type": "access",
        "exp": now() + timedelta(minutes=ACCESS_MINUTES),
    }
    if device_id:
        claims["did"] = device_id
    access = jwt.encode(claims, JWT_SECRET, algorithm="HS256")
    s.commit()
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer",
            "user": user_out(user)}


def user_out(u: User) -> dict:
    return {"id": u.id, "display_name": u.display_name, "shop_name": u.shop_name,
            "identities": [{"provider": i.provider, "email": i.email} for i in u.identities],
            "status": u.account_status or "active",
            "features": shop_features_effective(u),
            "created_at": u.created_at.isoformat() if u.created_at else None}


def device_out(d: Device) -> dict:
    online = bool(d.last_seen_at and (now() - d.last_seen_at.replace(
        tzinfo=d.last_seen_at.tzinfo or timezone.utc)).total_seconds() < 180)
    return {"id": d.id, "name": d.name, "platform": d.platform,
            "device_public_id": d.device_public_id, "printers": d.printers or [],
            "online": online, "revoked": d.revoked,
            "shop_role": d.shop_role or "", "hub_url": d.hub_url or "",
            "hub_token": d.hub_token or "",
            "last_seen_at": d.last_seen_at.isoformat() if d.last_seen_at else None}


def resolve_user_from_token(token: str, s: Session) -> User:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    user = s.get(User, payload.get("sub", ""))
    if not user:
        raise HTTPException(401, "User not found")
    if (user.account_status or "active") == "suspended":
        raise HTTPException(403, "This shop account is suspended. Please contact PrintHub support.")
    sid = payload.get("sid")
    if sid:
        sess = s.get(DeviceSession, sid)
        if not sess or sess.revoked:
            raise HTTPException(401, "Session has been revoked")
        if sess.device_id:
            dev = s.get(Device, sess.device_id)
            if not dev or dev.revoked:
                raise HTTPException(401, "Device has been revoked")
    did = payload.get("did")
    if did:
        dev = s.get(Device, did)
        if not dev or dev.revoked:
            raise HTTPException(401, "Device has been revoked")
    return user


def current_user(authorization: str = Header(default=""), s: Session = Depends(db)) -> User:
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing bearer token")
    return resolve_user_from_token(authorization[7:], s)


def optional_user(authorization: str = Header(default=""), s: Session = Depends(db)) -> User | None:
    if not authorization.startswith("Bearer "):
        return None
    try:
        return resolve_user_from_token(authorization[7:], s)
    except HTTPException:
        return None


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
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=200)
    shop_name: str = Field(default="", max_length=200)
    referral_code: str = Field(default="", max_length=32)

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        return validate_password(v)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password_strength(cls, v: str) -> str:
        return validate_password(v)


class GoogleIn(BaseModel):
    id_token: str = Field(min_length=1, max_length=8192)


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=512)


class LinkIdentityIn(BaseModel):
    provider: str  # google | email
    id_token: str = Field(default="", max_length=8192)
    email: EmailStr | None = None
    password: str = Field(default="", max_length=128)


class DeviceIn(BaseModel):
    name: str = Field(default="Computer", max_length=200)
    platform: str = Field(default="", max_length=50)
    device_public_id: str = Field(min_length=8, max_length=100)
    printers: list = []
    shop_role: str | None = Field(default=None, max_length=20)
    hub_url: str | None = Field(default=None, max_length=255)
    hub_token: str | None = Field(default=None, max_length=128)


class PairIn(BaseModel):
    code: str = Field(min_length=1, max_length=128)
    name: str = Field(default="Computer", max_length=200)
    platform: str = Field(default="", max_length=50)
    device_public_id: str = Field(min_length=8, max_length=100)
    printers: list = []


class HeartbeatIn(BaseModel):
    printers: list | None = None
    shop_role: str | None = Field(default=None, max_length=20)
    hub_url: str | None = Field(default=None, max_length=255)
    hub_token: str | None = Field(default=None, max_length=128)


SHOP_ROLES = {"", "hub", "station", "standalone"}


def apply_shop_fields(dev: Device, body, s: Session | None = None) -> None:
    """Store the PC's shop role (and, for the Main PC, its live LAN address + connect token).

    Zero-setup roles: when the client sends no explicit role and this PC has none yet, the
    first PC of a shop becomes the Main PC ("hub"); every later PC becomes a "station".
    Promoting a PC to "hub" demotes any other hub of the same shop (at most one Main PC)."""
    role = getattr(body, "shop_role", None)
    if role is None:
        if (dev.shop_role or "") or s is None:
            return
        other_hub = s.scalar(select(Device.id).where(
            Device.user_id == dev.user_id, Device.revoked == False,  # noqa: E712
            Device.shop_role == "hub", Device.id != (dev.id or "")))
        dev.shop_role = "station" if other_hub else "hub"
        if dev.shop_role == "station":
            dev.hub_url, dev.hub_token = "", ""
        return
    role = role.strip().lower()
    if role not in SHOP_ROLES:
        raise HTTPException(422, "shop_role must be hub, station or standalone")
    dev.shop_role = role
    if role == "hub":
        url = (getattr(body, "hub_url", None) or "").strip()
        tok = (getattr(body, "hub_token", None) or "").strip()
        if url and not url.lower().startswith(("http://", "https://")):
            raise HTTPException(422, "hub_url must start with http:// or https://")
        dev.hub_url, dev.hub_token = url, tok
        if s is not None:
            for other in s.scalars(select(Device).where(
                    Device.user_id == dev.user_id, Device.shop_role == "hub",
                    Device.id != (dev.id or ""))):
                other.shop_role, other.hub_url, other.hub_token = "station", "", ""
    else:
        dev.hub_url, dev.hub_token = "", ""


def active_hub_for(devs: list[Device], s: Session | None = None) -> dict | None:
    """Most recently seen ONLINE Main Hub PC that has published a LAN address + token."""
    best = None
    for d in devs:
        o = device_out(d)
        if not (o["online"] and o["shop_role"] == "hub" and o["hub_url"] and o["hub_token"]):
            continue
        if best is None or (d.last_seen_at and best.last_seen_at and d.last_seen_at > best.last_seen_at):
            best = d
    if not best:
        return None
    return {"device_id": best.id, "name": best.name, "hub_url": best.hub_url,
            "hub_token": best.hub_token, "online": True}


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class FeedbackIn(BaseModel):
    kind: str = Field(default="contact", max_length=30)
    topic: str = Field(min_length=1, max_length=120)
    message: str = Field(min_length=12, max_length=1200)
    name: str = Field(default="", max_length=120)
    email: str = Field(default="", max_length=120)
    shop_name: str = Field(default="", max_length=200)

    @field_validator("kind")
    @classmethod
    def check_kind(cls, v: str) -> str:
        val = v.strip().lower()
        if val not in ("contact", "suggestion"):
            raise ValueError("kind must be 'contact' or 'suggestion'")
        return val

    @field_validator("topic", "message", "name", "shop_name")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip()

    @field_validator("email")
    @classmethod
    def check_optional_email(cls, v: str) -> str:
        val = v.strip()
        if val and not EMAIL_RE.match(val):
            raise ValueError("Please enter a valid email address.")
        return val


# ---------------------------------------------------------------- app
app = FastAPI(title="PrintHub API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])
# Compress HTML/JSON responses >= 500 bytes (the ~125 KB customer page shrinks to ~30 KB).
app.add_middleware(GZipMiddleware, minimum_size=500)


_NO_STORE_PREFIXES = ("/config/", "/api/", "/auth/", "/me", "/devices", "/bridge/", "/feedback", "/health")


@app.middleware("http")
async def _dynamic_no_store(request: Request, call_next):
    """Dynamic JSON endpoints must never be cached by browsers/proxies/CDNs."""
    response = await call_next(request)
    path = request.url.path
    dynamic_bridge = path.startswith("/b/") and path != "/b/sample-ad.mp4"
    if (path.startswith(_NO_STORE_PREFIXES) or dynamic_bridge) and "cache-control" not in response.headers:
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health")
def health():
    return {"ok": True, "service": "printhub-api"}

DEFAULT_AD_TRANSPARENCY_NOTE = (
    "Print Hub is 100% free — no monthly rent, no per-print fees. A small ad helps cover server and update costs."
)


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError:
        return default


# Slots added later (download-time, About, TV queue idle). Counted for AUTO activation too.
AD_SLOT_ENV_KEYS_EXTRA = ("WEBSITE_DOWNLOAD", "DESKTOP_UPDATE_DOWNLOAD", "DESKTOP_ABOUT_CARD", "QUEUE_DISPLAY_IDLE", "CUSTOMER_OFFLINE", "CUSTOMER_HISTORY", "WEBSITE_MIDPAGE", "WEBSITE_HELP")


def _build_ad_slot(env_key: str, fmt: str, ads_enabled: bool) -> dict:
    unit_id = os.environ.get(f"PRINTHUB_AD_SLOT_{env_key}_UNIT_ID", "").strip()
    explicit = os.environ.get(f"PRINTHUB_AD_SLOT_{env_key}_ENABLED")
    if explicit is not None and explicit.strip():
        slot_on = _env_bool(f"PRINTHUB_AD_SLOT_{env_key}_ENABLED", False)
    else:
        slot_on = bool(unit_id)
    return {
        "enabled": bool(ads_enabled and slot_on),
        "format": fmt,
        "unit_id": unit_id,
    }



# ---------------------------------------------------------------- Google Ad Manager (GPT) for desktop-app slots
# AdSense is not allowed inside installed software, so the desktop and TV queue slots use
# Google Ad Manager only. Off unless a GAM ad unit path is configured.
GAM_SLOTS = ("desktop_sidebar_card", "desktop_about_card", "desktop_update_download", "queue_display_idle")
GAM_SIZES = ("300x250", "320x50", "468x60", "728x90")
GAM_DEFAULT_SIZE = {
    "desktop_sidebar_card": "300x250",
    "desktop_about_card": "300x250",
    "desktop_update_download": "300x250",
    "queue_display_idle": "728x90",
}
_GAM_PATH_RE = re.compile(r"^/\d{4,20}(?:/[A-Za-z0-9_\-\.]+){1,4}$")


def gam_path_ok(path: str) -> bool:
    # "test-local" shows a clearly labelled local test frame and never contacts Google.
    return path == "test-local" or bool(_GAM_PATH_RE.fullmatch(path or ""))


def _gam_slot_settings(slot: str, db: Session | None = None) -> dict:
    env = slot.upper()
    path = os.environ.get(f"PRINTHUB_AD_SLOT_{env}_GAM_PATH", "").strip()
    size = os.environ.get(f"PRINTHUB_AD_SLOT_{env}_GAM_SIZE", "").strip().lower()
    try:
        if db is not None:
            ov = _setting_get(db, f"ads.gam.{slot}")
        else:
            with SessionLocal() as s:
                ov = _setting_get(s, f"ads.gam.{slot}")
    except Exception:
        ov = None
    if isinstance(ov, dict):
        if isinstance(ov.get("gam_path"), str):
            path = ov["gam_path"].strip()
        if isinstance(ov.get("gam_size"), str) and ov["gam_size"]:
            size = ov["gam_size"].strip().lower()
    if path and not gam_path_ok(path):
        path = ""
    if size not in GAM_SIZES:
        size = GAM_DEFAULT_SIZE[slot]
    return {"network": "gam", "gam_path": path, "gam_size": size}


def _apply_gam_slots(slots: dict, ads_enabled: bool, db: Session | None = None) -> bool:
    any_path = False
    for name in GAM_SLOTS:
        slot = slots[name]
        explicit = os.environ.get(f"PRINTHUB_AD_SLOT_{name.upper()}_ENABLED")
        explicit_off = bool(explicit is not None and explicit.strip() and not _env_bool(f"PRINTHUB_AD_SLOT_{name.upper()}_ENABLED", False))
        gam = _gam_slot_settings(name, db)
        slot.update(gam)
        slot["enabled"] = bool(ads_enabled and gam["gam_path"] and not explicit_off)
        if gam["gam_path"]:
            any_path = True
    return any_path


def _finish_slots(slots: dict, ads_enabled: bool, db: Session | None = None) -> dict:
    _apply_gam_slots(slots, ads_enabled, db)
    return slots


# ---------------------------------------------------------------- admin panel (runtime ads config)
def _setting_get(s: Session, key: str):
    row = s.get(AdminSetting, key)
    if row is None:
        return None
    try:
        return json.loads(row.value)
    except Exception:
        return None


def _setting_set(s: Session, key: str, value) -> None:
    row = s.get(AdminSetting, key)
    if value is None:
        if row is not None:
            s.delete(row)
        return
    if row is None:
        s.add(AdminSetting(key=key, value=json.dumps(value), updated_at=now()))
    else:
        row.value = json.dumps(value)
        row.updated_at = now()


def _ads_overrides_read(s: Session) -> dict:
    return {
        "enabled": _setting_get(s, "ads.enabled"),
        "min_shops": _setting_get(s, "ads.min_shops"),
        "provider": _setting_get(s, "ads.provider"),
    }


def ads_overrides(db: Session | None = None) -> dict:
    """DB overrides set from the Admin panel. Missing key = fall back to env/AUTO.
    Reuses the caller's session when given (never checks out a second connection)."""
    try:
        if db is not None:
            return _ads_overrides_read(db)
        with SessionLocal() as s:
            return _ads_overrides_read(s)
    except Exception:
        logger.exception("ads_overrides failed")
        return {"enabled": None, "min_shops": None, "provider": None}


DEFAULT_ADS_MIN_SHOPS = 5
DEFAULT_ADS_ACTIVE_DAYS = 30


def count_active_shops(days: int | None = None, db: Session | None = None) -> int:
    """Active shop = a distinct user (shop owner) with at least one non-revoked
    desktop device that sent a heartbeat/pairing in the last N days."""
    days = days if days is not None else _env_int("PRINTHUB_ADS_ACTIVE_DAYS", DEFAULT_ADS_ACTIVE_DAYS)
    cutoff = now() - timedelta(days=max(1, days))
    q = select(func.count(func.distinct(Device.user_id))).where(
        Device.revoked.is_(False), Device.last_seen_at.is_not(None),
        Device.last_seen_at >= cutoff)
    try:
        if db is not None:
            return int(db.scalar(q) or 0)
        with SessionLocal() as s:
            return int(s.scalar(q) or 0)
    except Exception:
        logger.exception("count_active_shops failed")
        return 0



# ---------------------------------------------------------------- platform config (global feature controls)
PLATFORM_DEFAULTS: dict = {
    "ads_global_enabled": False,          # True = force ads on now; False = auto at the shop threshold
    "ad_activation_shop_threshold": 5,
    "cloud_bridge_enabled": True,
    "maintenance_mode": False,
    "announcement_banner": "",
    "default_trial_days": 0,
    "free_tier_label": "Free",
    "support_email": "",
    "support_whatsapp": "",
    "sample_ads_preview": False,          # Admin-only: sample sponsor banner + 5s video ad preview on customer pages
}


def _coerce_platform(key: str, raw):
    default = PLATFORM_DEFAULTS[key]
    if isinstance(default, bool):
        return raw if isinstance(raw, bool) else default
    if isinstance(default, int):
        return raw if isinstance(raw, int) and not isinstance(raw, bool) else default
    return raw if isinstance(raw, str) else default


def platform_config_read(s: Session) -> dict:
    out = dict(PLATFORM_DEFAULTS)
    for row in s.scalars(select(PlatformConfig)).all():
        if row.key in PLATFORM_DEFAULTS:
            try:
                out[row.key] = _coerce_platform(row.key, json.loads(row.value))
            except Exception:
                pass
    return out


PLATFORM_CONFIG_TTL_SECONDS = float(os.environ.get("PRINTHUB_PLATFORM_CONFIG_TTL", "5"))
_platform_cache_lock = threading.Lock()
_platform_cache: dict | None = None
_platform_cache_at = 0.0
_platform_cache_gen = 0  # bumped on invalidation so a read in flight can't re-cache stale flags


def invalidate_platform_config_cache() -> None:
    """Drop the cached platform flags (called right after an admin config/ads change commits)."""
    global _platform_cache, _platform_cache_gen
    with _platform_cache_lock:
        _platform_cache = None
        _platform_cache_gen += 1


def platform_config(db: Session | None = None) -> dict:
    """Current global flags (defaults when the table is unreadable). Safe to call anywhere.
    Served from a thread-safe in-memory TTL cache (<= PLATFORM_CONFIG_TTL_SECONDS old) so customer
    page loads and status polls don't hit the DB for flags on every request."""
    global _platform_cache, _platform_cache_at
    with _platform_cache_lock:
        if _platform_cache is not None and time.monotonic() - _platform_cache_at < PLATFORM_CONFIG_TTL_SECONDS:
            return dict(_platform_cache)
        gen = _platform_cache_gen
    try:
        if db is not None:
            cfg = platform_config_read(db)
        else:
            with SessionLocal() as s:
                cfg = platform_config_read(s)
    except Exception:
        logger.exception("platform_config failed")
        return dict(PLATFORM_DEFAULTS)
    with _platform_cache_lock:
        if gen == _platform_cache_gen:
            _platform_cache = dict(cfg)
            _platform_cache_at = time.monotonic()
    return cfg


def _seed_platform_config() -> None:
    try:
        with SessionLocal() as s:
            have = set(s.scalars(select(PlatformConfig.key)).all())
            for k, v in PLATFORM_DEFAULTS.items():
                if k not in have:
                    s.add(PlatformConfig(key=k, value=json.dumps(v), updated_at=now()))
            s.commit()
        invalidate_platform_config_cache()
    except Exception:
        logger.exception("platform_config seed failed")


_seed_platform_config()

SHOP_FEATURE_DEFAULTS: dict[str, bool] = {
    "ads_enabled": True, "cloud_bridge": True, "shop_mode": True, "multi_printer": True,
    "ink_saver": True, "custom_services": True, "staff_hub": True,
}
SHOP_NOTES_MAX = 500


def shop_features_effective(u: User) -> dict:
    """Per-shop feature overrides merged over the defaults (+ an optional free-text 'notes')."""
    stored: dict = {}
    try:
        parsed = json.loads(u.features_json or "{}")
        if isinstance(parsed, dict):
            stored = parsed
    except Exception:
        stored = {}
    out: dict = {k: (stored[k] if isinstance(stored.get(k), bool) else d) for k, d in SHOP_FEATURE_DEFAULTS.items()}
    out["notes"] = stored["notes"] if isinstance(stored.get("notes"), str) else ""
    return out


def build_app_config(db: Session | None = None) -> dict:
    """Ads switch: PRINTHUB_ADS_ENABLED=true/1 forces ads ON now, =false/0 forces OFF.
    If it is unset/blank, ads switch on automatically once active shops >= PRINTHUB_ADS_MIN_SHOPS
    (default 5) AND at least one ad slot has a UNIT_ID configured."""
    raw_override = os.environ.get("PRINTHUB_ADS_ENABLED", "").strip().lower()
    platform = platform_config(db)
    min_shops = _env_int("PRINTHUB_ADS_MIN_SHOPS", _env_int("PRINTHUB_ADS_MIN_SHOPS_GATE", platform["ad_activation_shop_threshold"]))
    ov = ads_overrides(db)  # runtime overrides saved from the Admin panel
    if ov["min_shops"] is not None:
        min_shops = int(ov["min_shops"])
    active_shops = count_active_shops(db=db)
    any_unit = any(
        os.environ.get(f"PRINTHUB_AD_SLOT_{k}_UNIT_ID", "").strip()
        for k in ("CUSTOMER_WAITING_VIDEO", "CUSTOMER_WAITING_RECT", "CUSTOMER_QR_FOOTER",
                  "DESKTOP_SIDEBAR_CARD", "WEBSITE_PAGES", *AD_SLOT_ENV_KEYS_EXTRA))
    any_unit = any_unit or any(_gam_slot_settings(n, db)["gam_path"] for n in GAM_SLOTS)
    if ov["enabled"] is not None:
        ads_enabled = bool(ov["enabled"])
        ads_mode = "forced_on" if ads_enabled else "forced_off"
    elif raw_override:
        ads_enabled = _env_bool("PRINTHUB_ADS_ENABLED", False)
        ads_mode = "forced_on" if ads_enabled else "forced_off"
    elif platform["ads_global_enabled"]:
        ads_enabled = True
        ads_mode = "forced_on"
    else:
        ads_enabled = bool(active_shops >= min_shops and any_unit)
        ads_mode = "auto"
    min_shops_gate = min_shops  # legacy field name kept for older clients
    provider = os.environ.get("PRINTHUB_AD_PROVIDER", "adsense").strip() or "adsense"
    if ov["provider"]:
        provider = str(ov["provider"])
    transparency_note = (
        os.environ.get("PRINTHUB_AD_TRANSPARENCY_NOTE", "").strip()
        or DEFAULT_AD_TRANSPARENCY_NOTE
    )
    sponsors_raw = os.environ.get("PRINTHUB_B2B_SPONSORS_JSON", "").strip()
    b2b_sponsors: list = []
    if sponsors_raw:
        try:
            import json as _json
            parsed = _json.loads(sponsors_raw)
            if isinstance(parsed, list):
                b2b_sponsors = parsed
        except Exception:
            b2b_sponsors = []
    return {
        "ads_enabled": ads_enabled,
        "ads_mode": ads_mode,
        "ads_global_enabled": platform["ads_global_enabled"],
        "ad_activation_shop_threshold": platform["ad_activation_shop_threshold"],
        "cloud_bridge_enabled": platform["cloud_bridge_enabled"],
        "maintenance_mode": platform["maintenance_mode"],
        "announcement_banner": platform["announcement_banner"],
        "default_trial_days": platform["default_trial_days"],
        "free_tier_label": platform["free_tier_label"],
        "support_email": platform["support_email"],
        "support_whatsapp": platform["support_whatsapp"],
        "sample_ads_preview": bool(platform["sample_ads_preview"]),
        "min_shops": min_shops,
        "min_shops_gate": min_shops_gate,
        "active_shops": active_shops,
        "provider": provider,
        "transparency_note": transparency_note,
        "slots": _finish_slots({
            "customer_waiting_video": _build_ad_slot("CUSTOMER_WAITING_VIDEO", "muted-video-15s", ads_enabled),
            "customer_waiting_rect": _build_ad_slot("CUSTOMER_WAITING_RECT", "300x250", ads_enabled),
            "customer_qr_footer": _build_ad_slot("CUSTOMER_QR_FOOTER", "320x50", ads_enabled),
            "desktop_sidebar_card": _build_ad_slot("DESKTOP_SIDEBAR_CARD", "compact-static", ads_enabled),
            "website_pages": _build_ad_slot("WEBSITE_PAGES", "responsive", ads_enabled),
            "website_download": _build_ad_slot("WEBSITE_DOWNLOAD", "responsive", ads_enabled),
            "desktop_update_download": _build_ad_slot("DESKTOP_UPDATE_DOWNLOAD", "compact", ads_enabled),
            "desktop_about_card": _build_ad_slot("DESKTOP_ABOUT_CARD", "compact-static", ads_enabled),
            "queue_display_idle": _build_ad_slot("QUEUE_DISPLAY_IDLE", "sponsor-strip", ads_enabled),
            "customer_offline": _build_ad_slot("CUSTOMER_OFFLINE", "300x250", ads_enabled),
            "customer_history": _build_ad_slot("CUSTOMER_HISTORY", "compact-static", ads_enabled),
            "website_midpage": _build_ad_slot("WEBSITE_MIDPAGE", "responsive", ads_enabled),
            "website_help": _build_ad_slot("WEBSITE_HELP", "responsive", ads_enabled),
            "website_shop_page": _build_ad_slot("WEBSITE_SHOP_PAGE", "responsive", ads_enabled),
            "website_templates": _build_ad_slot("WEBSITE_TEMPLATES", "responsive", ads_enabled),
        }, ads_enabled, db),
        "b2b_sponsors": b2b_sponsors,
    }


@app.get("/config/app")
def app_config(request: Request):
    # Cacheable for 1 hour so apps and pages do not hit the API on every view.
    payload = build_app_config()
    body = json.dumps(payload, separators=(",", ":"), sort_keys=True, default=str)
    etag = '"' + hashlib.sha256(body.encode("utf-8")).hexdigest()[:32] + '"'
    headers = {"Cache-Control": "public, max-age=3600", "ETag": etag}
    inm = request.headers.get("if-none-match", "")
    if inm and etag in [t.strip() for t in inm.split(",")]:
        return Response(status_code=304, headers=headers)
    return Response(content=body, media_type="application/json", headers=headers)


# ---------------------------------------------------------------- admin panel
ADMIN_COOKIE = "ph_admin_session"
ADMIN_TOKEN_SECONDS = 24 * 3600
ADMIN_DEV_EMAIL = "admin@printhub.local"
ADMIN_DEV_PASSWORD = "printhub-admin-dev"
DEFAULT_ADMIN_NAME = "PrintHub Admin"
ONLINE_WINDOW_SECONDS = int(os.environ.get("PRINTHUB_ONLINE_SECONDS", "600"))


def _is_production() -> bool:
    return os.environ.get("PRINTHUB_ENV", "").strip().lower() in ("prod", "production")


def admin_credentials() -> tuple[str, str] | None:
    """(email, password) from PRINTHUB_ADMIN_EMAIL / PRINTHUB_ADMIN_PASSWORD.
    Local dev falls back to a documented default; with PRINTHUB_ENV=production an unset
    password DISABLES admin login (no default credentials are ever accepted in production)."""
    email = os.environ.get("PRINTHUB_ADMIN_EMAIL", "").strip()
    password = os.environ.get("PRINTHUB_ADMIN_PASSWORD", "")
    if _is_production():
        if not email or not password:
            return None
        return email, password
    return (email or ADMIN_DEV_EMAIL), (password or ADMIN_DEV_PASSWORD)


def _admin_row(s: Session) -> "AdminAccount | None":
    return s.get(AdminAccount, 1)


def _seed_sample_admin_account() -> None:
    """Non-production only: make sure a sample admin account exists in admin_accounts so the
    owner can sign into the web /admin portal and the Desktop Admin panel right away.
    Only when PRINTHUB_ADMIN_EMAIL / PRINTHUB_ADMIN_PASSWORD are unset; stores the documented
    sample defaults. Never overwrites an admin that already has a stored password (e.g. one
    changed from Admin Panel -> Admin Account). Never runs with PRINTHUB_ENV=production."""
    if _is_production():
        return
    if os.environ.get("PRINTHUB_ADMIN_EMAIL", "").strip() or os.environ.get("PRINTHUB_ADMIN_PASSWORD", ""):
        return  # explicit env credentials: keep the env-based login as-is
    try:
        with SessionLocal() as s:
            row = _admin_row(s)
            if row is not None and ((row.password_hash or "") or (row.email or "").strip()):
                return  # an admin account already exists (possibly changed from the Admin panel)
            if row is None:
                row = AdminAccount(id=1, name=DEFAULT_ADMIN_NAME, email="", password_hash="")
                s.add(row)
            if not (row.email or "").strip():
                row.email = ADMIN_DEV_EMAIL
            # password_hash stays empty: the sample password is checked against the documented
            # dev default, so tokens stay valid and Admin Account can replace it later.
            row.updated_at = now()
            s.commit()
            logger.info("Seeded sample admin account for non-production use (change it before production).")
    except Exception:
        logger.exception("sample admin seed failed")


_seed_sample_admin_account()


def admin_identity() -> dict | None:
    """Effective admin: DB-stored email/password (set from the Admin panel) win; otherwise the
    PRINTHUB_ADMIN_* env values (or the dev defaults). None = admin login is disabled."""
    env = admin_credentials()
    row = None
    try:
        with SessionLocal() as s:
            r_ = _admin_row(s)
            if r_ is not None:
                row = {"name": r_.name or "", "email": (r_.email or "").strip(),
                       "pw_hash": r_.password_hash or "", "updated_at": r_.updated_at}
    except Exception:
        logger.exception("admin_identity failed")
    if (row and _is_production() and (row["email"] or ADMIN_DEV_EMAIL).strip().lower() == ADMIN_DEV_EMAIL
            and row["pw_hash"] and check_pw(ADMIN_DEV_PASSWORD, row["pw_hash"])):
        # Production with the untouched sample admin still in the DB (seeded during testing):
        # never accept the sample credentials. Explicit PRINTHUB_ADMIN_* env credentials take
        # over; without them admin login stays disabled.
        row = None
    email = (row["email"] if row and row["email"] else (env[0] if env else ""))
    pw_hash = row["pw_hash"] if row else ""
    env_pw = env[1] if env else ""
    if not email or not (pw_hash or env_pw):
        return None
    return {"email": email, "name": (row["name"] if row and row["name"] else DEFAULT_ADMIN_NAME),
            "pw_hash": pw_hash, "env_pw": env_pw, "updated_at": row["updated_at"] if row else None,
            "secret": pw_hash or env_pw}


def admin_password_ok(ident: dict, password: str) -> bool:
    if ident["pw_hash"]:
        return check_pw(password, ident["pw_hash"])
    return hmac.compare_digest(password.encode(), ident["env_pw"].encode())


def _admin_key() -> bytes:
    # Separate key from user tokens so a user access token can never be an admin token.
    return hashlib.sha256(("printhub-admin-v1:" + JWT_SECRET).encode()).digest()


def _admin_pw_fingerprint(password: str) -> str:
    return hmac.new(_admin_key(), password.encode(), hashlib.sha256).hexdigest()[:16]


def make_admin_token(email: str, password: str) -> str:
    t = int(time.time())
    return jwt.encode({"sub": email, "typ": "admin", "iat": t, "exp": t + ADMIN_TOKEN_SECONDS,
                       "pwf": _admin_pw_fingerprint(password)}, _admin_key(), algorithm="HS256")


def verify_admin_token(token: str) -> str | None:
    ident = admin_identity()
    creds = (ident["email"], ident["secret"]) if ident else None
    if not token or creds is None:
        return None
    try:
        p = jwt.decode(token, _admin_key(), algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.PyJWTError:
        return None
    if p.get("typ") != "admin" or not hmac.compare_digest(str(p.get("sub", "")), creds[0]):
        return None
    if not hmac.compare_digest(str(p.get("pwf", "")), _admin_pw_fingerprint(creds[1])):
        return None  # password was rotated -> old tokens die
    return creds[0]


def require_admin(request: Request) -> str:
    """Accepts 'Authorization: Bearer <admin token>' (Desktop) or the ph_admin_session cookie (web)."""
    auth_h = request.headers.get("authorization", "")
    token = auth_h[7:].strip() if auth_h.lower().startswith("bearer ") else ""
    if not token:
        token = request.cookies.get(ADMIN_COOKIE, "")
    email = verify_admin_token(token)
    if not email:
        raise HTTPException(status_code=401, detail="Admin sign-in required.",
                            headers={"WWW-Authenticate": "Bearer"})
    return email


class AdminLoginIn(BaseModel):
    email: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=256)


def _admin_session_response(request: Request, creds: tuple[str, str], extra: dict | None = None) -> JSONResponse:
    """Signed admin token in the body (Desktop) + HttpOnly cookie (web portal)."""
    token = make_admin_token(creds[0], creds[1])
    payload = {"token": token, "admin_token": token, "email": creds[0], "expires_in": ADMIN_TOKEN_SECONDS}
    payload.update(extra or {})
    resp = JSONResponse(payload)
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto", "") == "https"
    resp.set_cookie(ADMIN_COOKIE, token, max_age=ADMIN_TOKEN_SECONDS, httponly=True,
                    samesite="strict", secure=secure, path="/api/v1/admin")
    resp.headers["Cache-Control"] = "no-store"
    return resp


def _admin_matches(email: str, password: str, ident: dict) -> tuple[bool, bool]:
    ok_email = hmac.compare_digest(email.strip().lower().encode(), ident["email"].strip().lower().encode())
    ok_pw = admin_password_ok(ident, password)
    return ok_email, ok_pw


def _admin_session_for(request: Request, ident: dict, extra: dict | None = None) -> JSONResponse:
    return _admin_session_response(request, (ident["email"], ident["secret"]), extra)


@app.post("/api/v1/admin/login")
def admin_login(body: AdminLoginIn, request: Request):
    ip = client_ip(request)
    enforce_rate_limit(f"admin-login:{ip}", limit=5, window_seconds=300, record=False)
    ident = admin_identity()
    if ident is None:
        raise HTTPException(status_code=503, detail="Admin login is disabled: set PRINTHUB_ADMIN_EMAIL and PRINTHUB_ADMIN_PASSWORD.")
    ok_email, ok_pw = _admin_matches(body.email, body.password, ident)
    if not (ok_email and ok_pw):
        rate_limiter.record(f"admin-login:{ip}", 300)
        raise HTTPException(status_code=401, detail="Wrong admin email or password.")
    rate_limiter.clear(f"admin-login:{ip}")
    return _admin_session_for(request, ident)


@app.get("/api/v1/admin/session")
def admin_session(request: Request):
    """Always 200: lets the portal check for a live admin cookie without a noisy 401."""
    auth_h = request.headers.get("authorization", "")
    token = auth_h[7:].strip() if auth_h.lower().startswith("bearer ") else request.cookies.get(ADMIN_COOKIE, "")
    email = verify_admin_token(token)
    return JSONResponse({"authenticated": bool(email), "email": email or ""}, headers={"Cache-Control": "no-store"})


@app.post("/api/v1/admin/logout")
def admin_logout():
    resp = JSONResponse({"ok": True})
    resp.delete_cookie(ADMIN_COOKIE, path="/api/v1/admin")
    return resp


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _iso(dt: datetime | None) -> str | None:
    d = _aware(dt)
    return d.isoformat() if d else None


def admin_ads_status(db: Session | None = None) -> dict:
    cfg = build_app_config(db)
    slots = cfg["slots"].values()
    serving = bool(cfg["ads_enabled"] and any(sl["enabled"] for sl in slots))
    mode = cfg["ads_mode"]
    return {
        "enabled": bool(cfg["ads_enabled"]),
        "mode": {"forced_on": "on", "forced_off": "off"}.get(mode, "auto"),
        "min_shops": cfg["min_shops"],
        "active_shops": cfg["active_shops"],
        "serving_now": serving,
        "waiting_for": max(0, cfg["min_shops"] - cfg["active_shops"]) if mode == "auto" else 0,
        "has_ad_units": any(sl["unit_id"] for sl in slots),
        "provider": cfg["provider"],
        "gam_slots": {
            name: {
                "network": "gam",
                "gam_path": cfg["slots"][name].get("gam_path", ""),
                "gam_size": cfg["slots"][name].get("gam_size", GAM_DEFAULT_SIZE[name]),
                "enabled": bool(cfg["slots"][name].get("enabled")),
            }
            for name in GAM_SLOTS
        },
        "gam_sizes": list(GAM_SIZES),
        "website_slots": {
            name: {
                "enabled": bool(cfg["slots"][name]["enabled"]),
                "unit_id": cfg["slots"][name]["unit_id"],
            }
            for name in ("website_pages", "website_download", "website_midpage", "website_help", "website_shop_page", "website_templates")
        },
    }


def _build_admin_shops(s: Session, users: list[User] | None = None, devices: list[Device] | None = None,
                       only_user_id: str | None = None) -> tuple[list[dict], int]:
    """Shop rows for the Admin panel (overview, GET /admin/shops and PATCH responses)."""
    t = now()
    online_cut = t - timedelta(seconds=ONLINE_WINDOW_SECONDS)
    active_cut = t - timedelta(days=30)
    if users is None:
        q = select(User).order_by(User.created_at.desc())
        users = s.scalars(q.where(User.id == only_user_id) if only_user_id else q.limit(1000)).all()
    if devices is None:
        devices = s.scalars(select(Device).where(Device.revoked.is_(False))).all()
    channels = {c_.user_id: c_ for c_ in s.scalars(select(BridgeChannel)).all()}
    emails: dict[str, str] = {}
    for ident in s.scalars(select(UserIdentity).where(UserIdentity.provider == "email")).all():
        emails.setdefault(ident.user_id, ident.provider_subject)
    for ident in s.scalars(select(UserIdentity).where(UserIdentity.provider != "email")).all():
        if ident.email:
            emails.setdefault(ident.user_id, ident.email)
    jobs = dict(s.execute(select(RemotePrintJob.user_id, func.count(RemotePrintJob.id))
                          .group_by(RemotePrintJob.user_id)).all())
    by_user: dict[str, list[Device]] = {}
    for d in devices:
        by_user.setdefault(d.user_id, []).append(d)

    shops = []
    online_total = 0
    for u in users:
        devs = by_user.get(u.id, [])
        ch = channels.get(u.id)
        branding = (ch.branding if ch and isinstance(ch.branding, dict) else {}) or {}
        seen = [x for x in (_aware(d.last_seen_at) for d in devs) if x]
        last_seen = max(seen) if seen else None
        online = sum(1 for x in seen if x >= online_cut)
        online_total += online
        activity = "online" if online else ("active" if last_seen and last_seen >= active_cut else "inactive")
        account_status = u.account_status or "active"
        owner_email = emails.get(u.id, "")
        shops.append({
            "id": u.id,
            "name": (ch.shop_name if ch and ch.shop_name else u.shop_name) or u.display_name or "Unnamed shop",
            "slug": ch.slug if ch else "",
            "email": owner_email,
            "owner_email": owner_email,
            "city": (u.city or "") or str(branding.get("city", "") or ""),
            "phone": (u.phone or "") or str(branding.get("phone", "") or ""),
            "device_count": len(devs),
            "online_devices": online,
            "hub_count": sum(1 for d in devs if d.shop_role == "hub"),
            "station_count": sum(1 for d in devs if d.shop_role == "station"),
            "jobs_count": int(jobs.get(u.id, 0)),
            # "status" is what the table badge shows: Suspended wins over the live activity state.
            "status": "suspended" if account_status == "suspended" else activity,
            "account_status": account_status,
            "activity": activity,
            "features": shop_features_effective(u),
            "last_seen": _iso(last_seen),
            "created_at": _iso(u.created_at),
        })
    return shops, online_total


@app.get("/api/v1/admin/overview")
def admin_overview(admin_email: str = Depends(require_admin), s: Session = Depends(db)):
    users = s.scalars(select(User).order_by(User.created_at.desc()).limit(1000)).all()
    devices = s.scalars(select(Device).where(Device.revoked.is_(False))).all()

    shops, online_total = _build_admin_shops(s, users=users, devices=devices)

    sugg_rows = s.scalars(select(Suggestion).order_by(Suggestion.created_at.desc()).limit(500)).all()
    suggestions = [{
        "id": g.id, "shop_name": g.shop_name, "type": g.type, "title": g.title, "details": g.details,
        "sender_name": g.sender_name, "sender_email": g.sender_email, "status": g.status,
        "created_at": _iso(g.created_at),
    } for g in sugg_rows]
    return {
        "admin_email": admin_email,
        "total_shops": len(shops),
        "active_shops_30d": count_active_shops(30, db=s),
        "total_devices": len(devices),
        "online_devices": online_total,
        "total_jobs": int(s.scalar(select(func.count(RemotePrintJob.id))) or 0),
        "suggestions_new": int(s.scalar(select(func.count(Suggestion.id)).where(Suggestion.status == "new")) or 0),
        "ads_status": admin_ads_status(s),
        "shops": shops,
        "suggestions": suggestions,
        "top_referrers": _top_referrers(s),
    }


class AdsPatchIn(BaseModel):
    # Send only the fields you want to change. null = clear the override
    # (enabled: null -> AUTO again; min_shops / provider: null -> back to env defaults).
    enabled: bool | None = None
    min_shops: int | None = Field(default=None, ge=0, le=100000)
    provider: str | None = Field(default=None, max_length=40)
    slots: dict[str, dict] | None = None

    @field_validator("provider")
    @classmethod
    def check_provider(cls, v: str | None) -> str | None:
        if v is None:
            return None
        val = v.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9_.-]{0,39}", val):
            raise ValueError("provider must be letters, numbers, '-', '_' or '.'")
        return val


@app.patch("/api/v1/admin/ads")
def admin_patch_ads(body: AdsPatchIn, _admin: str = Depends(require_admin), s: Session = Depends(db)):
    fields = body.model_fields_set
    if "enabled" in fields:
        _setting_set(s, "ads.enabled", body.enabled)
    if "min_shops" in fields:
        _setting_set(s, "ads.min_shops", body.min_shops)
    if "provider" in fields:
        _setting_set(s, "ads.provider", body.provider)
    if "slots" in fields and body.slots is not None:
        for name, raw in body.slots.items():
            if name not in GAM_SLOTS or not isinstance(raw, dict):
                raise HTTPException(status_code=422, detail="Only desktop and TV queue slots can use Google Ad Manager.")
            if "network" in raw and raw["network"] is not None and str(raw["network"]).strip().lower() != "gam":
                raise HTTPException(status_code=422, detail="Desktop and TV queue slots can only use Google Ad Manager, never AdSense.")
            current = _setting_get(s, f"ads.gam.{name}")
            current = dict(current) if isinstance(current, dict) else {}
            if "gam_path" in raw and raw["gam_path"] is not None:
                path = str(raw["gam_path"]).strip()
                if path and not gam_path_ok(path):
                    raise HTTPException(status_code=422, detail="Ad unit path must look like /1234567/printhub_sidebar.")
                current["gam_path"] = path
            if "gam_size" in raw and raw["gam_size"] is not None:
                size = str(raw["gam_size"]).strip().lower()
                if size not in GAM_SIZES:
                    raise HTTPException(status_code=422, detail="Size must be 300x250, 320x50, 468x60 or 728x90.")
                current["gam_size"] = size
            _setting_set(s, f"ads.gam.{name}", current)
    s.commit()
    invalidate_platform_config_cache()
    status = admin_ads_status(s)
    return status



# ---------------------------------------------------------------- admin: shop editing
SHOP_SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,62})[a-z0-9]$")
RESERVED_SLUGS = {"admin", "api", "b", "health", "config", "auth", "me", "static", "bridge"}
SHOP_STATUSES = ("active", "suspended")


class ShopPatchIn(BaseModel):
    # Send only the fields you want to change.
    name: str | None = Field(default=None, max_length=200)
    owner_email: str | None = Field(default=None, max_length=320)
    city: str | None = Field(default=None, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    slug: str | None = Field(default=None, max_length=64)
    status: str | None = Field(default=None, max_length=20)
    features: dict[str, bool | str] | None = None


@app.get("/api/v1/admin/shops")
def admin_list_shops(_admin: str = Depends(require_admin), s: Session = Depends(db)):
    shops, _ = _build_admin_shops(s)
    return {"shops": shops, "total": len(shops)}


@app.patch("/api/v1/admin/shops/{shop_id}")
def admin_patch_shop(shop_id: str, body: ShopPatchIn, _admin: str = Depends(require_admin),
                     s: Session = Depends(db)):
    u = s.get(User, shop_id)
    if u is None:
        raise HTTPException(404, "Shop not found")
    fields = body.model_fields_set
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == u.id))

    if "name" in fields:
        name = (body.name or "").strip()
        if not name:
            raise HTTPException(422, "Shop name cannot be empty.")
        u.shop_name = name
        if ch:
            ch.shop_name = name
    if "owner_email" in fields:
        email = (body.owner_email or "").strip().lower()
        if not email:
            raise HTTPException(422, "Owner email cannot be empty.")
        if not EMAIL_RE.match(email):
            raise HTTPException(422, "Enter a valid owner email address.")
        ident_admin = admin_identity()
        if ident_admin and email == ident_admin["email"].strip().lower():
            raise HTTPException(409, "That email belongs to the PrintHub admin account.")
        clash = s.scalar(select(UserIdentity).where(
            UserIdentity.user_id != u.id,
            (UserIdentity.provider_subject == email) | (func.lower(UserIdentity.email) == email)))
        if clash is not None:
            raise HTTPException(409, "Another shop already uses that email.")
        mine = s.scalar(select(UserIdentity).where(UserIdentity.user_id == u.id, UserIdentity.provider == "email"))
        if mine is not None:
            mine.provider_subject, mine.email = email, email
        else:
            # Google-only (or identity-less) shop: add an email login (no password yet; use "Forgot password").
            s.add(UserIdentity(user_id=u.id, provider="email", provider_subject=email, email=email, password_hash=""))
    if "slug" in fields:
        slug = (body.slug or "").strip().lower()
        if not SHOP_SLUG_RE.match(slug) or slug in RESERVED_SLUGS:
            raise HTTPException(422, "Slug must be 3-64 characters: lowercase letters, numbers and hyphens, "
                                     "starting and ending with a letter or number.")
        clash_ch = s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug, BridgeChannel.user_id != u.id))
        if clash_ch is not None:
            raise HTTPException(409, "That slug is already taken by another shop.")
        if ch is None:
            ch = BridgeChannel(user_id=u.id, slug=slug, secret_hash=sha256_hex(secrets.token_urlsafe(32)),
                               shop_name=u.shop_name or u.display_name or "Shop")
            s.add(ch)
        else:
            ch.slug = slug
            ch.updated_at = now()
    for col in ("city", "phone"):
        if col in fields:
            val = (getattr(body, col) or "").strip()
            setattr(u, col, val)
            if ch is not None:
                br = dict(ch.branding) if isinstance(ch.branding, dict) else {}
                br[col] = val
                ch.branding = br
    if "status" in fields:
        st = (body.status or "").strip().lower()
        if st not in SHOP_STATUSES:
            raise HTTPException(422, "Status must be 'active' or 'suspended'.")
        u.account_status = st
        if st == "suspended":  # sign the shop out everywhere right away
            for sess_ in s.scalars(select(DeviceSession).where(DeviceSession.user_id == u.id, DeviceSession.revoked.is_(False))):
                sess_.revoked = True
    if "features" in fields:
        incoming = body.features or {}
        cur = shop_features_effective(u)
        for k, v in incoming.items():
            if k == "notes":
                if not isinstance(v, str):
                    raise HTTPException(422, "features.notes must be text.")
                if len(v) > SHOP_NOTES_MAX:
                    raise HTTPException(422, f"features.notes must be {SHOP_NOTES_MAX} characters or fewer.")
                cur["notes"] = v.strip()
            elif k in SHOP_FEATURE_DEFAULTS:
                if not isinstance(v, bool):
                    raise HTTPException(422, f"features.{k} must be true or false.")
                cur[k] = v
            else:
                raise HTTPException(422, f"Unknown feature '{k}'.")
        u.features_json = json.dumps(cur)
    s.commit()
    shops, _ = _build_admin_shops(s, only_user_id=u.id)
    return shops[0]


# ---------------------------------------------------------------- admin: global feature controls
class ConfigPatchIn(BaseModel):
    ads_global_enabled: bool | None = None
    ad_activation_shop_threshold: int | None = Field(default=None, ge=0, le=100000)
    cloud_bridge_enabled: bool | None = None
    maintenance_mode: bool | None = None
    announcement_banner: str | None = Field(default=None, max_length=240)
    default_trial_days: int | None = Field(default=None, ge=0, le=365)
    free_tier_label: str | None = Field(default=None, max_length=60)
    support_email: str | None = Field(default=None, max_length=320)
    support_whatsapp: str | None = Field(default=None, max_length=40)
    sample_ads_preview: bool | None = None


@app.get("/api/v1/admin/config")
def admin_get_config(_admin: str = Depends(require_admin), s: Session = Depends(db)):
    return platform_config_read(s)


@app.patch("/api/v1/admin/config")
def admin_patch_config(body: ConfigPatchIn, _admin: str = Depends(require_admin), s: Session = Depends(db)):
    updates: dict = {}
    for k in body.model_fields_set:
        v = getattr(body, k)
        if v is None:
            raise HTTPException(422, f"{k} cannot be null.")
        if isinstance(v, str):
            v = v.strip()
        if k == "support_email" and v and not EMAIL_RE.match(v):
            raise HTTPException(422, "Enter a valid support email address.")
        if k == "support_whatsapp" and v and not re.fullmatch(r"[0-9+()\-\s]{5,40}", v):
            raise HTTPException(422, "Support WhatsApp must be a phone number.")
        updates[k] = v
    for k, v in updates.items():
        row = s.get(PlatformConfig, k)
        if row is None:
            s.add(PlatformConfig(key=k, value=json.dumps(v), updated_at=now()))
        else:
            row.value, row.updated_at = json.dumps(v), now()
    s.commit()
    invalidate_platform_config_cache()  # customer pages / config see the change immediately
    return platform_config_read(s)


# ---------------------------------------------------------------- admin: account settings
class AccountPatchIn(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    email: str | None = Field(default=None, max_length=320)
    current_password: str | None = Field(default=None, max_length=256)
    new_password: str | None = Field(default=None, max_length=256)


def _admin_account_out(ident: dict) -> dict:
    return {"name": ident["name"], "email": ident["email"], "updated_at": _iso(ident["updated_at"])}


@app.get("/api/v1/admin/account")
def admin_get_account(_admin: str = Depends(require_admin)):
    ident = admin_identity()
    if ident is None:
        raise HTTPException(401, "Admin sign-in required.")
    return JSONResponse(_admin_account_out(ident), headers={"Cache-Control": "no-store"})


@app.patch("/api/v1/admin/account")
def admin_patch_account(body: AccountPatchIn, request: Request, _admin: str = Depends(require_admin),
                        s: Session = Depends(db)):
    ident = admin_identity()
    if ident is None:
        raise HTTPException(401, "Admin sign-in required.")
    fields = body.model_fields_set
    row = _admin_row(s)
    if row is None:
        row = AdminAccount(id=1, name=ident["name"], email="", password_hash="")
        s.add(row)
    if "name" in fields:
        name = (body.name or "").strip()
        if not name:
            raise HTTPException(422, "Admin name cannot be empty.")
        row.name = name
    if "email" in fields:
        email = (body.email or "").strip()
        if not email or not EMAIL_RE.match(email):
            raise HTTPException(422, "Enter a valid admin email address.")
        taken = s.scalar(select(UserIdentity).where(
            (UserIdentity.provider_subject == email.lower()) | (func.lower(UserIdentity.email) == email.lower())))
        if taken is not None:
            raise HTTPException(409, "That email is already used by a shop account.")
        row.email = email
    if body.new_password:
        ip = client_ip(request)
        enforce_rate_limit(f"admin-account:{ip}", limit=5, window_seconds=300, record=False)
        if not body.current_password or not admin_password_ok(ident, body.current_password):
            rate_limiter.record(f"admin-account:{ip}", 300)
            raise HTTPException(403, "Current password is incorrect.")
        rate_limiter.clear(f"admin-account:{ip}")
        try:
            validate_password(body.new_password)
        except ValueError as e:
            raise HTTPException(422, str(e))
        row.password_hash = hash_pw(body.new_password)
    row.updated_at = now()
    s.commit()
    fresh = admin_identity()
    assert fresh is not None
    # Credentials may have changed (old tokens die) -> hand the signed-in admin a fresh session.
    resp = _admin_session_for(request, fresh, _admin_account_out(fresh))
    return resp


SUGGESTION_TYPES = ("suggestion", "bug", "feature")
SUGGESTION_STATUSES = ("new", "reviewed", "done")
_TYPE_ALIASES = {"problem": "bug", "bug report": "bug", "feature request": "feature", "other": "suggestion"}


class SuggestionIn(BaseModel):
    type: str = Field(default="suggestion", max_length=30)
    title: str = Field(min_length=3, max_length=160)
    details: str = Field(min_length=5, max_length=4000)
    shop_name: str = Field(default="", max_length=200)
    sender_name: str = Field(default="", max_length=120)
    sender_email: str = Field(default="", max_length=320)

    @field_validator("type")
    @classmethod
    def check_type(cls, v: str) -> str:
        val = _TYPE_ALIASES.get(v.strip().lower(), v.strip().lower())
        if val not in SUGGESTION_TYPES:
            raise ValueError("type must be suggestion, bug or feature")
        return val

    @field_validator("title", "details", "shop_name", "sender_name")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip()

    @field_validator("sender_email")
    @classmethod
    def check_email(cls, v: str) -> str:
        val = v.strip()
        if val and not EMAIL_RE.match(val):
            raise ValueError("Please enter a valid email address.")
        return val


@app.post("/api/v1/suggestions", status_code=201)
def create_suggestion(body: SuggestionIn, request: Request,
                      user: User | None = Depends(optional_user), s: Session = Depends(db)):
    enforce_rate_limit(f"suggestion:{client_ip(request)}", limit=10, window_seconds=300)
    row = Suggestion(
        type=body.type, title=body.title, details=body.details,
        shop_name=body.shop_name or (user.shop_name if user else ""),
        sender_name=body.sender_name, sender_email=body.sender_email,
        user_id=user.id if user else None,
    )
    s.add(row)
    s.commit()
    return {"ok": True, "id": row.id}


class SuggestionPatchIn(BaseModel):
    status: str

    @field_validator("status")
    @classmethod
    def check_status(cls, v: str) -> str:
        val = v.strip().lower()
        if val not in SUGGESTION_STATUSES:
            raise ValueError("status must be new, reviewed or done")
        return val


@app.patch("/api/v1/admin/suggestions/{suggestion_id}")
def admin_patch_suggestion(suggestion_id: str, body: SuggestionPatchIn,
                           _admin: str = Depends(require_admin), s: Session = Depends(db)):
    row = s.get(Suggestion, suggestion_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Suggestion not found.")
    row.status = body.status
    s.commit()
    return {"ok": True, "id": row.id, "status": row.status}


_ADMIN_HTML_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "admin_portal.html")


@app.get("/admin", response_class=HTMLResponse, include_in_schema=False)
def admin_portal():
    page = _read_cached_text(_ADMIN_HTML_PATH)
    nonce = secrets.token_urlsafe(16)
    page = page.replace("__CSP_NONCE__", nonce)
    return HTMLResponse(page, headers={
        "Cache-Control": "no-store",
        "X-Frame-Options": "DENY",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": (f"default-src 'none'; script-src 'nonce-{nonce}'; "
                                    f"style-src 'nonce-{nonce}'; connect-src 'self'; img-src 'self' data:; "
                                    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"),
    })


@app.post("/auth/register", status_code=201)
def register(body: RegisterIn, request: Request, s: Session = Depends(db)):
    ip = client_ip(request)
    enforce_rate_limit(f"register:{ip}", limit=15, window_seconds=300)
    email = body.email.lower()
    if find_identity(s, "email", email):
        raise HTTPException(409, "Account already exists — sign in, or link it from your profile")
    user = User(display_name=body.display_name, shop_name=body.shop_name, referral_code=_new_referral_code(s))
    user.identities.append(UserIdentity(provider="email", provider_subject=email,
                                        email=email, password_hash=hash_pw(body.password)))
    if body.referral_code.strip():
        _apply_referral_code(s, user, body.referral_code, strict=False)
    s.add(user); s.commit(); s.refresh(user)
    return issue_tokens(s, user)


class UnifiedLoginIn(BaseModel):
    # plain str (not EmailStr): the admin account may use a reserved dev domain such as admin@printhub.local
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=256)


@app.post("/auth/login")
def login(body: UnifiedLoginIn, request: Request, s: Session = Depends(db)):
    """One sign-in for everyone. The admin email gets an admin session (role=admin); any other
    account gets the normal shop tokens (role=shop). Failures are identical for both."""
    ip = client_ip(request)
    email = body.email.strip().lower()
    fail_key = f"login-fail:{ip}:{email}"
    enforce_rate_limit(fail_key, limit=5, window_seconds=300, record=False)
    enforce_rate_limit(f"login-ip:{ip}", limit=40, window_seconds=300)
    ident = admin_identity()
    if ident is not None and hmac.compare_digest(email.encode(), ident["email"].strip().lower().encode()):
        enforce_rate_limit(f"admin-login:{ip}", limit=5, window_seconds=300, record=False)
        if not _admin_matches(email, body.password, ident)[1]:
            rate_limiter.record(f"admin-login:{ip}", 300)
            rate_limiter.record(fail_key, window_seconds=300)
            raise HTTPException(401, "Invalid email or password")
        rate_limiter.clear(f"admin-login:{ip}")
        rate_limiter.clear(fail_key)
        return _admin_session_for(request, ident, {"role": "admin"})
    ident = find_identity(s, "email", email)
    if not ident or not check_pw(body.password, ident.password_hash):
        rate_limiter.record(fail_key, window_seconds=300)
        raise HTTPException(401, "Invalid email or password")
    rate_limiter.clear(fail_key)
    out = issue_tokens(s, ident.user)
    out["role"] = "shop"
    return out


@app.post("/auth/forgot-password")
def forgot_password(body: ForgotPasswordIn, request: Request, s: Session = Depends(db)):
    ip = client_ip(request)
    email = body.email.lower()
    enforce_rate_limit(f"forgot:{ip}:{email}", limit=5, window_seconds=300)
    enforce_rate_limit(f"forgot-ip:{ip}", limit=20, window_seconds=300)
    ident = find_identity(s, "email", email)
    dev_token: str | None = None
    if ident:
        for old in s.scalars(select(PasswordResetToken).where(
            PasswordResetToken.user_id == ident.user_id,
            PasswordResetToken.used_at.is_(None),
        )):
            old.used_at = now()
        raw_token = secrets.token_urlsafe(32)
        s.add(PasswordResetToken(
            user_id=ident.user_id,
            email=email,
            token_hash=sha256_hex(raw_token),
            expires_at=now() + timedelta(minutes=RESET_TOKEN_MINUTES),
        ))
        s.commit()
        sent = send_reset_email(email, raw_token)
        if not sent and DEV_RESET_TOKEN:
            dev_token = raw_token
            logger.info("DEV password reset token generated for %s", email)
    resp: dict = {
        "ok": True,
        "message": "If an account exists for that email, a password reset code has been sent.",
    }
    if dev_token is not None:
        resp["dev_reset_token"] = dev_token
    return resp


@app.post("/auth/reset-password")
def reset_password(body: ResetPasswordIn, request: Request, s: Session = Depends(db)):
    ip = client_ip(request)
    enforce_rate_limit(f"reset:{ip}", limit=10, window_seconds=300)
    rec = s.scalar(select(PasswordResetToken).where(
        PasswordResetToken.token_hash == sha256_hex(body.token.strip())))
    exp = rec.expires_at.replace(tzinfo=rec.expires_at.tzinfo or timezone.utc) if rec else None
    if not rec or rec.used_at is not None or exp is None or exp < now():
        raise HTTPException(400, "Reset code is invalid, already used, or expired.")
    ident = find_identity(s, "email", rec.email)
    if not ident or ident.user_id != rec.user_id:
        raise HTTPException(400, "Reset code is invalid, already used, or expired.")
    claimed = s.execute(update(PasswordResetToken).where(
        PasswordResetToken.id == rec.id, PasswordResetToken.used_at.is_(None)).values(used_at=now()))
    if claimed.rowcount != 1:  # concurrent redemption of the same code
        s.rollback()
        raise HTTPException(400, "Reset code is invalid, already used, or expired.")
    ident.password_hash = hash_pw(body.new_password)
    # Revoke all existing sessions so old refresh/access tokens cannot be reused.
    for sess in s.scalars(select(DeviceSession).where(DeviceSession.user_id == rec.user_id)):
        sess.revoked = True
    s.commit()
    return {"ok": True, "message": "Password updated. You can now sign in with your new password."}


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
    if not sess or sess.revoked or exp is None or exp < now():
        raise HTTPException(401, "Refresh token invalid or expired")
    if sess.device_id:
        dev = s.get(Device, sess.device_id)
        if not dev or dev.revoked:
            sess.revoked = True
            s.commit()
            raise HTTPException(401, "Device has been revoked")
    # Rotate atomically: two concurrent refreshes with the same token can only succeed once.
    rotated = s.execute(update(DeviceSession).where(
        DeviceSession.id == sess.id, DeviceSession.revoked.is_(False)).values(revoked=True))
    if rotated.rowcount != 1:
        s.rollback()
        raise HTTPException(401, "Refresh token invalid or expired")
    return issue_tokens(s, s.get(User, sess.user_id), sess.device_id)


@app.post("/auth/link-identity")
def link_identity(body: LinkIdentityIn, user: User = Depends(current_user), s: Session = Depends(db)):
    """Link ANOTHER account (second Google / email) to the signed-in profile."""
    if body.provider == "google":
        claims = verify_google(body.id_token)
        provider, subject, email, pw_hash = "google", claims["sub"], claims.get("email", ""), ""
    elif body.provider == "email" and body.email:
        try:
            validate_password(body.password)
        except ValueError as exc:
            raise HTTPException(422, str(exc))
        provider, subject, email = "email", body.email.lower(), body.email.lower()
        pw_hash = hash_pw(body.password)
    else:
        raise HTTPException(422, "Provide google id_token, or email + strong password (8-128 chars)")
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

# ---------------------------------------------------------------- referrals
_REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
REFERRAL_BADGE_THRESHOLD = 3


def _new_referral_code(s: Session) -> str:
    for _ in range(16):
        code = "PH" + "".join(secrets.choice(_REF_ALPHABET) for _ in range(6))
        if not s.scalar(select(User.id).where(User.referral_code == code)):
            return code
    return "PH" + secrets.token_hex(4).upper()


def _ensure_referral_code(s: Session, user: User) -> str:
    if user.referral_code:
        return user.referral_code
    user.referral_code = _new_referral_code(s)
    s.commit()
    s.refresh(user)
    return user.referral_code


def _referral_count(s: Session, user_id: str) -> int:
    return int(s.scalar(select(func.count(User.id)).where(User.referred_by_user_id == user_id)) or 0)


def _top_referrers(s: Session, limit: int = 20) -> list[dict]:
    rows = s.execute(
        select(User.referred_by_user_id, func.count(User.id).label("cnt"))
        .where(User.referred_by_user_id.is_not(None))
        .group_by(User.referred_by_user_id)
        .order_by(func.count(User.id).desc())
        .limit(limit)
    ).all()
    if not rows:
        return []
    ids = [r[0] for r in rows if r[0]]
    users_by_id = {u.id: u for u in s.scalars(select(User).where(User.id.in_(ids))).all()}
    out = []
    for uid_, cnt in rows:
        u = users_by_id.get(uid_)
        if not u:
            continue
        c = int(cnt or 0)
        out.append({
            "user_id": u.id,
            "shop_name": u.shop_name or u.display_name or "Shop",
            "display_name": u.display_name or "",
            "referral_code": u.referral_code or "",
            "referral_count": c,
            "founding_partner": c >= REFERRAL_BADGE_THRESHOLD,
        })
    return out


class ReferralClaimIn(BaseModel):
    code: str = Field(min_length=3, max_length=32)


def _apply_referral_code(s: Session, user: User, raw_code: str, *, strict: bool) -> bool:
    code = raw_code.strip().upper()
    if not code:
        return False
    if user.referred_by_user_id:
        if strict:
            raise HTTPException(409, "Referral code already recorded for this shop")
        return False
    referrer = s.scalar(select(User).where(User.referral_code == code))
    if not referrer:
        if strict:
            raise HTTPException(404, "Referral code not found")
        return False
    if referrer.id == user.id:
        if strict:
            raise HTTPException(400, "You cannot use your own referral code")
        return False
    user.referred_by_user_id = referrer.id
    return True


@app.get("/me/referral")
def get_my_referral(user: User = Depends(current_user), s: Session = Depends(db)):
    code = _ensure_referral_code(s, user)
    cnt = _referral_count(s, user.id)
    ref_by_code = None
    if user.referred_by_user_id:
        ref_user = s.get(User, user.referred_by_user_id)
        if ref_user:
            ref_by_code = ref_user.referral_code
    return {
        "referral_code": code,
        "referral_count": cnt,
        "founding_partner": cnt >= REFERRAL_BADGE_THRESHOLD,
        "badge_threshold": REFERRAL_BADGE_THRESHOLD,
        "referred_by_code": ref_by_code,
    }


@app.post("/me/referral/claim")
def claim_referral(body: ReferralClaimIn, user: User = Depends(current_user), s: Session = Depends(db)):
    _apply_referral_code(s, user, body.code, strict=True)
    s.commit()
    s.refresh(user)
    return {"ok": True, "referred_by_code": body.code.strip().upper()}


# ---------------------------------------------------------------- public shop page (opt-in)
PUBLIC_SHOP_RESERVED = RESERVED_SLUGS | {
    "download", "features", "how-it-works", "help", "whats-new", "contact",
    "privacy", "terms", "login", "register", "templates", "shop", "shops", "s",
}


class PublicShopServiceIn(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=120)
    price: float = Field(ge=0, le=100000)
    unit: str = Field(default="page", max_length=40)


class PublicShopProfileIn(BaseModel):
    enabled: bool = False
    slug: str = Field(default="", max_length=64)
    display_name: str = Field(default="", max_length=200)
    address: str = Field(default="", max_length=400)
    timings: str = Field(default="", max_length=200)
    phone: str = Field(default="", max_length=40)
    whatsapp: str = Field(default="", max_length=40)
    maps_url: str = Field(default="", max_length=500)
    services: list[PublicShopServiceIn] = Field(default_factory=list, max_length=50)
    noindex: bool = False


def _slugify_shop(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", (name or "").strip().lower()).strip("-")
    base = re.sub(r"-{2,}", "-", base)[:48].strip("-")
    if len(base) < 3 or base in PUBLIC_SHOP_RESERVED:
        base = f"shop-{secrets.token_hex(3)}"
    return base


def _validate_public_slug(raw: str) -> str:
    slug = raw.strip().lower()
    if not SHOP_SLUG_RE.fullmatch(slug) or slug in PUBLIC_SHOP_RESERVED:
        raise HTTPException(422, "Slug must be 3-64 lowercase letters, numbers, or hyphens and not reserved.")
    return slug


def _sanitize_maps_url(raw: str) -> str:
    u = raw.strip()
    if not u:
        return ""
    if not (u.startswith("https://") or u.startswith("http://")):
        raise HTTPException(422, "Google Maps link must start with https:// or http://")
    return u


def _public_shop_dict(prof: PublicShopProfile, bridge_slug: str | None) -> dict:
    try:
        services = json.loads(prof.services_json or "[]")
        if not isinstance(services, list):
            services = []
    except Exception:
        services = []
    clean_services = []
    for item in services:
        if isinstance(item, dict) and item.get("name"):
            clean_services.append({
                "id": str(item.get("id") or ""),
                "name": str(item.get("name") or "")[:120],
                "price": float(item.get("price") or 0),
                "unit": str(item.get("unit") or "page")[:40],
            })
    return {
        "slug": prof.slug,
        "display_name": prof.display_name,
        "address": prof.address,
        "timings": prof.timings,
        "phone": prof.phone,
        "whatsapp": prof.whatsapp,
        "maps_url": prof.maps_url,
        "services": clean_services,
        "bridge_slug": bridge_slug or "",
        "noindex": bool(prof.noindex),
    }


@app.get("/me/public-shop")
def get_my_public_shop(user: User = Depends(current_user), s: Session = Depends(db)):
    prof = s.scalar(select(PublicShopProfile).where(PublicShopProfile.user_id == user.id))
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == user.id))
    bridge_slug = ch.slug if ch else ""
    if not prof:
        return {
            "enabled": False,
            "slug": _slugify_shop(user.shop_name or user.display_name or "my-shop"),
            "display_name": user.shop_name or "",
            "address": "",
            "timings": "",
            "phone": user.phone or "",
            "whatsapp": user.phone or "",
            "maps_url": "",
            "services": [],
            "bridge_slug": bridge_slug,
            "noindex": False,
        }
    out = _public_shop_dict(prof, bridge_slug)
    out["enabled"] = bool(prof.enabled)
    return out


@app.put("/me/public-shop")
def put_my_public_shop(body: PublicShopProfileIn, user: User = Depends(current_user), s: Session = Depends(db)):
    prof = s.scalar(select(PublicShopProfile).where(PublicShopProfile.user_id == user.id))
    slug = _validate_public_slug(body.slug or (prof.slug if prof else _slugify_shop(body.display_name or user.shop_name or "shop")))
    conflict = s.scalar(select(PublicShopProfile).where(PublicShopProfile.slug == slug, PublicShopProfile.user_id != user.id))
    if conflict:
        raise HTTPException(409, "That shop page address is already taken. Try adding your area or city.")
    maps_url = _sanitize_maps_url(body.maps_url)
    services_json = json.dumps([sv.model_dump() for sv in body.services], separators=(",", ":"))
    if not prof:
        prof = PublicShopProfile(user_id=user.id, slug=slug)
        s.add(prof)
    prof.enabled = bool(body.enabled)
    prof.slug = slug
    prof.display_name = body.display_name.strip()
    prof.address = body.address.strip()
    prof.timings = body.timings.strip()
    prof.phone = body.phone.strip()
    prof.whatsapp = body.whatsapp.strip()
    prof.maps_url = maps_url
    prof.services_json = services_json
    prof.noindex = bool(body.noindex)
    prof.updated_at = now()
    s.commit()
    s.refresh(prof)
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == user.id))
    out = _public_shop_dict(prof, ch.slug if ch else "")
    out["enabled"] = bool(prof.enabled)
    return out


@app.get("/public/shops/{slug}")
def get_public_shop(slug: str, request: Request, s: Session = Depends(db)):
    clean = slug.strip().lower()
    if not SHOP_SLUG_RE.fullmatch(clean):
        raise HTTPException(404, "Shop page not found")
    prof = s.scalar(select(PublicShopProfile).where(PublicShopProfile.slug == clean))
    if not prof or not prof.enabled:
        raise HTTPException(404, "Shop page not found")
    owner = s.get(User, prof.user_id)
    if owner is not None and (owner.account_status or "active") == "suspended":
        raise HTTPException(404, "Shop page not found")
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == prof.user_id))
    payload = _public_shop_dict(prof, ch.slug if ch else "")
    body = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    etag = '"' + hashlib.sha256(body.encode("utf-8")).hexdigest()[:32] + '"'
    headers = {"Cache-Control": "public, max-age=3600", "ETag": etag}
    inm = request.headers.get("if-none-match", "")
    if inm and etag in [t.strip() for t in inm.split(",")]:
        return Response(status_code=304, headers=headers)
    return Response(content=body, media_type="application/json", headers=headers)



# ---------------------------------------------------------------- private feedback / contact
@app.post("/feedback", status_code=201)
def submit_feedback(
    body: FeedbackIn,
    request: Request,
    user: User | None = Depends(optional_user),
    s: Session = Depends(db),
):
    ip = client_ip(request)
    enforce_rate_limit(f"feedback:{ip}", limit=10, window_seconds=300)
    row = FeedbackSubmission(
        kind=body.kind,
        topic=body.topic,
        name=body.name,
        email=body.email,
        shop_name=body.shop_name,
        message=body.message,
        user_id=user.id if user else None,
    )
    s.add(row)
    s.commit()
    s.refresh(row)
    return {
        "ok": True,
        "id": row.id,
        "message": "Thank you — your message was received privately.",
    }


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
    s.flush()
    apply_shop_fields(dev, body, s)
    s.commit(); s.refresh(dev)
    return device_out(dev)


@app.get("/devices")
def list_devices(user: User = Depends(current_user), s: Session = Depends(db)):
    devs = s.scalars(select(Device).where(
        Device.user_id == user.id, Device.revoked == False)).all()  # noqa: E712
    return {"devices": [device_out(d) for d in devs], "active_hub": active_hub_for(list(devs))}


PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O/1/I


def normalize_pairing_code(raw: str) -> str:
    cleaned = "".join(ch for ch in raw.strip().upper() if ch.isalnum())
    if len(cleaned) == 6:
        return f"{cleaned[:3]}-{cleaned[3:]}"
    return raw.strip()


@app.post("/devices/pairing-code")
def pairing_code(user: User = Depends(current_user), s: Session = Depends(db)):
    """Authenticated computer creates a short-lived, human-friendly 6-char code (XXX-XXX).
    QR payload for the new computer: printhub://pair?code=<code>"""
    raw = "".join(secrets.choice(PAIRING_ALPHABET) for _ in range(6))
    code = f"{raw[:3]}-{raw[3:]}"
    s.add(PairingCode(user_id=user.id, code_hash=sha256_hex(code),
                      expires_at=now() + timedelta(minutes=PAIRING_MINUTES)))
    s.commit()
    return {"code": code, "qr_payload": f"printhub://pair?code={code}",
            "expires_in_minutes": PAIRING_MINUTES}


@app.post("/devices/pair", status_code=201)
def pair_device(body: PairIn, request: Request, s: Session = Depends(db)):
    """New computer redeems a pairing code — no password needed on it."""
    ip = client_ip(request)
    enforce_rate_limit(f"pair:{ip}", limit=10, window_seconds=300)
    norm_code = normalize_pairing_code(body.code)
    pc = s.scalar(select(PairingCode).where(PairingCode.code_hash == sha256_hex(norm_code)))
    exp = pc.expires_at.replace(tzinfo=pc.expires_at.tzinfo or timezone.utc) if pc else None
    if not pc or pc.used_at or exp is None or exp < now():
        raise HTTPException(401, "Pairing code invalid, used, or expired")
    # Atomic single-use: only one concurrent redeemer can flip used_at from NULL.
    claimed = s.execute(
        update(PairingCode)
        .where(PairingCode.id == pc.id, PairingCode.used_at.is_(None))
        .values(used_at=now())
    )
    if claimed.rowcount != 1:
        s.rollback()
        raise HTTPException(401, "Pairing code invalid, used, or expired")
    dev = s.scalar(select(Device).where(Device.device_public_id == body.device_public_id))
    if dev and dev.user_id != pc.user_id:
        raise HTTPException(409, "Device already linked to another account")
    if not dev:
        dev = Device(user_id=pc.user_id, device_public_id=body.device_public_id)
        s.add(dev)
    dev.name, dev.platform, dev.printers = body.name, body.platform, body.printers
    dev.revoked, dev.last_seen_at = False, now()
    s.flush()
    # New computers paired to a shop automatically connect to its Main PC (or become it if none).
    if not (dev.shop_role or ""):
        apply_shop_fields(dev, DeviceIn(device_public_id=body.device_public_id), s)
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
    apply_shop_fields(dev, body, s)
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


# ---------------------------------------------------------------- Cloud Bridge
BRIDGE_TICKET_SECONDS = int(os.environ.get("PRINTHUB_BRIDGE_TICKET_SECONDS", "60"))
BRIDGE_PING_SECONDS = float(os.environ.get("PRINTHUB_BRIDGE_PING_SECONDS", "25"))
BRIDGE_UPLOAD_TIMEOUT_SECONDS = float(os.environ.get("PRINTHUB_BRIDGE_UPLOAD_TIMEOUT_SECONDS", "60"))
BRIDGE_CHUNK_BYTES = 64 * 1024
BRIDGE_DEFAULT_MAX_UPLOAD = 100 * 1024 * 1024


def _make_permanent_slug(shop_name: str) -> str:
    prefix = re.sub(r"[^a-z0-9]+", "-", (shop_name or "shop").lower()).strip("-")[:18].strip("-")
    if not prefix:
        prefix = "shop"
    return f"{prefix}-{secrets.token_hex(4)}"


class BridgeSession:
    def __init__(self, slug: str, user_id: str, websocket: WebSocket, loop: asyncio.AbstractEventLoop) -> None:
        self.slug = slug
        self.user_id = user_id
        self.websocket = websocket
        self.loop = loop
        self.ecdh_public_jwk: dict | None = None
        self.connected_at = time.monotonic()
        self.last_seen = time.monotonic()
        self.send_lock = asyncio.Lock()
        self.pending: dict[str, asyncio.Future] = {}
        self.job_statuses: dict[str, dict] = {}


class BridgeHub:
    """In-memory registry for single-use WS tickets and live shop bridge sockets."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._tickets: dict[str, tuple[str, str, float]] = {}  # hash -> (user_id, slug, expires_mono)
        self._sessions: dict[str, BridgeSession] = {}

    def issue_ticket(self, user_id: str, slug: str, ttl_seconds: int = BRIDGE_TICKET_SECONDS) -> str:
        raw = secrets.token_urlsafe(32)
        h = sha256_hex(raw)
        exp = time.monotonic() + ttl_seconds
        with self._lock:
            now_m = time.monotonic()
            expired = [k for k, (_, _, e) in self._tickets.items() if e <= now_m]
            for k in expired:
                self._tickets.pop(k, None)
            self._tickets[h] = (user_id, slug, exp)
        return raw

    def consume_ticket(self, raw_ticket: str) -> tuple[str, str] | None:
        if not raw_ticket:
            return None
        h = sha256_hex(raw_ticket)
        with self._lock:
            entry = self._tickets.pop(h, None)
        if not entry:
            return None
        user_id, slug, exp = entry
        if time.monotonic() > exp:
            return None
        return (user_id, slug)

    def register_session(self, session: BridgeSession) -> BridgeSession | None:
        with self._lock:
            old = self._sessions.get(session.slug)
            self._sessions[session.slug] = session
            return old

    def unregister_session(self, slug: str, session: BridgeSession) -> None:
        with self._lock:
            if self._sessions.get(slug) is session:
                self._sessions.pop(slug, None)
        for fut in list(session.pending.values()):
            if not fut.done():
                fut.set_result({"ok": False, "error": "Shop computer disconnected during upload"})
        session.pending.clear()

    def get_session(self, slug: str) -> BridgeSession | None:
        with self._lock:
            return self._sessions.get(slug)

    def is_online(self, slug: str) -> bool:
        with self._lock:
            sess = self._sessions.get(slug)
            return sess is not None and sess.ecdh_public_jwk is not None


bridge_hub = BridgeHub()


class BridgeChannelIn(BaseModel):
    shop_name: str = Field(min_length=1, max_length=200)
    max_upload_bytes: int = Field(default=BRIDGE_DEFAULT_MAX_UPLOAD, ge=1_048_576, le=500 * 1024 * 1024)
    branding: dict = Field(default_factory=dict)
    rotate_secret: bool = False


@app.post("/bridge/channel")
def upsert_bridge_channel(
    body: BridgeChannelIn,
    user: User = Depends(current_user),
    s: Session = Depends(db),
):
    """Create or update a shop's permanent Cloud Bridge channel.
    The public slug/QR URL stays permanent across restarts and secret rotations."""
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == user.id))
    shop_name = body.shop_name.strip()
    if not ch:
        slug = _make_permanent_slug(shop_name)
        while s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug)):
            slug = _make_permanent_slug(shop_name)
        ch = BridgeChannel(
            user_id=user.id,
            slug=slug,
            secret_hash=sha256_hex(secrets.token_urlsafe(32)),
            shop_name=shop_name,
            max_upload_bytes=body.max_upload_bytes,
            branding=body.branding or {},
        )
        s.add(ch)
    else:
        ch.shop_name = shop_name
        ch.max_upload_bytes = body.max_upload_bytes
        ch.branding = body.branding or {}
        if body.rotate_secret or not ch.secret_hash:
            ch.secret_hash = sha256_hex(secrets.token_urlsafe(32))
        ch.updated_at = now()
    s.commit()
    s.refresh(ch)
    return {
        "slug": ch.slug,
        "receive_url": f"/b/{ch.slug}",
        "max_upload_bytes": ch.max_upload_bytes,
        "shop_name": ch.shop_name,
        "online": bridge_hub.is_online(ch.slug),
    }


@app.post("/bridge/ws-ticket")
def create_bridge_ws_ticket(
    user: User = Depends(current_user),
    s: Session = Depends(db),
):
    """Issue a short-lived single-use WebSocket ticket for the authenticated shop."""
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.user_id == user.id))
    if not ch:
        raise HTTPException(404, "Bridge channel not registered yet")
    ticket = bridge_hub.issue_ticket(user.id, ch.slug)
    return {"ticket": ticket, "expires_in": BRIDGE_TICKET_SECONDS}


@app.websocket("/bridge/ws")
async def bridge_ws(websocket: WebSocket):
    """Persistent WebSocket relay for a shop desktop app (ciphertext only)."""
    await websocket.accept()
    try:
        raw_auth = await asyncio.wait_for(websocket.receive_text(), timeout=10.0)
        auth_msg = json.loads(raw_auth)
    except Exception:
        try:
            await websocket.send_json({"type": "error", "error": "Authentication message required"})
            await websocket.close(code=4401)
        except Exception:
            pass
        return

    if auth_msg.get("type") != "auth":
        await websocket.send_json({"type": "error", "error": "Expected auth message"})
        await websocket.close(code=4401)
        return

    consumed = bridge_hub.consume_ticket(str(auth_msg.get("ticket") or ""))
    if not consumed:
        await websocket.send_json({"type": "error", "error": "Invalid or expired bridge ticket"})
        await websocket.close(code=4401)
        return

    user_id, slug = consumed
    loop = asyncio.get_running_loop()
    session = BridgeSession(slug=slug, user_id=user_id, websocket=websocket, loop=loop)
    old_session = bridge_hub.register_session(session)
    if old_session is not None and old_session is not session:
        try:
            await old_session.websocket.close(code=1000, reason="Replaced by newer connection")
        except Exception:
            pass

    async def ping_loop():
        while True:
            await asyncio.sleep(BRIDGE_PING_SECONDS)
            try:
                async with session.send_lock:
                    await websocket.send_json({"type": "ping"})
            except Exception:
                break

    ping_task = asyncio.create_task(ping_loop())
    try:
        async with session.send_lock:
            await websocket.send_json({"type": "hello", "slug": slug})

        while True:
            raw = await websocket.receive_text()
            session.last_seen = time.monotonic()
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            ty = msg.get("type")
            if ty == "crypto":
                jwk = msg.get("ecdhPublicJwk")
                if isinstance(jwk, dict) and jwk.get("kty") == "EC" and jwk.get("x") and jwk.get("y"):
                    session.ecdh_public_jwk = jwk
                    async with session.send_lock:
                        await websocket.send_json({"type": "crypto_ack"})
            elif ty == "ping":
                async with session.send_lock:
                    await websocket.send_json({"type": "pong"})
            elif ty == "pong":
                pass
            elif ty == "upload_ack":
                up_id = str(msg.get("id") or "")
                fut = session.pending.pop(up_id, None)
                if fut and not fut.done():
                    fut.set_result({"ok": True, "token": str(msg.get("token") or "")})
            elif ty == "upload_err":
                up_id = str(msg.get("id") or "")
                fut = session.pending.pop(up_id, None)
                if fut and not fut.done():
                    fut.set_result({"ok": False, "error": str(msg.get("error") or "Upload rejected by shop")})
            elif ty == "job_statuses":
                raw_jobs = msg.get("jobs")
                if isinstance(raw_jobs, dict):
                    cleaned: dict[str, dict] = {}
                    for k, v in list(raw_jobs.items())[:120]:
                        if isinstance(k, str) and isinstance(v, dict):
                            cleaned[k[:32]] = {
                                "status": str(v.get("status") or "")[:24],
                                "tokenNumber": v.get("tokenNumber"),
                            }
                    session.job_statuses = cleaned
            elif ty == "reprint_ack":
                req_id = str(msg.get("id") or "")
                fut = session.pending.pop(req_id, None)
                if fut and not fut.done():
                    fut.set_result({"ok": True, "token": str(msg.get("token") or ""), "reprinted": True})
            elif ty == "reprint_err":
                req_id = str(msg.get("id") or "")
                fut = session.pending.pop(req_id, None)
                if fut and not fut.done():
                    fut.set_result({
                        "ok": False,
                        "expired": bool(msg.get("expired")),
                        "error": str(msg.get("error") or "Could not reprint"),
                    })
    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.debug("Bridge WS closed for %s: %s", slug, exc)
    finally:
        ping_task.cancel()
        bridge_hub.unregister_session(slug, session)


def _initial_of(name: str) -> str:
    for ch in (name or "").strip():
        if ch.isalnum():
            return ch.upper()
    return "P"


_BRIDGE_PAGE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge_customer.html")
_SAMPLE_AD_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample_ad.mp4")


_text_cache_lock = threading.Lock()
_text_cache: dict[str, tuple[tuple[int, int], str]] = {}


def _read_cached_text(path: str) -> str:
    """Read a text file through an mtime/size-keyed in-memory cache: edits on disk are picked up
    automatically (stat per call), while unchanged files are never re-read or re-decoded."""
    st = os.stat(path)
    key = (st.st_mtime_ns, st.st_size)
    with _text_cache_lock:
        hit = _text_cache.get(path)
        if hit is not None and hit[0] == key:
            return hit[1]
    with open(path, encoding="utf-8") as f:
        text = f.read()
    with _text_cache_lock:
        _text_cache[path] = (key, text)
    return text


def _bridge_page_template() -> str:
    """Latest customer page (same UI as the desktop customer_upload.html), served by the VPS."""
    return _read_cached_text(_BRIDGE_PAGE_PATH)


def _num(v, default: float = 0.0) -> float:
    try:
        n = float(v)
        return n if n == n and n >= 0 else default
    except (TypeError, ValueError):
        return default


def _bridge_customer_config(s: Session, ch: BridgeChannel) -> dict:
    """Public customer-page config from the shop's Cloud Bridge branding (never includes files)."""
    b = ch.branding if isinstance(ch.branding, dict) else {}
    pricing = b.get("pricing") if isinstance(b.get("pricing"), dict) else {}
    shop_mode = b.get("shopMode") is not False
    services = b.get("services") if isinstance(b.get("services"), list) else []
    upi_id = str(b.get("upiId") or "").strip()[:120]
    merchant_qr = str(b.get("merchantQrDataUrl") or "")
    if not merchant_qr.startswith("data:image/") or len(merchant_qr) > 2_000_000:
        merchant_qr = ""
    upi_enabled = bool(b.get("upiPayEnabled")) and bool(upi_id or merchant_qr)
    logo = str(b.get("shopLogoDataUrl") or "")
    if not logo.startswith("data:image/") or len(logo) > 2_000_000:
        logo = ""
    app_cfg = build_app_config(s)
    owner = s.get(User, ch.user_id)
    shop_ads = shop_features_effective(owner)["ads_enabled"] if owner is not None else True
    ads_enabled = bool(app_cfg.get("ads_enabled")) and bool(shop_ads)
    # Admin-only global switch (Admin Panel -> Feature Controls). Shop branding can't override it.
    sample = bool(platform_config(s).get("sample_ads_preview", False))
    raw_adp = str(b.get("autoDeletePolicy") or "off").strip().lower()
    auto_delete_policy = raw_adp if raw_adp in ("off", "1h", "6h", "eod") else "off"
    raw_lang = str(b.get("shopLanguage") or "en").strip().lower().split("-")[0]
    shop_language = raw_lang if raw_lang in ("en", "hi", "te", "ta", "kn", "ml", "mr", "bn") else "en"
    return {
        "shopName": ch.shop_name or "Print Shop",
        "qrTagline": str(b.get("qrTagline") or "")[:200],
        "shopLogoDataUrl": logo,
        "shopMode": shop_mode,
        "pricingEnabled": bool(b.get("pricingEnabled")),
        "bwRate": _num(pricing.get("bwRate", b.get("bwRate"))),
        "colourRate": _num(pricing.get("colourRate", b.get("colourRate"))),
        "minimumOrder": _num(pricing.get("minimumOrder", b.get("minimumOrder"))),
        "bwDuplexRate": _num(pricing.get("bwDuplexRate", b.get("bwDuplexRate"))),
        "colourDuplexRate": _num(pricing.get("colourDuplexRate", b.get("colourDuplexRate"))),
        "featuredServiceCount": 4 if b.get("featuredServiceCount") == 4 else 2,
        "services": services if shop_mode else [],
        "upiPayEnabled": upi_enabled,
        "upiId": upi_id if upi_enabled else "",
        "merchantQrDataUrl": merchant_qr if upi_enabled else "",
        "sampleAdsEnabled": bool(sample),
        "autoDeletePolicy": auto_delete_policy,
        "shopLanguage": shop_language,
        "adsEnabled": ads_enabled,
        "ads": {
            "adsEnabled": ads_enabled,
            "shopAdsEnabled": bool(shop_ads),
            "interstitialEnabled": bool(
                app_cfg.get("ads_enabled") and shop_ads
                and ((app_cfg.get("slots") or {}).get("customer_waiting_video") or {}).get("enabled")
            ),
            "transparencyNote": str(app_cfg.get("transparency_note") or ""),
            "slots": app_cfg.get("slots") or {},
            "websiteUrl": _customer_website_url(),
        },
    }


def _customer_website_url() -> str:
    raw = (os.environ.get("PRINTHUB_WEBSITE_URL", "").strip()
           or os.environ.get("VITE_WEBSITE_URL", "").strip()
           or "https://printhub.app").rstrip("/")
    if not (raw.lower().startswith("https://") or raw.lower().startswith("http://")):
        return "https://printhub.app"
    return raw


def _js(v) -> str:
    return json.dumps(v, ensure_ascii=False).replace("</", "<\\/")


def _render_bridge_customer_html(s: Session, ch: BridgeChannel, sess, online: bool) -> str:
    cfg = _bridge_customer_config(s, ch)
    name = cfg["shopName"]
    if cfg["shopLogoDataUrl"]:
        logo_small = f'<img class="logo-sm" src="{html_lib.escape(cfg["shopLogoDataUrl"], quote=True)}" alt="">'
    else:
        logo_small = f'<span class="logo-sm">{html_lib.escape(_initial_of(name))}</span>'
    if cfg["shopMode"] and cfg["pricingEnabled"]:
        pricing_js = "let RATES=" + _js({
            "bw": cfg["bwRate"], "colour": cfg["colourRate"], "min": cfg["minimumOrder"],
            "bwD": cfg["bwDuplexRate"], "colourD": cfg["colourDuplexRate"],
        }) + ";"
    else:
        pricing_js = "let RATES=null;"
    services_js = (
        "let SHOP_SERVICES=" + _js(cfg["services"])
        + f";let SHOP_FEATURED_COUNT={cfg['featuredServiceCount']};let SHOP_MODE="
        + ("true" if cfg["shopMode"] else "false")
        + ";let AUTO_DELETE_POLICY=" + _js(cfg["autoDeletePolicy"]) + ";let SHOP_LANG=" + _js(cfg["shopLanguage"]) + ";"
    )
    ads_js = (
        "const ADS_CFG=" + _js(cfg["ads"]) + ";let SAMPLE_ADS="
        + ("true" if cfg["sampleAdsEnabled"] else "false") + ";"
    )
    bridge = {
        "slug": ch.slug,
        "shopName": name,
        "maxUploadBytes": ch.max_upload_bytes,
        "ecdhPublicJwk": sess.ecdh_public_jwk if (online and sess) else None,
        "online": bool(online),
        "upiPayEnabled": cfg["upiPayEnabled"],
        "upiId": cfg["upiId"],
        "merchantQrDataUrl": cfg["merchantQrDataUrl"],
        "shopLanguage": cfg["shopLanguage"],
    }
    page = (
        _bridge_page_template()
        .replace("{{SHOP}}", html_lib.escape(name))
        .replace("{{LOGO_SMALL}}", logo_small)
        .replace("{{PRICING_JS}}", pricing_js)
        .replace("{{SERVICES_JS}}", services_js)
        .replace("{{ADS_JS}}", ads_js)
        .replace("{{BRIDGE_JSON}}", _js(bridge))
    )
    if cfg["qrTagline"]:
        page = page.replace('id="payTag">Pay at the counter<', 'id="payTag">' + html_lib.escape(cfg["qrTagline"]) + "<")
    if cfg["upiPayEnabled"]:
        page = page.replace('id="payTag">Pay at the counter<', 'id="payTag">Pay by UPI or at the counter<')
    if not online:
        page = page.replace('<span id="connDotText">Connected to shop</span>', '<span id="connDotText">Shop offline</span>')
        page = page.replace('id="offlineNote" role="status">', 'id="offlineNote" role="status">Shop is currently offline. ')
        page = page.replace('class="offline-note hidden" id="offlineNote"', 'class="offline-note" id="offlineNote"')
    return page


_bytes_cache: dict[str, tuple[tuple[int, int], bytes]] = {}


def _read_cached_bytes(path: str) -> bytes:
    st = os.stat(path)
    key = (st.st_mtime_ns, st.st_size)
    with _text_cache_lock:
        hit = _bytes_cache.get(path)
        if hit is not None and hit[0] == key:
            return hit[1]
    with open(path, "rb") as f:
        data = f.read()
    with _text_cache_lock:
        _bytes_cache[path] = (key, data)
    return data


def _sample_ad_response(range_header: str | None) -> Response:
    try:
        data = _read_cached_bytes(_SAMPLE_AD_PATH)
    except OSError:
        raise HTTPException(404, "Sample ad not found")
    size = len(data)
    headers = {"Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400"}
    if range_header and range_header.strip().lower().startswith("bytes="):
        spec = range_header.strip()[6:].split(",")[0].strip()
        start_s, _, end_s = spec.partition("-")
        try:
            if start_s == "":
                length = int(end_s)
                start = max(0, size - length)
                end = size - 1
            else:
                start = int(start_s)
                end = int(end_s) if end_s else size - 1
        except ValueError:
            start, end = 0, size - 1
        end = min(end, size - 1)
        if start > end or start >= size:
            return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{size}"})
        chunk = data[start:end + 1]
        return Response(chunk, status_code=206, media_type="video/mp4",
                        headers={**headers, "Content-Range": f"bytes {start}-{end}/{size}"})
    return Response(data, media_type="video/mp4", headers=headers)


@app.get("/b/{slug}/status")
def bridge_shop_status(slug: str, ref: str = "", s: Session = Depends(db)):
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug))
    if not ch:
        raise HTTPException(404, "Print shop not found")
    sess = bridge_hub.get_session(slug)
    online = sess is not None and sess.ecdh_public_jwk is not None and not _bridge_blocked(s, ch)
    cfg = _bridge_customer_config(s, ch)
    ads = cfg.pop("ads", None)
    job_info = None
    if online and sess and ref.strip():
        job_info = sess.job_statuses.get(ref.strip()[:32])
    return {
        "ads": ads,
        "slug": ch.slug,
        "shop_name": ch.shop_name,
        "online": online,
        "max_upload_bytes": ch.max_upload_bytes,
        "ecdhPublicJwk": sess.ecdh_public_jwk if online and sess else None,
        "config": cfg,
        "job": job_info,
    }


class BridgeReprintIn(BaseModel):
    originalToken: str = Field(min_length=2, max_length=40)
    customerName: str = Field(default="", max_length=120)
    options: dict = Field(default_factory=dict)
    addons: list = Field(default_factory=list, max_length=30)


@app.post("/b/{slug}/reprint")
async def bridge_reprint(slug: str, body: BridgeReprintIn, request: Request, s: Session = Depends(db)):
    ip = client_ip(request)
    enforce_rate_limit(f"reprint:{ip}", limit=20, window_seconds=300)
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug))
    if not ch:
        raise HTTPException(404, "Print shop not found")
    sess = bridge_hub.get_session(slug)
    if not sess or not sess.ecdh_public_jwk or _bridge_blocked(s, ch):
        raise HTTPException(503, "Shop computer is offline")
    req_id = uid()
    fut = sess.loop.create_future()
    sess.pending[req_id] = fut
    try:
        async with sess.send_lock:
            await sess.websocket.send_json({
                "type": "reprint",
                "id": req_id,
                "originalToken": body.originalToken.strip()[:32],
                "customerName": body.customerName.strip()[:120],
                "options": body.options,
                "addons": body.addons,
            })
        res = await asyncio.wait_for(fut, timeout=12.0)
    except asyncio.TimeoutError:
        sess.pending.pop(req_id, None)
        raise HTTPException(504, "Shop computer did not respond in time")
    except Exception:
        sess.pending.pop(req_id, None)
        raise HTTPException(502, "Could not reach shop computer")
    if res.get("ok"):
        return {"ok": True, "token": res.get("token", ""), "reprinted": True}
    if res.get("expired"):
        return JSONResponse({"ok": False, "expired": True, "error": res.get("error", "File auto-deleted")}, status_code=410)
    raise HTTPException(400, res.get("error", "Reprint failed"))


def _bridge_blocked(s: Session, ch: BridgeChannel) -> bool:
    """True when the admin has switched this shop's Cloud Bridge off (globally, per shop,
    suspended shop, or maintenance mode)."""
    cfg = platform_config(s)
    if cfg["maintenance_mode"] or not cfg["cloud_bridge_enabled"]:
        return True
    owner = s.get(User, ch.user_id)
    if owner is None:
        return False
    if (owner.account_status or "active") == "suspended":
        return True
    return not shop_features_effective(owner)["cloud_bridge"]


_FAVICON_SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="14" fill="#006FE6"/><g transform="translate(8 8) scale(.75)" fill="#ffffff"><path d="M14 16v-5a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v5Z"/><rect x="2" y="18" width="60" height="30" rx="10"/><g fill="#006FE6"><circle cx="44" cy="25" r="2.5" fill="#ffffff"/><circle cx="52" cy="25" r="2.5" fill="#ffffff"/><path fill="#ffffff" stroke="#006FE6" stroke-width="3" d="M19 32h26q4 0 4.5 4l2.5 17q.5 5-4.5 5h-31q-5 0-4.5-5l2.5-17q.5-4 4.5-4Z"/><path stroke="#006FE6" stroke-width="2.5" stroke-linecap="round" d="M21 39h22M20 45h24M19 51h26"/></g></g></svg>"""


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    """PrintHub blue printer icon (SVG served for /favicon.ico so browsers stop logging a 404)."""
    return Response(
        _FAVICON_SVG,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@app.get("/b/sample-ad.mp4")
def bridge_sample_ad(request: Request):
    """Tiny (~58 KB) muted 6s sample video ad for the customer receipt's 'While you wait' card."""
    return _sample_ad_response(request.headers.get("range"))


@app.get("/b/{slug}", response_class=HTMLResponse)
def bridge_customer_page(slug: str, s: Session = Depends(db)):
    ch = s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug))
    if not ch:
        return HTMLResponse(
            "<!doctype html><html><body style='font-family:sans-serif;text-align:center;padding:48px'><h2>Print shop link not found</h2></body></html>",
            status_code=404,
        )
    sess = bridge_hub.get_session(slug)
    # Same polished customer UI online or offline; offline shows a clean "Shop offline" state and
    # the page polls /b/{slug}/status until the shop computer reconnects.
    online = bool(sess and sess.ecdh_public_jwk) and not _bridge_blocked(s, ch)
    return HTMLResponse(
        _render_bridge_customer_html(s, ch, sess, online),
        status_code=200 if online else 503,
        headers={"Cache-Control": "no-store"},
    )


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _bridge_encrypt_for_shop(plain: bytes, shop_public_jwk: dict) -> tuple[bytes, dict]:
    """ECDH P-256 + HKDF-SHA256 (salt=b"", info=b"printhub-bridge-v1", 32 bytes) + AES-256-GCM,
    identical to the customer page's Web Crypto path and bridge_crypto.rs on the desktop."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF

    def dec(v: str) -> bytes:
        return base64.urlsafe_b64decode(v + "=" * (-len(v) % 4))

    if not isinstance(shop_public_jwk, dict):
        raise ValueError("missing shop key")
    x = int.from_bytes(dec(str(shop_public_jwk["x"])), "big")
    y = int.from_bytes(dec(str(shop_public_jwk["y"])), "big")
    shop_pub = ec.EllipticCurvePublicNumbers(x, y, ec.SECP256R1()).public_key()
    eph = ec.generate_private_key(ec.SECP256R1())
    shared = eph.exchange(ec.ECDH(), shop_pub)
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=b"", info=b"printhub-bridge-v1").derive(shared)
    iv = secrets.token_bytes(12)
    ciphertext = AESGCM(key).encrypt(iv, plain, None)
    nums = eph.public_key().public_numbers()
    return ciphertext, {
        "alg": "ECDH-ES+A256GCM",
        "iv": _b64url(iv),
        "ephemeralPublicJwk": {
            "kty": "EC",
            "crv": "P-256",
            "x": _b64url(nums.x.to_bytes(32, "big")),
            "y": _b64url(nums.y.to_bytes(32, "big")),
        },
    }


@app.post("/b/{slug}/upload")
async def bridge_customer_upload(slug: str, request: Request):
    """Relay a customer's E2E-encrypted upload over the shop's live WebSocket bridge.
    The DB lookup runs in the threadpool and its session is closed BEFORE the (up to 60s) relay,
    so slow uploads never pin a DB connection or block the event loop."""
    def _lookup() -> tuple[int, bool, dict | None]:
        with SessionLocal() as s:
            ch = s.scalar(select(BridgeChannel).where(BridgeChannel.slug == slug))
            if not ch:
                return 0, False, None
            return int(ch.max_upload_bytes or BRIDGE_DEFAULT_MAX_UPLOAD), bool(_bridge_blocked(s, ch)), None

    max_upload_bytes, blocked, _unused = await run_in_threadpool(_lookup)
    if not max_upload_bytes:
        raise HTTPException(404, "Print shop not found")
    sess = bridge_hub.get_session(slug)
    if blocked or not sess or not sess.ecdh_public_jwk:
        raise HTTPException(503, "This print shop is currently offline — please try again in a minute.")

    content_type = (request.headers.get("content-type") or "").lower()
    if "application/json" in content_type:
        body = await request.json()
        meta = body
        b64 = body.get("ciphertextBase64") or ""
        try:
            ciphertext = base64.b64decode(b64)
        except Exception:
            raise HTTPException(400, "Invalid ciphertextBase64")
    else:
        meta_hdr = request.headers.get("x-printhub-meta") or ""
        if not meta_hdr:
            raise HTTPException(400, "Missing X-Printhub-Meta header")
        try:
            meta = json.loads(base64.b64decode(meta_hdr).decode("utf-8"))
        except Exception:
            raise HTTPException(400, "Invalid X-Printhub-Meta header")
        ciphertext = await request.body()

    if not ciphertext:
        raise HTTPException(400, "Empty upload")
    if len(ciphertext) > max_upload_bytes:
        raise HTTPException(413, "File exceeds shop upload limit")
    enc_in = meta.get("enc") if isinstance(meta, dict) else None
    if isinstance(enc_in, str):
        try:
            enc_in = json.loads(enc_in)
        except Exception:
            enc_in = None
    if isinstance(enc_in, dict) and enc_in.get("alg") == "plain-http":
        # Plain-HTTP customer page (no window.crypto.subtle on http://<ip>): the phone sent the raw
        # file, so the VPS wraps it in the same ECDH-ES+A256GCM envelope the desktop expects.
        try:
            # CPU-bound (ECDH + AES-GCM on the whole file): keep it off the event loop.
            ciphertext, enc_out = await run_in_threadpool(
                _bridge_encrypt_for_shop, ciphertext, sess.ecdh_public_jwk)
        except Exception:
            raise HTTPException(500, "Could not secure the upload for this shop")
        meta = {**meta, "enc": enc_out}

    upload_id = secrets.token_hex(8)

    async def _relay_on_session_loop():
        fut = sess.loop.create_future()
        sess.pending[upload_id] = fut
        try:
            async with sess.send_lock:
                await sess.websocket.send_json({
                    "type": "upload_start",
                    "id": upload_id,
                    "filename": str(meta.get("filename") or "document.pdf"),
                    "mime": str(meta.get("mime") or "application/octet-stream"),
                    "customerName": str(meta.get("customerName") or ""),
                    "options": meta.get("options") if isinstance(meta.get("options"), dict) else {},
                    "enc": meta.get("enc") if isinstance(meta.get("enc"), dict) else {},
                    "maxBytes": max_upload_bytes,
                })
                for offset in range(0, len(ciphertext), BRIDGE_CHUNK_BYTES):
                    chunk = ciphertext[offset:offset + BRIDGE_CHUNK_BYTES]
                    await sess.websocket.send_json({"type": "upload_chunk_meta", "id": upload_id})
                    await sess.websocket.send_bytes(chunk)
                await sess.websocket.send_json({"type": "upload_end", "id": upload_id})
            return await asyncio.wait_for(fut, timeout=BRIDGE_UPLOAD_TIMEOUT_SECONDS)
        finally:
            sess.pending.pop(upload_id, None)

    try:
        cur_loop = asyncio.get_running_loop()
        if cur_loop is sess.loop:
            result = await _relay_on_session_loop()
        else:
            cfut = asyncio.run_coroutine_threadsafe(_relay_on_session_loop(), sess.loop)
            result = await asyncio.wrap_future(cfut)
    except asyncio.TimeoutError:
        raise HTTPException(504, "Shop computer did not respond in time")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "Shop computer disconnected during upload")

    if not result.get("ok"):
        raise HTTPException(400, result.get("error") or "Upload rejected by shop")
    return {"ok": True, "token": result.get("token", "")}


# ---------------------------------------------------------------- releases
# Public release manifest for the desktop "Release update" popup and the website
# download page. To publish a release: update apps/api/releases.json and drop the
# new installer into the website's /downloads folder. Override the file location
# with PRINTHUB_RELEASES_FILE.
_RELEASES_DEFAULT_FILE = Path(__file__).resolve().parent.parent / "releases.json"

_FALLBACK_RELEASE: dict = {
    "version": "0.2.0",
    "released_at": "2027-01-02",
    "title": "PrintHub v0.2.0 — Free Templates, Ready to Collect & GST Bills",
    "notes": [
        "52 free document templates, including police complaints, passport annexures, and affidavits.",
        "Ready to collect alerts, GST tax invoices, public shop pages, and owner reports.",
    ],
    "downloads": {
        "macos": {"url": "/downloads/PrintHub-0.2.0-macos.dmg", "filename": "PrintHub-0.2.0-macos.dmg"},
        "windows": None,
    },
    "download_page_url": "/download",
    "mandatory": False,
}


def _clean_download(value):
    if not isinstance(value, dict):
        return None
    url = str(value.get("url") or "").strip()
    if not url:
        return None
    filename = str(value.get("filename") or url.rsplit("/", 1)[-1]).strip()
    return {"url": url, "filename": filename}


def _normalize_release(raw) -> dict | None:
    if not isinstance(raw, dict):
        return None
    # Accept either a single manifest or {"latest": {...}} / {"releases": [...]} (first = latest).
    if "version" not in raw:
        if isinstance(raw.get("latest"), dict):
            raw = raw["latest"]
        elif isinstance(raw.get("releases"), list) and raw["releases"]:
            raw = raw["releases"][0]
    if not isinstance(raw, dict):
        return None
    version = str(raw.get("version") or "").strip().lstrip("vV")
    if not version:
        return None
    notes_raw = raw.get("notes")
    if isinstance(notes_raw, str):
        notes = [line.strip(" -•\t") for line in notes_raw.splitlines() if line.strip(" -•\t")]
    elif isinstance(notes_raw, list):
        notes = [str(n).strip() for n in notes_raw if str(n).strip()]
    else:
        notes = []
    downloads_raw = raw.get("downloads") if isinstance(raw.get("downloads"), dict) else {}
    return {
        "version": version,
        "released_at": str(raw.get("released_at") or "").strip(),
        "title": str(raw.get("title") or f"PrintHub v{version}").strip(),
        "notes": notes,
        "downloads": {
            "macos": _clean_download(downloads_raw.get("macos")),
            "windows": _clean_download(downloads_raw.get("windows")),
        },
        "download_page_url": str(raw.get("download_page_url") or "/download").strip() or "/download",
        "mandatory": bool(raw.get("mandatory", False)),
    }


def load_latest_release() -> dict:
    override = os.environ.get("PRINTHUB_RELEASES_FILE", "").strip()
    candidates = [Path(override)] if override else []
    candidates.append(_RELEASES_DEFAULT_FILE)
    for path in candidates:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        manifest = _normalize_release(data)
        if manifest:
            return manifest
    return json.loads(json.dumps(_FALLBACK_RELEASE))


@app.get("/api/releases/latest")
def latest_release():
    """Latest published PrintHub desktop release (public, no auth)."""
    return load_latest_release()
