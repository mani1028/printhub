// PrintBridge (internal codename) — Tauri 2 desktop app.
// Local-first: documents, jobs, billing and reports stay on this computer.
// FastAPI server holds only the free account / shop registration.
// Customer QR upload runs over the shop LAN via the embedded HTTP server.
//
// NOTE: written and manually reviewed on Linux without a Rust toolchain;
// first compile happens on Windows/macOS or in GitHub Actions (see BUILD.md).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Read;
use std::net::UdpSocket;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, State};

const MAX_UPLOAD_BYTES: usize = 25 * 1024 * 1024;

// ---------------------------------------------------------------- printers
#[derive(Serialize, Clone)]
pub struct PrinterInfo {
    pub name: String,
    pub status: String,
    pub is_default: bool,
}

#[tauri::command]
fn list_printers() -> Result<Vec<PrinterInfo>, String> {
    #[cfg(target_os = "windows")]
    {
        let out = std::process::Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-Printer | Select-Object Name,PrinterStatus,Default | ConvertTo-Json -Compress",
            ])
            .output()
            .map_err(|e| format!("PowerShell Get-Printer failed: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if text.is_empty() {
            return Ok(vec![]);
        }
        let value: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| format!("Printer list parse failed: {e}"))?;
        let rows = if value.is_array() { value.as_array().unwrap().clone() } else { vec![value] };
        Ok(rows
            .iter()
            .filter_map(|r| {
                Some(PrinterInfo {
                    name: r.get("Name")?.as_str()?.to_string(),
                    status: match r.get("PrinterStatus") {
                        Some(serde_json::Value::String(s)) => s.clone(),
                        Some(v) => v.to_string(),
                        None => "unknown".into(),
                    },
                    is_default: r.get("Default").and_then(|v| v.as_bool()).unwrap_or(false),
                })
            })
            .collect())
    }
    #[cfg(not(target_os = "windows"))]
    {
        // macOS / Linux: CUPS
        let out = std::process::Command::new("lpstat")
            .args(["-p", "-d"])
            .output()
            .map_err(|e| format!("lpstat failed: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout).to_string();
        let mut default_name = String::new();
        let mut printers = Vec::new();
        for line in text.lines() {
            if let Some(rest) = line.strip_prefix("system default destination:") {
                default_name = rest.trim().to_string();
            } else if let Some(rest) = line.strip_prefix("printer ") {
                let mut parts = rest.split_whitespace();
                if let Some(name) = parts.next() {
                    let status = if rest.contains("disabled") { "disabled" } else { "ready" };
                    printers.push(PrinterInfo {
                        name: name.to_string(),
                        status: status.into(),
                        is_default: false,
                    });
                }
            }
        }
        for p in printers.iter_mut() {
            p.is_default = p.name == default_name;
        }
        Ok(printers)
    }
}

#[derive(Serialize)]
pub struct PrintResult {
    pub submitted: bool,
    pub physical_confirmed: bool, // spooler acceptance is never proof of output
    pub message: String,
}

#[tauri::command]
fn print_file(path: String, printer: String, copies: u32, duplex: bool) -> Result<PrintResult, String> {
    if !PathBuf::from(&path).exists() {
        return Err(format!("File not found: {path}"));
    }
    let copies = copies.clamp(1, 200);
    #[cfg(target_os = "windows")]
    {
        // Start-Process -Verb PrintTo uses the file type's registered handler.
        // Copies/duplex depend on the handler/driver; set defaults in driver
        // preferences for strict control (documented in BUILD.md).
        let esc = |s: &str| s.replace('\'', "''");
        let script = if printer.trim().is_empty() {
            format!("Start-Process -FilePath '{}' -Verb Print", esc(&path))
        } else {
            format!(
                "Start-Process -FilePath '{}' -Verb PrintTo -ArgumentList '{}'",
                esc(&path),
                esc(&printer)
            )
        };
        let mut last_err = String::new();
        for _ in 0..copies {
            let out = std::process::Command::new("powershell")
                .args(["-NoProfile", "-Command", &script])
                .output()
                .map_err(|e| format!("Print command failed: {e}"))?;
            if !out.status.success() {
                last_err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                break;
            }
        }
        if !last_err.is_empty() {
            return Err(format!("Windows print failed: {last_err}"));
        }
        let _ = duplex;
        Ok(PrintResult {
            submitted: true,
            physical_confirmed: false,
            message: "Sent to Windows print spooler.".into(),
        })
    }
    #[cfg(not(target_os = "windows"))]
    {
        let mut cmd = std::process::Command::new("lpr");
        if !printer.trim().is_empty() {
            cmd.args(["-P", printer.trim()]);
        }
        cmd.args(["-#", &copies.to_string()]);
        if duplex {
            cmd.args(["-o", "sides=two-sided-long-edge"]);
        }
        cmd.arg(&path);
        let out = cmd.output().map_err(|e| format!("lpr failed: {e}"))?;
        if !out.status.success() {
            return Err(format!(
                "Print failed: {}",
                String::from_utf8_lossy(&out.stderr).trim()
            ));
        }
        Ok(PrintResult {
            submitted: true,
            physical_confirmed: false,
            message: "Sent to CUPS print queue.".into(),
        })
    }
}

// ---------------------------------------------------------------- documents
fn inbox_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("App data dir unavailable: {e}"))?
        .join("inbox");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create inbox: {e}"))?;
    Ok(dir)
}

fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or("document");
    let cleaned: String = base
        .chars()
        .map(|c| if c.is_alphanumeric() || "._- ".contains(c) { c } else { '_' })
        .collect();
    if cleaned.trim().is_empty() { "document.pdf".into() } else { cleaned }
}

#[tauri::command]
fn save_document(app: AppHandle, name: String, data_base64: String) -> Result<String, String> {
    let bytes = STANDARD
        .decode(data_base64.trim())
        .map_err(|e| format!("Invalid file data: {e}"))?;
    if bytes.len() > MAX_UPLOAD_BYTES {
        return Err("File is over the 25 MB limit.".into());
    }
    let path = inbox_dir(&app)?.join(format!("{}-{}", uuid::Uuid::new_v4(), safe_name(&name)));
    std::fs::write(&path, &bytes).map_err(|e| format!("Cannot save document: {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn list_documents(app: AppHandle) -> Result<Vec<String>, String> {
    let dir = inbox_dir(&app)?;
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        out.push(entry.path().to_string_lossy().to_string());
    }
    out.sort();
    Ok(out)
}

#[tauri::command]
fn delete_document(app: AppHandle, path: String) -> Result<(), String> {
    let dir = inbox_dir(&app)?;
    let target = PathBuf::from(&path);
    if !target.starts_with(&dir) {
        return Err("Refusing to delete outside the app inbox.".into());
    }
    std::fs::remove_file(&target).map_err(|e| format!("Delete failed: {e}"))
}

// ---------------------------------------------------------------- local QR server
#[derive(Clone, Serialize)]
pub struct ServerStatus {
    pub running: bool,
    pub address: String,
    pub url: String,
    pub port: u16,
    pub inbox: String,
}

#[derive(Clone)]
struct ServerConfig {
    token: String,
    shop_name: String,
    pricing_enabled: bool,
    bw_rate: f64,
    colour_rate: f64,
    minimum_order: f64,
}

#[derive(Default)]
struct ServerState {
    running: Arc<AtomicBool>,
    status: Option<ServerStatus>,
}

type SharedServer = Mutex<ServerState>;

#[tauri::command]
fn get_local_ip() -> Result<String, String> {
    let sock = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    sock.connect("8.8.8.8:80").map_err(|e| e.to_string())?;
    Ok(sock.local_addr().map_err(|e| e.to_string())?.ip().to_string())
}

#[derive(Deserialize)]
struct UploadPayload {
    token: String,
    filename: String,
    #[serde(default)]
    mime: String,
    #[serde(rename = "dataBase64")]
    data_base64: String,
    #[serde(default)]
    options: serde_json::Value,
    #[serde(default, rename = "customerName")]
    customer_name: String,
}

fn json_response(status: u16, body: serde_json::Value) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let text = body.to_string();
    let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap();
    tiny_http::Response::from_string(text).with_status_code(status).with_header(header)
}

fn query_params(url: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();
    if let Some(q) = url.split('?').nth(1) {
        for pair in q.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                map.insert(k.to_string(), v.to_string());
            }
        }
    }
    map
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn start_local_server(
    app: AppHandle,
    state: State<'_, SharedServer>,
    port: u16,
    token: String,
    shop_name: String,
    pricing_enabled: bool,
    bw_rate: f64,
    colour_rate: f64,
    minimum_order: f64,
) -> Result<ServerStatus, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    if guard.running.load(Ordering::SeqCst) {
        return guard.status.clone().ok_or_else(|| "Server already running".to_string());
    }
    let inbox = inbox_dir(&app)?;
    let server = tiny_http::Server::http(("0.0.0.0", port))
        .map_err(|e| format!("Cannot start server on port {port}: {e}. Is it already in use?"))?;
    let ip = get_local_ip().unwrap_or_else(|_| "127.0.0.1".into());
    let url = format!("http://{ip}:{port}/s/{token}");
    let status = ServerStatus {
        running: true,
        address: ip,
        url,
        port,
        inbox: inbox.to_string_lossy().to_string(),
    };
    let running = Arc::new(AtomicBool::new(true));
    guard.running = running.clone();
    guard.status = Some(status.clone());
    drop(guard);

    let config = ServerConfig { token, shop_name, pricing_enabled, bw_rate, colour_rate, minimum_order };
    std::thread::spawn(move || {
        while running.load(Ordering::SeqCst) {
            let mut request = match server.recv_timeout(std::time::Duration::from_millis(400)) {
                Ok(Some(r)) => r,
                Ok(None) => continue,
                Err(_) => break,
            };
            let url = request.url().to_string();
            let method = request.method().clone();
            let path = url.split('?').next().unwrap_or("/").to_string();
            let params = query_params(&url);

            let response = if method == tiny_http::Method::Get && path == format!("/s/{}", config.token) {
                let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..]).unwrap();
                tiny_http::Response::from_string(customer_html(&config)).with_header(header)
            } else if method == tiny_http::Method::Get && path == "/api/status" {
                if params.get("token").map(|t| t == &config.token).unwrap_or(false) {
                    json_response(200, serde_json::json!({
                        "shopName": config.shop_name,
                        "pricingEnabled": config.pricing_enabled,
                        "bwRate": config.bw_rate,
                        "colourRate": config.colour_rate,
                        "minimumOrder": config.minimum_order,
                        "open": true
                    }))
                } else {
                    json_response(403, serde_json::json!({"error": "Invalid shop code"}))
                }
            } else if method == tiny_http::Method::Post && path == "/api/upload" {
                handle_upload(&mut request, &config, &inbox)
            } else {
                json_response(404, serde_json::json!({"error": "Not found"}))
            };
            let _ = request.respond(response);
        }
    });
    Ok(status)
}

fn handle_upload(
    request: &mut tiny_http::Request,
    config: &ServerConfig,
    inbox: &PathBuf,
) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let mut body = String::new();
    // base64 inflates by ~4/3; cap the read accordingly
    let limit = (MAX_UPLOAD_BYTES as u64) * 2;
    if request.as_reader().take(limit).read_to_string(&mut body).is_err() {
        return json_response(400, serde_json::json!({"error": "Could not read upload"}));
    }
    let payload: UploadPayload = match serde_json::from_str(&body) {
        Ok(p) => p,
        Err(_) => return json_response(400, serde_json::json!({"error": "Invalid upload data"})),
    };
    if payload.token != config.token {
        return json_response(403, serde_json::json!({"error": "Invalid shop code"}));
    }
    let lower = payload.filename.to_lowercase();
    if !(lower.ends_with(".pdf") || lower.ends_with(".jpg") || lower.ends_with(".jpeg") || lower.ends_with(".png")) {
        return json_response(400, serde_json::json!({"error": "Only PDF, JPG or PNG files are accepted"}));
    }
    let bytes = match STANDARD.decode(payload.data_base64.trim()) {
        Ok(b) => b,
        Err(_) => return json_response(400, serde_json::json!({"error": "File data is corrupted"})),
    };
    if bytes.len() > MAX_UPLOAD_BYTES {
        return json_response(413, serde_json::json!({"error": "File is over the 25 MB limit"}));
    }
    let token = format!("PB-{:04}", (uuid::Uuid::new_v4().as_u128() % 9000) + 1000);
    let file_path = inbox.join(format!("{}-{}", token, safe_name(&payload.filename)));
    if std::fs::write(&file_path, &bytes).is_err() {
        return json_response(500, serde_json::json!({"error": "Shop computer could not save the file"}));
    }
    // Sidecar metadata for the desktop app to pick up as a queue job.
    let meta = serde_json::json!({
        "token": token,
        "filename": payload.filename,
        "mime": payload.mime,
        "customerName": payload.customer_name,
        "options": payload.options,
        "path": file_path.to_string_lossy(),
        "receivedAt": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    });
    let _ = std::fs::write(
        inbox.join(format!("{}.json", token)),
        meta.to_string(),
    );
    json_response(200, serde_json::json!({"ok": true, "token": token}))
}

#[tauri::command]
fn stop_local_server(state: State<'_, SharedServer>) -> Result<ServerStatus, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    guard.running.store(false, Ordering::SeqCst);
    let mut status = guard.status.clone().unwrap_or(ServerStatus {
        running: false,
        address: String::new(),
        url: String::new(),
        port: 0,
        inbox: String::new(),
    });
    status.running = false;
    guard.status = Some(status.clone());
    Ok(status)
}

#[tauri::command]
fn local_server_status(state: State<'_, SharedServer>) -> Result<ServerStatus, String> {
    let guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    Ok(guard.status.clone().unwrap_or(ServerStatus {
        running: false,
        address: String::new(),
        url: String::new(),
        port: 0,
        inbox: String::new(),
    }))
}

fn customer_html(config: &ServerConfig) -> String {
    // Served only on the shop LAN, token-scoped. No login for customers.
    // Pricing block is included only when the shop enabled pricing.
    let pricing_js = if config.pricing_enabled {
        format!(
            "const RATES={{bw:{},colour:{},min:{}}};",
            config.bw_rate, config.colour_rate, config.minimum_order
        )
    } else {
        "const RATES=null;".to_string()
    };
    format!(
        r##"<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{shop} — Upload</title>
<style>
@font-face{{font-family:Outfit;src:url(data:font/woff2;base64,{font}) format('woff2');font-weight:100 900;font-display:swap}}
button,input{{font-family:inherit;accent-color:#7c3aed}}
:focus-visible{{outline:3px solid #7c3aed;outline-offset:3px}}
.brand{{display:flex;align-items:center;gap:10px;font-size:24px;font-weight:900;letter-spacing:-.045em;margin-bottom:16px}}
.brand svg{{display:block;width:40px;height:40px}}
:root{{--n:#0f172a;--b:#7c3aed;--m:#475569;--line:#e2e8f0}}
*{{box-sizing:border-box}}body{{font-family:Outfit,system-ui,-apple-system,sans-serif;margin:0;background:#f8fafc;color:#0f172a;padding-bottom:88px}}
.wrap{{max-width:440px;margin:0 auto;padding:16px}}
.card{{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:12px;box-shadow:0 2px 10px rgba(18,38,63,.06)}}
h1{{font-size:1.25rem;color:var(--n);margin:0 0 6px}}
.steps{{display:flex;gap:8px;margin:12px 0 4px;font-size:12px;font-weight:700;color:var(--m)}}
.steps span.on{{color:var(--b)}}
label{{font-size:13px;font-weight:600;color:var(--m);display:block;margin:14px 0 6px}}
input[type=file]{{width:100%;padding:14px;border:2px dashed #a78bfa;border-radius:12px;background:#f5f3ff;font-size:16px}}
input[type=number],input[type=text]{{width:100%;padding:12px;border:1px solid var(--line);border-radius:10px;font-size:16px}}
.seg{{display:flex;gap:6px;flex-wrap:wrap}}.seg button{{flex:1;min-width:calc(50% - 3px);background:#ede9fe;color:var(--m);border:0;border-radius:10px;padding:12px;font-weight:600;font-size:15px}}
.seg button.on{{background:var(--n);color:#fff}}
.fname{{font-size:14px;font-weight:600;color:var(--n);margin-top:8px;word-break:break-all}}
.bar{{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid var(--line);box-shadow:0 -4px 20px rgba(18,38,63,.08)}}
.bar button{{width:100%;background:var(--b);color:#fff;border:0;border-radius:12px;padding:16px;font-size:17px;font-weight:700;min-height:52px}}
.bar button:disabled{{opacity:.5}}
.token{{font-size:2.25rem;font-weight:800;color:var(--n);text-align:center;letter-spacing:.06em}}
.muted{{color:var(--m);font-size:14px;line-height:1.45}}
#err{{color:#dc2626;font-weight:600;margin-top:8px;font-size:14px}}
details{{margin-top:8px}}details summary{{font-weight:600;color:var(--n);cursor:pointer}}
</style></head>
<body><div class="wrap">
<div class="brand"><span aria-hidden="true">{logo}</span>PrintHub</div>
<div class="card"><h1>{shop}</h1><p class="muted">Shop Wi‑Fi only · No login · File goes to the shop computer · Deleted after printing.</p></div>
<div class="card" id="form">
<div class="steps"><span class="on">1 Upload</span>→<span>2 Options</span>→<span>3 Send</span></div>
<label for="file">Choose PDF or photo</label>
<input type="file" id="file" accept=".pdf,.jpg,.jpeg,.png" capture="environment">
<div class="fname" id="fname"></div>
<label>Colour</label><div class="seg" id="colour"><button type="button" data-v="bw" class="on">Black &amp; white</button><button type="button" data-v="colour">Colour</button></div>
<label>Sides</label><div class="seg" id="sides"><button type="button" data-v="single" class="on">Single-sided</button><button type="button" data-v="double">Double-sided</button></div>
<details><summary>More options</summary>
<label>Copies</label><input type="number" id="copies" value="1" min="1" max="200">
<label>Your name (optional)</label><input type="text" id="name" placeholder="Shown at counter" autocomplete="name">
</details>
<div id="price" class="muted" style="margin-top:12px"></div>
<div id="err" role="alert"></div></div>
<div class="card" id="done" style="display:none"><p class="muted" style="text-align:center;margin:0">Show this token at the counter</p>
<div class="token" id="token"></div><p class="muted" style="text-align:center">Sent to the shop computer. Wait for Ready, then collect.</p></div>
</div>
<div class="bar" id="bar"><button type="button" id="send">Send to shop</button></div>
<script>
{pricing_js}
const TOKEN="{token}";
const pick=id=>{{document.querySelectorAll('#'+id+' button').forEach(b=>b.onclick=()=>{{document.querySelectorAll('#'+id+' button').forEach(x=>x.classList.remove('on'));b.classList.add('on');}});return()=>document.querySelector('#'+id+' .on').dataset.v;}};
const colour=pick('colour'),sides=pick('sides');
document.getElementById('file').onchange=()=>{{const f=document.getElementById('file').files[0];
 document.getElementById('fname').textContent=f?f.name+' ('+Math.round(f.size/1024)+' KB)':'';}};
const send=document.getElementById('send');
send.onclick=async()=>{{
 const f=document.getElementById('file').files[0],err=document.getElementById('err');
 if(!f){{err.textContent='Choose a file first.';return;}}
 if(f.size>25*1024*1024){{err.textContent='File is over the 25 MB limit.';return;}}
 send.disabled=true; err.textContent='Sending…';
 const buf=await f.arrayBuffer();let bin='';const u=new Uint8Array(buf);
 for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode(...u.subarray(i,i+0x8000));
 const res=await fetch('/api/upload',{{method:'POST',headers:{{'Content-Type':'application/json'}},
  body:JSON.stringify({{token:TOKEN,filename:f.name,mime:f.type,dataBase64:btoa(bin),
   customerName:document.getElementById('name').value,
   options:{{colour:colour(),sides:sides(),copies:+document.getElementById('copies').value||1,paper:'A4',pageRange:''}}}})}});
 const data=await res.json().catch(()=>({{}}));
 if(!res.ok){{err.textContent=data.error||'Sending failed. Stay on shop Wi-Fi and retry.';send.disabled=false;return;}}
 document.getElementById('form').style.display='none';
 document.getElementById('done').style.display='block';
 document.getElementById('bar').style.display='none';
 document.getElementById('token').textContent=data.token;
}};
if(RATES)document.getElementById('price').textContent='Rates: B&W ₹'+RATES.bw+'/page · Colour ₹'+RATES.colour+'/page · Minimum ₹'+RATES.min+'. Pay at counter.';
</script></body></html>"##,
        logo = include_str!("../icons/icon.svg"),
        font = STANDARD.encode(include_bytes!("../../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2")),
        shop = html_escape(&config.shop_name),
        token = config.token,
        pricing_js = pricing_js
    )
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

const ISSUE_PREFIX: &str = "https://github.com/mani1028/printhub/issues/new?";

#[tauri::command]
fn open_github_issue(url: String) -> Result<(), String> {
    // ASVS V1.2: only the PrintHub new-issue URL may leave the app.
    if !url.starts_with(ISSUE_PREFIX) || url.len() > 8000 || url.chars().any(|c| c.is_whitespace() || c == '<' || c == '>') {
        return Err("Only a PrintHub GitHub issue can be opened.".into());
    }
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(&url).status();
    // explorer and rundll32 can return a non-zero code after the browser opens; spawn is the check.
    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", &url])
        .status();
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    let status = std::process::Command::new("xdg-open").arg(&url).status();
    match status {
        Ok(code) if code.success() || cfg!(target_os = "windows") => Ok(()),
        Ok(_) => Err("The browser did not open the GitHub issue.".into()),
        Err(e) => Err(format!("Could not open the browser: {e}")),
    }
}

fn main() {
    tauri::Builder::default()
        .manage(SharedServer::default())
        .invoke_handler(tauri::generate_handler![
            list_printers,
            print_file,
            save_document,
            list_documents,
            delete_document,
            get_local_ip,
            start_local_server,
            stop_local_server,
            local_server_status,
            open_github_issue
        ])
        .run(tauri::generate_context!())
        .expect("error while running PrintHub");
}
