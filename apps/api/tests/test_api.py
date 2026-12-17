import os, tempfile
os.environ["DATABASE_URL"] = "sqlite:///" + tempfile.mktemp(suffix=".db")
os.environ["JWT_SECRET"] = "test-secret"
from fastapi.testclient import TestClient
from app.main import app

c = TestClient(app)
def auth(t): return {"Authorization": f"Bearer {t}"}

def test_register_login_me():
    r = c.post("/auth/register", json={"email":"a@shop.in","password":"password123","shop_name":"A Prints"})
    assert r.status_code == 201, r.text
    tok = r.json()["access_token"]
    assert c.get("/me", headers=auth(tok)).json()["shop_name"] == "A Prints"
    assert c.post("/auth/register", json={"email":"a@shop.in","password":"password123"}).status_code == 409
    r2 = c.post("/auth/login", json={"email":"a@shop.in","password":"password123"})
    assert r2.status_code == 200
    assert c.post("/auth/login", json={"email":"a@shop.in","password":"wrong-pass"}).status_code == 401
    # refresh rotates
    r3 = c.post("/auth/refresh", json={"refresh_token": r2.json()["refresh_token"]})
    assert r3.status_code == 200
    assert c.post("/auth/refresh", json={"refresh_token": r2.json()["refresh_token"]}).status_code == 401

def test_link_second_account_and_login_with_it():
    tok = c.post("/auth/login", json={"email":"a@shop.in","password":"password123"}).json()["access_token"]
    r = c.post("/auth/link-identity", headers=auth(tok),
               json={"provider":"email","email":"owner2@gmail.com","password":"secondpass99"})
    assert r.status_code == 200, r.text
    emails = {i["email"] for i in r.json()["user"]["identities"]}
    assert emails == {"a@shop.in", "owner2@gmail.com"}
    # second account signs into the SAME profile
    r2 = c.post("/auth/login", json={"email":"owner2@gmail.com","password":"secondpass99"})
    assert r2.status_code == 200
    assert c.get("/me", headers=auth(r2.json()["access_token"])).json()["shop_name"] == "A Prints"

def test_devices_pairing_revoke():
    tok = c.post("/auth/login", json={"email":"a@shop.in","password":"password123"}).json()["access_token"]
    r = c.post("/devices/register", headers=auth(tok),
               json={"name":"Shop PC","platform":"Windows 11","device_public_id":"dev-shop-001","printers":[{"name":"LaserJet"}]})
    assert r.status_code == 201, r.text
    shop_id = r.json()["id"]
    # pairing code -> new computer links without password
    code = c.post("/devices/pairing-code", headers=auth(tok)).json()["code"]
    r2 = c.post("/devices/pair", json={"code":code,"name":"Home Mac","platform":"macOS","device_public_id":"dev-mac-002"})
    assert r2.status_code == 201, r2.text
    assert r2.json()["access_token"]
    # code is single-use
    assert c.post("/devices/pair", json={"code":code,"device_public_id":"dev-x-003"}).status_code == 401
    devs = c.get("/devices", headers=auth(tok)).json()["devices"]
    assert {d["name"] for d in devs} == {"Shop PC", "Home Mac"}
    mac_id = [d for d in devs if d["name"] == "Home Mac"][0]["id"]
    assert c.post(f"/devices/{mac_id}/heartbeat", headers=auth(tok), json={}).status_code == 200
    assert c.delete(f"/devices/{mac_id}", headers=auth(tok)).status_code == 200
    devs = c.get("/devices", headers=auth(tok)).json()["devices"]
    assert [d["name"] for d in devs] == ["Shop PC"]
    assert shop_id

def test_google_unconfigured_and_health():
    assert c.get("/health").json()["ok"] is True
    assert c.post("/auth/google", json={"id_token":"x"}).status_code == 503
