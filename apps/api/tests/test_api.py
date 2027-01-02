import json
import os
import tempfile

os.environ["DATABASE_URL"] = "sqlite:///" + tempfile.mktemp(suffix=".db")
os.environ["JWT_SECRET"] = "test-secret-key-at-least-32-bytes-long!"
os.environ["PRINTHUB_DEV_RESET_TOKEN"] = "1"

from fastapi.testclient import TestClient
from app.main import app, rate_limiter

c = TestClient(app)


def auth(t: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {t}"}


def test_register_login_me():
    rate_limiter.clear()
    r = c.post("/auth/register", json={"email": "a@shop.in", "password": "password123", "shop_name": "A Prints"})
    assert r.status_code == 201, r.text
    tok = r.json()["access_token"]
    assert c.get("/me", headers=auth(tok)).json()["shop_name"] == "A Prints"
    assert c.post("/auth/register", json={"email": "a@shop.in", "password": "password123"}).status_code == 409
    r2 = c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"})
    assert r2.status_code == 200
    assert c.post("/auth/login", json={"email": "a@shop.in", "password": "wrong-pass1"}).status_code == 401
    # refresh rotates
    r3 = c.post("/auth/refresh", json={"refresh_token": r2.json()["refresh_token"]})
    assert r3.status_code == 200
    assert c.post("/auth/refresh", json={"refresh_token": r2.json()["refresh_token"]}).status_code == 401


def test_password_strength_and_length_limits():
    rate_limiter.clear()
    # Too weak: repeated chars
    assert c.post("/auth/register", json={"email": "weak1@shop.in", "password": "aaaaaaaa"}).status_code == 422
    # Too weak: letters only
    assert c.post("/auth/register", json={"email": "weak2@shop.in", "password": "abcdefgh"}).status_code == 422
    # Too long: 100k chars rejected cleanly with 422
    assert c.post("/auth/register", json={"email": "long@shop.in", "password": "a1" * 50000}).status_code == 422
    assert c.post("/auth/login", json={"email": "a@shop.in", "password": "a1" * 50000}).status_code == 422


def test_login_rate_limiting():
    rate_limiter.clear()
    for _ in range(5):
        r = c.post("/auth/login", json={"email": "a@shop.in", "password": "wrong-pass1"})
        assert r.status_code == 401
    blocked = c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"})
    assert blocked.status_code == 429
    assert "retry-after" in {k.lower() for k in blocked.headers.keys()}
    rate_limiter.clear()


def test_link_second_account_and_login_with_it():
    rate_limiter.clear()
    tok = c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"}).json()["access_token"]
    # Weak password rejected on link-identity
    weak = c.post("/auth/link-identity", headers=auth(tok),
                  json={"provider": "email", "email": "owner2@gmail.com", "password": "aaaaaaaa"})
    assert weak.status_code == 422
    r = c.post("/auth/link-identity", headers=auth(tok),
               json={"provider": "email", "email": "owner2@gmail.com", "password": "secondpass99"})
    assert r.status_code == 200, r.text
    emails = {i["email"] for i in r.json()["user"]["identities"]}
    assert emails == {"a@shop.in", "owner2@gmail.com"}
    # second account signs into the SAME profile
    r2 = c.post("/auth/login", json={"email": "owner2@gmail.com", "password": "secondpass99"})
    assert r2.status_code == 200
    assert c.get("/me", headers=auth(r2.json()["access_token"])).json()["shop_name"] == "A Prints"


def test_devices_pairing_and_immediate_revoke():
    rate_limiter.clear()
    tok = c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"}).json()["access_token"]
    r = c.post("/devices/register", headers=auth(tok),
               json={"name": "Shop PC", "platform": "Windows 11", "device_public_id": "dev-shop-001", "printers": [{"name": "LaserJet"}]})
    assert r.status_code == 201, r.text
    shop_id = r.json()["id"]
    # pairing code -> new computer links without password
    code = c.post("/devices/pairing-code", headers=auth(tok)).json()["code"]
    r2 = c.post("/devices/pair", json={"code": code, "name": "Home Mac", "platform": "macOS", "device_public_id": "dev-mac-002"})
    assert r2.status_code == 201, r2.text
    mac_access = r2.json()["access_token"]
    mac_refresh = r2.json()["refresh_token"]
    assert mac_access
    # Paired device token works before revocation
    assert c.get("/me", headers=auth(mac_access)).status_code == 200
    # code is single-use
    assert c.post("/devices/pair", json={"code": code, "device_public_id": "dev-x-003"}).status_code == 401
    devs = c.get("/devices", headers=auth(tok)).json()["devices"]
    assert {d["name"] for d in devs} == {"Shop PC", "Home Mac"}
    mac_id = [d for d in devs if d["name"] == "Home Mac"][0]["id"]
    assert c.post(f"/devices/{mac_id}/heartbeat", headers=auth(tok), json={}).status_code == 200
    assert c.delete(f"/devices/{mac_id}", headers=auth(tok)).status_code == 200
    # Revoked device's access token AND refresh token are IMMEDIATELY invalid (401)
    assert c.get("/me", headers=auth(mac_access)).status_code == 401
    assert c.post("/auth/refresh", json={"refresh_token": mac_refresh}).status_code == 401
    devs = c.get("/devices", headers=auth(tok)).json()["devices"]
    assert [d["name"] for d in devs] == ["Shop PC"]
    assert shop_id


def test_password_reset_flow():
    rate_limiter.clear()
    # Unknown email returns generic 200 without dev_reset_token (no enumeration)
    r_unknown = c.post("/auth/forgot-password", json={"email": "nobody@shop.in"})
    assert r_unknown.status_code == 200
    assert "dev_reset_token" not in r_unknown.json()

    # Known email gets a reset token in dev mode
    old_login = c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"})
    assert old_login.status_code == 200
    old_access = old_login.json()["access_token"]
    old_refresh = old_login.json()["refresh_token"]

    r_forgot = c.post("/auth/forgot-password", json={"email": "a@shop.in"})
    assert r_forgot.status_code == 200
    reset_tok = r_forgot.json()["dev_reset_token"]
    assert reset_tok

    # Weak new password rejected
    assert c.post("/auth/reset-password", json={"token": reset_tok, "new_password": "aaaaaaaa"}).status_code == 422

    # Valid reset succeeds, revokes old tokens, and is single-use
    r_reset = c.post("/auth/reset-password", json={"token": reset_tok, "new_password": "NewPassword99!"})
    assert r_reset.status_code == 200, r_reset.text
    assert c.post("/auth/reset-password", json={"token": reset_tok, "new_password": "AnotherPass99!"}).status_code == 400
    assert c.get("/me", headers=auth(old_access)).status_code == 401
    assert c.post("/auth/refresh", json={"refresh_token": old_refresh}).status_code == 401

    # Old password fails, new password works
    assert c.post("/auth/login", json={"email": "a@shop.in", "password": "password123"}).status_code == 401
    r_new = c.post("/auth/login", json={"email": "a@shop.in", "password": "NewPassword99!"})
    assert r_new.status_code == 200


def test_private_feedback_submissions():
    rate_limiter.clear()
    # Anonymous website contact submission
    r1 = c.post("/feedback", json={
        "kind": "contact",
        "topic": "Setup help",
        "name": "Ravi",
        "email": "ravi@example.com",
        "message": "Need help connecting our Canon printer on Windows 11.",
    })
    assert r1.status_code == 201, r1.text
    assert r1.json()["ok"] is True

    # Desktop suggestion submission
    r2 = c.post("/feedback", json={
        "kind": "suggestion",
        "topic": "Feature idea",
        "shop_name": "A Prints",
        "message": "Would love a shortcut key to mark the selected job as printed.",
    })
    assert r2.status_code == 201, r2.text

    # Too short message rejected
    assert c.post("/feedback", json={"kind": "contact", "topic": "Bug", "message": "short"}).status_code == 422


def test_google_unconfigured_and_health():
    assert c.get("/health").json()["ok"] is True
    assert c.post("/auth/google", json={"id_token": "x"}).status_code == 503


def test_app_config_ads_default_off(monkeypatch):
    for key in (
        "PRINTHUB_ADS_ENABLED",
        "PRINTHUB_ADS_MIN_SHOPS",
        "PRINTHUB_ADS_ACTIVE_DAYS",
        "PRINTHUB_ADS_MIN_SHOPS_GATE",
        "PRINTHUB_AD_PROVIDER",
        "PRINTHUB_AD_TRANSPARENCY_NOTE",
        "PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_ENABLED",
        "PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_UNIT_ID",
        "PRINTHUB_AD_SLOT_CUSTOMER_WAITING_RECT_ENABLED",
        "PRINTHUB_AD_SLOT_CUSTOMER_WAITING_RECT_UNIT_ID",
        "PRINTHUB_AD_SLOT_CUSTOMER_QR_FOOTER_ENABLED",
        "PRINTHUB_AD_SLOT_CUSTOMER_QR_FOOTER_UNIT_ID",
        "PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_ENABLED",
        "PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_UNIT_ID",
        "PRINTHUB_AD_SLOT_WEBSITE_PAGES_ENABLED",
        "PRINTHUB_AD_SLOT_WEBSITE_PAGES_UNIT_ID",
        "PRINTHUB_B2B_SPONSORS_JSON",
    ):
        monkeypatch.delenv(key, raising=False)

    r = c.get("/config/app")
    assert r.status_code == 200
    data = r.json()
    assert data["ads_enabled"] is False
    assert data["min_shops"] == 5
    assert data["min_shops_gate"] == 5
    assert data["ads_mode"] == "auto"
    assert isinstance(data["active_shops"], int)
    assert data["provider"] == "adsense"
    assert "100% free" in data["transparency_note"]
    assert data["b2b_sponsors"] == []
    assert set(data["slots"].keys()) == {
        "customer_waiting_video",
        "customer_waiting_rect",
        "customer_qr_footer",
        "desktop_sidebar_card",
        "website_pages",
        "website_download",
        "desktop_update_download",
        "desktop_about_card",
        "queue_display_idle",
        "customer_offline",
        "customer_history",
        "website_midpage",
        "website_help",
        "website_shop_page",
        "website_templates",
    }
    for slot in data["slots"].values():
        assert slot["enabled"] is False
        assert slot["unit_id"] == ""


def test_app_config_ads_env_on(monkeypatch):
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_ADS_MIN_SHOPS", "75")
    monkeypatch.setenv("PRINTHUB_AD_PROVIDER", "gam")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_UNIT_ID", "ca-pub-123/video")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_QR_FOOTER_UNIT_ID", "ca-pub-123/footer")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_ENABLED", "0")
    monkeypatch.setenv("PRINTHUB_B2B_SPONSORS_JSON", '[{"name":"JK Paper","url":"https://example.com"}]')

    r = c.get("/config/app")
    assert r.status_code == 200
    data = r.json()
    assert data["ads_enabled"] is True
    assert data["min_shops"] == 75
    assert data["min_shops_gate"] == 75
    assert data["ads_mode"] == "forced_on"
    assert data["provider"] == "gam"
    assert data["slots"]["customer_waiting_video"] == {
        "enabled": True,
        "format": "muted-video-15s",
        "unit_id": "ca-pub-123/video",
    }
    assert data["slots"]["customer_qr_footer"] == {
        "enabled": True,
        "format": "320x50",
        "unit_id": "ca-pub-123/footer",
    }
    assert data["slots"]["desktop_sidebar_card"]["enabled"] is False
    assert data["slots"]["website_pages"]["enabled"] is False
    assert data["b2b_sponsors"] == [{"name": "JK Paper", "url": "https://example.com"}]


def _register_and_token(email: str) -> str:
    r = c.post("/auth/register", json={"email": email, "password": "Password123!", "shop_name": "Sunrise Prints"})
    assert r.status_code == 201, r.text
    return r.json()["access_token"]


def test_bridge_channel_is_permanent_across_calls():
    tok = _register_and_token("bridge-perm@example.com")
    hdr = {"Authorization": f"Bearer {tok}"}

    r1 = c.post("/bridge/channel", headers=hdr, json={
        "shop_name": "Sunrise Prints",
        "max_upload_bytes": 50 * 1024 * 1024,
        "branding": {"qrTagline": "Fast prints", "services": [{"name": "Lamination"}]},
        "rotate_secret": False,
    })
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["slug"].startswith("sunrise-prints-")
    assert d1["receive_url"] == f"/b/{d1['slug']}"
    assert d1["online"] is False

    # Re-registering with updated branding & rotate_secret=True keeps the exact same permanent slug
    r2 = c.post("/bridge/channel", headers=hdr, json={
        "shop_name": "Sunrise Prints Counter 1",
        "max_upload_bytes": 80 * 1024 * 1024,
        "branding": {"qrTagline": "Updated tagline", "services": [{"name": "Spiral Binding"}]},
        "rotate_secret": True,
    })
    assert r2.status_code == 200, r2.text
    d2 = r2.json()
    assert d2["slug"] == d1["slug"]
    assert d2["receive_url"] == d1["receive_url"]
    assert d2["max_upload_bytes"] == 80 * 1024 * 1024


def test_bridge_ws_ticket_is_single_use_and_auth_required():
    assert c.post("/bridge/ws-ticket").status_code == 401
    tok = _register_and_token("bridge-ticket@example.com")
    hdr = {"Authorization": f"Bearer {tok}"}
    # Must register channel first
    assert c.post("/bridge/ws-ticket", headers=hdr).status_code == 404

    c.post("/bridge/channel", headers=hdr, json={"shop_name": "Ticket Shop"})
    t_resp = c.post("/bridge/ws-ticket", headers=hdr)
    assert t_resp.status_code == 200
    ticket = t_resp.json()["ticket"]
    assert len(ticket) >= 20

    # First WS connect consumes ticket and receives hello
    with c.websocket_connect("/bridge/ws") as ws:
        ws.send_json({"type": "auth", "ticket": ticket})
        hello = ws.receive_json()
        assert hello["type"] == "hello"

    # Reusing the same ticket is rejected
    with c.websocket_connect("/bridge/ws") as ws2:
        ws2.send_json({"type": "auth", "ticket": ticket})
        err = ws2.receive_json()
        assert err["type"] == "error"


def test_bridge_offline_page_and_online_upload_relay():
    import base64
    import json
    import threading

    tok = _register_and_token("bridge-relay@example.com")
    hdr = {"Authorization": f"Bearer {tok}"}
    ch = c.post("/bridge/channel", headers=hdr, json={
        "shop_name": "Metro Xerox",
        "max_upload_bytes": 10 * 1024 * 1024,
        "branding": {"qrTagline": "Scan and print", "services": [
            {"name": "Passport Photos"},
            {"name": "Photo frames", "variants": [{"label": "8x12 Matte", "price": 250}]},
        ]},
    }).json()
    slug = ch["slug"]

    # 1. Offline page when shop desktop is disconnected
    off = c.get(f"/b/{slug}")
    assert off.status_code == 503
    assert "currently offline" in off.text.lower()
    assert "Metro Xerox" in off.text
    assert c.get(f"/b/{slug}/status").json()["online"] is False

    # Upload while offline returns 503
    off_up = c.post(f"/b/{slug}/upload", json={
        "filename": "doc.pdf",
        "ciphertextBase64": base64.b64encode(b"fake-cipher").decode(),
        "enc": {"alg": "ECDH-ES+A256GCM"},
    })
    assert off_up.status_code == 503

    # 2. Connect desktop over WebSocket & publish ECDH public JWK
    ticket = c.post("/bridge/ws-ticket", headers=hdr).json()["ticket"]
    dummy_jwk = {"kty": "EC", "crv": "P-256", "x": "AAAA", "y": "BBBB"}
    with c.websocket_connect("/bridge/ws") as ws:
        ws.send_json({"type": "auth", "ticket": ticket})
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"type": "crypto", "ecdhPublicJwk": dummy_jwk})
        assert ws.receive_json()["type"] == "crypto_ack"

        # Now customer page is online (200) with branding & services
        on = c.get(f"/b/{slug}")
        assert on.status_code == 200
        assert "Metro Xerox" in on.text
        assert "Passport Photos" in on.text
        assert "Photo frames" in on.text and "8x12 Matte" in on.text  # variants pass through
        assert c.get(f"/b/{slug}/status").json()["online"] is True

        # 3. Relay an encrypted customer upload in a background thread while WS simulates desktop
        payload = b"encrypted-pdf-ciphertext-bytes-1234567890"
        upload_result = {}

        def do_upload():
            upload_result["resp"] = c.post(f"/b/{slug}/upload", json={
                "filename": "invoice.pdf",
                "mime": "application/pdf",
                "customerName": "Asha",
                "options": {"copies": 2, "colour": "bw"},
                "enc": {"alg": "ECDH-ES+A256GCM", "iv": "abc", "ephemeralPublicJwk": dummy_jwk},
                "ciphertextBase64": base64.b64encode(payload).decode(),
            })

        t = threading.Thread(target=do_upload)
        t.start()

        start_msg = ws.receive_json()
        assert start_msg["type"] == "upload_start"
        assert start_msg["filename"] == "invoice.pdf"
        assert start_msg["customerName"] == "Asha"
        up_id = start_msg["id"]

        chunk_meta = ws.receive_json()
        assert chunk_meta["type"] == "upload_chunk_meta"
        assert chunk_meta["id"] == up_id

        chunk_bytes = ws.receive_bytes()
        assert chunk_bytes == payload

        end_msg = ws.receive_json()
        assert end_msg["type"] == "upload_end"
        assert end_msg["id"] == up_id

        ws.send_json({"type": "upload_ack", "id": up_id, "token": "PB-4242"})
        t.join(timeout=5)
        assert not t.is_alive()
        assert upload_result["resp"].status_code == 200
        assert upload_result["resp"].json() == {"ok": True, "token": "PB-4242"}

    # 4. After WS closes, shop immediately flips back to offline (503)
    after = c.get(f"/b/{slug}")
    assert after.status_code == 503
    assert c.get(f"/b/{slug}/status").json()["online"] is False


def test_app_config_ads_auto_activates_at_5_shops(monkeypatch):
    from app.main import Device, SessionLocal, User, now
    for key in ("PRINTHUB_ADS_ENABLED", "PRINTHUB_ADS_MIN_SHOPS", "PRINTHUB_ADS_MIN_SHOPS_GATE",
                "PRINTHUB_ADS_ACTIVE_DAYS"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_QR_FOOTER_UNIT_ID", "ca-pub-1/footer")
    with SessionLocal() as s:
        base = c.get("/config/app").json()["active_shops"]
        for i in range(5 - base if base < 5 else 0):
            u = User(display_name=f"Auto {i}", shop_name=f"Auto Shop {i}")
            u.devices.append(Device(device_public_id=f"auto-ads-dev-{i}", last_seen_at=now()))
            s.add(u)
        s.commit()
    data = c.get("/config/app").json()
    assert data["min_shops"] == 5 and data["active_shops"] >= 5
    assert data["ads_mode"] == "auto" and data["ads_enabled"] is True
    assert data["slots"]["customer_qr_footer"]["enabled"] is True
    # Manual override OFF wins over the shop count
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "false")
    off = c.get("/config/app").json()
    assert off["ads_enabled"] is False and off["ads_mode"] == "forced_off"
    # Raising the threshold above the shop count turns auto mode off
    monkeypatch.delenv("PRINTHUB_ADS_ENABLED")
    monkeypatch.setenv("PRINTHUB_ADS_MIN_SHOPS", "9999")
    assert c.get("/config/app").json()["ads_enabled"] is False
    # Legacy env name still honoured
    monkeypatch.delenv("PRINTHUB_ADS_MIN_SHOPS")
    monkeypatch.setenv("PRINTHUB_ADS_MIN_SHOPS_GATE", "9999")
    assert c.get("/config/app").json()["min_shops"] == 9999


def test_auto_hub_discovery_via_heartbeat():
    rate_limiter.clear()
    c.post("/auth/register", json={"email": "hub@shop.in", "password": "password123", "shop_name": "Hub Prints"})
    tok = c.post("/auth/login", json={"email": "hub@shop.in", "password": "password123"}).json()["access_token"]
    pc1 = c.post("/devices/register", headers=auth(tok),
                 json={"name": "Reception PC", "platform": "Windows", "device_public_id": "hub-pc-0001"}).json()["id"]
    pc2 = c.post("/devices/register", headers=auth(tok),
                 json={"name": "Counter PC 2", "platform": "Windows", "device_public_id": "hub-pc-0002"}).json()["id"]
    # No hub published yet
    assert c.get("/devices", headers=auth(tok)).json()["active_hub"] is None
    # PC 1 publishes itself as the Main Hub
    r = c.post(f"/devices/{pc1}/heartbeat", headers=auth(tok),
               json={"shop_role": "hub", "hub_url": "http://192.168.1.10:8791", "hub_token": "HUB-abc123"})
    assert r.status_code == 200 and r.json()["shop_role"] == "hub"
    # PC 2 heartbeats as a station and discovers PC 1
    assert c.post(f"/devices/{pc2}/heartbeat", headers=auth(tok), json={"shop_role": "station"}).status_code == 200
    data = c.get("/devices", headers=auth(tok)).json()
    hub = data["active_hub"]
    assert hub and hub["device_id"] == pc1 and hub["name"] == "Reception PC"
    assert hub["hub_url"] == "http://192.168.1.10:8791" and hub["hub_token"] == "HUB-abc123" and hub["online"]
    assert {d["id"]: d["shop_role"] for d in data["devices"]} == {pc1: "hub", pc2: "station"}
    # Router changed PC 1's IP: next heartbeat updates the published address
    c.post(f"/devices/{pc1}/heartbeat", headers=auth(tok),
           json={"shop_role": "hub", "hub_url": "http://192.168.1.77:8791", "hub_token": "HUB-abc123"})
    assert c.get("/devices", headers=auth(tok)).json()["active_hub"]["hub_url"] == "http://192.168.1.77:8791"
    # Switching PC 1 to standalone clears the hub
    c.post(f"/devices/{pc1}/heartbeat", headers=auth(tok), json={"shop_role": "standalone"})
    assert c.get("/devices", headers=auth(tok)).json()["active_hub"] is None
    # Invalid role rejected; heartbeat without role leaves it untouched
    assert c.post(f"/devices/{pc2}/heartbeat", headers=auth(tok), json={"shop_role": "boss"}).status_code == 422
    assert c.post(f"/devices/{pc2}/heartbeat", headers=auth(tok), json={}).json()["shop_role"] == "station"


def test_devices_column_migration_on_old_db():
    import sqlite3
    from sqlalchemy import create_engine, text
    path = tempfile.mktemp(suffix=".db")
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE devices (id VARCHAR(36) PRIMARY KEY, name VARCHAR(200))")
    con.execute("INSERT INTO devices VALUES ('x','Old PC')")
    con.commit(); con.close()
    import app.main as m
    old = m.engine
    try:
        m.engine = create_engine("sqlite:///" + path)
        m._migrate_device_columns()
        with m.engine.connect() as conn:
            row = conn.execute(text("SELECT name, shop_role, hub_url, hub_token FROM devices")).one()
        assert tuple(row) == ("Old PC", "", "", "")
    finally:
        m.engine = old


def test_auto_main_pc_roles():
    rate_limiter.clear()
    c.post("/auth/register", json={"email": "auto@shop.in", "password": "password123", "shop_name": "Auto Prints"})
    tok = c.post("/auth/login", json={"email": "auto@shop.in", "password": "password123"}).json()["access_token"]
    # 1st PC registers with no role -> automatically the Main PC
    pc1 = c.post("/devices/register", headers=auth(tok),
                 json={"name": "Counter PC", "platform": "MacIntel", "device_public_id": "auto-pc-0001"}).json()
    assert pc1["shop_role"] == "hub"
    # 2nd PC (registered) automatically connects as a station
    pc2 = c.post("/devices/register", headers=auth(tok),
                 json={"name": "Back PC", "platform": "Windows", "device_public_id": "auto-pc-0002"}).json()
    assert pc2["shop_role"] == "station"
    # 3rd PC joins through a pairing code -> also a station
    code = c.post("/devices/pairing-code", headers=auth(tok)).json()["code"]
    paired = c.post("/devices/pair", json={"code": code, "name": "Third PC", "platform": "Windows",
                                           "device_public_id": "auto-pc-0003"}).json()
    assert paired["device"]["shop_role"] == "station"
    # A heartbeat without a role never changes an assigned role
    assert c.post(f"/devices/{pc1['id']}/heartbeat", headers=auth(tok), json={}).json()["shop_role"] == "hub"
    # Promoting the 2nd PC demotes the first: always exactly one Main PC
    r = c.post(f"/devices/{pc2['id']}/heartbeat", headers=auth(tok),
               json={"shop_role": "hub", "hub_url": "http://192.168.1.20:8791", "hub_token": "HUB-new"})
    assert r.json()["shop_role"] == "hub"
    data = c.get("/devices", headers=auth(tok)).json()
    roles = {d["id"]: d["shop_role"] for d in data["devices"]}
    assert roles[pc2["id"]] == "hub" and roles[pc1["id"]] == "station" and roles[paired["device"]["id"]] == "station"
    assert list(roles.values()).count("hub") == 1
    assert data["active_hub"]["device_id"] == pc2["id"]
    # An explicit standalone choice is respected on the very first PC of another shop
    c.post("/auth/register", json={"email": "solo@shop.in", "password": "password123", "shop_name": "Solo"})
    tok2 = c.post("/auth/login", json={"email": "solo@shop.in", "password": "password123"}).json()["access_token"]
    solo = c.post("/devices/register", headers=auth(tok2), json={
        "name": "Solo PC", "device_public_id": "solo-pc-0001", "shop_role": "standalone"}).json()
    assert solo["shop_role"] == "standalone"



# ---------------------------------------------------------------- admin panel
ADMIN_EMAIL = "admin@printhub.local"
ADMIN_PASSWORD = "printhub-admin-dev"


def _admin_env(monkeypatch):
    monkeypatch.delenv("PRINTHUB_ENV", raising=False)
    monkeypatch.setenv("PRINTHUB_ADMIN_EMAIL", ADMIN_EMAIL)
    monkeypatch.setenv("PRINTHUB_ADMIN_PASSWORD", ADMIN_PASSWORD)
    rate_limiter.clear()


def _admin_token(monkeypatch) -> str:
    _admin_env(monkeypatch)
    r = c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def test_admin_login_valid_and_invalid(monkeypatch):
    _admin_env(monkeypatch)
    bad = c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": "nope-nope"})
    assert bad.status_code == 401
    bad2 = c.post("/api/v1/admin/login", json={"email": "someone@else.in", "password": ADMIN_PASSWORD})
    assert bad2.status_code == 401
    ok = c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert ok.status_code == 200
    body = ok.json()
    assert body["email"] == ADMIN_EMAIL and body["expires_in"] == 86400 and body["token"]
    cookie = ok.headers.get("set-cookie", "")
    assert "ph_admin_session=" in cookie and "HttpOnly" in cookie and "SameSite=strict" in cookie
    # cookie alone (web portal) is accepted
    assert c.get("/api/v1/admin/overview").status_code == 200
    out = c.post("/api/v1/admin/logout")
    assert out.status_code == 200
    c.cookies.clear()
    assert c.get("/api/v1/admin/overview").status_code == 401


def test_admin_login_rate_limited_and_user_tokens_rejected(monkeypatch):
    _admin_env(monkeypatch)
    for _ in range(5):
        assert c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": "wrong-pass"}).status_code == 401
    assert c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 429
    rate_limiter.clear()
    # a normal shop access token must never open the admin API
    r = c.post("/auth/register", json={"email": "notadmin@shop.in", "password": "password123", "shop_name": "N"})
    c.cookies.clear()
    assert c.get("/api/v1/admin/overview", headers=auth(r.json()["access_token"])).status_code == 401
    assert c.get("/api/v1/admin/overview", headers=auth("garbage")).status_code == 401


def test_admin_login_disabled_in_production_without_password(monkeypatch):
    monkeypatch.setenv("PRINTHUB_ENV", "production")
    monkeypatch.delenv("PRINTHUB_ADMIN_PASSWORD", raising=False)
    monkeypatch.delenv("PRINTHUB_ADMIN_EMAIL", raising=False)
    rate_limiter.clear()
    assert c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 503


def test_admin_overview_requires_auth_and_lists_shops(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    assert c.get("/api/v1/admin/overview").status_code == 401
    r = c.get("/api/v1/admin/overview", headers=auth(tok))
    assert r.status_code == 200, r.text
    d = r.json()
    for k in ("total_shops", "active_shops_30d", "total_devices", "online_devices", "total_jobs", "suggestions_new"):
        assert isinstance(d[k], int), k
    assert set(d["ads_status"]) >= {"enabled", "min_shops", "active_shops", "serving_now", "provider"}
    assert isinstance(d["shops"], list) and isinstance(d["suggestions"], list)
    assert d["total_shops"] >= 1
    shop = d["shops"][0]
    for k in ("id", "name", "slug", "device_count", "hub_count", "station_count", "jobs_count", "last_seen", "created_at"):
        assert k in shop, k


def test_admin_patch_ads_changes_live_config(monkeypatch):
    from sqlalchemy import delete
    from app.main import AdminSetting, SessionLocal
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    body = {"enabled": True, "min_shops": 2, "provider": "b2b"}
    assert c.patch("/api/v1/admin/ads", json=body).status_code == 401
    try:
        r = c.patch("/api/v1/admin/ads", json=body, headers=auth(tok))
        assert r.status_code == 200, r.text
        st = r.json()
        assert st["enabled"] is True and st["mode"] == "on" and st["min_shops"] == 2 and st["provider"] == "b2b"
        cfg = c.get("/config/app").json()
        assert cfg["ads_enabled"] is True and cfg["ads_mode"] == "forced_on"
        assert cfg["min_shops"] == 2 and cfg["provider"] == "b2b"
        assert c.get("/api/v1/admin/overview", headers=auth(tok)).json()["ads_status"]["min_shops"] == 2
        off = c.patch("/api/v1/admin/ads", json={"enabled": False}, headers=auth(tok)).json()
        assert off["enabled"] is False and off["mode"] == "off" and off["serving_now"] is False
        auto = c.patch("/api/v1/admin/ads", json={"enabled": None}, headers=auth(tok)).json()
        assert auto["mode"] == "auto"
        assert c.patch("/api/v1/admin/ads", json={"min_shops": -1}, headers=auth(tok)).status_code == 422
        assert c.patch("/api/v1/admin/ads", json={"provider": "bad provider!"}, headers=auth(tok)).status_code == 422
    finally:
        with SessionLocal() as s:
            s.execute(delete(AdminSetting))
            s.commit()


def test_suggestion_submit_and_admin_status_update(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    r = c.post("/api/v1/suggestions", json={
        "type": "bug", "title": "Printer offline after sleep",
        "details": "Station PC loses the printer after Windows sleep.",
        "shop_name": "Sai Xerox", "sender_name": "Ravi", "sender_email": "ravi@sai.in"})
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    assert c.post("/api/v1/suggestions", json={"type": "nonsense", "title": "abc", "details": "valid details"}).status_code == 422
    assert c.post("/api/v1/suggestions", json={"title": "x", "details": "y"}).status_code == 422
    assert c.post("/api/v1/suggestions", json={"title": "Bad mail", "details": "valid details", "sender_email": "nope"}).status_code == 422
    # legacy desktop labels map onto the three types
    assert c.post("/api/v1/suggestions", json={"type": "Feature request", "title": "Dark mode", "details": "Please add dark mode"}).status_code == 201

    ov = c.get("/api/v1/admin/overview", headers=auth(tok)).json()
    mine = next(g for g in ov["suggestions"] if g["id"] == sid)
    assert mine["type"] == "bug" and mine["status"] == "new" and mine["shop_name"] == "Sai Xerox"
    assert mine["sender_email"] == "ravi@sai.in" and mine["title"].startswith("Printer offline")
    assert ov["suggestions_new"] >= 2

    assert c.patch(f"/api/v1/admin/suggestions/{sid}", json={"status": "reviewed"}).status_code == 401
    ok = c.patch(f"/api/v1/admin/suggestions/{sid}", json={"status": "reviewed"}, headers=auth(tok))
    assert ok.status_code == 200 and ok.json()["status"] == "reviewed"
    assert c.patch(f"/api/v1/admin/suggestions/{sid}", json={"status": "done"}, headers=auth(tok)).json()["status"] == "done"
    assert c.patch(f"/api/v1/admin/suggestions/{sid}", json={"status": "weird"}, headers=auth(tok)).status_code == 422
    assert c.patch("/api/v1/admin/suggestions/does-not-exist", json={"status": "done"}, headers=auth(tok)).status_code == 404


def test_suggestion_submit_is_rate_limited():
    rate_limiter.clear()
    payload = {"title": "Spam spam", "details": "spam spam spam"}
    for _ in range(10):
        assert c.post("/api/v1/suggestions", json=payload).status_code == 201
    assert c.post("/api/v1/suggestions", json=payload).status_code == 429
    rate_limiter.clear()


def test_admin_portal_html_served():
    r = c.get("/admin")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/html")
    assert "PrintHub Admin" in r.text and "PrintHub Sign In" in r.text
    assert "__CSP_NONCE__" not in r.text
    csp = r.headers["content-security-policy"]
    assert "script-src 'nonce-" in csp and "frame-ancestors 'none'" in csp
    assert r.headers["cache-control"] == "no-store"


def test_admin_session_probe_never_401s(monkeypatch):
    tok = _admin_token(monkeypatch)
    assert c.get("/api/v1/admin/session", headers=auth(tok)).json() == {"authenticated": True, "email": ADMIN_EMAIL}
    c.cookies.clear()
    r = c.get("/api/v1/admin/session")
    assert r.status_code == 200 and r.json()["authenticated"] is False

# ---------------------------------------------------------------- unified sign-in (admin + shop)
def test_unified_login_admin_returns_admin_session(monkeypatch):
    _admin_env(monkeypatch)
    c.cookies.clear()
    r = c.post("/auth/login", json={"email": ADMIN_EMAIL.upper(), "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["role"] == "admin" and body["admin_token"] and body["email"] == ADMIN_EMAIL
    assert body["expires_in"] == 86400 and "access_token" not in body
    cookie = r.headers.get("set-cookie", "")
    assert "ph_admin_session=" in cookie and "HttpOnly" in cookie
    # both the returned bearer token and the cookie open the admin API
    assert c.get("/api/v1/admin/overview").status_code == 200
    c.cookies.clear()
    assert c.get("/api/v1/admin/overview", headers=auth(body["admin_token"])).status_code == 200
    # the old direct endpoint keeps working
    assert c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 200
    c.cookies.clear()


def test_unified_login_shop_owner_keeps_shop_tokens(monkeypatch):
    _admin_env(monkeypatch)
    c.cookies.clear()
    reg = c.post("/auth/register", json={"email": "unified@shop.in", "password": "password123", "shop_name": "Unified"})
    assert reg.status_code == 201
    c.cookies.clear()
    r = c.post("/auth/login", json={"email": "unified@shop.in", "password": "password123"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["role"] == "shop" and body["access_token"] and body["refresh_token"]
    assert body["user"]["identities"][0]["email"] == "unified@shop.in"
    assert "admin_token" not in body and "ph_admin_session" not in r.headers.get("set-cookie", "")
    assert c.get("/me", headers=auth(body["access_token"])).status_code == 200
    assert c.get("/api/v1/admin/overview", headers=auth(body["access_token"])).status_code == 401


def test_unified_login_admin_wrong_password_and_rate_limit(monkeypatch):
    _admin_env(monkeypatch)
    c.cookies.clear()
    bad = c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong-pass"})
    assert bad.status_code == 401 and "set-cookie" not in bad.headers
    unknown = c.post("/auth/login", json={"email": "nobody@shop.in", "password": "wrong-pass"})
    assert unknown.status_code == 401 and unknown.json()["detail"] == bad.json()["detail"]
    for _ in range(5):
        c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong-pass"})
    assert c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 429
    rate_limiter.clear()


def test_unified_login_admin_disabled_in_production_without_password(monkeypatch):
    monkeypatch.setenv("PRINTHUB_ENV", "production")
    monkeypatch.delenv("PRINTHUB_ADMIN_PASSWORD", raising=False)
    monkeypatch.delenv("PRINTHUB_ADMIN_EMAIL", raising=False)
    rate_limiter.clear()
    assert c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401


def test_admin_portal_uses_unified_sign_in():
    page = c.get("/admin").text
    assert "PrintHub Sign In" in page and "/auth/login" in page


# ---------------------------------------------------------------- admin: edit shops, feature controls, account
def _reset_admin_account():
    import app.main as m
    with m.SessionLocal() as s:
        row = s.get(m.AdminAccount, 1)
        if row is not None:
            s.delete(row)
            s.commit()
    c.cookies.clear()
    rate_limiter.clear()


def _reset_platform_config():
    import app.main as m
    with m.SessionLocal() as s:
        for row in s.scalars(m.select(m.PlatformConfig)).all():
            s.delete(row)
        s.commit()
    m._seed_platform_config()


def _make_shop(email: str, name: str) -> tuple[str, str, str]:
    """Register a shop + its bridge channel -> (shop_id, slug, access_token)."""
    r = c.post("/auth/register", json={"email": email, "password": "password123", "shop_name": name})
    assert r.status_code == 201, r.text
    tok = r.json()["access_token"]
    ch = c.post("/bridge/channel", headers=auth(tok), json={"shop_name": name, "branding": {"city": "Pune"}})
    assert ch.status_code == 200, ch.text
    return r.json()["user"]["id"], ch.json()["slug"], tok


def test_admin_shop_edit_endpoints_require_admin(monkeypatch):
    _admin_env(monkeypatch)
    rate_limiter.clear()
    assert c.get("/api/v1/admin/shops").status_code == 401
    assert c.patch("/api/v1/admin/shops/x", json={"name": "N"}).status_code == 401
    assert c.get("/api/v1/admin/config").status_code == 401
    assert c.patch("/api/v1/admin/config", json={"maintenance_mode": True}).status_code == 401
    assert c.get("/api/v1/admin/account").status_code == 401
    assert c.patch("/api/v1/admin/account", json={"name": "X"}).status_code == 401


def test_admin_patch_shop_edit_fields_and_duplicates(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    sid1, slug1, _ = _make_shop("edit-one@shop.in", "Edit One")
    sid2, slug2, _ = _make_shop("edit-two@shop.in", "Edit Two")

    r = c.patch(f"/api/v1/admin/shops/{sid1}", headers=h, json={
        "name": "Edit One Renamed", "owner_email": "Edit-Renamed@Shop.in", "city": "Mumbai", "phone": "+91 99999 11111",
        "slug": "edit-one-renamed", "status": "active",
        "features": {"ads_enabled": False, "cloud_bridge": True, "ink_saver": False, "staff_hub": False,
                     "notes": "pilot shop"},
    })
    assert r.status_code == 200, r.text
    shop = r.json()
    assert shop["id"] == sid1 and shop["name"] == "Edit One Renamed"
    assert shop["owner_email"] == "edit-renamed@shop.in" and shop["email"] == "edit-renamed@shop.in"
    assert shop["slug"] == "edit-one-renamed" and shop["city"] == "Mumbai" and shop["phone"] == "+91 99999 11111"
    assert shop["account_status"] == "active"
    f = shop["features"]
    assert f["ads_enabled"] is False and f["ink_saver"] is False and f["staff_hub"] is False
    assert f["cloud_bridge"] is True and f["multi_printer"] is True and f["notes"] == "pilot shop"
    for k in ("shop_mode", "multi_printer", "custom_services"):
        assert isinstance(f[k], bool)

    # persisted: shows in /admin/shops and /admin/overview
    listed = {x["id"]: x for x in c.get("/api/v1/admin/shops", headers=h).json()["shops"]}
    assert listed[sid1]["owner_email"] == "edit-renamed@shop.in" and listed[sid1]["features"]["ads_enabled"] is False
    ov = {x["id"]: x for x in c.get("/api/v1/admin/overview", headers=h).json()["shops"]}
    assert ov[sid1]["slug"] == "edit-one-renamed" and ov[sid1]["account_status"] == "active"
    assert ov[sid1]["features"]["notes"] == "pilot shop" and ov[sid2]["features"]["ads_enabled"] is True
    # the new login email works for the shop, the old one does not
    rate_limiter.clear()
    assert c.post("/auth/login", json={"email": "edit-renamed@shop.in", "password": "password123"}).status_code == 200
    assert c.post("/auth/login", json={"email": "edit-one@shop.in", "password": "password123"}).status_code == 401
    me = c.post("/auth/login", json={"email": "edit-renamed@shop.in", "password": "password123"}).json()
    assert me["user"]["features"]["ads_enabled"] is False
    # public bridge page is reachable at the new slug (offline = 503 page, but not 404)
    assert c.get("/b/edit-one-renamed/status").json()["shop_name"] == "Edit One Renamed"
    assert c.get(f"/b/{slug1}/status").status_code == 404

    # partial patch keeps the rest; features merge
    r = c.patch(f"/api/v1/admin/shops/{sid1}", headers=h, json={"features": {"multi_printer": False}})
    assert r.status_code == 200 and r.json()["features"]["multi_printer"] is False
    assert r.json()["features"]["ads_enabled"] is False and r.json()["name"] == "Edit One Renamed"

    # duplicate / invalid values
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"owner_email": "EDIT-renamed@shop.in"}).status_code == 409
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"owner_email": "   "}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"owner_email": "not-an-email"}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"owner_email": ADMIN_EMAIL}).status_code == 409
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"slug": "edit-one-renamed"}).status_code == 409
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"slug": "Bad Slug!"}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"slug": "ab"}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"name": "  "}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"status": "banned"}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"features": {"warp_drive": True}}).status_code == 422
    assert c.patch(f"/api/v1/admin/shops/{sid2}", headers=h, json={"features": {"ink_saver": "yes"}}).status_code == 422
    assert c.patch("/api/v1/admin/shops/does-not-exist", headers=h, json={"name": "Z"}).status_code == 404
    # nothing leaked from the rejected edits
    still = {x["id"]: x for x in c.get("/api/v1/admin/shops", headers=h).json()["shops"]}[sid2]
    assert still["owner_email"] == "edit-two@shop.in" and still["slug"] == slug2 and still["name"] == "Edit Two"


def test_admin_suspend_and_reactivate_shop(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    sid, slug, shop_tok = _make_shop("suspend-me@shop.in", "Suspend Me")
    assert c.get("/me", headers=auth(shop_tok)).status_code == 200
    r = c.patch(f"/api/v1/admin/shops/{sid}", headers=h, json={"status": "suspended"})
    assert r.status_code == 200, r.text
    assert r.json()["account_status"] == "suspended" and r.json()["status"] == "suspended"
    rate_limiter.clear()
    assert c.post("/auth/login", json={"email": "suspend-me@shop.in", "password": "password123"}).status_code == 403
    assert c.get("/me", headers=auth(shop_tok)).status_code == 403
    assert c.get(f"/b/{slug}").status_code == 503
    r = c.patch(f"/api/v1/admin/shops/{sid}", headers=h, json={"status": "active"})
    assert r.json()["account_status"] == "active" and r.json()["status"] in ("online", "active", "inactive")
    assert c.post("/auth/login", json={"email": "suspend-me@shop.in", "password": "password123"}).status_code == 200


def test_admin_patch_shop_without_bridge_channel_creates_slug(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    r = c.post("/auth/register", json={"email": "nochan@shop.in", "password": "password123", "shop_name": "No Channel"})
    sid = r.json()["user"]["id"]
    shop = c.patch(f"/api/v1/admin/shops/{sid}", headers=auth(tok), json={"slug": "no-channel-shop", "city": "Delhi"}).json()
    assert shop["slug"] == "no-channel-shop" and shop["city"] == "Delhi"
    tok_shop = r.json()["access_token"]
    again = c.post("/bridge/channel", headers=auth(tok_shop), json={"shop_name": "No Channel"}).json()
    assert again["slug"] == "no-channel-shop"  # the shop keeps the admin-set slug


def test_users_column_migration_on_old_db():
    import sqlite3
    from sqlalchemy import create_engine, text
    path = tempfile.mktemp(suffix=".db")
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE users (id VARCHAR(36) PRIMARY KEY, display_name VARCHAR(200))")
    con.execute("INSERT INTO users VALUES ('u1','Old Shop')")
    con.commit(); con.close()
    import app.main as m
    old = m.engine
    try:
        m.engine = create_engine("sqlite:///" + path)
        m._migrate_user_columns()
        m._migrate_user_columns()  # idempotent
        with m.engine.connect() as conn:
            row = conn.execute(text("SELECT display_name, account_status, features_json, city, phone FROM users")).one()
        assert tuple(row) == ("Old Shop", "active", "", "", "")
    finally:
        m.engine = old


def test_admin_config_get_patch_and_app_config_reflection(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    for key in ("PRINTHUB_ADS_ENABLED", "PRINTHUB_ADS_MIN_SHOPS", "PRINTHUB_ADS_MIN_SHOPS_GATE"):
        monkeypatch.delenv(key, raising=False)
    _reset_platform_config()
    try:
        d = c.get("/api/v1/admin/config", headers=h).json()
        assert d["ads_global_enabled"] is False and d["ad_activation_shop_threshold"] == 5
        assert d["cloud_bridge_enabled"] is True and d["maintenance_mode"] is False
        assert d["announcement_banner"] == "" and d["support_email"] == ""
        pub = c.get("/config/app").json()
        assert pub["ads_mode"] == "auto" and pub["min_shops"] == 5 and pub["maintenance_mode"] is False

        r = c.patch("/api/v1/admin/config", headers=h, json={
            "ads_global_enabled": True, "ad_activation_shop_threshold": 12, "cloud_bridge_enabled": False,
            "maintenance_mode": True, "announcement_banner": "  Planned downtime at 2am  ",
            "support_email": "help@printhub.in", "support_whatsapp": "+91 98765 43210",
            "free_tier_label": "Free forever", "default_trial_days": 14,
        })
        assert r.status_code == 200, r.text
        got = r.json()
        assert got["ads_global_enabled"] is True and got["ad_activation_shop_threshold"] == 12
        assert got["announcement_banner"] == "Planned downtime at 2am" and got["default_trial_days"] == 14
        assert c.get("/api/v1/admin/config", headers=h).json() == got
        pub = c.get("/config/app").json()
        assert pub["ads_enabled"] is True and pub["ads_mode"] == "forced_on" and pub["ads_global_enabled"] is True
        assert pub["min_shops"] == 12 and pub["ad_activation_shop_threshold"] == 12
        assert pub["cloud_bridge_enabled"] is False and pub["maintenance_mode"] is True
        assert pub["announcement_banner"] == "Planned downtime at 2am"
        assert pub["support_email"] == "help@printhub.in" and pub["support_whatsapp"] == "+91 98765 43210"
        assert pub["free_tier_label"] == "Free forever"
        assert c.get("/api/v1/admin/overview", headers=h).json()["ads_status"]["min_shops"] == 12

        # partial patch leaves everything else alone
        assert c.patch("/api/v1/admin/config", headers=h, json={"maintenance_mode": False}).json()["ad_activation_shop_threshold"] == 12
        # validation
        assert c.patch("/api/v1/admin/config", headers=h, json={"ad_activation_shop_threshold": -1}).status_code == 422
        assert c.patch("/api/v1/admin/config", headers=h, json={"support_email": "nope"}).status_code == 422
        assert c.patch("/api/v1/admin/config", headers=h, json={"support_whatsapp": "call me"}).status_code == 422
        assert c.patch("/api/v1/admin/config", headers=h, json={"maintenance_mode": None}).status_code == 422
        assert c.patch("/api/v1/admin/config", headers=h, json={"announcement_banner": "x" * 500}).status_code == 422
        # cloud bridge off -> customer pages report the shop as unavailable
        _, slug, _ = _make_shop("bridge-flag@shop.in", "Bridge Flag")
        assert c.get(f"/b/{slug}").status_code == 503
    finally:
        _reset_platform_config()
    back = c.get("/config/app").json()
    assert back["ads_mode"] == "auto" and back["cloud_bridge_enabled"] is True and back["announcement_banner"] == ""


def test_admin_account_get_patch_and_login_with_new_credentials(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    _reset_admin_account()
    NEW_EMAIL, NEW_PW = "owner@printhub.in", "N3w-Admin-Pass!"
    try:
        acc = c.get("/api/v1/admin/account", headers=h).json()
        assert acc["name"] == "PrintHub Admin" and acc["email"] == ADMIN_EMAIL and acc["updated_at"] is None
        assert set(acc) == {"name", "email", "updated_at"}

        # name only
        r = c.patch("/api/v1/admin/account", headers=h, json={"name": "Visya"})
        assert r.status_code == 200 and r.json()["name"] == "Visya" and r.json()["email"] == ADMIN_EMAIL
        assert r.json()["updated_at"]
        # validation
        assert c.patch("/api/v1/admin/account", headers=h, json={"name": " "}).status_code == 422
        assert c.patch("/api/v1/admin/account", headers=h, json={"email": "bad"}).status_code == 422
        assert c.patch("/api/v1/admin/account", headers=h, json={"new_password": NEW_PW}).status_code == 403
        assert c.patch("/api/v1/admin/account", headers=h,
                       json={"current_password": "wrong-wrong1", "new_password": NEW_PW}).status_code == 403
        assert c.patch("/api/v1/admin/account", headers=h,
                       json={"current_password": ADMIN_PASSWORD, "new_password": "short"}).status_code == 422
        rate_limiter.clear()
        # shop emails cannot be claimed as admin email
        _make_shop("taken-by-shop@shop.in", "Taken")
        assert c.patch("/api/v1/admin/account", headers=h, json={"email": "taken-by-shop@shop.in"}).status_code == 409

        # change email + password
        r = c.patch("/api/v1/admin/account", headers=h, json={
            "name": "Visya Admin", "email": NEW_EMAIL, "current_password": ADMIN_PASSWORD, "new_password": NEW_PW})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == "Visya Admin" and body["email"] == NEW_EMAIL
        assert NEW_PW not in r.text and ADMIN_PASSWORD not in r.text and "pbkdf2" not in r.text
        assert "password" not in {k.lower() for k in body}
        new_tok = body["admin_token"]
        # the old token died with the credentials; the refreshed one works
        assert c.get("/api/v1/admin/overview", headers=h).status_code == 401
        h2 = auth(new_tok)
        got = c.get("/api/v1/admin/account", headers=h2)
        assert got.status_code == 200 and got.json()["email"] == NEW_EMAIL and got.json()["name"] == "Visya Admin"
        assert "pbkdf2" not in got.text and NEW_PW not in got.text
        assert c.get("/api/v1/admin/overview", headers=h2).json()["admin_email"] == NEW_EMAIL

        c.cookies.clear(); rate_limiter.clear()
        # unified sign-in + admin sign-in accept the new credentials ...
        ok = c.post("/auth/login", json={"email": NEW_EMAIL, "password": NEW_PW})
        assert ok.status_code == 200 and ok.json()["role"] == "admin" and ok.json()["email"] == NEW_EMAIL
        assert c.post("/api/v1/admin/login", json={"email": NEW_EMAIL.upper(), "password": NEW_PW}).status_code == 200
        # ... and reject the old email and the old password
        c.cookies.clear()
        assert c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401
        assert c.post("/auth/login", json={"email": NEW_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401
        assert c.post("/api/v1/admin/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401
        assert c.post("/api/v1/admin/login", json={"email": NEW_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401
        rate_limiter.clear()

        # stored password is hashed, never plain
        import app.main as m
        with m.SessionLocal() as s:
            row = s.get(m.AdminAccount, 1)
            assert row.password_hash.startswith("pbkdf2$") and NEW_PW not in row.password_hash

        # change password again from the new credentials
        r = c.patch("/api/v1/admin/account", headers=h2, json={"current_password": NEW_PW, "new_password": "An0ther-Pass-9"})
        assert r.status_code == 200
        rate_limiter.clear()
        assert c.post("/auth/login", json={"email": NEW_EMAIL, "password": "An0ther-Pass-9"}).status_code == 200
        assert c.post("/auth/login", json={"email": NEW_EMAIL, "password": NEW_PW}).status_code == 401
    finally:
        _reset_admin_account()
    # env credentials are the fallback again once the override is gone
    assert c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 200
    c.cookies.clear()


def test_admin_account_email_change_only_keeps_env_password(monkeypatch):
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    _reset_admin_account()
    try:
        r = c.patch("/api/v1/admin/account", headers=auth(tok), json={"email": "renamed-admin@printhub.in"})
        assert r.status_code == 200, r.text
        c.cookies.clear()
        assert c.post("/auth/login", json={"email": "renamed-admin@printhub.in", "password": ADMIN_PASSWORD}).status_code == 200
        assert c.post("/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}).status_code == 401
    finally:
        _reset_admin_account()


def _connect_bridge(hdr):
    ticket = c.post("/bridge/ws-ticket", headers=hdr).json()["ticket"]
    ws_cm = c.websocket_connect("/bridge/ws")
    ws = ws_cm.__enter__()
    ws.send_json({"type": "auth", "ticket": ticket})
    assert ws.receive_json()["type"] == "hello"
    ws.send_json({"type": "crypto", "ecdhPublicJwk": {"kty": "EC", "crv": "P-256", "x": "AAAA", "y": "BBBB"}})
    assert ws.receive_json()["type"] == "crypto_ack"
    return ws_cm


def test_bridge_customer_page_has_latest_ui_with_upi_and_history():
    tok = _register_and_token("bridge-ui@example.com")
    hdr = auth(tok)
    slug = c.post("/bridge/channel", headers=hdr, json={
        "shop_name": "VPS Xerox",
        "branding": {
            "pricingEnabled": True,
            "pricing": {"bwRate": 2, "colourRate": 10, "minimumOrder": 5},
            "upiPayEnabled": True, "upiId": "vpsxerox@upi",
            "shopMode": True, "sampleAdsEnabled": True,
            "services": [{"id": "binding", "name": "Spiral Binding", "enabled": True}],
        },
    }).json()["slug"]

    # offline: same UI, clean offline state, 503
    off = c.get(f"/b/{slug}")
    assert off.status_code == 503
    assert "currently offline" in off.text.lower()
    assert "Send files directly to the shop from your phone." in off.text
    st = c.get(f"/b/{slug}/status").json()
    assert st["online"] is False and st["config"]["upiId"] == "vpsxerox@upi"

    ws_cm = _connect_bridge(hdr)
    try:
        on = c.get(f"/b/{slug}")
        assert on.status_code == 200
        html = on.text
        for needle in [
            "Send a file to print", "from your phone", 'id="historyBtn"', "Recent uploads",
            "Back to history", "File sent successfully", "+ " and "Send another file",
            "While you wait", "Pay with UPI", "Copy UPI ID", "Powered by", "Spiral Binding",
            "vpsxerox@upi", "/b/sample-ad.mp4", "let SAMPLE_ADS=false;",  # admin sample_ads_preview defaults OFF
        ]:
            assert needle in html, needle
        assert "over Wi-Fi" not in html and "Printing progress" not in html
        assert "let RATES=" in html
        st = c.get(f"/b/{slug}/status").json()
        assert st["online"] is True
        assert st["config"]["upiPayEnabled"] is True
        assert st["config"]["sampleAdsEnabled"] is False  # shop branding can't switch sample ads on
        assert st["config"]["bwRate"] == 2
    finally:
        ws_cm.__exit__(None, None, None)


def test_bridge_sample_ad_video_served_with_ranges():
    full = c.get("/b/sample-ad.mp4")
    assert full.status_code == 200
    assert full.headers["content-type"] == "video/mp4"
    assert len(full.content) > 1000
    part = c.get("/b/sample-ad.mp4", headers={"Range": "bytes=0-99"})
    assert part.status_code == 206 and len(part.content) == 100
    assert part.headers["content-range"] == f"bytes 0-99/{len(full.content)}"
    bad = c.get("/b/sample-ad.mp4", headers={"Range": f"bytes={len(full.content) + 10}-"})
    assert bad.status_code == 416
    # route is not swallowed by /b/{slug}
    assert c.get("/b/sample-ad.mp4").status_code == 200


def test_favicon_is_served():
    r = c.get("/favicon.ico")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("image/")
    assert "max-age=86400" in r.headers.get("cache-control", "")
    assert b"<svg" in r.content
    tok = _register_and_token("favicon-page@example.com")
    slug = c.post("/bridge/channel", headers=auth(tok), json={"shop_name": "Fav Shop"}).json()["slug"]
    assert 'href="/favicon.ico"' in c.get(f"/b/{slug}").text


def test_plain_http_upload_is_wrapped_in_shop_envelope_and_decrypts():
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF

    def b64u(b):
        return base64.urlsafe_b64encode(b).decode().rstrip("=")

    def b64u_dec(s):
        return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

    import base64
    import json
    import threading

    shop_priv = ec.generate_private_key(ec.SECP256R1())
    nums = shop_priv.public_key().public_numbers()
    shop_jwk = {"kty": "EC", "crv": "P-256",
                "x": b64u(nums.x.to_bytes(32, "big")), "y": b64u(nums.y.to_bytes(32, "big"))}

    tok = _register_and_token("bridge-plain-http@example.com")
    hdr = auth(tok)
    slug = c.post("/bridge/channel", headers=hdr, json={"shop_name": "Plain HTTP Shop"}).json()["slug"]
    ticket = c.post("/bridge/ws-ticket", headers=hdr).json()["ticket"]
    plain = b"%PDF-1.4 plain http upload bytes \x00\x01\x02 the shop must recover exactly"

    with c.websocket_connect("/bridge/ws") as ws:
        ws.send_json({"type": "auth", "ticket": ticket})
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"type": "crypto", "ecdhPublicJwk": shop_jwk})
        assert ws.receive_json()["type"] == "crypto_ack"

        result = {}
        meta = {"filename": "plain.pdf", "mime": "application/pdf", "customerName": "Asha",
                "options": {"copies": 1}, "enc": {"alg": "plain-http"}}
        meta_hdr = base64.b64encode(json.dumps(meta).encode()).decode()

        def do_upload():
            result["resp"] = c.post(
                f"/b/{slug}/upload", content=plain,
                headers={"Content-Type": "application/octet-stream", "X-Printhub-Meta": meta_hdr},
            )

        t = threading.Thread(target=do_upload)
        t.start()
        start = ws.receive_json()
        assert start["type"] == "upload_start"
        assert start["filename"] == "plain.pdf"
        enc = start["enc"]
        assert enc["alg"] == "ECDH-ES+A256GCM"
        eph = enc["ephemeralPublicJwk"]
        assert eph["kty"] == "EC" and eph["crv"] == "P-256"
        assert ws.receive_json()["type"] == "upload_chunk_meta"
        relayed = ws.receive_bytes()
        assert ws.receive_json()["type"] == "upload_end"
        assert relayed != plain  # never relayed as plaintext

        # Decrypt exactly like bridge_crypto.rs
        peer = ec.EllipticCurvePublicNumbers(
            int.from_bytes(b64u_dec(eph["x"]), "big"), int.from_bytes(b64u_dec(eph["y"]), "big"), ec.SECP256R1()
        ).public_key()
        shared = shop_priv.exchange(ec.ECDH(), peer)
        key = HKDF(algorithm=hashes.SHA256(), length=32, salt=b"", info=b"printhub-bridge-v1").derive(shared)
        iv = b64u_dec(enc["iv"])
        assert len(iv) == 12
        assert AESGCM(key).decrypt(iv, relayed, None) == plain

        ws.send_json({"type": "upload_ack", "id": start["id"], "token": "PB-7777"})
        t.join(timeout=5)
        assert result["resp"].status_code == 200
        assert result["resp"].json() == {"ok": True, "token": "PB-7777"}


# ---------------------------------------------------------------- PH concurrency / caching regressions
def test_concurrent_customer_page_config_and_status_polls_never_exhaust_pool():
    """Regression: /b/{slug} and /b/{slug}/status hold a request session and used to open nested
    SessionLocal() connections inside build_app_config(), exhausting the 5+10 SQLite QueuePool
    under concurrent customer polls (30s waits -> 500s)."""
    import threading
    from concurrent.futures import ThreadPoolExecutor
    import app.main as m

    rate_limiter.clear()
    _, slug, _ = _make_shop("concurrency-pool@shop.in", "Concurrency Pool")
    paths = [f"/b/{slug}", "/config/app", f"/b/{slug}/status"]
    codes: list[int] = []
    lock = threading.Lock()

    def hit(i: int) -> None:
        code = c.get(paths[i % len(paths)]).status_code
        with lock:
            codes.append(code)

    with ThreadPoolExecutor(max_workers=32) as ex:
        list(ex.map(hit, range(32 * 6)))
    bad = [x for x in codes if x not in (200, 503)]
    assert not bad, f"{len(bad)} failed responses under concurrency: {sorted(set(bad))}"
    assert len(codes) == 192
    if m.IS_SQLITE:
        from sqlalchemy.pool import QueuePool
        assert not isinstance(m.engine.pool, QueuePool), "SQLite must not use a limited QueuePool"


def test_platform_config_cache_invalidated_by_admin_patch(monkeypatch):
    import app.main as m

    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    _reset_platform_config()
    try:
        assert c.get("/config/app").json()["announcement_banner"] == ""
        assert m._platform_cache is not None  # served from cache afterwards
        r = c.patch("/api/v1/admin/config", headers=h, json={"announcement_banner": "Cache bust check"})
        assert r.status_code == 200, r.text
        assert c.get("/config/app").json()["announcement_banner"] == "Cache bust check"
    finally:
        _reset_platform_config()
    assert c.get("/config/app").json()["announcement_banner"] == ""


def test_gzip_and_cache_headers_on_customer_page_and_assets():
    rate_limiter.clear()
    _, slug, _ = _make_shop("gzip-headers@shop.in", "Gzip Headers")
    r = c.get(f"/b/{slug}", headers={"Accept-Encoding": "gzip"})
    assert r.status_code in (200, 503)
    assert r.headers.get("content-encoding") == "gzip"
    assert r.headers.get("cache-control") == "no-store"
    assert c.get("/config/app").headers.get("cache-control") == "public, max-age=3600"
    assert c.get(f"/b/{slug}/status").headers.get("cache-control") == "no-store"
    assert "max-age=86400" in c.get("/favicon.ico").headers.get("cache-control", "")
    assert "max-age=86400" in c.get("/b/sample-ad.mp4").headers.get("cache-control", "")


def test_template_cache_reloads_when_file_changes(tmp_path):
    import os
    import app.main as m

    f = tmp_path / "tpl.html"
    f.write_text("one")
    assert m._read_cached_text(str(f)) == "one"
    assert m._read_cached_text(str(f)) == "one"
    f.write_text("two!")
    os.utime(f, ns=(f.stat().st_atime_ns, f.stat().st_mtime_ns + 1_000_000))
    assert m._read_cached_text(str(f)) == "two!"


def test_refresh_token_rotation_is_single_use_under_concurrency():
    from concurrent.futures import ThreadPoolExecutor

    rate_limiter.clear()
    r = c.post("/auth/register", json={"email": "refresh-race@shop.in", "password": "password123",
                                      "shop_name": "Refresh Race"})
    assert r.status_code == 201, r.text
    rt = r.json()["refresh_token"]
    with ThreadPoolExecutor(max_workers=6) as ex:
        results = list(ex.map(lambda _: c.post("/auth/refresh", json={"refresh_token": rt}).status_code, range(6)))
    assert results.count(200) == 1, results
    assert all(x in (200, 401) for x in results), results



def test_admin_sample_ads_preview_controls_customer_pages(monkeypatch):
    """Sample ads preview is an Admin-only global switch: default OFF, toggled via admin config,
    reflected in /config/app, /b/{slug} and /b/{slug}/status, ignoring shop branding."""
    tok = _admin_token(monkeypatch)
    c.cookies.clear()
    h = auth(tok)
    _reset_platform_config()
    try:
        assert c.get("/api/v1/admin/config", headers=h).json()["sample_ads_preview"] is False
        assert c.get("/config/app").json()["sample_ads_preview"] is False
        shop_tok = _register_and_token("sample-ads-admin@example.com")
        slug = c.post("/bridge/channel", headers=auth(shop_tok), json={
            "shop_name": "Sample Ads Shop",
            "branding": {"shopMode": True, "sampleAdsEnabled": True, "sampleAdsPreview": True},
        }).json()["slug"]
        assert "let SAMPLE_ADS=false;" in c.get(f"/b/{slug}").text
        assert c.get(f"/b/{slug}/status").json()["config"]["sampleAdsEnabled"] is False

        r = c.patch("/api/v1/admin/config", headers=h, json={"sample_ads_preview": True})
        assert r.status_code == 200, r.text
        assert r.json()["sample_ads_preview"] is True
        assert c.get("/api/v1/admin/config", headers=h).json()["sample_ads_preview"] is True
        assert c.get("/config/app").json()["sample_ads_preview"] is True
        assert "let SAMPLE_ADS=true;" in c.get(f"/b/{slug}").text
        assert c.get(f"/b/{slug}/status").json()["config"]["sampleAdsEnabled"] is True

        # partial patch of other flags leaves it alone; validation
        assert c.patch("/api/v1/admin/config", headers=h, json={"maintenance_mode": False}).json()["sample_ads_preview"] is True
        assert c.patch("/api/v1/admin/config", headers=h, json={"sample_ads_preview": None}).status_code == 422
        assert c.patch("/api/v1/admin/config", headers=h, json={"sample_ads_preview": "maybe"}).status_code == 422
        assert c.patch("/api/v1/admin/config", json={"sample_ads_preview": False}).status_code == 401

        # admin switches it off -> customer page hides sample ads even though branding says on
        assert c.patch("/api/v1/admin/config", headers=h, json={"sample_ads_preview": False}).json()["sample_ads_preview"] is False
        assert "let SAMPLE_ADS=false;" in c.get(f"/b/{slug}").text
        assert c.get(f"/b/{slug}/status").json()["config"]["sampleAdsEnabled"] is False
        assert c.get("/config/app").json()["sample_ads_preview"] is False
    finally:
        _reset_platform_config()


def test_sample_admin_account_seeded_for_non_production(monkeypatch):
    """Startup seeds the documented sample admin into admin_accounts outside production when no
    PRINTHUB_ADMIN_* env vars are set, and never overwrites an admin changed from the panel."""
    import app.main as m
    monkeypatch.delenv("PRINTHUB_ENV", raising=False)
    monkeypatch.delenv("PRINTHUB_ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("PRINTHUB_ADMIN_PASSWORD", raising=False)
    rate_limiter.clear()
    _reset_admin_account()
    try:
        m._seed_sample_admin_account()
        with m.SessionLocal() as s:
            row = s.get(m.AdminAccount, 1)
            assert row is not None and row.email == m.ADMIN_DEV_EMAIL
        assert c.post("/api/v1/admin/login", json={"email": m.ADMIN_DEV_EMAIL, "password": m.ADMIN_DEV_PASSWORD}).status_code == 200
        c.cookies.clear()
        # production never accepts the untouched sample admin
        monkeypatch.setenv("PRINTHUB_ENV", "production")
        assert c.post("/api/v1/admin/login", json={"email": m.ADMIN_DEV_EMAIL, "password": m.ADMIN_DEV_PASSWORD}).status_code == 503
        monkeypatch.delenv("PRINTHUB_ENV", raising=False)
        # an admin changed from the Admin panel is not overwritten by re-seeding
        with m.SessionLocal() as s:
            row = s.get(m.AdminAccount, 1)
            row.email = "changed-admin@printhub.in"
            row.password_hash = m.hash_pw("Changed-Pass-1")
            s.commit()
        m._seed_sample_admin_account()
        with m.SessionLocal() as s:
            row = s.get(m.AdminAccount, 1)
            assert row.email == "changed-admin@printhub.in" and m.check_pw("Changed-Pass-1", row.password_hash)
        # production startup does not seed
        _reset_admin_account()
        monkeypatch.setenv("PRINTHUB_ENV", "production")
        m._seed_sample_admin_account()
        with m.SessionLocal() as s:
            assert s.get(m.AdminAccount, 1) is None
    finally:
        monkeypatch.delenv("PRINTHUB_ENV", raising=False)
        _reset_admin_account()
        m._seed_sample_admin_account()


def test_bridge_auto_delete_policy_reaches_customer_page_and_status():
    """Auto-delete privacy policy flows from shop bridge branding to customer HTML & /status JSON."""
    token = _register_and_token("autodel@example.com")
    h = auth(token)
    r = c.post(
        "/bridge/channel",
        headers=h,
        json={"shop_name": "Privacy Xerox", "branding": {"autoDeletePolicy": "1h"}},
    )
    assert r.status_code == 200
    slug = r.json()["slug"]
    page = c.get(f"/b/{slug}").text
    assert 'let AUTO_DELETE_POLICY="1h";' in page
    assert 'id="privacyBadge"' in page
    st = c.get(f"/b/{slug}/status").json()
    assert st["config"]["autoDeletePolicy"] == "1h"

    # Unknown value safely normalizes to "off"
    r2 = c.post(
        "/bridge/channel",
        headers=h,
        json={"shop_name": "Privacy Xerox", "branding": {"autoDeletePolicy": "bogus"}},
    )
    assert r2.status_code == 200
    assert c.get(f"/b/{slug}/status").json()["config"]["autoDeletePolicy"] == "off"


# ---------------------------------------------------------------- releases
def test_latest_release_manifest():
    r = c.get("/api/releases/latest")
    assert r.status_code == 200, r.text
    d = r.json()
    assert set(d) >= {"version", "released_at", "title", "notes", "downloads", "download_page_url", "mandatory"}
    assert isinstance(d["version"], str) and d["version"] and not d["version"].startswith("v")
    assert isinstance(d["notes"], list) and d["notes"] and all(isinstance(n, str) and n for n in d["notes"])
    assert d["download_page_url"] == "/download"
    assert isinstance(d["mandatory"], bool)
    mac = d["downloads"]["macos"]
    assert mac is None or (mac["url"] and mac["filename"].endswith(".dmg"))
    win = d["downloads"]["windows"]
    assert win is None or (win["url"] and win["filename"])
    assert r.headers.get("cache-control") == "no-store"


def test_latest_release_env_override_and_fallback(monkeypatch, tmp_path):
    custom = tmp_path / "releases.json"
    custom.write_text(json.dumps({
        "version": "v9.9.0",
        "released_at": "2027-01-01",
        "title": "PrintHub v9.9.0 — Test",
        "notes": ["One", "Two"],
        "downloads": {
            "macos": {"url": "/downloads/PrintHub-9.9.0-macos.dmg", "filename": "PrintHub-9.9.0-macos.dmg"},
            "windows": None,
        },
        "download_page_url": "/download",
        "mandatory": False,
    }), encoding="utf-8")
    monkeypatch.setenv("PRINTHUB_RELEASES_FILE", str(custom))
    d = c.get("/api/releases/latest").json()
    assert d["version"] == "9.9.0"
    assert d["notes"] == ["One", "Two"]
    assert d["downloads"]["macos"]["filename"] == "PrintHub-9.9.0-macos.dmg"
    assert d["downloads"]["windows"] is None

    # Broken override file falls back safely (bundled releases.json), never a 500.
    bad = tmp_path / "broken.json"
    bad.write_text("{not json", encoding="utf-8")
    monkeypatch.setenv("PRINTHUB_RELEASES_FILE", str(bad))
    r = c.get("/api/releases/latest")
    assert r.status_code == 200
    assert r.json()["version"]

    monkeypatch.setenv("PRINTHUB_RELEASES_FILE", str(tmp_path / "missing.json"))
    assert c.get("/api/releases/latest").status_code == 200


def test_bridge_customer_page_price_preview_and_pricing_off():
    tok = _register_and_token("pricepreview@example.com")
    hdr = auth(tok)
    r = c.post(
        "/bridge/channel",
        json={
            "shop_name": "Sharma Xerox",
            "preferred_slug": "sharma-xerox-price",
            "branding": {
                "shopMode": True,
                "pricingEnabled": True,
                "bwRate": 2,
                "colourRate": 10,
                "bwDuplexRate": 3,
                "colourDuplexRate": 16,
                "minimumOrder": 10,
                "services": [
                    {"id": "lamination", "name": "Lamination", "price": 20, "unit": "sheet"},
                    {"id": "custom_help", "name": "Form help", "price": 0, "unit": "form"},
                ],
            },
        },
        headers=hdr,
    )
    assert r.status_code == 200, r.text
    slug = r.json()["slug"]

    ticket = c.post("/bridge/ws-ticket", headers=hdr).json()["ticket"]
    dummy_jwk = {"kty": "EC", "crv": "P-256", "x": "AAAA", "y": "BBBB"}
    with c.websocket_connect("/bridge/ws") as ws:
        ws.send_json({"type": "auth", "ticket": ticket})
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"type": "crypto", "ecdhPublicJwk": dummy_jwk})
        assert ws.receive_json()["type"] == "crypto_ack"

        page_on = c.get(f"/b/{slug}")
        assert page_on.status_code == 200
        assert "estItems" in page_on.text
        assert "Final amount confirmed at counter" in page_on.text
        assert '"bw": 2' in page_on.text or '"bw":2' in page_on.text
        assert "price at counter" in page_on.text

        # Turn pricing off -> RATES must be null
        r2 = c.post(
            "/bridge/channel",
            json={
                "shop_name": "Sharma Xerox",
                "preferred_slug": slug,
                "branding": {
                    "shopMode": True,
                    "pricingEnabled": False,
                    "bwRate": 2,
                    "services": [{"id": "lamination", "name": "Lamination", "price": 20}],
                },
            },
            headers=hdr,
        )
        assert r2.status_code == 200, r2.text
        page_off = c.get(f"/b/{slug}")
        assert page_off.status_code == 200
        assert "let RATES=null;" in page_off.text


def test_bridge_customer_page_includes_language_switcher():
    from pathlib import Path
    html = (Path(__file__).resolve().parent.parent / "app" / "bridge_customer.html").read_text(encoding="utf-8")
    assert 'id="langSel"' in html
    assert "window.phApplyLang" in html
    for code in ("en", "hi", "te", "ta", "kn", "ml", "mr", "bn"):
        assert f'value="{code}"' in html


def test_desktop_i18n_dictionaries_have_complete_key_parity():
    import json
    from pathlib import Path
    locales_dir = Path(__file__).resolve().parents[2] / "desktop" / "src" / "i18n" / "locales"
    en = json.loads((locales_dir / "en.json").read_text(encoding="utf-8"))
    en_keys = set(en.keys())
    assert len(en_keys) > 300
    for code in ("hi", "te", "ta", "kn", "ml", "mr", "bn"):
        d = json.loads((locales_dir / f"{code}.json").read_text(encoding="utf-8"))
        assert set(d.keys()) == en_keys, f"{code}.json key mismatch"
        assert all(isinstance(v, str) and v.strip() for v in d.values()), f"empty value in {code}.json"


NEW_AD_SLOTS = {
    "website_download": "responsive",
    "desktop_update_download": "compact",
    "desktop_about_card": "compact-static",
    "queue_display_idle": "sponsor-strip",
}


def _clear_ad_env(monkeypatch):
    for key in (
        "PRINTHUB_ADS_ENABLED", "PRINTHUB_ADS_MIN_SHOPS", "PRINTHUB_ADS_ACTIVE_DAYS", "PRINTHUB_ADS_MIN_SHOPS_GATE",
    ):
        monkeypatch.delenv(key, raising=False)
    for k in ("CUSTOMER_WAITING_VIDEO", "CUSTOMER_WAITING_RECT", "CUSTOMER_QR_FOOTER", "DESKTOP_SIDEBAR_CARD",
              "WEBSITE_PAGES", "WEBSITE_DOWNLOAD", "DESKTOP_UPDATE_DOWNLOAD", "DESKTOP_ABOUT_CARD", "QUEUE_DISPLAY_IDLE"):
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{k}_ENABLED", raising=False)
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{k}_UNIT_ID", raising=False)


def test_new_ad_slots_default_off(monkeypatch):
    _clear_ad_env(monkeypatch)
    data = c.get("/config/app").json()
    assert data["ads_enabled"] is False
    for name, fmt in NEW_AD_SLOTS.items():
        expected = {"enabled": False, "format": fmt, "unit_id": ""}
        got = dict(data["slots"][name])
        for k in ("network", "gam_path", "gam_size"):
            got.pop(k, None)
        assert got == expected
    # A unit id alone never turns a slot on while ads are globally off
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_DOWNLOAD_UNIT_ID", "ca-pub-9/download")
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "0")
    data = c.get("/config/app").json()
    assert data["ads_enabled"] is False
    for name in NEW_AD_SLOTS:
        assert data["slots"][name]["enabled"] is False


def test_new_ad_slots_on_when_ads_enabled(monkeypatch):
    _clear_ad_env(monkeypatch)
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_DOWNLOAD_UNIT_ID", "ca-pub-9/download")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_UPDATE_DOWNLOAD_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_UPDATE_DOWNLOAD_GAM_PATH", "/1234567/update")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_QUEUE_DISPLAY_IDLE_UNIT_ID", "ca-pub-9/queue")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_QUEUE_DISPLAY_IDLE_ENABLED", "0")
    data = c.get("/config/app").json()
    assert data["ads_enabled"] is True
    assert data["slots"]["website_download"] == {"enabled": True, "format": "responsive", "unit_id": "ca-pub-9/download"}
    assert data["slots"]["desktop_update_download"]["enabled"] is True
    # Explicit _ENABLED=0 switches one slot off even with a unit id
    assert data["slots"]["queue_display_idle"]["enabled"] is False
    # No unit id and no explicit enable -> stays off
    assert data["slots"]["desktop_about_card"]["enabled"] is False
    # Existing slots are untouched
    assert data["slots"]["website_pages"]["enabled"] is False


def test_customer_video_interstitial_requires_platform_shop_and_slot(monkeypatch):
    from app.main import BridgeChannel, SessionLocal, User
    _clear_ad_env(monkeypatch)
    rate_limiter.clear()
    email = "interstitial@shop.in"
    r = c.post("/auth/register", json={"email": email, "password": "Password123!", "shop_name": "Interstitial Prints"})
    assert r.status_code == 201, r.text
    tok = r.json()["access_token"]
    slug = "interstitial-test"
    with SessionLocal() as s:
        u = s.query(User).filter(User.shop_name == "Interstitial Prints").one()
        s.add(BridgeChannel(user_id=u.id, slug=slug, shop_name="Interstitial Prints"))
        s.commit()
        uid = u.id

    def flags():
        with SessionLocal() as s:
            return _read_flags(s)

    def _read_flags(s):
        from app.main import _bridge_customer_config
        ch = s.query(BridgeChannel).filter(BridgeChannel.slug == slug).one()
        ads = _bridge_customer_config(s, ch)["ads"]
        status = c.get(f"/b/{slug}/status").json()
        assert status["ads"]["interstitialEnabled"] == ads["interstitialEnabled"]
        page = c.get(f"/b/{slug}").text
        assert '"interstitialEnabled": ' + ("true" if ads["interstitialEnabled"] else "false") in page
        return ads

    def set_shop(enabled):
        with SessionLocal() as s:
            u = s.get(User, uid)
            u.features_json = json.dumps({"ads_enabled": enabled})
            s.commit()

    # Default: everything off
    assert flags()["interstitialEnabled"] is False

    # Platform on, but the video slot is not configured
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    assert flags()["interstitialEnabled"] is False

    # Platform on + shop on + slot on
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_UNIT_ID", "ca-pub-9/video")
    ads = flags()
    assert ads["interstitialEnabled"] is True
    assert ads["adsEnabled"] is True and ads["shopAdsEnabled"] is True
    assert ads["slots"]["customer_waiting_video"]["unit_id"] == "ca-pub-9/video"

    # Slot explicitly disabled
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_ENABLED", "0")
    assert flags()["interstitialEnabled"] is False

    # Slot enabled without a unit id -> interstitial on, sample-style video
    monkeypatch.delenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_UNIT_ID")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_CUSTOMER_WAITING_VIDEO_ENABLED", "1")
    ads = flags()
    assert ads["interstitialEnabled"] is True
    assert ads["slots"]["customer_waiting_video"]["unit_id"] == ""

    # Shop feature off
    set_shop(False)
    ads = flags()
    assert ads["interstitialEnabled"] is False
    assert ads["shopAdsEnabled"] is False
    assert c.get("/me", headers=auth(tok)).json()["features"]["ads_enabled"] is False

    # Platform off
    set_shop(True)
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "0")
    assert flags()["interstitialEnabled"] is False

    from pathlib import Path
    local = (Path(__file__).resolve().parents[2] / "desktop" / "src-tauri" / "src" / "customer_upload.html").read_text()
    bridge = (Path(__file__).resolve().parents[1] / "app" / "bridge_customer.html").read_text()
    for page in (local, bridge):
        assert "function interstitialRealSlot()" in page
        assert "const realSlot=interstitialRealSlot();" in page


# --- Customer offline, customer history and website mid-page ad slots ---
import pytest as _pytest


@_pytest.mark.parametrize("slot,fmt", [
    ("customer_offline", "300x250"),
    ("customer_history", "compact-static"),
    ("website_midpage", "responsive"),
])
def test_offline_history_midpage_ad_default_off(monkeypatch, slot, fmt):
    _clear_ad_env(monkeypatch)
    env = f"PRINTHUB_AD_SLOT_{slot.upper()}"
    monkeypatch.delenv(env + "_ENABLED", raising=False)
    monkeypatch.delenv(env + "_UNIT_ID", raising=False)
    data = c.get("/config/app").json()
    assert data["ads_enabled"] is False
    assert data["slots"][slot] == {"enabled": False, "format": fmt, "unit_id": ""}

    # Even with the platform ads switch on, an unconfigured slot stays off.
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    assert c.get("/config/app").json()["slots"][slot]["enabled"] is False

    # Configuring the slot does not enable it while ads are globally off.
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "0")
    monkeypatch.setenv(env + "_ENABLED", "1")
    monkeypatch.setenv(env + "_UNIT_ID", "ca-pub-9/" + slot)
    assert c.get("/config/app").json()["slots"][slot]["enabled"] is False


@_pytest.mark.parametrize("slot,fmt", [
    ("customer_offline", "300x250"),
    ("customer_history", "compact-static"),
    ("website_midpage", "responsive"),
])
def test_offline_history_midpage_ad_on_when_ads_enabled(monkeypatch, slot, fmt):
    _clear_ad_env(monkeypatch)
    for name in ("CUSTOMER_OFFLINE", "CUSTOMER_HISTORY", "WEBSITE_MIDPAGE"):
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{name}_ENABLED", raising=False)
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{name}_UNIT_ID", raising=False)
    env = f"PRINTHUB_AD_SLOT_{slot.upper()}"
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv(env + "_UNIT_ID", "ca-pub-9/" + slot)
    data = c.get("/config/app").json()
    assert data["ads_enabled"] is True
    assert data["slots"][slot] == {"enabled": True, "format": fmt, "unit_id": "ca-pub-9/" + slot}
    # Each slot is independent of the others, including website_pages.
    for other, value in data["slots"].items():
        if other != slot:
            assert value["enabled"] is False, other

    monkeypatch.delenv(env + "_UNIT_ID")
    monkeypatch.setenv(env + "_ENABLED", "1")
    assert c.get("/config/app").json()["slots"][slot]["enabled"] is True

    monkeypatch.setenv(env + "_UNIT_ID", "ca-pub-9/" + slot)
    monkeypatch.setenv(env + "_ENABLED", "0")
    assert c.get("/config/app").json()["slots"][slot]["enabled"] is False


# --- PH-70: website_help slot and Google Ad Manager desktop slots ---
GAM_TEST_SLOTS = ["desktop_sidebar_card", "desktop_about_card", "desktop_update_download", "queue_display_idle"]


def _clear_gam_env(monkeypatch):
    for slot in GAM_TEST_SLOTS:
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{slot.upper()}_GAM_PATH", raising=False)
        monkeypatch.delenv(f"PRINTHUB_AD_SLOT_{slot.upper()}_GAM_SIZE", raising=False)


def test_website_help_slot_default_off_and_on(monkeypatch):
    _clear_ad_env(monkeypatch)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_HELP_ENABLED", raising=False)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_HELP_UNIT_ID", raising=False)
    assert c.get("/config/app").json()["slots"]["website_help"] == {"enabled": False, "format": "responsive", "unit_id": ""}
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_HELP_UNIT_ID", "ca-pub-9/help")
    data = c.get("/config/app").json()
    assert data["slots"]["website_help"]["enabled"] is True
    for other, value in data["slots"].items():
        if other != "website_help":
            assert value["enabled"] is False, other


def test_gam_slots_default_off(monkeypatch):
    _clear_ad_env(monkeypatch)
    _clear_gam_env(monkeypatch)
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    slots = c.get("/config/app").json()["slots"]
    for slot in GAM_TEST_SLOTS:
        assert slots[slot]["network"] == "gam"
        assert slots[slot]["gam_path"] == ""
        assert slots[slot]["enabled"] is False


def test_gam_slot_on_with_path_and_never_adsense(monkeypatch):
    _clear_ad_env(monkeypatch)
    _clear_gam_env(monkeypatch)
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_GAM_PATH", "/1234567/printhub_sidebar")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_GAM_SIZE", "320x50")
    # An AdSense unit id alone must never turn a desktop slot on.
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_ABOUT_CARD_UNIT_ID", "ca-pub-9/about")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_ABOUT_CARD_ENABLED", "1")
    slots = c.get("/config/app").json()["slots"]
    side = slots["desktop_sidebar_card"]
    assert side["enabled"] is True
    assert side["network"] == "gam"
    assert side["gam_path"] == "/1234567/printhub_sidebar"
    assert side["gam_size"] == "320x50"
    assert slots["desktop_about_card"]["enabled"] is False
    assert slots["desktop_about_card"]["network"] == "gam"

    monkeypatch.setenv("PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_ENABLED", "0")
    assert c.get("/config/app").json()["slots"]["desktop_sidebar_card"]["enabled"] is False
    monkeypatch.delenv("PRINTHUB_AD_SLOT_DESKTOP_SIDEBAR_CARD_ENABLED")

    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "0")
    assert c.get("/config/app").json()["slots"]["desktop_sidebar_card"]["enabled"] is False


def test_gam_invalid_path_rejected(monkeypatch):
    _clear_ad_env(monkeypatch)
    _clear_gam_env(monkeypatch)
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_QUEUE_DISPLAY_IDLE_GAM_PATH", "javascript:alert(1)")
    slot = c.get("/config/app").json()["slots"]["queue_display_idle"]
    assert slot["gam_path"] == ""
    assert slot["enabled"] is False
    assert slot["gam_size"] == "728x90"


def test_admin_gam_slot_settings(monkeypatch):
    _clear_ad_env(monkeypatch)
    _clear_gam_env(monkeypatch)
    tok = _admin_token(monkeypatch)
    h = {"Authorization": f"Bearer {tok}"}
    c.cookies.clear()
    assert c.patch("/api/v1/admin/ads", json={"slots": {"desktop_about_card": {"network": "gam", "gam_path": "/7654321/about"}}}).status_code == 401
    bad = c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"desktop_about_card": {"network": "adsense"}}})
    assert bad.status_code == 422
    bad = c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"website_pages": {"gam_path": "/1/x"}}})
    assert bad.status_code == 422
    bad = c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"desktop_about_card": {"gam_path": "not a path"}}})
    assert bad.status_code == 422
    bad = c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"desktop_about_card": {"gam_size": "1x1"}}})
    assert bad.status_code == 422
    ok = c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"queue_display_idle": {"network": "gam", "gam_path": "/7654321/queue", "gam_size": "468x60"}}})
    assert ok.status_code == 200, ok.text
    assert ok.json()["gam_slots"]["queue_display_idle"]["gam_path"] == "/7654321/queue"
    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    slot = c.get("/config/app").json()["slots"]["queue_display_idle"]
    assert slot["enabled"] is True and slot["gam_size"] == "468x60" and slot["network"] == "gam"
    c.patch("/api/v1/admin/ads", headers=h, json={"slots": {"queue_display_idle": {"gam_path": ""}}})
    assert c.get("/config/app").json()["slots"]["queue_display_idle"]["enabled"] is False


def test_config_app_cache_headers():
    r = c.get("/config/app")
    assert r.status_code == 200
    assert r.headers["cache-control"] == "public, max-age=3600"
    etag = r.headers["etag"]
    again = c.get("/config/app", headers={"If-None-Match": etag})
    assert again.status_code == 304


def test_website_shop_page_ad_slot(monkeypatch):
    _clear_ad_env(monkeypatch)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_SHOP_PAGE_ENABLED", raising=False)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_SHOP_PAGE_UNIT_ID", raising=False)
    d = c.get("/config/app").json()
    assert d["slots"]["website_shop_page"]["enabled"] is False
    assert d["slots"]["website_shop_page"]["format"] == "responsive"

    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_SHOP_PAGE_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_SHOP_PAGE_UNIT_ID", "ca-pub-999/shop")
    d2 = c.get("/config/app").json()
    assert d2["slots"]["website_shop_page"]["enabled"] is True
    assert d2["slots"]["website_shop_page"]["unit_id"] == "ca-pub-999/shop"


def test_website_templates_ad_slot(monkeypatch):
    _clear_ad_env(monkeypatch)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_ENABLED", raising=False)
    monkeypatch.delenv("PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_UNIT_ID", raising=False)
    d = c.get("/config/app").json()
    assert d["slots"]["website_templates"] == {"enabled": False, "format": "responsive", "unit_id": ""}

    monkeypatch.setenv("PRINTHUB_ADS_ENABLED", "1")
    assert c.get("/config/app").json()["slots"]["website_templates"]["enabled"] is False

    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_ENABLED", "1")
    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_UNIT_ID", "ca-pub-999/templates")
    d2 = c.get("/config/app").json()
    assert d2["slots"]["website_templates"] == {
        "enabled": True, "format": "responsive", "unit_id": "ca-pub-999/templates"
    }

    monkeypatch.setenv("PRINTHUB_AD_SLOT_WEBSITE_TEMPLATES_ENABLED", "0")
    assert c.get("/config/app").json()["slots"]["website_templates"]["enabled"] is False

    from app.main import admin_ads_status
    assert admin_ads_status()["website_slots"]["website_templates"] == {
        "enabled": False, "unit_id": "ca-pub-999/templates"
    }


def test_customer_templates_website_url(monkeypatch):
    from app.main import _customer_website_url
    monkeypatch.delenv("PRINTHUB_WEBSITE_URL", raising=False)
    monkeypatch.delenv("VITE_WEBSITE_URL", raising=False)
    assert _customer_website_url() == "https://printhub.app"
    monkeypatch.setenv("PRINTHUB_WEBSITE_URL", "https://print.example.com/")
    assert _customer_website_url() == "https://print.example.com"
    monkeypatch.setenv("PRINTHUB_WEBSITE_URL", "javascript:alert(1)")
    assert _customer_website_url() == "https://printhub.app"


def test_public_shop_profile_privacy_and_caching():
    reg = c.post("/auth/register", json={
        "email": "pubshop1@example.com",
        "password": "Password123!",
        "display_name": "Ravi Kumar",
        "shop_name": "Ravi Xerox & Prints",
    })
    assert reg.status_code == 201, reg.text
    tok = reg.json()["access_token"]
    hdr = {"Authorization": f"Bearer {tok}"}

    # Defaults to disabled
    me_prof = c.get("/me/public-shop", headers=hdr)
    assert me_prof.status_code == 200
    assert me_prof.json()["enabled"] is False

    # Not reachable publicly while disabled
    assert c.get("/public/shops/ravi-xerox-hyd").status_code == 404

    # Enable with opted-in fields only
    put = c.put("/me/public-shop", headers=hdr, json={
        "enabled": True,
        "slug": "ravi-xerox-hyd",
        "display_name": "Ravi Xerox & Prints",
        "address": "Main Road, Ameerpet, Hyderabad",
        "timings": "Mon-Sat 9:00 AM - 9:00 PM",
        "phone": "9876543210",
        "whatsapp": "9876543210",
        "maps_url": "https://maps.google.com/?q=Ameerpet",
        "services": [
            {"id": "photocopy", "name": "Photocopy", "price": 2, "unit": "page"},
            {"id": "lamination", "name": "Lamination", "price": 30, "unit": "sheet"},
        ],
        "noindex": True,
    })
    assert put.status_code == 200, put.text

    pub = c.get("/public/shops/ravi-xerox-hyd")
    assert pub.status_code == 200
    assert pub.headers["cache-control"] == "public, max-age=3600"
    etag = pub.headers["etag"]
    assert etag
    data = pub.json()
    assert data["display_name"] == "Ravi Xerox & Prints"
    assert data["noindex"] is True
    assert len(data["services"]) == 2
    # Must never leak private account fields
    for forbidden in ("user_id", "email", "password_hash", "account_status", "features"):
        assert forbidden not in data

    # Conditional 304 Not Modified
    not_mod = c.get("/public/shops/ravi-xerox-hyd", headers={"If-None-Match": etag})
    assert not_mod.status_code == 304

    # Disable again -> 404 immediately
    put_off = c.put("/me/public-shop", headers=hdr, json={
        "enabled": False,
        "slug": "ravi-xerox-hyd",
        "display_name": "Ravi Xerox & Prints",
    })
    assert put_off.status_code == 200
    assert c.get("/public/shops/ravi-xerox-hyd").status_code == 404


def test_public_shop_slug_validation_and_uniqueness():
    r1 = c.post("/auth/register", json={
        "email": "slugowner1@example.com", "password": "Password123!", "shop_name": "Shop One",
    })
    r2 = c.post("/auth/register", json={
        "email": "slugowner2@example.com", "password": "Password123!", "shop_name": "Shop Two",
    })
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    h2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}

    # Reserved slug rejected
    assert c.put("/me/public-shop", headers=h1, json={"enabled": True, "slug": "admin"}).status_code == 422
    assert c.put("/me/public-shop", headers=h1, json={"enabled": True, "slug": "download"}).status_code == 422
    # Bad characters / short slug rejected
    assert c.put("/me/public-shop", headers=h1, json={"enabled": True, "slug": "a!"}).status_code == 422
    # Invalid maps URL rejected
    assert c.put("/me/public-shop", headers=h1, json={
        "enabled": True, "slug": "shop-one-ok", "maps_url": "javascript:alert(1)",
    }).status_code == 422

    # Owner 1 claims slug
    assert c.put("/me/public-shop", headers=h1, json={"enabled": True, "slug": "shop-one-ok"}).status_code == 200
    # Owner 2 cannot steal the same slug
    assert c.put("/me/public-shop", headers=h2, json={"enabled": True, "slug": "shop-one-ok"}).status_code == 409


def test_referral_rules_and_founding_partner(monkeypatch):
    r0 = c.post("/auth/register", json={
        "email": "referrer@example.com", "password": "Password123!", "shop_name": "Star Prints",
    })
    assert r0.status_code == 201
    h0 = {"Authorization": f"Bearer {r0.json()['access_token']}"}

    ref_info = c.get("/me/referral", headers=h0).json()
    code = ref_info["referral_code"]
    assert code.startswith("PH") and len(code) >= 8
    assert ref_info["referral_count"] == 0
    assert ref_info["founding_partner"] is False

    # Self-referral rejected
    assert c.post("/me/referral/claim", headers=h0, json={"code": code}).status_code == 400
    # Unknown code rejected
    assert c.post("/me/referral/claim", headers=h0, json={"code": "PHUNKNOWN"}).status_code == 404

    # Shop 1 registers with referral code directly
    r1 = c.post("/auth/register", json={
        "email": "ref1@example.com", "password": "Password123!", "shop_name": "Ref Shop 1", "referral_code": code,
    })
    assert r1.status_code == 201
    h1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
    # Cannot claim a second time
    assert c.post("/me/referral/claim", headers=h1, json={"code": code}).status_code == 409

    # Shop 2 and Shop 3 claim via /me/referral/claim
    for i in (2, 3):
        ri = c.post("/auth/register", json={
            "email": f"ref{i}@example.com", "password": "Password123!", "shop_name": f"Ref Shop {i}",
        })
        hi = {"Authorization": f"Bearer {ri.json()['access_token']}"}
        assert c.post("/me/referral/claim", headers=hi, json={"code": code}).status_code == 200

    # Referrer now has 3 referrals -> Founding Partner badge unlocked!
    ref_after = c.get("/me/referral", headers=h0).json()
    assert ref_after["referral_count"] == 3
    assert ref_after["founding_partner"] is True

    # Admin overview lists top referrers
    adm_tok = _admin_token(monkeypatch)
    ov = c.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {adm_tok}"}).json()
    top = ov.get("top_referrers", [])
    match = [x for x in top if x["referral_code"] == code]
    assert len(match) == 1
    assert match[0]["referral_count"] == 3
    assert match[0]["founding_partner"] is True


def test_bridge_customer_page_passes_shop_to_templates_and_opens_receipt():
    """Template links on the cloud customer page carry the public bridge slug, and ?receipt= shows the receipt."""
    import os

    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app", "bridge_customer.html")
    with open(path, encoding="utf-8") as f:
        html = f.read()
    assert "sendto='+encodeURIComponent(TOKEN)" in html
    assert "get('receipt')" in html
    assert "showReceipt([{name:'From template',token:tok}],'',{copies:1" in html

    tok = _register_and_token("bridge-templates-link@example.com")
    hdr = {"Authorization": f"Bearer {tok}"}
    ch = c.post("/bridge/channel", headers=hdr, json={"shop_name": "Template Link Shop"}).json()
    ticket = c.post("/bridge/ws-ticket", headers=hdr).json()["ticket"]
    with c.websocket_connect("/bridge/ws") as ws:
        ws.send_json({"type": "auth", "ticket": ticket})
        assert ws.receive_json()["type"] == "hello"
        ws.send_json({"type": "crypto", "ecdhPublicJwk": {"kty": "EC", "crv": "P-256", "x": "AAAA", "y": "BBBB"}})
        assert ws.receive_json()["type"] == "crypto_ack"
        page = c.get(f"/b/{ch['slug']}")
        assert page.status_code == 200
        assert "sendto='+encodeURIComponent(TOKEN)" in page.text
        assert f'const BRIDGE=' in page.text or "BRIDGE" in page.text
