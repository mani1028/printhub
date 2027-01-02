//! Cloud bridge client: VPS relays ciphertext over WebSocket; plaintext lands in the local inbox.
//! Retention stays on this PC. Auth uses a short-lived bridge ticket (not the access JWT in the URL).
//! Resilient to OS sleep/wake, Wi-Fi drops, and restarts via active Ping/idle detection + backoff reconnect.

use crate::bridge_crypto::ShopCrypto;
use crate::{inbox_dir, safe_name, SharedServer};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};
use tungstenite::stream::MaybeTlsStream;
use tungstenite::{client::IntoClientRequest, client_tls_with_config, Message};

const DEFAULT_MAX_UPLOAD: usize = 100 * 1024 * 1024;
const HTTP_CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const HTTP_IO_TIMEOUT: Duration = Duration::from_secs(15);
const WS_CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
const PING_INTERVAL: Duration = Duration::from_secs(25);
const IDLE_DEADLINE: Duration = Duration::from_secs(75);
const BACKOFF_BASE_MS: u64 = 2_000;
const BACKOFF_MAX_MS: u64 = 60_000;

#[derive(Clone, Serialize)]
pub struct BridgeStatus {
    pub running: bool,
    pub url: String,
    pub slug: String,
    pub inbox: String,
    #[serde(rename = "maxUploadBytes")]
    pub max_upload_bytes: usize,
    pub mode: String,
    /// "connected" | "reconnecting" | "offline" | "auth_expired"
    pub status: String,
    #[serde(rename = "lastError", skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    #[serde(rename = "reconnectAttempt")]
    pub reconnect_attempt: u32,
}

impl BridgeStatus {
    fn offline() -> Self {
        Self {
            running: false,
            url: String::new(),
            slug: String::new(),
            inbox: String::new(),
            max_upload_bytes: DEFAULT_MAX_UPLOAD,
            mode: "cloud".into(),
            status: "offline".into(),
            last_error: None,
            reconnect_attempt: 0,
        }
    }
}

#[derive(Default)]
pub struct BridgeState {
    pub running: Arc<AtomicBool>,
    pub status: Option<BridgeStatus>,
    pub stop: Arc<AtomicBool>,
    pub access_token: Arc<Mutex<String>>,
}

pub type SharedBridge = Arc<Mutex<BridgeState>>;

struct OpenUpload {
    file: File,
    path: PathBuf,
    filename: String,
    mime: String,
    customer_name: String,
    options: serde_json::Value,
    written: usize,
    max_bytes: usize,
    enc: serde_json::Value,
    head: Vec<u8>,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum BridgeError {
    AuthExpired(String),
    Transient(String),
}

impl std::fmt::Display for BridgeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            BridgeError::AuthExpired(s) | BridgeError::Transient(s) => write!(f, "{s}"),
        }
    }
}

fn bridge_http_agent() -> ureq::Agent {
    ureq::AgentBuilder::new()
        .timeout_connect(HTTP_CONNECT_TIMEOUT)
        .timeout_read(HTTP_IO_TIMEOUT)
        .timeout_write(HTTP_IO_TIMEOUT)
        .build()
}

/// Exponential backoff (2s -> 4s -> 8s -> 16s -> 32s -> 60s max) with bounded jitter.
pub(crate) fn compute_backoff_ms(attempt: u32, jitter_seed: u64) -> u64 {
    let shift = attempt.min(5);
    let base = BACKOFF_BASE_MS
        .saturating_mul(1u64 << shift)
        .min(BACKOFF_MAX_MS);
    let jitter_span = (base / 5).max(1);
    let jitter = jitter_seed % jitter_span;
    base.saturating_add(jitter).min(BACKOFF_MAX_MS)
}

fn jitter_seed() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.subsec_nanos() as u64 ^ d.as_secs())
        .unwrap_or(17)
}

fn cleanup_open_uploads(opens: &mut HashMap<String, OpenUpload>) {
    for (_, up) in opens.drain() {
        let path = up.path.clone();
        drop(up.file);
        let _ = std::fs::remove_file(&path);
    }
}

/// Remove any leftover partial `.enc` ciphertext files in the inbox from a prior crash/disconnect.
pub(crate) fn cleanup_orphan_enc_files(inbox: &Path) -> usize {
    let Ok(entries) = std::fs::read_dir(inbox) else {
        return 0;
    };
    let mut removed = 0usize;
    for entry in entries.filter_map(|e| e.ok()) {
        let p = entry.path();
        if p.extension().and_then(|s| s.to_str()) == Some("enc") {
            if std::fs::remove_file(&p).is_ok() {
                removed += 1;
            }
        }
    }
    removed
}

fn set_ws_read_timeout(stream: &mut MaybeTlsStream<TcpStream>, dur: Option<Duration>) {
    match stream {
        MaybeTlsStream::Plain(s) => {
            let _ = s.set_read_timeout(dur);
        }
        MaybeTlsStream::Rustls(s) => {
            let _ = s.get_mut().set_read_timeout(dur);
        }
        _ => {}
    }
}

fn set_ws_write_timeout(stream: &mut MaybeTlsStream<TcpStream>, dur: Option<Duration>) {
    match stream {
        MaybeTlsStream::Plain(s) => {
            let _ = s.set_write_timeout(dur);
        }
        MaybeTlsStream::Rustls(s) => {
            let _ = s.get_mut().set_write_timeout(dur);
        }
        _ => {}
    }
}

fn http_to_ws(base: &str) -> String {
    let b = base.trim_end_matches('/');
    if let Some(rest) = b.strip_prefix("https://") {
        format!("wss://{rest}")
    } else if let Some(rest) = b.strip_prefix("http://") {
        format!("ws://{rest}")
    } else {
        format!("ws://{b}")
    }
}

fn absolute_receive_url(api_base: &str, receive_url: &str) -> String {
    let r = receive_url.trim();
    if r.starts_with("http://") || r.starts_with("https://") {
        return r.to_string();
    }
    format!(
        "{}{}",
        api_base.trim_end_matches('/'),
        if r.starts_with('/') {
            r.to_string()
        } else {
            format!("/{r}")
        }
    )
}

fn connect_ws_with_timeout(
    ws_url: &str,
    timeout: Duration,
) -> Result<tungstenite::WebSocket<MaybeTlsStream<TcpStream>>, BridgeError> {
    let mut req = ws_url
        .into_client_request()
        .map_err(|e| BridgeError::Transient(format!("Bad WebSocket URL: {e}")))?;
    req.headers_mut()
        .insert("User-Agent", "PrintHub-Desktop/0.1".parse().unwrap());

    let uri = req.uri();
    let scheme = uri.scheme_str().unwrap_or("ws");
    let host = uri
        .host()
        .ok_or_else(|| BridgeError::Transient("WebSocket URL missing host".into()))?;
    let port = uri
        .port_u16()
        .unwrap_or(if scheme == "wss" { 443 } else { 80 });

    let addrs: Vec<_> = (host, port)
        .to_socket_addrs()
        .map_err(|e| BridgeError::Transient(format!("DNS resolve failed: {e}")))?
        .collect();
    if addrs.is_empty() {
        return Err(BridgeError::Transient("No addresses resolved for bridge".into()));
    }

    let mut last_err = None;
    let mut tcp = None;
    for addr in addrs {
        match TcpStream::connect_timeout(&addr, timeout) {
            Ok(s) => {
                tcp = Some(s);
                break;
            }
            Err(e) => last_err = Some(e),
        }
    }
    let tcp = tcp.ok_or_else(|| {
        BridgeError::Transient(format!(
            "Bridge TCP connect failed: {}",
            last_err
                .map(|e| e.to_string())
                .unwrap_or_else(|| "timed out".into())
        ))
    })?;
    let _ = tcp.set_read_timeout(Some(timeout));
    let _ = tcp.set_write_timeout(Some(timeout));

    let (mut socket, _) = client_tls_with_config(req, tcp, None, None)
        .map_err(|e| BridgeError::Transient(format!("Bridge WebSocket handshake failed: {e}")))?;
    set_ws_write_timeout(socket.get_mut(), Some(HTTP_IO_TIMEOUT));
    Ok(socket)
}

/// Extension + magic-byte check after decrypt (plaintext head).
pub(crate) fn content_sniff_ok(filename: &str, head: &[u8]) -> bool {
    let lower = filename.to_lowercase();
    if lower.ends_with(".pdf") {
        return head.starts_with(b"%PDF");
    }
    if lower.ends_with(".png") {
        return head.starts_with(b"\x89PNG\r\n\x1a\n");
    }
    if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        return head.len() >= 3 && head[0] == 0xff && head[1] == 0xd8 && head[2] == 0xff;
    }
    if lower.ends_with(".gif") {
        return head.starts_with(b"GIF87a") || head.starts_with(b"GIF89a");
    }
    if lower.ends_with(".webp") {
        return head.len() >= 12 && &head[0..4] == b"RIFF" && &head[8..12] == b"WEBP";
    }
    if lower.ends_with(".docx")
        || lower.ends_with(".xlsx")
        || lower.ends_with(".pptx")
        || lower.ends_with(".odt")
        || lower.ends_with(".ods")
        || lower.ends_with(".odp")
    {
        return head.starts_with(b"PK\x03\x04") || head.starts_with(b"PK\x05\x06");
    }
    if lower.ends_with(".txt") || lower.ends_with(".rtf") {
        return !head.is_empty();
    }
    !head.is_empty()
}

fn customer_file_allowed(lower_name: &str) -> bool {
    const EXT: &[&str] = &[
        ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif", ".tif", ".tiff", ".bmp",
        ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".rtf", ".odt", ".ods", ".odp",
    ];
    EXT.iter().any(|e| lower_name.ends_with(e))
}

fn set_bridge_state(
    shared: &SharedBridge,
    running: bool,
    status_str: &str,
    last_error: Option<String>,
    reconnect_attempt: u32,
) {
    if let Ok(mut guard) = shared.lock() {
        guard.running.store(running, Ordering::SeqCst);
        if let Some(ref mut st) = guard.status {
            st.running = running;
            st.status = status_str.to_string();
            st.last_error = last_error;
            st.reconnect_attempt = reconnect_attempt;
        }
    }
}

#[tauri::command]
pub async fn start_cloud_bridge(
    app: AppHandle,
    local: State<'_, SharedServer>,
    bridge: State<'_, SharedBridge>,
    api_base_url: String,
    access_token: String,
    shop_name: String,
    max_upload_bytes: Option<usize>,
    branding_json: Option<String>,
) -> Result<BridgeStatus, String> {
    // Keep the local HTTP server (:8791) running alongside Cloud Bridge so /staff
    // mobile links and /hub/v1/* Station PC sync stay live while customers upload over 4G/5G.
    let shared_server = Arc::clone(local.inner());
    let shared_bridge_state = Arc::clone(bridge.inner());
    tauri::async_runtime::spawn_blocking(move || {
    let api_base = api_base_url.trim().trim_end_matches('/').to_string();
    if api_base.is_empty() {
        return Err("API base URL is empty. Set VITE_API_URL.".into());
    }
    if access_token.trim().is_empty() {
        return Err("Sign in to use PrintHub Cloud receive.".into());
    }
    let shop = shop_name.trim();
    if shop.is_empty() {
        return Err("Set a shop name before turning on Customer QR.".into());
    }

    let max_bytes = max_upload_bytes
        .unwrap_or(DEFAULT_MAX_UPLOAD)
        .clamp(1_048_576, 500 * 1024 * 1024);
    let branding: serde_json::Value = branding_json
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok())
        .unwrap_or_else(|| json!({}));

    let agent = bridge_http_agent();
    let channel_url = format!("{api_base}/bridge/channel");
    let body = json!({
        "shop_name": shop,
        "max_upload_bytes": max_bytes,
        "branding": branding,
        "rotate_secret": false,
    });
    let resp = agent
        .post(&channel_url)
        .set("Authorization", &format!("Bearer {access_token}"))
        .set("Content-Type", "application/json")
        .send_string(&body.to_string())
        .map_err(|e| match e {
            ureq::Error::Status(code, r) => {
                let text = r.into_string().unwrap_or_default();
                format!("Channel register failed ({code}): {text}")
            }
            ureq::Error::Transport(t) => format!("Could not register receive channel: {t}"),
        })?;
    let channel: ChannelOut = resp
        .into_json()
        .map_err(|e| format!("Bad channel response: {e}"))?;
    let receive_url = absolute_receive_url(&api_base, &channel.receive_url);
    let slug = channel.slug.clone();
    let inbox = inbox_dir(&app)?;
    let _ = cleanup_orphan_enc_files(&inbox);

    let mut guard = shared_bridge_state.lock().map_err(|_| "Bridge state locked".to_string())?;
    if guard.running.load(Ordering::SeqCst) || !guard.stop.load(Ordering::SeqCst) {
        guard.stop.store(true, Ordering::SeqCst);
        guard.running.store(false, Ordering::SeqCst);
        thread::sleep(Duration::from_millis(150));
    }

    let stop = Arc::new(AtomicBool::new(false));
    let running = Arc::new(AtomicBool::new(true));
    let token_slot = Arc::new(Mutex::new(access_token.clone()));
    let status = BridgeStatus {
        running: true,
        url: receive_url.clone(),
        slug: slug.clone(),
        inbox: inbox.to_string_lossy().to_string(),
        max_upload_bytes: max_bytes,
        mode: "cloud".into(),
        status: "reconnecting".into(),
        last_error: None,
        reconnect_attempt: 0,
    };
    guard.running = running.clone();
    guard.stop = stop.clone();
    guard.access_token = token_slot.clone();
    guard.status = Some(status.clone());
    drop(guard);

    let shared_bridge = Arc::clone(&shared_bridge_state);
    let api_for_ticket = api_base.clone();
    let ws_base = http_to_ws(&api_base);
    let ws_url = format!("{ws_base}/bridge/ws");
    let inbox_thread = inbox.clone();
    let max_thread = max_bytes;

    thread::spawn(move || {
        bridge_supervisor_loop(
            &ws_url,
            &api_for_ticket,
            token_slot,
            &inbox_thread,
            max_thread,
            shared_bridge,
            shared_server,
            running,
            stop,
        );
    });

    Ok(status)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[derive(Deserialize)]
struct ChannelOut {
    slug: String,
    receive_url: String,
    #[allow(dead_code)]
    max_upload_bytes: usize,
}

#[derive(Deserialize)]
struct TicketOut {
    ticket: String,
}

fn classify_http_error(err: ureq::Error, context: &str) -> BridgeError {
    match err {
        ureq::Error::Status(code, resp) => {
            let text = resp.into_string().unwrap_or_default();
            if code == 401 || code == 403 {
                BridgeError::AuthExpired(format!("{context} ({code}): {text}"))
            } else {
                BridgeError::Transient(format!("{context} ({code}): {text}"))
            }
        }
        ureq::Error::Transport(t) => BridgeError::Transient(format!("{context}: {t}")),
    }
}

fn fetch_bridge_ticket(
    agent: &ureq::Agent,
    api_base: &str,
    access_token: &str,
) -> Result<String, BridgeError> {
    let url = format!("{api_base}/bridge/ws-ticket");
    let resp = agent
        .post(&url)
        .set("Authorization", &format!("Bearer {access_token}"))
        .call()
        .map_err(|e| classify_http_error(e, "Bridge ticket failed"))?;
    let body: TicketOut = resp
        .into_json()
        .map_err(|e| BridgeError::Transient(format!("Bad ticket response: {e}")))?;
    Ok(body.ticket)
}

fn sleep_with_stop(dur: Duration, stop: &AtomicBool) -> bool {
    let deadline = Instant::now() + dur;
    while Instant::now() < deadline {
        if stop.load(Ordering::SeqCst) {
            return false;
        }
        let rem = deadline.saturating_duration_since(Instant::now());
        thread::sleep(rem.min(Duration::from_millis(200)));
    }
    !stop.load(Ordering::SeqCst)
}

#[allow(clippy::too_many_arguments)]
fn bridge_supervisor_loop(
    ws_url: &str,
    api_base: &str,
    token_slot: Arc<Mutex<String>>,
    inbox: &PathBuf,
    default_max: usize,
    shared_bridge: SharedBridge,
    shared_server: SharedServer,
    running: Arc<AtomicBool>,
    stop: Arc<AtomicBool>,
) {
    let agent = bridge_http_agent();
    let mut attempt: u32 = 0;

    while !stop.load(Ordering::SeqCst) {
        let current_token = token_slot
            .lock()
            .map(|t| t.clone())
            .unwrap_or_default();
        if current_token.trim().is_empty() {
            set_bridge_state(
                &shared_bridge,
                false,
                "auth_expired",
                Some("Access token missing — please sign in again".into()),
                attempt,
            );
            break;
        }

        match run_bridge_session(
            &agent,
            ws_url,
            api_base,
            &current_token,
            inbox,
            default_max,
            &shared_bridge,
            &shared_server,
            &running,
            &stop,
            &mut attempt,
        ) {
            Ok(()) => {
                // Cleanly stopped by user or server close
                if stop.load(Ordering::SeqCst) {
                    break;
                }
                attempt = attempt.saturating_add(1);
                let delay_ms = compute_backoff_ms(attempt.saturating_sub(1), jitter_seed());
                set_bridge_state(
                    &shared_bridge,
                    true,
                    "reconnecting",
                    Some("Connection closed — reconnecting…".into()),
                    attempt,
                );
                if !sleep_with_stop(Duration::from_millis(delay_ms), &stop) {
                    break;
                }
            }
            Err(BridgeError::AuthExpired(msg)) => {
                eprintln!("[printhub bridge] auth expired: {msg}");
                set_bridge_state(&shared_bridge, false, "auth_expired", Some(msg), attempt);
                break;
            }
            Err(BridgeError::Transient(msg)) => {
                if stop.load(Ordering::SeqCst) {
                    break;
                }
                eprintln!("[printhub bridge] transient error (attempt {attempt}): {msg}");
                let delay_ms = compute_backoff_ms(attempt, jitter_seed());
                attempt = attempt.saturating_add(1);
                set_bridge_state(&shared_bridge, true, "reconnecting", Some(msg), attempt);
                if !sleep_with_stop(Duration::from_millis(delay_ms), &stop) {
                    break;
                }
            }
        }
    }

    if stop.load(Ordering::SeqCst) {
        set_bridge_state(&shared_bridge, false, "offline", None, 0);
    }
    running.store(false, Ordering::SeqCst);
}

#[allow(clippy::too_many_arguments)]
fn run_bridge_session(
    agent: &ureq::Agent,
    ws_url: &str,
    api_base: &str,
    access_token: &str,
    inbox: &PathBuf,
    default_max: usize,
    shared_bridge: &SharedBridge,
    shared_server: &SharedServer,
    running: &Arc<AtomicBool>,
    stop: &Arc<AtomicBool>,
    attempt: &mut u32,
) -> Result<(), BridgeError> {
    let ticket = fetch_bridge_ticket(agent, api_base, access_token)?;
    let crypto = ShopCrypto::generate().map_err(BridgeError::Transient)?;
    let mut socket = connect_ws_with_timeout(ws_url, WS_CONNECT_TIMEOUT)?;

    socket
        .send(Message::Text(
            json!({"type": "auth", "ticket": ticket}).to_string().into(),
        ))
        .map_err(|e| BridgeError::Transient(format!("Auth send failed: {e}")))?;

    let mut opens: HashMap<String, OpenUpload> = HashMap::new();
    let mut active: Option<String> = None;
    let mut crypto_sent = false;
    let mut last_job_statuses_json = String::new();
    let mut last_activity = Instant::now();
    let mut last_ping_sent = Instant::now();

    let session_result: Result<(), BridgeError> = loop {
        if stop.load(Ordering::SeqCst) || !running.load(Ordering::SeqCst) {
            let _ = socket.close(None);
            break Ok(());
        }

        // Detect dead / half-open TCP socket after OS sleep or Wi-Fi drop
        if last_activity.elapsed() >= IDLE_DEADLINE {
            let _ = socket.close(None);
            break Err(BridgeError::Transient(
                "Bridge connection idle timeout (sleep or network drop)".into(),
            ));
        }

        // Active client Ping heartbeat every 25s
        if last_ping_sent.elapsed() >= PING_INTERVAL {
            if let Err(e) = socket.send(Message::Ping(Vec::new().into())) {
                break Err(BridgeError::Transient(format!("Ping failed: {e}")));
            }
            if let Err(e) = socket.send(Message::Text(json!({"type": "ping"}).to_string().into())) {
                break Err(BridgeError::Transient(format!("App ping failed: {e}")));
            }
            last_ping_sent = Instant::now();
        }

        // Push compact job statuses whenever the staff board changes (no extra polling or timers).
        if crypto_sent {
            let status_map = shared_server.lock().ok().map(|st| {
                let mut m = serde_json::Map::new();
                for j in st.staff.jobs.iter().take(120) {
                    if !j.token.is_empty() {
                        m.insert(
                            j.token.clone(),
                            json!({"status": j.status, "tokenNumber": j.token}),
                        );
                    }
                }
                serde_json::Value::Object(m).to_string()
            });
            if let Some(sjson) = status_map {
                if sjson != last_job_statuses_json {
                    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&sjson) {
                        let _ = socket.send(Message::Text(
                            json!({"type": "job_statuses", "jobs": parsed}).to_string().into(),
                        ));
                    }
                    last_job_statuses_json = sjson;
                }
            }
        }

        set_ws_read_timeout(socket.get_mut(), Some(Duration::from_millis(400)));
        let msg = match socket.read() {
            Ok(m) => {
                last_activity = Instant::now();
                m
            }
            Err(tungstenite::Error::Io(ref e))
                if e.kind() == std::io::ErrorKind::WouldBlock
                    || e.kind() == std::io::ErrorKind::TimedOut =>
            {
                continue;
            }
            Err(e) => break Err(BridgeError::Transient(e.to_string())),
        };

        match msg {
            Message::Text(text) => {
                let data: serde_json::Value = match serde_json::from_str(&text) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                let ty = data.get("type").and_then(|t| t.as_str()).unwrap_or("");
                match ty {
                    "hello" => {
                        if !crypto_sent {
                            if let Err(e) = socket.send(Message::Text(
                                json!({
                                    "type": "crypto",
                                    "ecdhPublicJwk": crypto.public_jwk,
                                })
                                .to_string()
                                .into(),
                            )) {
                                break Err(BridgeError::Transient(format!("Crypto send failed: {e}")));
                            }
                            crypto_sent = true;
                        }
                        *attempt = 0;
                        set_bridge_state(shared_bridge, true, "connected", None, 0);
                    }
                    "crypto_ack" | "pong" => {}
                    "ping" => {
                        let _ = socket.send(Message::Text(json!({"type": "pong"}).to_string().into()));
                    }
                    "error" => {
                        let err_text = data
                            .get("error")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Bridge error")
                            .to_string();
                        break Err(BridgeError::Transient(err_text));
                    }
                    "upload_start" => {
                        let id = data.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if id.is_empty() {
                            continue;
                        }
                        let filename = data
                            .get("filename")
                            .and_then(|v| v.as_str())
                            .unwrap_or("document")
                            .to_string();
                        if !customer_file_allowed(&filename.to_lowercase()) {
                            let _ = socket.send(Message::Text(
                                json!({
                                    "type": "upload_err",
                                    "id": id,
                                    "error": "This file type is not supported",
                                })
                                .to_string()
                                .into(),
                            ));
                            continue;
                        }
                        let mime = data
                            .get("mime")
                            .and_then(|v| v.as_str())
                            .unwrap_or("application/octet-stream")
                            .to_string();
                        let customer_name = data
                            .get("customerName")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        let options = data.get("options").cloned().unwrap_or(json!({}));
                        let enc = data.get("enc").cloned().unwrap_or(json!({}));
                        let max_bytes = data
                            .get("maxBytes")
                            .and_then(|v| v.as_u64())
                            .map(|n| n as usize)
                            .unwrap_or(default_max)
                            .min(default_max);
                        let upload_uuid = uuid::Uuid::new_v4();
                        let path = inbox.join(format!("{}-{}.enc", upload_uuid, safe_name(&filename)));
                        match File::create(&path) {
                            Ok(file) => {
                                opens.insert(
                                    id,
                                    OpenUpload {
                                        file,
                                        path,
                                        filename,
                                        mime,
                                        customer_name,
                                        options,
                                        written: 0,
                                        max_bytes,
                                        enc,
                                        head: Vec::new(),
                                    },
                                );
                            }
                            Err(e) => {
                                let _ = socket.send(Message::Text(
                                    json!({
                                        "type": "upload_err",
                                        "id": id,
                                        "error": format!("Cannot create file: {e}"),
                                    })
                                    .to_string()
                                    .into(),
                                ));
                            }
                        }
                    }
                    "reprint" => {
                        let id = data.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        if !id.is_empty() {
                            let orig = data.get("originalToken").and_then(|v| v.as_str()).unwrap_or("");
                            let cname = data.get("customerName").and_then(|v| v.as_str()).unwrap_or("");
                            let opts = data.get("options").cloned().unwrap_or_else(|| json!({}));
                            let addons = data.get("addons").cloned().unwrap_or_else(|| json!([]));
                            let reply = match crate::create_reprint_from_staff(
                                shared_server,
                                inbox,
                                orig,
                                cname,
                                &opts,
                                &addons,
                            ) {
                                Ok(tok) => json!({"type": "reprint_ack", "id": id, "token": tok}),
                                Err((expired, msg)) => json!({
                                    "type": "reprint_err",
                                    "id": id,
                                    "expired": expired,
                                    "error": msg
                                }),
                            };
                            let _ = socket.send(Message::Text(reply.to_string().into()));
                        }
                    }
                    "upload_chunk_meta" => {
                        active = data
                            .get("id")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string());
                    }
                    "upload_end" => {
                        let id = data.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                        active = None;
                        let reply = match opens.remove(&id) {
                            Some(mut up) => {
                                if let Err(e) = up.file.flush() {
                                    let _ = std::fs::remove_file(&up.path);
                                    json!({
                                        "type": "upload_err",
                                        "id": id,
                                        "error": format!("Could not finish writing: {e}"),
                                    })
                                } else if up.written == 0 {
                                    let _ = std::fs::remove_file(&up.path);
                                    json!({
                                        "type": "upload_err",
                                        "id": id,
                                        "error": "Empty upload",
                                    })
                                } else {
                                    match finish_encrypted_upload(inbox, &crypto, &id, up) {
                                        Ok(token) => json!({
                                            "type": "upload_ack",
                                            "id": id,
                                            "token": token,
                                        }),
                                        Err(e) => json!({
                                            "type": "upload_err",
                                            "id": id,
                                            "error": e,
                                        }),
                                    }
                                }
                            }
                            None => json!({
                                "type": "upload_err",
                                "id": id,
                                "error": "Unknown upload",
                            }),
                        };
                        let _ = socket.send(Message::Text(reply.to_string().into()));
                    }
                    _ => {}
                }
            }
            Message::Binary(bin) => {
                let Some(id) = active.clone() else { continue };
                let Some(up) = opens.get_mut(&id) else { continue };
                if up.written + bin.len() > up.max_bytes {
                    let path = up.path.clone();
                    opens.remove(&id);
                    let _ = std::fs::remove_file(&path);
                    active = None;
                    let _ = socket.send(Message::Text(
                        json!({
                            "type": "upload_err",
                            "id": id,
                            "error": "File is over the shop upload limit",
                        })
                        .to_string()
                        .into(),
                    ));
                    continue;
                }
                if up.head.len() < 16 {
                    let need = 16 - up.head.len();
                    up.head.extend_from_slice(&bin[..bin.len().min(need)]);
                }
                if let Err(e) = up.file.write_all(&bin) {
                    let path = up.path.clone();
                    opens.remove(&id);
                    let _ = std::fs::remove_file(&path);
                    active = None;
                    let _ = socket.send(Message::Text(
                        json!({
                            "type": "upload_err",
                            "id": id,
                            "error": format!("Write failed: {e}"),
                        })
                        .to_string()
                        .into(),
                    ));
                } else {
                    up.written += bin.len();
                }
            }
            Message::Ping(p) => {
                let _ = socket.send(Message::Pong(p));
            }
            Message::Pong(_) => {}
            Message::Close(_) => break Ok(()),
            _ => {}
        }
    };

    // Always clean up any orphan partial .enc files from mid-upload disconnects
    cleanup_open_uploads(&mut opens);
    session_result
}

fn finish_encrypted_upload(
    inbox: &PathBuf,
    crypto: &ShopCrypto,
    id: &str,
    up: OpenUpload,
) -> Result<String, String> {
    let mut enc_file = File::open(&up.path).map_err(|e| e.to_string())?;
    let mut ciphertext = Vec::new();
    enc_file
        .read_to_end(&mut ciphertext)
        .map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&up.path);

    let plain = crypto.decrypt(&up.enc, &ciphertext)?;
    if plain.len() > up.max_bytes {
        return Err("Decrypted file exceeds shop limit".into());
    }
    if !content_sniff_ok(&up.filename, &plain[..plain.len().min(32)]) {
        return Err("File contents do not match the declared type".into());
    }

    let upload_uuid = uuid::Uuid::new_v4();
    let final_path = inbox.join(format!("{}-{}", upload_uuid, safe_name(&up.filename)));
    std::fs::write(&final_path, &plain).map_err(|e| format!("Could not save file: {e}"))?;

    let token = format!(
        "PB-{:04}",
        (uuid::Uuid::new_v4().as_u128() % 9000) + 1000
    );
    let upload_id = format!("PB-{upload_uuid}");
    let meta = json!({
        "token": token,
        "filename": up.filename,
        "mime": up.mime,
        "customerName": up.customer_name,
        "options": up.options,
        "path": final_path.to_string_lossy(),
        "receivedAt": SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0),
        "encryptedRelay": true,
    });
    let staging = inbox.join(format!("{id}.meta"));
    let sidecar = inbox.join(format!("{upload_id}.json"));
    std::fs::write(&staging, meta.to_string())
        .and_then(|_| std::fs::rename(&staging, &sidecar))
        .map_err(|e| {
            let _ = std::fs::remove_file(&staging);
            let _ = std::fs::remove_file(&final_path);
            format!("Shop computer could not save the request: {e}")
        })?;
    Ok(token)
}

/// Update the access token used by the running Cloud Bridge (called after token refresh).
#[tauri::command]
pub fn update_bridge_token(
    bridge: State<'_, SharedBridge>,
    access_token: String,
) -> Result<(), String> {
    let trimmed = access_token.trim().to_string();
    if trimmed.is_empty() {
        return Err("Access token cannot be empty".into());
    }
    let guard = bridge.lock().map_err(|_| "Bridge state locked".to_string())?;
    let mut slot = guard
        .access_token
        .lock()
        .map_err(|_| "Bridge token lock poisoned".to_string())?;
    *slot = trimmed;
    Ok(())
}

#[tauri::command]
pub fn stop_cloud_bridge(bridge: State<'_, SharedBridge>) -> Result<BridgeStatus, String> {
    let mut guard = bridge.lock().map_err(|_| "Bridge state locked".to_string())?;
    guard.stop.store(true, Ordering::SeqCst);
    guard.running.store(false, Ordering::SeqCst);
    let mut status = guard.status.clone().unwrap_or_else(BridgeStatus::offline);
    status.running = false;
    status.status = "offline".into();
    status.last_error = None;
    status.reconnect_attempt = 0;
    guard.status = Some(status.clone());
    Ok(status)
}

#[tauri::command]
pub fn cloud_bridge_status(bridge: State<'_, SharedBridge>) -> Result<BridgeStatus, String> {
    let guard = bridge.lock().map_err(|_| "Bridge state locked".to_string())?;
    let mut status = guard.status.clone().unwrap_or_else(BridgeStatus::offline);
    status.running = guard.running.load(Ordering::SeqCst);
    if !status.running && status.status != "auth_expired" {
        status.status = "offline".into();
    }
    Ok(status)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sniff_pdf_and_png() {
        assert!(content_sniff_ok("a.pdf", b"%PDF-1.4"));
        assert!(!content_sniff_ok("a.pdf", b"notpdf"));
        assert!(content_sniff_ok("x.png", b"\x89PNG\r\n\x1a\nxxxx"));
    }

    #[test]
    fn backoff_grows_exponentially_and_caps_at_60s() {
        assert_eq!(compute_backoff_ms(0, 0), 2_000);
        assert_eq!(compute_backoff_ms(1, 0), 4_000);
        assert_eq!(compute_backoff_ms(2, 0), 8_000);
        assert_eq!(compute_backoff_ms(3, 0), 16_000);
        assert_eq!(compute_backoff_ms(4, 0), 32_000);
        assert_eq!(compute_backoff_ms(5, 0), 60_000);
        assert_eq!(compute_backoff_ms(12, 99_999), 60_000);
        // Jitter stays bounded within [base, min(60s, base + base/5))
        let with_jitter = compute_backoff_ms(0, 250);
        assert!(with_jitter >= 2_000 && with_jitter < 2_400);
    }

    #[test]
    fn orphan_enc_cleanup_removes_only_partial_enc_files() {
        let dir = std::env::temp_dir().join(format!("printhub-enc-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let orphan = dir.join("partial-upload.enc");
        let keep_pdf = dir.join("completed.pdf");
        let keep_json = dir.join("PB-1234.json");
        std::fs::write(&orphan, b"ciphertext").unwrap();
        std::fs::write(&keep_pdf, b"%PDF-1.4").unwrap();
        std::fs::write(&keep_json, b"{}").unwrap();

        let removed = cleanup_orphan_enc_files(&dir);
        assert_eq!(removed, 1);
        assert!(!orphan.exists());
        assert!(keep_pdf.exists());
        assert!(keep_json.exists());

        // Also test cleanup_open_uploads for mid-session disconnect
        let open_path = dir.join("mid-session.enc");
        let file = File::create(&open_path).unwrap();
        let mut opens = HashMap::new();
        opens.insert(
            "up1".to_string(),
            OpenUpload {
                file,
                path: open_path.clone(),
                filename: "doc.pdf".into(),
                mime: "application/pdf".into(),
                customer_name: "".into(),
                options: json!({}),
                written: 10,
                max_bytes: 1024,
                enc: json!({}),
                head: Vec::new(),
            },
        );
        cleanup_open_uploads(&mut opens);
        assert!(opens.is_empty());
        assert!(!open_path.exists());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
