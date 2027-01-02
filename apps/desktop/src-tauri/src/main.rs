// PrintBridge (internal codename) — Tauri 2 desktop app.
// Local-first: documents, jobs, billing and reports stay on this computer.
// FastAPI server holds only the free account / shop registration.
// Customer QR: PrintHub Cloud bridge (preferred when signed in) or local/tunnel.
//
// NOTE: written and manually reviewed on Linux without a Rust toolchain;
// first compile happens on Windows/macOS or in GitHub Actions (see BUILD.md).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod bridge_crypto;
mod hub;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read};
use std::net::UdpSocket;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};

/// Default / hard cap for local inbox files (shop can set lower via cloud channel).
const MAX_UPLOAD_BYTES: usize = 100 * 1024 * 1024;

// ---------------------------------------------------------------- printers
#[derive(Serialize, Clone)]
pub struct PrinterInfo {
    pub name: String,
    pub status: String,
    pub is_default: bool,
}

const PRINTER_CACHE_TTL: Duration = Duration::from_secs(15);
static PRINTER_CACHE: OnceLock<Mutex<Option<(Instant, Vec<PrinterInfo>)>>> = OnceLock::new();

fn detect_printers_blocking() -> Result<Vec<PrinterInfo>, String> {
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

#[tauri::command]
async fn list_printers(force_refresh: Option<bool>) -> Result<Vec<PrinterInfo>, String> {
    let bypass = force_refresh.unwrap_or(false);
    let cache = PRINTER_CACHE.get_or_init(|| Mutex::new(None));
    if !bypass {
        if let Ok(guard) = cache.lock() {
            if let Some((ref ts, ref list)) = *guard {
                if ts.elapsed() < PRINTER_CACHE_TTL {
                    return Ok(list.clone());
                }
            }
        }
    }
    let printers = tauri::async_runtime::spawn_blocking(detect_printers_blocking)
        .await
        .map_err(|e| format!("Task join error: {e}"))??;
    if let Ok(mut guard) = cache.lock() {
        *guard = Some((Instant::now(), printers.clone()));
    }
    Ok(printers)
}

#[derive(Serialize)]
pub struct PrintResult {
    pub submitted: bool,
    pub physical_confirmed: bool, // spooler acceptance is never proof of output
    pub message: String,
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum PrintColour {
    Bw,
    Colour,
}

fn sanitize_page_range(page_range: Option<&str>) -> Option<String> {
    let raw = page_range?.trim();
    if raw.is_empty() || raw.eq_ignore_ascii_case("all") {
        return None;
    }
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == ',' || *c == '-')
        .collect();
    if clean.is_empty() || !clean.chars().any(|c| c.is_ascii_digit()) {
        None
    } else {
        Some(clean)
    }
}

#[allow(dead_code)]
fn windows_sumatra_args(
    path: &str,
    printer: &str,
    copies: u32,
    duplex: bool,
    short_edge: bool,
    colour: Option<PrintColour>,
    page_range: Option<&str>,
) -> Vec<String> {
    let mut args = vec!["-silent".to_string()];
    if printer.trim().is_empty() {
        args.push("-print-to-default".to_string());
    } else {
        args.push("-print-to".to_string());
        args.push(printer.trim().to_string());
    }
    let mut settings: Vec<String> = Vec::new();
    match colour {
        Some(PrintColour::Bw) => settings.push("monochrome".into()),
        Some(PrintColour::Colour) => settings.push("color".into()),
        None => {}
    }
    if duplex {
        settings.push(if short_edge { "duplexshort" } else { "duplexlong" }.into());
    } else {
        settings.push("simplex".into());
    }
    settings.push(format!("{copies}x"));
    if let Some(range) = sanitize_page_range(page_range) {
        settings.push(range);
    }
    args.push("-print-settings".to_string());
    args.push(settings.join(","));
    args.push(path.to_string());
    args
}

#[allow(dead_code)]
fn is_image_path(path: &str) -> bool {
    let lower = path.to_lowercase();
    [".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tif", ".tiff"]
        .iter()
        .any(|ext| lower.ends_with(ext))
}

#[allow(dead_code)]
fn windows_powershell_print_script(
    path: &str,
    printer: &str,
    copies: u32,
    duplex: bool,
    short_edge: bool,
    colour: Option<PrintColour>,
) -> String {
    let esc = |s: &str| s.replace('\'', "''");
    let color_bool = match colour {
        Some(PrintColour::Bw) => Some("$false"),
        Some(PrintColour::Colour) => Some("$true"),
        None => None,
    };
    if is_image_path(path) {
        let duplex_enum = if duplex {
            if short_edge { "Horizontal" } else { "Vertical" }
        } else {
            "Simplex"
        };
        let printer_line = if printer.trim().is_empty() {
            String::new()
        } else {
            format!("$doc.PrinterSettings.PrinterName = '{}';", esc(printer.trim()))
        };
        let color_line = match color_bool {
            Some(v) => format!("$doc.DefaultPageSettings.Color = {v};"),
            None => String::new(),
        };
        return format!(
            "Add-Type -AssemblyName System.Drawing; \
             $img = [System.Drawing.Image]::FromFile('{}'); \
             $doc = New-Object System.Drawing.Printing.PrintDocument; \
             {printer_line} \
             $doc.PrinterSettings.Copies = {copies}; \
             $doc.PrinterSettings.Duplex = [System.Drawing.Printing.Duplex]::{duplex_enum}; \
             {color_line} \
             $doc.add_PrintPage({{ param($s,$e) $e.Graphics.DrawImage($img, $e.MarginBounds); $e.HasMorePages = $false }}); \
             try {{ $doc.Print() }} finally {{ $img.Dispose(); $doc.Dispose() }}",
            esc(path)
        );
    }

    // PDF / general document fallback when SumatraPDF is not installed:
    // Temporarily apply driver PrintConfiguration (Color + DuplexingMode) and restore afterwards.
    let duplex_mode = if duplex {
        if short_edge { "TwoSidedShortEdge" } else { "TwoSidedLongEdge" }
    } else {
        "OneSided"
    };
    let resolve_printer = if printer.trim().is_empty() {
        "$pname = (Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -First 1 -ExpandProperty Name)".to_string()
    } else {
        format!("$pname = '{}'", esc(printer.trim()))
    };
    let set_color_arg = match color_bool {
        Some(v) => format!(" -Color {v}"),
        None => String::new(),
    };
    let verb_cmd = if printer.trim().is_empty() {
        format!("Start-Process -FilePath '{}' -Verb Print -WindowStyle Hidden -Wait", esc(path))
    } else {
        format!(
            "Start-Process -FilePath '{}' -Verb PrintTo -ArgumentList '{}' -WindowStyle Hidden -Wait",
            esc(path),
            esc(printer.trim())
        )
    };
    format!(
        "{resolve_printer}; \
         $orig = $null; \
         if ($pname) {{ \
           try {{ $orig = Get-PrintConfiguration -PrinterName $pname -ErrorAction Stop }} catch {{}}; \
           try {{ Set-PrintConfiguration -PrinterName $pname -DuplexingMode {duplex_mode}{set_color_arg} -ErrorAction Stop }} catch {{}} \
         }}; \
         try {{ for ($i = 0; $i -lt {copies}; $i++) {{ {verb_cmd} }} }} \
         finally {{ \
           if ($pname -and $orig) {{ \
             try {{ Set-PrintConfiguration -PrinterName $pname -Color $orig.Color -DuplexingMode $orig.DuplexingMode -ErrorAction SilentlyContinue }} catch {{}} \
           }} \
         }}"
    )
}

#[cfg(target_os = "windows")]
fn find_sumatra_pdf() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("SumatraPDF.exe"));
        }
    }
    for env_key in ["LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)"] {
        if let Ok(base) = std::env::var(env_key) {
            candidates.push(PathBuf::from(base).join("SumatraPDF").join("SumatraPDF.exe"));
        }
    }
    for c in candidates {
        if c.is_file() {
            return Some(c);
        }
    }
    if Command::new("SumatraPDF.exe").arg("-version").output().is_ok() {
        return Some(PathBuf::from("SumatraPDF.exe"));
    }
    None
}

#[cfg(not(target_os = "windows"))]
fn cups_print_command(
    path: &str,
    printer: &str,
    copies: u32,
    duplex: bool,
    short_edge: bool,
    colour: Option<PrintColour>,
    page_range: Option<&str>,
) -> std::process::Command {
    let mut cmd = std::process::Command::new("lpr");
    if !printer.trim().is_empty() {
        cmd.args(["-P", printer.trim()]);
    }
    cmd.args(["-#", &copies.to_string()]);
    if duplex {
        let sides = if short_edge { "sides=two-sided-short-edge" } else { "sides=two-sided-long-edge" };
        cmd.args(["-o", sides]);
    }
    if let Some(colour) = colour {
        let mode = match colour {
            PrintColour::Bw => "print-color-mode=monochrome",
            PrintColour::Colour => "print-color-mode=color",
        };
        cmd.args(["-o", mode]);
    }
    if let Some(range) = sanitize_page_range(page_range) {
        cmd.args(["-o", &format!("page-ranges={range}")]);
    }
    cmd.arg(path);
    cmd
}

#[tauri::command]
async fn print_file(
    path: String,
    printer: String,
    copies: u32,
    duplex: bool,
    short_edge: Option<bool>,
    colour: Option<PrintColour>,
    page_range: Option<String>,
) -> Result<PrintResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !PathBuf::from(&path).exists() {
            return Err(format!("File not found: {path}"));
        }
        let copies = copies.clamp(1, 200);
        let short_edge = short_edge.unwrap_or(false);
        #[cfg(target_os = "windows")]
        {
            if path.to_lowercase().ends_with(".pdf") {
                if let Some(sumatra) = find_sumatra_pdf() {
                    let args = windows_sumatra_args(
                        &path,
                        &printer,
                        copies,
                        duplex,
                        short_edge,
                        colour,
                        page_range.as_deref(),
                    );
                    let out = std::process::Command::new(sumatra)
                        .args(&args)
                        .output()
                        .map_err(|e| format!("SumatraPDF print failed: {e}"))?;
                    if !out.status.success() {
                        return Err(format!(
                            "Windows PDF print failed: {}",
                            String::from_utf8_lossy(&out.stderr).trim()
                        ));
                    }
                    return Ok(PrintResult {
                        submitted: true,
                        physical_confirmed: false,
                        message: "Sent to Windows print spooler with colour, duplex, and page settings.".into(),
                    });
                }
            }
            let script = windows_powershell_print_script(&path, &printer, copies, duplex, short_edge, colour);
            let out = std::process::Command::new("powershell")
                .args(["-NoProfile", "-Command", &script])
                .output()
                .map_err(|e| format!("Print command failed: {e}"))?;
            if !out.status.success() {
                return Err(format!(
                    "Windows print failed: {}",
                    String::from_utf8_lossy(&out.stderr).trim()
                ));
            }
            Ok(PrintResult {
                submitted: true,
                physical_confirmed: false,
                message: "Sent to Windows print spooler.".into(),
            })
        }
        #[cfg(not(target_os = "windows"))]
        {
            let out = cups_print_command(
                &path,
                &printer,
                copies,
                duplex,
                short_edge,
                colour,
                page_range.as_deref(),
            )
            .output()
            .map_err(|e| format!("lpr failed: {e}"))?;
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
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

// ---------------------------------------------------------------- documents
pub(crate) fn inbox_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("App data dir unavailable: {e}"))?
        .join("inbox");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Cannot create inbox: {e}"))?;
    Ok(dir)
}

pub(crate) fn safe_name(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or("document");
    let cleaned: String = base
        .chars()
        .map(|c| if c.is_alphanumeric() || "._- ".contains(c) { c } else { '_' })
        .collect();
    if cleaned.trim().is_empty() { "document.pdf".into() } else { cleaned }
}

#[tauri::command]
async fn save_document(app: AppHandle, name: String, data_base64: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = STANDARD
            .decode(data_base64.trim())
            .map_err(|e| format!("Invalid file data: {e}"))?;
        if bytes.len() > MAX_UPLOAD_BYTES {
            return Err(format!("File is over the {} MB limit.", MAX_UPLOAD_BYTES / (1024 * 1024)));
        }
        let path = inbox_dir(&app)?.join(format!("{}-{}", uuid::Uuid::new_v4(), safe_name(&name)));
        std::fs::write(&path, &bytes).map_err(|e| format!("Cannot save document: {e}"))?;
        Ok(path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn export_document(app: AppHandle, name: String, data_base64: String) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    if data_base64.len() > MAX_UPLOAD_BYTES.div_ceil(3) * 4 {
        return Err(format!("The copy exceeds the {} MB file limit.", MAX_UPLOAD_BYTES / (1024 * 1024)));
    }
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = STANDARD.decode(data_base64).map_err(|_| "Could not read the file to save.")?;
        if bytes.is_empty() {
            return Err("The file to save is empty.".into());
        }
        if bytes.len() > MAX_UPLOAD_BYTES {
            return Err(format!("The copy exceeds the {} MB file limit.", MAX_UPLOAD_BYTES / (1024 * 1024)));
        }
        let Some(destination) = app.dialog().file().set_file_name(safe_name(&name)).blocking_save_file() else {
            return Ok(false);
        };
        let path = destination.into_path().map_err(|_| "Choose a local file destination.")?;
        write_export(&path, &bytes).map_err(|e| format!("Could not save the copy. Choose another location or check its permissions. {e}"))?;
        Ok(true)
    })
    .await
    .map_err(|e| format!("Could not finish saving the copy: {e}"))?
}

fn write_export(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let temporary = path.with_file_name(format!(".printhub-{}.tmp", uuid::Uuid::new_v4()));
    let result = std::fs::write(&temporary, bytes).and_then(|_| std::fs::rename(&temporary, path));
    if result.is_err() { let _ = std::fs::remove_file(temporary); }
    result
}

#[tauri::command]
async fn list_documents(app: AppHandle) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = inbox_dir(&app)?;
        let mut out = Vec::new();
        for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            out.push(entry.path().to_string_lossy().to_string());
        }
        out.sort();
        Ok(out)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn read_original_document(app: AppHandle, path: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        read_original_from_inbox(&inbox_dir(&app)?, Path::new(&path))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

fn read_original_from_inbox(inbox: &Path, path: &Path) -> Result<serde_json::Value, String> {
    let inbox = inbox.canonicalize().map_err(|e| e.to_string())?;
    let path = path.canonicalize().map_err(|_| "The original file is no longer available.")?;
    if path.parent() != Some(inbox.as_path()) || !path.is_file() {
        return Err("The original file must be in the PrintHub inbox.".into());
    }
    let extension = path.extension().and_then(|ext| ext.to_str()).unwrap_or_default().to_ascii_lowercase();
    if !matches!(extension.as_str(), "pdf" | "png" | "jpg" | "jpeg") {
        return Err("Only original PDF, JPG and PNG files can be restored.".into());
    }
    let file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
    let mut bytes = Vec::new();
    file.take(MAX_UPLOAD_BYTES as u64 + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    if bytes.len() > MAX_UPLOAD_BYTES {
        return Err(format!("The original is over the {} MB file limit.", MAX_UPLOAD_BYTES / (1024 * 1024)));
    }
    let stored_name = path.file_name().and_then(|name| name.to_str()).ok_or("Invalid original filename.")?;
    let name = match stored_name.get(..36).and_then(|id| uuid::Uuid::parse_str(id).ok()) {
        Some(_) => stored_name.get(36..).and_then(|suffix| suffix.strip_prefix('-')).unwrap_or(stored_name),
        None => stored_name.strip_prefix("PB-")
            .and_then(|rest| rest.split_once('-'))
            .filter(|(token, _)| token.len() == 4 && token.bytes().all(|digit| digit.is_ascii_digit()))
            .map(|(_, name)| name)
            .unwrap_or(stored_name),
    };
    Ok(serde_json::json!({ "name": name, "dataBase64": STANDARD.encode(bytes) }))
}

#[derive(Deserialize)]
struct InboxMeta {
    token: String,
    filename: String,
    #[serde(default)]
    mime: String,
    #[serde(default, rename = "customerName")]
    customer_name: String,
    #[serde(default)]
    options: serde_json::Value,
    path: String,
    #[serde(default, rename = "receivedAt")]
    received_at: u64,
    /// Finishing add-ons (e.g. Spiral binding) the customer chose; prices were set by the shop config.
    #[serde(default)]
    addons: serde_json::Value,
    #[serde(default, rename = "reprintOf")]
    reprint_of: Option<String>,
}

#[derive(Serialize)]
pub struct CustomerUpload {
    pub token: String,
    #[serde(rename = "uploadId")]
    pub upload_id: String,
    pub filename: String,
    pub mime: String,
    #[serde(rename = "customerName")]
    pub customer_name: String,
    pub options: serde_json::Value,
    #[serde(rename = "savedPath")]
    pub saved_path: String,
    #[serde(rename = "dataBase64")]
    pub data_base64: String,
    /// Shop-priced finishing add-ons chosen on the customer page (empty array when none).
    pub addons: serde_json::Value,
    #[serde(rename = "reprintOf", skip_serializing_if = "Option::is_none")]
    pub reprint_of: Option<String>,
}

/// Never purge un-ingested customer uploads (files with an unacknowledged `PB-*.json` sidecar)
/// younger than 30 days, so a shop closed over a weekend or holiday never loses pending files.
const MIN_UNINGESTED_RETENTION_DAYS: u32 = 30;

fn purge_expired_inbox(inbox: &Path, retention_days: u32) {
    if retention_days == 0 {
        return;
    }
    let effective_days = retention_days.max(MIN_UNINGESTED_RETENTION_DAYS);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let max_age = u64::from(effective_days).saturating_mul(86_400);
    let Ok(entries) = std::fs::read_dir(inbox) else { return };
    for entry in entries.filter_map(|e| e.ok()) {
        let meta_path = entry.path();
        if meta_path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let stem = meta_path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
        if !stem.starts_with("PB-") {
            continue;
        }
        let Ok(text) = std::fs::read_to_string(&meta_path) else { continue };
        let Ok(meta) = serde_json::from_str::<InboxMeta>(&text) else { continue };
        let received = if meta.received_at > 0 {
            meta.received_at
        } else {
            meta_path
                .metadata()
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(now)
        };
        if now.saturating_sub(received) < max_age {
            continue;
        }
        let file_path = PathBuf::from(&meta.path);
        if file_path.starts_with(inbox) {
            let _ = std::fs::remove_file(&file_path);
        }
        let _ = std::fs::remove_file(&meta_path);
    }
}

/// Read customer QR uploads; the desktop acknowledges each one after saving it.
/// `retention_days`: delete inbox files older than this (0 = keep forever). Runs on every poll.
#[tauri::command]
async fn take_customer_uploads(app: AppHandle, retention_days: Option<u32>) -> Result<Vec<CustomerUpload>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = inbox_dir(&app)?;
        purge_expired_inbox(&dir, retention_days.unwrap_or(MIN_UNINGESTED_RETENTION_DAYS));
        let mut out = Vec::new();
        let entries: Vec<_> = std::fs::read_dir(&dir)
            .map_err(|e| e.to_string())?
            .filter_map(|e| e.ok())
            .collect();
        for entry in entries {
            let meta_path = entry.path();
            if meta_path.extension().and_then(|s| s.to_str()) != Some("json") {
                continue;
            }
            let stem = meta_path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            if !stem.starts_with("PB-") {
                continue;
            }
            let text = match std::fs::read_to_string(&meta_path) {
                Ok(t) => t,
                Err(_) => continue,
            };
            let meta: InboxMeta = match serde_json::from_str(&text) {
                Ok(m) => m,
                Err(_) => {
                    let _ = std::fs::remove_file(&meta_path);
                    continue;
                }
            };
            let file_path = PathBuf::from(&meta.path);
            if !file_path.starts_with(&dir) || !file_path.is_file() {
                let _ = std::fs::remove_file(&meta_path);
                continue;
            }
            let bytes = match std::fs::read(&file_path) {
                Ok(b) => b,
                Err(_) => continue,
            };
            if bytes.len() > MAX_UPLOAD_BYTES {
                let _ = std::fs::remove_file(&file_path);
                let _ = std::fs::remove_file(&meta_path);
                continue;
            }
            out.push(CustomerUpload {
                token: meta.token,
                upload_id: stem.to_owned(),
                filename: meta.filename,
                mime: meta.mime,
                customer_name: meta.customer_name,
                options: meta.options,
                saved_path: file_path.to_string_lossy().to_string(),
                data_base64: STANDARD.encode(&bytes),
                addons: if meta.addons.is_array() { meta.addons } else { serde_json::json!([]) },
                reprint_of: meta.reprint_of,
            });
        }
        out.sort_by(|a, b| a.token.cmp(&b.token));
        Ok(out)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn acknowledge_customer_upload(app: AppHandle, upload_id: String, saved_path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        acknowledge_upload_in_inbox(&inbox_dir(&app)?, &upload_id, &saved_path)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

fn acknowledge_upload_in_inbox(inbox: &Path, upload_id: &str, saved_path: &str) -> Result<(), String> {
    let Some(id) = upload_id.strip_prefix("PB-") else { return Err("Invalid upload reference.".into()); };
    // Four-digit and hex relay sidecar IDs are retained for uploads queued by older builds.
    let legacy_digits = id.len() == 4 && id.bytes().all(|b| b.is_ascii_digit());
    let legacy_hex = (12..=64).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_hexdigit());
    if !legacy_digits && !legacy_hex && uuid::Uuid::parse_str(id).is_err() {
        return Err("Invalid upload reference.".into());
    }
    let path = inbox.join(format!("{upload_id}.json"));
    let text = match std::fs::read_to_string(&path) {
        Ok(text) => text,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e.to_string()),
    };
    let meta: InboxMeta = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    if meta.path == saved_path {
        match std::fs::remove_file(path) {
            Ok(()) => (),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (),
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

#[tauri::command]
async fn delete_document(app: AppHandle, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = inbox_dir(&app)?;
        let target = PathBuf::from(&path);
        if !target.starts_with(&dir) {
            return Err("Refusing to delete outside the app inbox.".into());
        }
        std::fs::remove_file(&target).map_err(|e| format!("Delete failed: {e}"))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

// ---------------------------------------------------------------- local QR server
/// One type / size of a service with its own price (e.g. "4×6" ₹120).
#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
pub struct ShopServiceVariantDto {
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub price: f64,
}

#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
pub struct ShopServiceDto {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub hint: String,
    #[serde(default)]
    pub unit: String,
    #[serde(default)]
    pub price: f64,
    /// Pinned by the shop owner as a top service on the customer upload page.
    #[serde(default)]
    pub featured: bool,
    /// Optional types / sizes with their own prices. Older payloads omit this.
    #[serde(default)]
    pub variants: Vec<ShopServiceVariantDto>,
}

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct StaffJobSnapshot {
    pub id: String,
    pub token: String,
    #[serde(default)]
    pub request_no: u64,
    pub title: String,
    #[serde(default)]
    pub customer_name: String,
    #[serde(default)]
    pub pages: u32,
    #[serde(default)]
    pub copies: u32,
    #[serde(default)]
    pub colour: String,
    #[serde(default)]
    pub sides: String,
    #[serde(default)]
    pub paper: String,
    #[serde(default)]
    pub amount: f64,
    pub status: String,
    #[serde(default)]
    pub paid: bool,
    #[serde(default)]
    pub payment_method: Option<String>,
    #[serde(default)]
    pub requested_services: Vec<String>,
    #[serde(default)]
    pub saved_path: Option<String>,
    #[serde(default)]
    pub created_at: i64,
    #[serde(default)]
    pub updated_at: i64,
    #[serde(default)]
    pub acted_by_staff_id: Option<String>,
    #[serde(default)]
    pub acted_by_staff_name: Option<String>,
    #[serde(default)]
    pub station_name: Option<String>,
}

#[derive(Clone, Serialize, Deserialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StaffAction {
    pub id: String,
    pub job_id: String,
    pub token: String,
    pub action: String,
    pub created_at: u64,
    #[serde(default)]
    pub staff_id: Option<String>,
    #[serde(default)]
    pub staff_name: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StaffActionIn {
    // Walk-in / service jobs may omit one of these; the other still identifies the job.
    #[serde(default)]
    job_id: String,
    #[serde(default)]
    token: String,
    action: String,
    #[serde(default)]
    staff_id: Option<String>,
    #[serde(default)]
    staff_name: Option<String>,
}

#[derive(Clone, Default)]
struct StaffState {
    key: String,
    jobs: Vec<StaffJobSnapshot>,
    pending_actions: Vec<StaffAction>,
    /// Actions already handed to the desktop, kept briefly (unix secs) so a stale board sync
    /// racing the desktop's own state update can never flip a card back to its old state.
    recent_actions: Vec<StaffAction>,
}

const RECENT_ACTION_TTL_SECS: u64 = 10;

fn unix_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn job_matches_action(job: &StaffJobSnapshot, job_id: &str, token: &str) -> bool {
    (!job_id.is_empty() && job.id == job_id) || (!token.is_empty() && job.token == token)
}

fn apply_action_to_snapshot(
    job: &mut StaffJobSnapshot,
    action: &str,
    staff_id: &Option<String>,
    staff_name: &Option<String>,
) {
    match action {
        "print_pc" => job.status = "printing".into(),
        "paid_cash" => {
            job.paid = true;
            job.payment_method = Some("cash".into());
        }
        "paid_upi" => {
            job.paid = true;
            job.payment_method = Some("upi".into());
        }
        "mark_ready" => job.status = "ready".into(),
        "mark_done" => job.status = "collected".into(),
        "cancel" => job.status = "cancelled".into(),
        _ => return,
    }
    if staff_id.is_some() {
        job.acted_by_staff_id = staff_id.clone();
    }
    if staff_name.is_some() {
        job.acted_by_staff_name = staff_name.clone();
    }
    job.station_name = Some("Mobile Counter".into());
}

impl StaffState {
    /// Replace the mirrored board with the desktop's snapshot while re-applying phone actions the
    /// desktop has not confirmed yet, so the phone never sees a tapped card revert.
    fn replace_jobs_keeping_pending(&mut self, mut jobs: Vec<StaffJobSnapshot>) {
        let now = unix_secs();
        self.recent_actions
            .retain(|a| now.saturating_sub(a.created_at) <= RECENT_ACTION_TTL_SECS);
        for act in self.recent_actions.iter().chain(self.pending_actions.iter()) {
            if let Some(job) = jobs.iter_mut().find(|j| job_matches_action(j, &act.job_id, &act.token)) {
                apply_action_to_snapshot(job, &act.action, &act.staff_id, &act.staff_name);
            }
        }
        self.jobs = jobs;
    }
}

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BackupMeta {
    pub filename: String,
    pub path: String,
    pub bytes: u64,
    pub created_at: u64,
}

#[derive(Clone, Serialize)]
pub struct ServerStatus {
    pub running: bool,
    pub address: String,
    pub url: String,
    pub port: u16,
    pub inbox: String,
    #[serde(rename = "tunnelRunning")]
    pub tunnel_running: bool,
    #[serde(rename = "staffUrl")]
    pub staff_url: String,
    #[serde(rename = "staffKey")]
    pub staff_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warning: Option<String>,
}

#[cfg_attr(test, derive(Default))]
struct ServerConfig {
    token: String,
    shop_name: String,
    qr_tagline: String,
    shop_logo_data_url: String,
    shop_phone: String,
    qr_bg_preset: String,
    qr_bg_color: String,
    qr_bg_image_data_url: String,
    pricing_enabled: bool,
    bw_rate: f64,
    colour_rate: f64,
    minimum_order: f64,
    /// Per-sheet rates for double-sided prints; 0 means "use the single-sided rate".
    bw_duplex_rate: f64,
    colour_duplex_rate: f64,
    public_hostname: String,
    tunnel_token: String,
    shop_mode: bool,
    services: Vec<ShopServiceDto>,
    ads_config_json: String,
    featured_service_count: u8,
    /// Owner switch: show the planned sample ad placements (banner + muted video) on customer phones.
    sample_ads_preview: bool,
    /// Auto-delete policy for completed/printed files on disk: "off" | "1h" | "6h" | "eod".
    auto_delete_policy: String,
    shop_language: String,
}

impl ServerConfig {
    /// Shop mode OFF means the customer page shows no services and no shop rates, whatever the
    /// saved service list says. Every path that builds a config goes through this.
    fn normalized(mut self) -> Self {
        if !self.shop_mode {
            self.services.clear();
            self.pricing_enabled = false;
        }
        self
    }
}

/// Branding / services / rates that can change while customer uploads stay on.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QrLiveConfig {
    #[serde(default)]
    shop_name: String,
    #[serde(default)]
    qr_tagline: String,
    #[serde(default)]
    shop_logo_data_url: String,
    #[serde(default)]
    shop_phone: String,
    #[serde(default)]
    qr_bg_preset: String,
    #[serde(default)]
    qr_bg_color: String,
    #[serde(default)]
    qr_bg_image_data_url: String,
    #[serde(default)]
    pricing_enabled: bool,
    #[serde(default)]
    bw_rate: f64,
    #[serde(default)]
    colour_rate: f64,
    #[serde(default)]
    minimum_order: f64,
    #[serde(default)]
    bw_duplex_rate: f64,
    #[serde(default)]
    colour_duplex_rate: f64,
    #[serde(default)]
    shop_mode: bool,
    #[serde(default)]
    services: Vec<ShopServiceDto>,
    #[serde(default)]
    featured_service_count: Option<u8>,
    #[serde(default)]
    ads_config_json: Option<String>,
    #[serde(default)]
    sample_ads_preview: bool,
    #[serde(default)]
    auto_delete_policy: Option<String>,
    #[serde(default)]
    shop_language: Option<String>,
    /// Token queue display customization (None = keep the current board settings).
    #[serde(default)]
    queue_display: Option<QueueDisplayConfig>,
}

/// Keep the endpoint (token, host, tunnel) of `old` and take everything else from `live`.
fn live_updated_config(old: &ServerConfig, live: QrLiveConfig) -> ServerConfig {
    ServerConfig {
        token: old.token.clone(),
        public_hostname: old.public_hostname.clone(),
        tunnel_token: old.tunnel_token.clone(),
        shop_name: live.shop_name,
        qr_tagline: live.qr_tagline,
        shop_logo_data_url: live.shop_logo_data_url,
        shop_phone: live.shop_phone,
        qr_bg_preset: live.qr_bg_preset,
        qr_bg_color: live.qr_bg_color,
        qr_bg_image_data_url: live.qr_bg_image_data_url,
        pricing_enabled: live.pricing_enabled,
        bw_rate: live.bw_rate,
        colour_rate: live.colour_rate,
        minimum_order: live.minimum_order,
        bw_duplex_rate: live.bw_duplex_rate,
        colour_duplex_rate: live.colour_duplex_rate,
        shop_mode: live.shop_mode,
        services: live.services,
        ads_config_json: live.ads_config_json.unwrap_or_else(|| old.ads_config_json.clone()),
        featured_service_count: if live.featured_service_count == Some(4) { 4 } else { 2 },
        sample_ads_preview: live.sample_ads_preview,
        auto_delete_policy: live
            .auto_delete_policy
            .as_deref()
            .map(|p| normalize_auto_delete_policy(p).to_string())
            .unwrap_or_else(|| normalize_auto_delete_policy(&old.auto_delete_policy).to_string()),
        shop_language: live
            .shop_language
            .as_deref()
            .map(normalize_shop_language)
            .unwrap_or_else(|| normalize_shop_language(&old.shop_language)),
    }
    .normalized()
}

#[derive(Default)]
pub(crate) struct ServerState {
    pub(crate) running: Arc<AtomicBool>,
    pub(crate) status: Option<ServerStatus>,
    config: Option<Arc<ServerConfig>>,
    pub(crate) tunnel_child: Option<Child>,
    /// HTTPS origin from quick tunnel (e.g. https://….trycloudflare.com) or named host.
    pub(crate) tunnel_origin: Option<String>,
    pay: PayBoard,
    staff: StaffState,
    pub(crate) hub: hub::HubState,
    auto_delete: AutoDeleteState,
    queue_display: QueueDisplayConfig,
}

#[derive(Clone, Default)]
struct AutoDeleteState {
    policy: String,
    tz_offset_minutes: i32,
    deleted_count: u64,
    last_run_at: u64,
}

#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AutoDeleteStatus {
    pub policy: String,
    pub deleted_count: u64,
    pub last_run_at: u64,
    pub deleted_job_ids: Vec<String>,
}

#[derive(Clone, Default)]
struct PayBoard {
    enabled: bool,
    upi_id: String,
    shop_name: String,
    /// True when the shop uses pricing (priced bills expected). When false, customers
    /// open their UPI app with no amount and type it themselves.
    pricing_enabled: bool,
    bills: HashMap<String, PayBill>,
}

#[derive(Clone)]
struct PayBill {
    paise: i64,
    paid: bool,
    cancelled: bool,
}

#[derive(Deserialize)]
struct PayBillIn {
    token: String,
    amount: f64,
    paid: bool,
    cancelled: bool,
}

impl PayBoard {
    fn collect_ready(&self) -> bool {
        self.enabled && valid_upi_id(&self.upi_id)
    }
}

fn customer_public_url(public_hostname: &str, token: &str, lan_ip: &str, port: u16) -> String {
    let host = public_hostname.trim().trim_end_matches('/');
    let host = host
        .strip_prefix("https://")
        .or_else(|| host.strip_prefix("http://"))
        .unwrap_or(host)
        .trim_end_matches('/');
    if !host.is_empty() {
        format!("https://{host}/s/{token}")
    } else {
        format!("http://{lan_ip}:{port}/s/{token}")
    }
}

fn scan_url(tunnel_origin: Option<&str>, public_hostname: &str, token: &str, lan_ip: &str, port: u16) -> String {
    if let Some(origin) = tunnel_origin.map(str::trim).filter(|o| !o.is_empty()) {
        return format!("{}/s/{}", origin.trim_end_matches('/'), token);
    }
    customer_public_url(public_hostname, token, lan_ip, port)
}

fn extract_trycloudflare_origin(text: &str) -> Option<String> {
    let marker = "trycloudflare.com";
    let start = text.find("https://")?;
    let rest = &text[start..];
    let end = rest.find(marker)? + marker.len();
    let candidate = &rest[..end];
    if candidate.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '/' | '.' | '-')) {
        Some(candidate.trim_end_matches('/').to_string())
    } else {
        None
    }
}

fn cloudflared_missing(err: &std::io::Error) -> String {
    if err.kind() == std::io::ErrorKind::NotFound {
        "cloudflared not found. Install Cloudflare Tunnel (cloudflared) and put it on PATH — required for customer QR without shop Wi‑Fi.".into()
    } else {
        format!("Could not start cloudflared: {err}")
    }
}

pub(crate) fn stop_tunnel_child(child: &mut Option<Child>) {
    if let Some(mut proc) = child.take() {
        let _ = proc.kill();
        let _ = proc.wait();
    }
}

fn start_named_tunnel(token: &str) -> Result<Child, String> {
    let token = token.trim();
    if token.is_empty() {
        return Err("Tunnel token is empty.".into());
    }
    Command::new("cloudflared")
        .args(["tunnel", "run", "--token", token])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| cloudflared_missing(&e))
}

/// Quick tunnel: public HTTPS without a custom domain (URL changes each start).
fn start_quick_tunnel(port: u16) -> Result<(Child, String), String> {
    let mut child = Command::new("cloudflared")
        .args([
            "tunnel",
            "--url",
            &format!("http://127.0.0.1:{port}"),
            "--no-autoupdate",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| cloudflared_missing(&e))?;

    let stderr = child.stderr.take().ok_or_else(|| "cloudflared stderr unavailable".to_string())?;
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut buf = String::new();
        for line in BufReader::new(stderr).lines() {
            let Ok(line) = line else { break };
            buf.push_str(&line);
            buf.push('\n');
            if let Some(origin) = extract_trycloudflare_origin(&buf) {
                let _ = tx.send(origin);
                break;
            }
        }
    });

    match rx.recv_timeout(Duration::from_secs(25)) {
        Ok(origin) => Ok((child, origin)),
        Err(_) => {
            let _ = child.kill();
            let _ = child.wait();
            Err("Timed out waiting for a public tunnel URL. Check internet, then try Customer QR again.".into())
        }
    }
}

fn staff_public_url(tunnel_origin: Option<&str>, public_hostname: &str, staff_key: &str, lan_ip: &str, port: u16) -> String {
    if staff_key.trim().is_empty() {
        return String::new();
    }
    if let Some(origin) = tunnel_origin.map(str::trim).filter(|o| !o.is_empty()) {
        return format!("{}/staff?key={}", origin.trim_end_matches('/'), staff_key);
    }
    let host = public_hostname.trim().trim_end_matches('/');
    let host = host
        .strip_prefix("https://")
        .or_else(|| host.strip_prefix("http://"))
        .unwrap_or(host)
        .trim_end_matches('/');
    if !host.is_empty() {
        format!("https://{host}/staff?key={staff_key}")
    } else {
        format!("http://{lan_ip}:{port}/staff?key={staff_key}")
    }
}

impl Drop for ServerState {
    fn drop(&mut self) {
        self.running.store(false, Ordering::SeqCst);
        stop_tunnel_child(&mut self.tunnel_child);
    }
}

impl ServerState {
    fn ensure_staff_key(&mut self) -> String {
        self.ensure_staff_key_with(None)
    }

    fn ensure_staff_key_with(&mut self, preferred: Option<&str>) -> String {
        if let Some(k) = preferred.map(str::trim).filter(|s| !s.is_empty()) {
            self.staff.key = k.to_string();
            return self.staff.key.clone();
        }
        if self.staff.key.trim().is_empty() {
            self.staff.key = uuid::Uuid::new_v4().simple().to_string();
        }
        self.staff.key.clone()
    }

    /// Swap in new branding / services / rates without touching the port, token or tunnel.
    /// Returns false when the server is not running.
    fn apply_live_config(&mut self, live: QrLiveConfig) -> bool {
        if let Some(qd) = live.queue_display.clone() {
            self.queue_display = qd.normalized();
        }
        if !self.running.load(Ordering::SeqCst) {
            return false;
        }
        let Some(old) = self.config.clone() else { return false };
        self.config = Some(Arc::new(live_updated_config(&old, live)));
        true
    }

    fn refresh(&mut self, port: u16, config: Arc<ServerConfig>) -> Result<ServerStatus, String> {
        let mut status = self.status.clone().ok_or_else(|| "Server already running".to_string())?;
        if status.port != port || !self.config.as_ref().is_some_and(|active| active.token == config.token) {
            return Err("Turn off customer uploads before changing the port or shop code.".into());
        }
        let staff_key = self.ensure_staff_key();
        status.url = scan_url(
            self.tunnel_origin.as_deref(),
            &config.public_hostname,
            &config.token,
            &status.address,
            status.port,
        );
        status.staff_key = staff_key.clone();
        status.staff_url = staff_public_url(
            self.tunnel_origin.as_deref(),
            &config.public_hostname,
            &staff_key,
            &status.address,
            status.port,
        );
        status.tunnel_running = self.tunnel_child.as_mut().map(|c| c.try_wait().ok().flatten().is_none()).unwrap_or(false);
        self.config = Some(config);
        self.status = Some(status.clone());
        Ok(status)
    }
}

pub(crate) type SharedServer = Arc<Mutex<ServerState>>;

fn detect_local_ip() -> Result<String, String> {
    let sock = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
    sock.connect("8.8.8.8:80").map_err(|e| e.to_string())?;
    Ok(sock.local_addr().map_err(|e| e.to_string())?.ip().to_string())
}

#[tauri::command]
async fn get_local_ip() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(detect_local_ip)
        .await
        .map_err(|e| format!("Task join error: {e}"))?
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
    #[serde(default)]
    addons: Vec<UploadAddonIn>,
}

/// An add-on as sent by the customer phone. Only `id` and `variant` are trusted: the name
/// and price are looked up again from the shop's own service list.
#[derive(Deserialize, Default, Debug, Clone)]
struct UploadAddonIn {
    #[serde(default)]
    id: String,
    #[serde(default)]
    variant: String,
}

/// Re-price customer-chosen add-ons from the shop config so a phone can never change a price.
/// Unknown services, or any add-on while Shop mode is off, are dropped.
fn sanitize_addons(config: &ServerConfig, requested: &[UploadAddonIn]) -> Vec<serde_json::Value> {
    if !config.shop_mode {
        return Vec::new();
    }
    let mut out: Vec<serde_json::Value> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for add in requested.iter().take(12) {
        let Some(svc) = config.services.iter().find(|s| s.id == add.id) else { continue };
        if !seen.insert(svc.id.clone()) {
            continue;
        }
        let (variant, price) = if svc.variants.is_empty() {
            (String::new(), svc.price)
        } else {
            match svc.variants.iter().find(|v| v.label == add.variant) {
                Some(v) => (v.label.clone(), v.price),
                None => continue,
            }
        };
        let label = if variant.is_empty() { svc.name.clone() } else { format!("{} · {}", svc.name, variant) };
        out.push(serde_json::json!({
            "id": svc.id,
            "name": svc.name,
            "variant": variant,
            "label": label,
            "price": if config.pricing_enabled { price } else { 0.0 },
            "unit": svc.unit,
        }));
    }
    out
}

fn json_response(status: u16, body: serde_json::Value) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let text = body.to_string();
    let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"application/json"[..]).unwrap();
    tiny_http::Response::from_string(text).with_status_code(status).with_header(header)
}

fn with_cors(
    resp: tiny_http::Response<std::io::Cursor<Vec<u8>>>,
) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let h1 = tiny_http::Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap();
    let h2 = tiny_http::Header::from_bytes(
        &b"Access-Control-Allow-Headers"[..],
        &b"Content-Type, X-Hub-Token, X-Station-Name"[..],
    )
    .unwrap();
    let h3 = tiny_http::Header::from_bytes(
        &b"Access-Control-Allow-Methods"[..],
        &b"GET, POST, OPTIONS"[..],
    )
    .unwrap();
    resp.with_header(h1).with_header(h2).with_header(h3)
}

fn hub_json_response(status: u16, body: serde_json::Value) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    with_cors(json_response(status, body))
}

fn request_header(request: &tiny_http::Request, name: &str) -> Option<String> {
    request
        .headers()
        .iter()
        .find(|h| h.field.as_str().as_str().eq_ignore_ascii_case(name))
        .map(|h| h.value.as_str().trim().to_string())
        .filter(|s| !s.is_empty())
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

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = |c: u8| match c {
                b'0'..=b'9' => Some(c - b'0'),
                b'a'..=b'f' => Some(c - b'a' + 10),
                b'A'..=b'F' => Some(c - b'A' + 10),
                _ => None,
            };
            if let (Some(hi), Some(lo)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(if bytes[i] == b'+' { b' ' } else { bytes[i] });
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn uri_encode(value: &str) -> String {
    let mut out = String::new();
    for b in value.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn valid_upi_id(id: &str) -> bool {
    let id = id.trim();
    let Some((user, host)) = id.split_once('@') else { return false };
    if id.matches('@').count() != 1 || user.contains("..") || host.contains("..") {
        return false;
    }
    let user_ok = (2..=256).contains(&user.len())
        && user.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'));
    let host_ok = (2..=64).contains(&host.len())
        && host.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
        && host.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
        && !host.starts_with('.')
        && !host.ends_with('.')
        && !host.starts_with('-');
    user_ok && host_ok
}

fn collection_ref(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 7 && bytes.starts_with(b"PB-") && bytes[3..].iter().all(u8::is_ascii_digit)
}

fn amount_paise(amount: f64) -> Option<i64> {
    if !amount.is_finite() || amount <= 0.0 || amount > 100_000.0 {
        return None;
    }
    let paise = (amount * 100.0).round() as i64;
    if paise <= 0 || ((paise as f64) / 100.0 - amount).abs() > 0.001 {
        return None;
    }
    Some(paise)
}

/// Open-amount UPI link (no amount param): the UPI app opens to the shop's UPI ID with an editable amount box.
fn upi_pay_uri_open(pa: &str, pn: &str, note: &str, tr: &str) -> String {
    let name: String = pn.trim().chars().take(50).collect();
    let name = if name.is_empty() { "PrintHub shop".into() } else { name };
    let note: String = note.trim().chars().take(80).collect();
    let tr: String = tr.chars().filter(|c| c.is_ascii_alphanumeric()).take(35).collect();
    format!(
        "upi://pay?pa={}&pn={}&cu=INR&tn={}&tr={}",
        uri_encode(pa.trim()),
        uri_encode(&name),
        uri_encode(&note),
        uri_encode(&tr)
    )
}

fn upi_pay_uri(pa: &str, pn: &str, paise: i64, note: &str, tr: &str) -> String {
    let amount = format!("{:.2}", paise as f64 / 100.0);
    let name: String = pn.trim().chars().take(50).collect();
    let name = if name.is_empty() { "PrintHub shop".into() } else { name };
    let note: String = note.trim().chars().take(80).collect();
    let tr: String = tr.chars().filter(|c| c.is_ascii_alphanumeric()).take(35).collect();
    format!(
        "upi://pay?pa={}&pn={}&am={}&cu=INR&tn={}&tr={}",
        uri_encode(pa.trim()),
        uri_encode(&name),
        uri_encode(&amount),
        uri_encode(&note),
        uri_encode(&tr)
    )
}

fn pay_lookup(shop_token: &str, expected: &str, reference: &str, pay: &PayBoard) -> (u16, serde_json::Value) {
    if shop_token != expected {
        return (403, serde_json::json!({"error": "Invalid shop code"}));
    }
    if !pay.collect_ready() {
        return (200, serde_json::json!({"status": "off"}));
    }
    if !collection_ref(reference) {
        return (200, serde_json::json!({"status": "unavailable"}));
    }
    let bill = pay.bills.get(reference);
    if let Some(bill) = bill {
        if bill.paid {
            return (200, serde_json::json!({"status": "paid"}));
        }
        if bill.cancelled {
            return (200, serde_json::json!({"status": "unavailable"}));
        }
    }
    let priced = bill.filter(|b| b.paise > 0);
    let Some(bill) = priced else {
        if !pay.pricing_enabled {
            // Pricing / shop mode off: let the customer type the amount in their UPI app.
            let uri = upi_pay_uri_open(
                &pay.upi_id,
                &pay.shop_name,
                &format!("PrintHub {reference}"),
                reference,
            );
            return (
                200,
                serde_json::json!({
                    "status": "ready",
                    "amount": "",
                    "manualAmount": true,
                    "shopName": pay.shop_name,
                    "upiId": pay.upi_id,
                    "upiUri": uri
                }),
            );
        }
        if bill.is_some() {
            // Synced, but no price on this job while pricing is on.
            return (200, serde_json::json!({"status": "unavailable"}));
        }
        // Priced shop: wait until the bill is synced so the exact amount is pre-filled.
        return (200, serde_json::json!({"status": "waiting"}));
    };
    let amount = format!("{:.2}", bill.paise as f64 / 100.0);
    let uri = upi_pay_uri(
        &pay.upi_id,
        &pay.shop_name,
        bill.paise,
        &format!("PrintHub {reference}"),
        reference,
    );
    (
        200,
        serde_json::json!({
            "status": "ready",
            "amount": amount,
            "manualAmount": false,
            "shopName": pay.shop_name,
            "upiId": pay.upi_id,
            "upiUri": uri
        }),
    )
}

#[tauri::command]
fn set_pay_board(
    state: State<'_, SharedServer>,
    enabled: bool,
    upi_id: String,
    shop_name: String,
    pricing_enabled: Option<bool>,
    bills: Vec<PayBillIn>,
) -> Result<(), String> {
    if bills.len() > 400 {
        return Err("Too many bills for UPI collect.".into());
    }
    let upi_id = upi_id.trim().to_string();
    let mut board = PayBoard {
        enabled: enabled && valid_upi_id(&upi_id),
        upi_id,
        shop_name: shop_name.trim().chars().take(80).collect(),
        // Older callers did not send this flag; they only enabled phone pay with pricing on.
        pricing_enabled: pricing_enabled.unwrap_or(true),
        bills: HashMap::new(),
    };
    for bill in bills {
        if !collection_ref(&bill.token) {
            continue;
        }
        // Keep zero-amount jobs too, so paid / cancelled state is known when pricing is off.
        let paise = amount_paise(bill.amount).unwrap_or(0);
        let next = PayBill { paise, paid: bill.paid, cancelled: bill.cancelled };
        match board.bills.get(&bill.token) {
            Some(prev) if !prev.paid && bill.paid => {}
            _ => {
                board.bills.insert(bill.token, next);
            }
        }
    }
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    guard.pay = board;
    Ok(())
}

fn job_status_lookup(shop_token: &str, expected: &str, reference: &str, jobs: &[StaffJobSnapshot]) -> (u16, serde_json::Value) {
    if shop_token != expected {
        return (403, serde_json::json!({"error": "Invalid shop code"}));
    }
    if let Some(job) = jobs.iter().find(|j| j.token == reference) {
        let reprint_ok = job
            .saved_path
            .as_deref()
            .map(|p| std::path::Path::new(p).is_file())
            .unwrap_or(false);
        return (200, serde_json::json!({
            "ref": reference,
            "status": job.status,
            "paid": job.paid,
            "tokenNumber": job.token,
            "reprintAvailable": reprint_ok
        }));
    }
    (200, serde_json::json!({
        "ref": reference,
        "status": "received",
        "paid": false,
        "tokenNumber": reference,
        "reprintAvailable": false
    }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReprintPayload {
    token: String,
    original_token: String,
    #[serde(default)]
    customer_name: String,
    #[serde(default)]
    options: serde_json::Value,
    #[serde(default)]
    addons: serde_json::Value,
}

pub(crate) fn create_reprint_from_staff(
    shared: &SharedServer,
    inbox: &PathBuf,
    original_token: &str,
    customer_name: &str,
    options: &serde_json::Value,
    addons: &serde_json::Value,
) -> Result<String, (bool, String)> {
    let orig_ref = original_token.trim();
    if orig_ref.is_empty() {
        return Err((true, "Original job reference is missing".into()));
    }
    let (config_opt, found) = match shared.lock() {
        Ok(st) => {
            let job = st
                .staff
                .jobs
                .iter()
                .find(|j| j.token == orig_ref || j.id == orig_ref)
                .cloned();
            (st.config.clone(), job)
        }
        Err(_) => return Err((false, "Server state locked".into())),
    };
    let Some(job) = found else {
        return Err((true, "Original file is no longer on the shop computer".into()));
    };
    let Some(saved) = job.saved_path.as_deref() else {
        return Err((true, "Original file was auto-deleted".into()));
    };
    let src_path = PathBuf::from(saved);
    let canon_inbox = std::fs::canonicalize(inbox).map_err(|_| (false, "Inbox unavailable".into()))?;
    let canon_src = std::fs::canonicalize(&src_path)
        .map_err(|_| (true, "Original file was auto-deleted".into()))?;
    if !canon_src.starts_with(&canon_inbox) || !canon_src.is_file() {
        return Err((true, "Original file was auto-deleted".into()));
    }
    let upload_id = uuid::Uuid::new_v4();
    let filename = if job.title.trim().is_empty() {
        "reprint.pdf".to_string()
    } else {
        job.title.clone()
    };
    let dest_path = inbox.join(format!("{upload_id}-{}", safe_name(&filename)));
    std::fs::copy(&canon_src, &dest_path)
        .map_err(|_| (false, "Could not copy original file for reprint".into()))?;
    let lower = filename.to_lowercase();
    let mime = if lower.ends_with(".pdf") {
        "application/pdf"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else {
        "application/octet-stream"
    };
    let new_token = unique_inbox_token(inbox);
    let parsed_addons: Vec<UploadAddonIn> = serde_json::from_value(addons.clone()).unwrap_or_default();
    let clean_addons = match config_opt.as_ref() {
        Some(cfg) => sanitize_addons(cfg, &parsed_addons),
        None => Vec::new(),
    };
    let cname = if customer_name.trim().is_empty() {
        job.customer_name.clone()
    } else {
        customer_name.trim().to_string()
    };
    let meta = serde_json::json!({
        "token": new_token,
        "filename": filename,
        "mime": mime,
        "customerName": cname,
        "options": options,
        "addons": clean_addons,
        "reprintOf": orig_ref,
        "path": dest_path.to_string_lossy(),
        "receivedAt": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    });
    let staging = inbox.join(format!("{upload_id}.meta"));
    let sidecar = inbox.join(format!("PB-{upload_id}.json"));
    if std::fs::write(&staging, meta.to_string())
        .and_then(|_| std::fs::rename(&staging, sidecar))
        .is_err()
    {
        let _ = std::fs::remove_file(staging);
        let _ = std::fs::remove_file(dest_path);
        return Err((false, "Shop computer could not save the reprint request".into()));
    }
    Ok(new_token)
}

fn handle_reprint(
    request: &mut tiny_http::Request,
    shared: &SharedServer,
    config: &ServerConfig,
    inbox: &PathBuf,
) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let mut body = String::new();
    if request.as_reader().take(65536).read_to_string(&mut body).is_err() {
        return json_response(400, serde_json::json!({"ok": false, "error": "Could not read reprint request"}));
    }
    let payload: ReprintPayload = match serde_json::from_str(&body) {
        Ok(p) => p,
        Err(_) => return json_response(400, serde_json::json!({"ok": false, "error": "Invalid reprint data"})),
    };
    if payload.token != config.token {
        return json_response(403, serde_json::json!({"ok": false, "error": "Invalid shop code"}));
    }
    match create_reprint_from_staff(
        shared,
        inbox,
        &payload.original_token,
        &payload.customer_name,
        &payload.options,
        &payload.addons,
    ) {
        Ok(tok) => json_response(200, serde_json::json!({"ok": true, "token": tok, "reprinted": true})),
        Err((true, msg)) => json_response(410, serde_json::json!({"ok": false, "expired": true, "error": msg})),
        Err((false, msg)) => json_response(500, serde_json::json!({"ok": false, "expired": false, "error": msg})),
    }
}

fn apply_staff_action(
    state: &mut StaffState,
    hub: &mut hub::HubState,
    provided_key: &str,
    input: StaffActionIn,
) -> (u16, serde_json::Value) {
    let Some(identity) = hub.resolve_staff_key(&state.key, provided_key) else {
        return (403, serde_json::json!({"error": "Invalid staff pairing key"}));
    };
    let valid_action = matches!(
        input.action.as_str(),
        "print_pc" | "paid_cash" | "paid_upi" | "mark_ready" | "mark_done" | "cancel"
    );
    if !valid_action {
        return (400, serde_json::json!({"error": "Unsupported staff action"}));
    }

    // Personal worker phone link takes precedence over client-supplied worker fields.
    let (staff_id, staff_name) = match identity {
        hub::StaffKeyIdentity::Worker { id, name, .. } => (Some(id), Some(name)),
        hub::StaffKeyIdentity::Master => (
            input.staff_id.clone().filter(|s| !s.trim().is_empty()),
            input.staff_name.clone().filter(|s| !s.trim().is_empty()),
        ),
    };

    // Conflict check against authoritative Hub snapshot when present.
    let target_key = if !input.job_id.trim().is_empty() {
        input.job_id.trim()
    } else {
        input.token.trim()
    };
    let hub_action_name = match input.action.as_str() {
        "print_pc" => "print",
        "mark_done" => "done",
        other => other,
    };
    let hub_has_job = hub.snapshot.jobs.iter().any(|j| {
        j.get("id").and_then(|v| v.as_str()) == Some(target_key)
            || j.get("token").and_then(|v| v.as_str()) == Some(target_key)
    });
    if hub_has_job {
        let (code, body) = hub.apply_job_action(
            target_key,
            &hub::HubActionInput {
                action: hub_action_name.to_string(),
                staff_id: staff_id.clone(),
                staff_name: staff_name.clone(),
                station_name: Some("Mobile Counter".into()),
                expected_version: None,
            },
        );
        if code == 409 {
            return (code, body);
        }
    } else if let Some(job) = state
        .jobs
        .iter()
        .find(|j| job_matches_action(j, &input.job_id, &input.token))
    {
        // Fallback conflict check on StaffJobSnapshot when Hub snapshot not yet synced.
        if (input.action == "paid_cash" || input.action == "paid_upi") && job.paid {
            let want = if input.action == "paid_upi" { "upi" } else { "cash" };
            if job.payment_method.as_deref() != Some(want) {
                let existing = job
                    .payment_method
                    .as_deref()
                    .map(|m| m.to_uppercase())
                    .unwrap_or_else(|| "PAID".into());
                let by = job
                    .acted_by_staff_name
                    .as_deref()
                    .filter(|s| !s.is_empty())
                    .map(|s| format!(" by {s}"))
                    .unwrap_or_default();
                return (
                    409,
                    serde_json::json!({
                        "ok": false,
                        "conflict": true,
                        "message": format!("Already marked Paid ({existing}){by}"),
                        "currentStatus": job.status,
                        "paymentMethod": job.payment_method
                    }),
                );
            }
        }
        if input.action == "print_pc" && job.status == "printing" {
            let by = job
                .acted_by_staff_name
                .as_deref()
                .filter(|s| !s.is_empty())
                .map(|s| format!(" by {s}"))
                .unwrap_or_default();
            return (
                409,
                serde_json::json!({
                    "ok": false,
                    "conflict": true,
                    "message": format!("Already printing{by}"),
                    "currentStatus": job.status
                }),
            );
        }
    }

    let now_secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    // Optimistically update the mirrored board so the phone sees immediate feedback.
    if let Some(job) = state
        .jobs
        .iter_mut()
        .find(|j| job_matches_action(j, &input.job_id, &input.token))
    {
        apply_action_to_snapshot(job, input.action.as_str(), &staff_id, &staff_name);
    }
    state.pending_actions.push(StaffAction {
        id: uuid::Uuid::new_v4().to_string(),
        job_id: input.job_id,
        token: input.token,
        action: input.action.clone(),
        created_at: now_secs,
        staff_id,
        staff_name,
    });
    let message = match input.action.as_str() {
        "print_pc" => "Sent to counter PC printer",
        "paid_cash" => "Marked Paid (Cash)",
        "paid_upi" => "Marked Paid (UPI)",
        "mark_ready" => "Marked Ready",
        "mark_done" => "Marked Done",
        "cancel" => "Request cancelled",
        _ => "Synced",
    };
    (200, serde_json::json!({"ok": true, "message": message}))
}

#[tauri::command]
fn sync_staff_board(state: State<'_, SharedServer>, jobs: Vec<StaffJobSnapshot>) -> Result<(), String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    guard.staff.replace_jobs_keeping_pending(jobs);
    Ok(())
}

#[tauri::command]
fn take_staff_actions(state: State<'_, SharedServer>) -> Result<Vec<StaffAction>, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    let actions = std::mem::take(&mut guard.staff.pending_actions);
    guard.staff.recent_actions.extend(actions.iter().cloned());
    Ok(actions)
}

#[tauri::command]
fn rotate_staff_key(state: State<'_, SharedServer>) -> Result<ServerStatus, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    let new_key = uuid::Uuid::new_v4().simple().to_string();
    guard.staff.key = new_key.clone();
    let public_hostname = guard.config.as_ref().map(|c| c.public_hostname.clone()).unwrap_or_default();
    let tunnel_origin = guard.tunnel_origin.clone();
    if let Some(status) = guard.status.as_mut() {
        status.staff_key = new_key.clone();
        status.staff_url = staff_public_url(
            tunnel_origin.as_deref(),
            &public_hostname,
            &new_key,
            &status.address,
            status.port,
        );
        return Ok(status.clone());
    }
    Ok(ServerStatus {
        running: false,
        address: String::new(),
        url: String::new(),
        port: 0,
        inbox: String::new(),
        tunnel_running: false,
        staff_url: String::new(),
        staff_key: new_key,
        warning: None,
    })
}

fn save_backup_to_dir(dir: &PathBuf, label: &str, snapshot_json: &str, max_keep: usize) -> Result<BackupMeta, String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("Could not create backup directory: {e}"))?;
    let now_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let safe_label: String = label
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .take(32)
        .collect();
    let safe_label = if safe_label.is_empty() { "snapshot".into() } else { safe_label };
    let filename = format!("backup-{now_ms}-{safe_label}.json");
    let path = dir.join(&filename);
    std::fs::write(&path, snapshot_json.as_bytes()).map_err(|e| format!("Could not write backup: {e}"))?;
    let bytes = snapshot_json.len() as u64;

    // Retain only the latest max_keep backups.
    let mut entries: Vec<(String, PathBuf)> = std::fs::read_dir(dir)
        .map_err(|e| format!("Could not read backup directory: {e}"))?
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            if name.starts_with("backup-") && name.ends_with(".json") {
                Some((name, e.path()))
            } else {
                None
            }
        })
        .collect();
    entries.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, old_path) in entries.into_iter().skip(max_keep) {
        let _ = std::fs::remove_file(old_path);
    }

    Ok(BackupMeta {
        filename,
        path: path.to_string_lossy().to_string(),
        bytes,
        created_at: (now_ms / 1000) as u64,
    })
}

fn list_backups_in_dir(dir: &PathBuf) -> Vec<BackupMeta> {
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut items: Vec<BackupMeta> = rd
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            if !name.starts_with("backup-") || !name.ends_with(".json") {
                return None;
            }
            let meta = e.metadata().ok()?;
            let created_at = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            Some(BackupMeta {
                filename: name,
                path: e.path().to_string_lossy().to_string(),
                bytes: meta.len(),
                created_at,
            })
        })
        .collect();
    items.sort_by(|a, b| b.filename.cmp(&a.filename));
    items
}

fn backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data dir: {e}"))?;
    Ok(base.join("backups"))
}

#[tauri::command]
async fn save_data_backup(app: AppHandle, label: String, snapshot_json: String) -> Result<BackupMeta, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = backups_dir(&app)?;
        save_backup_to_dir(&dir, &label, &snapshot_json, 5)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn list_data_backups(app: AppHandle) -> Result<Vec<BackupMeta>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = backups_dir(&app)?;
        Ok(list_backups_in_dir(&dir))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}


fn hub_state_path(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data dir: {e}"))?;
    Ok(base.join("hub_state.json"))
}

fn hub_files_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not resolve app data dir: {e}"))?;
    Ok(base.join("hub_files"))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HubInfoOut {
    hub_token: String,
    lan_ip: String,
    port: u16,
    hub_url: String,
    connected_count: usize,
    running: bool,
    hub_updated_at: u64,
}

#[tauri::command]
async fn get_hub_info(state: State<'_, SharedServer>, port: Option<u16>) -> Result<HubInfoOut, String> {
    let shared = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.lock().map_err(|_| "Server state locked".to_string())?;
        let token = guard.hub.ensure_token();
        let running = guard.running.load(Ordering::SeqCst);
        let active_port = guard
            .status
            .as_ref()
            .map(|s| s.port)
            .unwrap_or_else(|| port.unwrap_or(8791));
        let lan_ip = guard
            .status
            .as_ref()
            .map(|s| s.address.clone())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| detect_local_ip().unwrap_or_else(|_| "127.0.0.1".into()));
        let hub_url = format!("http://{lan_ip}:{active_port}");
        Ok(HubInfoOut {
            hub_token: token,
            lan_ip,
            port: active_port,
            hub_url,
            connected_count: guard.hub.active_client_count(),
            running,
            hub_updated_at: guard.hub.snapshot.hub_updated_at,
        })
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn sync_hub_snapshot(
    state: State<'_, SharedServer>,
    snapshot: hub::HubSyncInput,
) -> Result<u64, String> {
    let shared = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.lock().map_err(|_| "Server state locked".to_string())?;
        guard.hub.ensure_token();
        Ok(guard.hub.apply_sync(snapshot))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
fn get_hub_snapshot(state: State<'_, SharedServer>) -> Result<serde_json::Value, String> {
    let guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    Ok(guard.hub.state_json())
}

#[tauri::command]
async fn store_hub_file(app: AppHandle, doc_id: String, data_base64: String) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = hub_files_dir(&app)?;
        let bytes = STANDARD
            .decode(data_base64.trim())
            .map_err(|_| "Invalid base64 document payload".to_string())?;
        if bytes.len() > MAX_UPLOAD_BYTES {
            return Err("File exceeds maximum allowed size".into());
        }
        hub::store_hub_file_bytes(&dir, &doc_id, &bytes)?;
        Ok(bytes.len() as u64)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn start_local_server(
    app: AppHandle,
    state: State<'_, SharedServer>,
    port: u16,
    token: String,
    shop_name: String,
    qr_tagline: String,
    shop_logo_data_url: String,
    shop_phone: String,
    qr_bg_preset: String,
    qr_bg_color: String,
    qr_bg_image_data_url: String,
    pricing_enabled: bool,
    bw_rate: f64,
    colour_rate: f64,
    minimum_order: f64,
    bw_duplex_rate: Option<f64>,
    colour_duplex_rate: Option<f64>,
    public_hostname: Option<String>,
    tunnel_token: Option<String>,
    shop_mode: Option<bool>,
    services: Option<Vec<ShopServiceDto>>,
    ads_config_json: Option<String>,
    staff_key: Option<String>,
    featured_service_count: Option<u8>,
    lan_only: Option<bool>,
    sample_ads_preview: Option<bool>,
    auto_delete_policy: Option<String>,
    shop_language: Option<String>,
) -> Result<ServerStatus, String> {
    let shared_state = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
    let public_hostname = public_hostname.unwrap_or_default();
    let tunnel_token = tunnel_token.unwrap_or_default();
    let shop_mode = shop_mode.unwrap_or(false);
    let services = services.unwrap_or_default();
    let ads_config_json = ads_config_json.unwrap_or_default();
    let lan_only = lan_only.unwrap_or(false);
    // Only stop Cloud Bridge when switching customer QR explicitly to local/tunnel mode.
    // When lan_only is true, the local server runs alongside Cloud Bridge for /staff and /hub/v1/*.
    if !lan_only {
        if let Some(bridge) = app.try_state::<bridge::SharedBridge>() {
            if let Ok(mut b) = bridge.lock() {
                b.stop.store(true, Ordering::SeqCst);
                b.running.store(false, Ordering::SeqCst);
                if let Some(ref mut st) = b.status {
                    st.running = false;
                    st.status = "offline".into();
                    st.last_error = None;
                    st.reconnect_attempt = 0;
                    st.url.clear();
                }
            }
        }
    }
    let config = Arc::new(ServerConfig {
        token,
        shop_name,
        qr_tagline,
        shop_logo_data_url,
        shop_phone,
        qr_bg_preset,
        qr_bg_color,
        qr_bg_image_data_url,
        pricing_enabled,
        bw_rate,
        colour_rate,
        minimum_order,
        bw_duplex_rate: bw_duplex_rate.unwrap_or(0.0),
        colour_duplex_rate: colour_duplex_rate.unwrap_or(0.0),
        public_hostname,
        tunnel_token: tunnel_token.clone(),
        shop_mode,
        services,
        ads_config_json,
        featured_service_count: if featured_service_count == Some(4) { 4 } else { 2 },
        sample_ads_preview: sample_ads_preview.unwrap_or(false),
        auto_delete_policy: normalize_auto_delete_policy(auto_delete_policy.as_deref().unwrap_or("off")).to_string(),
        shop_language: normalize_shop_language(shop_language.as_deref().unwrap_or("en")),
    }
    .normalized());
    let mut guard = shared_state.lock().map_err(|_| "Server state locked".to_string())?;
    if guard.running.load(Ordering::SeqCst) {
        return guard.refresh(port, config);
    }
    let inbox = inbox_dir(&app)?;
    let server = tiny_http::Server::http(("0.0.0.0", port))
        .map_err(|e| format!("Cannot start server on port {port}: {e}. Is it already in use?"))?;
    let ip = detect_local_ip().unwrap_or_else(|_| "127.0.0.1".into());
    let hub_files = hub_files_dir(&app)?;
    guard.hub.ensure_token();
    // Named host → stable HTTPS QR; lan_only → instant LAN bind (coexists with Cloud Bridge);
    // otherwise try quick tunnel and cleanly fall back to shop LAN Wi-Fi if unavailable.
    let (tunnel_child, tunnel_origin, url, warning) = if lan_only {
        let url = format!("http://{ip}:{port}/s/{}", config.token);
        (None, None, url, None)
    } else if !config.public_hostname.trim().is_empty() {
        let child = if tunnel_token.trim().is_empty() {
            None
        } else {
            Some(start_named_tunnel(&tunnel_token)?)
        };
        let url = customer_public_url(&config.public_hostname, &config.token, &ip, port);
        (child, None, url, None)
    } else {
        match start_quick_tunnel(port) {
            Ok((child, origin)) => {
                let url = format!("{}/s/{}", origin.trim_end_matches('/'), config.token);
                (Some(child), Some(origin), url, None)
            }
            Err(err) => {
                let url = format!("http://{ip}:{port}/s/{}", config.token);
                let note = format!("Using local shop Wi-Fi only ({err})");
                (None, None, url, Some(note))
            }
        }
    };
    let staff_key = guard.ensure_staff_key_with(staff_key.as_deref());
    let staff_url = staff_public_url(
        tunnel_origin.as_deref(),
        &config.public_hostname,
        &staff_key,
        &ip,
        port,
    );
    let status = ServerStatus {
        running: true,
        address: ip,
        url,
        port,
        inbox: inbox.to_string_lossy().to_string(),
        tunnel_running: tunnel_child.is_some(),
        staff_url,
        staff_key,
        warning,
    };
    let running = Arc::new(AtomicBool::new(true));
    guard.running = running.clone();
    guard.status = Some(status.clone());
    guard.config = Some(config);
    stop_tunnel_child(&mut guard.tunnel_child);
    guard.tunnel_child = tunnel_child;
    guard.tunnel_origin = tunnel_origin;
    let shared = Arc::clone(&shared_state);
    drop(guard);

    // Lightweight 8-worker thread pool so large file uploads never stall /staff or /hub/v1/state polling.
    let (tx, rx) = std::sync::mpsc::channel::<tiny_http::Request>();
    let rx = Arc::new(Mutex::new(rx));
    for _ in 0..8 {
        let worker_rx = Arc::clone(&rx);
        let worker_shared = Arc::clone(&shared);
        let worker_running = Arc::clone(&running);
        let worker_inbox = inbox.clone();
        let worker_hub_files = hub_files.clone();
        std::thread::spawn(move || loop {
            let req = match worker_rx.lock() {
                Ok(guard) => guard.recv(),
                Err(_) => break,
            };
            let Ok(mut request) = req else { break };
            if !worker_running.load(Ordering::SeqCst) {
                break;
            }
            let response = handle_http_request(
                &mut request,
                &worker_shared,
                &worker_inbox,
                &worker_hub_files,
            );
            let _ = request.respond(response);
        });
    }

    std::thread::spawn(move || {
        while running.load(Ordering::SeqCst) {
            let request = match server.recv_timeout(std::time::Duration::from_millis(400)) {
                Ok(Some(r)) => r,
                Ok(None) => continue,
                Err(_) => break,
            };
            if tx.send(request).is_err() {
                break;
            }
        }
    });
    Ok(status)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}
fn handle_http_request(
    request: &mut tiny_http::Request,
    shared: &SharedServer,
    inbox: &PathBuf,
    hub_files: &PathBuf,
) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let url = request.url().to_string();
    let method = request.method().clone();
    let path = url.split('?').next().unwrap_or("/").to_string();
    let params = query_params(&url);

    // CORS preflight for Station PC /hub/v1/* calls
    if method == tiny_http::Method::Options && path.starts_with("/hub/v1/") {
        return with_cors(tiny_http::Response::from_string("").with_status_code(204));
    }

    let (config, pay, staff_snap, hub_snap_token, queue_cfg) = match shared.lock() {
        Ok(state) => (
            state.config.clone(),
            state.pay.clone(),
            state.staff.clone(),
            state.hub.hub_token.clone(),
            state.queue_display.clone(),
        ),
        Err(_) => return json_response(500, serde_json::json!({"error": "Server state locked"})),
    };
    let Some(config) = config else {
        return json_response(503, serde_json::json!({"error": "Server not ready"}));
    };

    // ---------------- Shared Shop Hub API (/hub/v1/*) ----------------
    if path.starts_with("/hub/v1/") {
        let provided_token = request_header(request, "X-Hub-Token")
            .or_else(|| params.get("token").map(|s| percent_decode(s)))
            .unwrap_or_default();
        let station_hdr = request_header(request, "X-Station-Name")
            .or_else(|| params.get("station").map(|s| percent_decode(s)))
            .unwrap_or_default();

        // /hub/v1/staff/verify-pin also accepts a valid staff key
        let pin_route_authed = path == "/hub/v1/staff/verify-pin" && {
            let key = params
                .get("key")
                .map(|s| percent_decode(s))
                .unwrap_or_default();
            shared
                .lock()
                .ok()
                .and_then(|st| st.hub.resolve_staff_key(&st.staff.key, &key))
                .is_some()
        };

        let token_ok = !hub_snap_token.is_empty() && provided_token.trim() == hub_snap_token;
        if !token_ok && !pin_route_authed {
            return hub_json_response(403, serde_json::json!({"ok": false, "error": "Invalid hub token"}));
        }

        if method == tiny_http::Method::Get && path == "/hub/v1/ping" {
            let (shop_name, hub_name, count) = match shared.lock() {
                Ok(mut st) => {
                    if !station_hdr.is_empty() {
                        st.hub.record_client(&station_hdr);
                    }
                    let sname = if st.hub.snapshot.shop_name.is_empty() {
                        config.shop_name.clone()
                    } else {
                        st.hub.snapshot.shop_name.clone()
                    };
                    let hname = if st.hub.snapshot.hub_name.is_empty() {
                        "Main Hub PC".into()
                    } else {
                        st.hub.snapshot.hub_name.clone()
                    };
                    (sname, hname, st.hub.active_client_count())
                }
                Err(_) => return hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
            return hub_json_response(
                200,
                serde_json::json!({
                    "ok": true,
                    "shopName": shop_name,
                    "hubName": hub_name,
                    "version": hub::HUB_VERSION,
                    "connectedCount": count
                }),
            );
        }

        if method == tiny_http::Method::Get && path == "/hub/v1/state" {
            let client_id = if !station_hdr.is_empty() {
                station_hdr
            } else {
                request
                    .remote_addr()
                    .map(|a| a.ip().to_string())
                    .unwrap_or_else(|| "station".into())
            };
            return match shared.lock() {
                Ok(mut st) => {
                    st.hub.record_client(&client_id);
                    hub_json_response(200, st.hub.state_json())
                }
                Err(_) => hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
        }

        if method == tiny_http::Method::Post && path == "/hub/v1/sync-state" {
            let mut body = String::new();
            if request.as_reader().take(8 * 1024 * 1024).read_to_string(&mut body).is_err() {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Could not read sync payload"}));
            }
            let Ok(input) = serde_json::from_str::<hub::HubSyncInput>(&body) else {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid sync payload"}));
            };
            return match shared.lock() {
                Ok(mut st) => {
                    let ts = st.hub.apply_sync(input);
                    hub_json_response(200, serde_json::json!({"ok": true, "hubUpdatedAt": ts}))
                }
                Err(_) => hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
        }

        if method == tiny_http::Method::Post && path == "/hub/v1/jobs" {
            let mut body = String::new();
            if request.as_reader().take(512 * 1024).read_to_string(&mut body).is_err() {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Could not read job"}));
            }
            let Ok(job_val) = serde_json::from_str::<serde_json::Value>(&body) else {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid job JSON"}));
            };
            return match shared.lock() {
                Ok(mut st) => match st.hub.upsert_job(job_val) {
                    Ok(saved) => hub_json_response(
                        200,
                        serde_json::json!({"ok": true, "job": saved, "hubUpdatedAt": st.hub.snapshot.hub_updated_at}),
                    ),
                    Err(e) => hub_json_response(400, serde_json::json!({"ok": false, "error": e})),
                },
                Err(_) => hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
        }

        if method == tiny_http::Method::Post
            && path.starts_with("/hub/v1/jobs/")
            && path.ends_with("/action")
        {
            let job_id = path
                .trim_start_matches("/hub/v1/jobs/")
                .trim_end_matches("/action")
                .trim_matches('/');
            let job_id = percent_decode(job_id);
            let mut body = String::new();
            if request.as_reader().take(65536).read_to_string(&mut body).is_err() {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Could not read action"}));
            }
            let Ok(input) = serde_json::from_str::<hub::HubActionInput>(&body) else {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid action payload"}));
            };
            return match shared.lock() {
                Ok(mut st) => {
                    if let Some(ref station) = input.station_name {
                        st.hub.record_client(station);
                    }
                    let (code, resp) = st.hub.apply_job_action(&job_id, &input);
                    hub_json_response(code, resp)
                }
                Err(_) => hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
        }

        if let Some(raw_doc_id) = path.strip_prefix("/hub/v1/files/") {
            let doc_id = percent_decode(raw_doc_id.trim_matches('/'));
            if method == tiny_http::Method::Get {
                let snap = match shared.lock() {
                    Ok(st) => st.hub.snapshot.clone(),
                    Err(_) => return hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
                };
                if let Some((bytes, mime)) = hub::read_hub_file_bytes(hub_files, inbox, &snap, &doc_id) {
                    let ct = tiny_http::Header::from_bytes(&b"Content-Type"[..], mime.as_bytes()).unwrap();
                    return with_cors(tiny_http::Response::from_data(bytes).with_header(ct));
                }
                return hub_json_response(404, serde_json::json!({"ok": false, "error": "Document not found on hub"}));
            }
            if method == tiny_http::Method::Post {
                let mut raw = Vec::new();
                let limit = (MAX_UPLOAD_BYTES as u64) + 1024;
                if request.as_reader().take(limit).read_to_end(&mut raw).is_err() {
                    return hub_json_response(400, serde_json::json!({"ok": false, "error": "Could not read file body"}));
                }
                if raw.len() > MAX_UPLOAD_BYTES {
                    return hub_json_response(413, serde_json::json!({"ok": false, "error": "File too large"}));
                }
                let ct = request_header(request, "Content-Type").unwrap_or_default().to_lowercase();
                let bytes = if ct.contains("application/json") {
                    let Ok(val) = serde_json::from_slice::<serde_json::Value>(&raw) else {
                        return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid JSON body"}));
                    };
                    let b64 = val.get("dataBase64").and_then(|v| v.as_str()).unwrap_or("");
                    match STANDARD.decode(b64.trim()) {
                        Ok(b) => b,
                        Err(_) => return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid base64"})),
                    }
                } else {
                    raw
                };
                return match hub::store_hub_file_bytes(hub_files, &doc_id, &bytes) {
                    Ok(_) => hub_json_response(200, serde_json::json!({"ok": true, "docId": doc_id, "bytes": bytes.len()})),
                    Err(e) => hub_json_response(400, serde_json::json!({"ok": false, "error": e})),
                };
            }
        }

        if method == tiny_http::Method::Post && path == "/hub/v1/staff/verify-pin" {
            let mut body = String::new();
            if request.as_reader().take(4096).read_to_string(&mut body).is_err() {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Could not read PIN"}));
            }
            let Ok(input) = serde_json::from_str::<hub::VerifyPinInput>(&body) else {
                return hub_json_response(400, serde_json::json!({"ok": false, "error": "Invalid PIN payload"}));
            };
            return match shared.lock() {
                Ok(st) => match st.hub.verify_pin(&input) {
                    Some(staff) => hub_json_response(200, serde_json::json!({"ok": true, "staff": staff})),
                    None => hub_json_response(401, serde_json::json!({"ok": false, "error": "Invalid PIN"})),
                },
                Err(_) => hub_json_response(500, serde_json::json!({"ok": false, "error": "State locked"})),
            };
        }

        return hub_json_response(404, serde_json::json!({"ok": false, "error": "Hub endpoint not found"}));
    }

    // ---------------- Customer QR & Mobile Counter (/staff) ----------------
    if method == tiny_http::Method::Get && path == format!("/s/{}", config.token) {
        let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..]).unwrap();
        tiny_http::Response::from_string(customer_html(&config)).with_header(header)
    } else if method == tiny_http::Method::Get && path == "/api/status" {
        if params.get("token").map(|t| t == &config.token).unwrap_or(false) {
            json_response(200, serde_json::json!({
                "shopName": config.shop_name,
                "pricingEnabled": config.shop_mode && config.pricing_enabled,
                "bwRate": config.bw_rate,
                "colourRate": config.colour_rate,
                "minimumOrder": config.minimum_order,
                "bwDuplexRate": config.bw_duplex_rate,
                "colourDuplexRate": config.colour_duplex_rate,
                "open": true,
                "upiCollect": pay.collect_ready(),
                "shopMode": config.shop_mode,
                "sampleAdsPreview": config.sample_ads_preview,
                "ads": customer_ads_config(&config),
                "autoDeletePolicy": normalize_auto_delete_policy(&config.auto_delete_policy),
                "shopLanguage": normalize_shop_language(&config.shop_language),
                "services": if config.shop_mode { config.services.clone() } else { Vec::new() },
                "featuredServiceCount": if config.featured_service_count == 4 { 4 } else { 2 }
            }))
        } else {
            json_response(403, serde_json::json!({"error": "Invalid shop code"}))
        }
    } else if method == tiny_http::Method::Get && path == "/api/sample-ad.mp4" {
        // Tiny (~58 KB) muted 6s sample video ad. Served for Sample ads preview, or for an enabled
        // video interstitial that has no ad network unit id.
        let ads = customer_ads_config(&config);
        let fallback_video = ads["interstitialEnabled"].as_bool().unwrap_or(false)
            && ads["slots"]["customer_waiting_video"]["unit_id"].as_str().unwrap_or("").trim().is_empty();
        if params.get("token").map(|t| t == &config.token).unwrap_or(false) && (config.sample_ads_preview || fallback_video) {
            sample_ad_response(request_header(request, "Range").as_deref())
        } else {
            json_response(404, serde_json::json!({"error": "Sample ads are off"}))
        }
    } else if method == tiny_http::Method::Get && path == "/api/job-status" {
        let reference = percent_decode(params.get("ref").map(String::as_str).unwrap_or(""));
        let token = percent_decode(params.get("token").map(String::as_str).unwrap_or(""));
        let (status, body) = job_status_lookup(&token, &config.token, &reference, &staff_snap.jobs);
        json_response(status, body)
    } else if method == tiny_http::Method::Get && path == "/api/pay" {
        let reference = percent_decode(params.get("ref").map(String::as_str).unwrap_or(""));
        let token = percent_decode(params.get("token").map(String::as_str).unwrap_or(""));
        let (status, body) = pay_lookup(&token, &config.token, &reference, &pay);
        json_response(status, body)
    } else if method == tiny_http::Method::Get && path == "/queue" {
        let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..]).unwrap();
        tiny_http::Response::from_string(queue_display_html(&config)).with_header(header)
    } else if method == tiny_http::Method::Get && path == "/api/queue-display" {
        let mut body = queue_display_payload(&config.shop_name, true, &staff_snap.jobs, &queue_cfg);
        // Ads config for the idle sponsor strip (slot queue_display_idle). Defaults to OFF.
        if let Some(obj) = body.as_object_mut() {
            let ads: serde_json::Value = serde_json::from_str(config.ads_config_json.trim())
                .unwrap_or_else(|_| serde_json::json!({"adsEnabled": false, "slots": {}}));
            obj.insert("ads".into(), ads);
            obj.insert("sampleAdsPreview".into(), serde_json::Value::Bool(config.sample_ads_preview));
        }
        json_response(200, body)
    } else if method == tiny_http::Method::Get && path == "/staff" {
        let key = percent_decode(params.get("key").map(String::as_str).unwrap_or(""));
        let identity = shared
            .lock()
            .ok()
            .and_then(|st| st.hub.resolve_staff_key(&st.staff.key, &key));
        if let Some(id) = identity {
            let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], &b"text/html; charset=utf-8"[..]).unwrap();
            tiny_http::Response::from_string(staff_html(&config, &key, &id)).with_header(header)
        } else {
            json_response(403, serde_json::json!({"error": "Invalid or revoked staff pairing key"}))
        }
    } else if method == tiny_http::Method::Get && path == "/api/staff/jobs" {
        let key = percent_decode(params.get("key").map(String::as_str).unwrap_or(""));
        let remote_id = request
            .remote_addr()
            .map(|a| format!("phone:{}", a.ip()))
            .unwrap_or_else(|| "phone".into());
        match shared.lock() {
            Ok(mut st) => {
                if let Some(id) = st.hub.resolve_staff_key(&st.staff.key, &key) {
                    let client_label = match id {
                        hub::StaffKeyIdentity::Worker { ref name, .. } => format!("phone:{name}"),
                        hub::StaffKeyIdentity::Master => remote_id,
                    };
                    st.hub.record_client(&client_label);
                    json_response(200, serde_json::json!({
                        "shopName": config.shop_name,
                        "jobs": staff_jobs_for_phone(&st.staff.jobs),
                        "staff": st.hub.public_staff()
                    }))
                } else {
                    json_response(403, serde_json::json!({"error": "Invalid or revoked staff pairing key"}))
                }
            }
            Err(_) => json_response(500, serde_json::json!({"error": "Server state locked"})),
        }
    } else if method == tiny_http::Method::Post && path == "/api/staff/verify-pin" {
        let key = percent_decode(params.get("key").map(String::as_str).unwrap_or(""));
        let mut body = String::new();
        if request.as_reader().take(4096).read_to_string(&mut body).is_err() {
            json_response(400, serde_json::json!({"ok": false, "error": "Could not read PIN"}))
        } else if let Ok(input) = serde_json::from_str::<hub::VerifyPinInput>(&body) {
            match shared.lock() {
                Ok(st) => {
                    if st.hub.resolve_staff_key(&st.staff.key, &key).is_none() {
                        json_response(403, serde_json::json!({"ok": false, "error": "Invalid staff pairing key"}))
                    } else if let Some(staff) = st.hub.verify_pin(&input) {
                        json_response(200, serde_json::json!({"ok": true, "staff": staff}))
                    } else {
                        json_response(401, serde_json::json!({"ok": false, "error": "Invalid PIN"}))
                    }
                }
                Err(_) => json_response(500, serde_json::json!({"ok": false, "error": "Server state locked"})),
            }
        } else {
            json_response(400, serde_json::json!({"ok": false, "error": "Invalid PIN payload"}))
        }
    } else if method == tiny_http::Method::Post && path == "/api/staff/action" {
        let key = percent_decode(params.get("key").map(String::as_str).unwrap_or(""));
        let mut body = String::new();
        if request.as_reader().take(65536).read_to_string(&mut body).is_err() {
            json_response(400, serde_json::json!({"error": "Could not read action"}))
        } else if let Ok(input) = serde_json::from_str::<StaffActionIn>(&body) {
            let (status, resp) = match shared.lock() {
                Ok(mut st) => {
                    let ServerState { ref mut staff, ref mut hub, .. } = *st;
                    apply_staff_action(staff, hub, &key, input)
                }
                Err(_) => (500, serde_json::json!({"error": "Server state locked"})),
            };
            json_response(status, resp)
        } else {
            json_response(400, serde_json::json!({"error": "Invalid action payload"}))
        }
    } else if method == tiny_http::Method::Get && path == "/api/staff/file" {
        let key = percent_decode(params.get("key").map(String::as_str).unwrap_or(""));
        let job_id = percent_decode(params.get("id").map(String::as_str).unwrap_or(""));
        let job_token = percent_decode(params.get("token").map(String::as_str).unwrap_or(""));
        let authed = shared
            .lock()
            .ok()
            .and_then(|st| st.hub.resolve_staff_key(&st.staff.key, &key))
            .is_some();
        if !authed {
            json_response(403, serde_json::json!({"error": "Invalid or revoked staff pairing key"}))
        } else if let Some(job) = staff_snap.jobs.iter().find(|j| (!job_id.is_empty() && j.id == job_id) || (!job_token.is_empty() && j.token == job_token)) {
            if let Some(ref saved) = job.saved_path {
                let target = PathBuf::from(saved);
                if let Ok(canon_inbox) = std::fs::canonicalize(inbox) {
                    if let Ok(canon_target) = std::fs::canonicalize(&target) {
                        if canon_target.starts_with(&canon_inbox) {
                            if let Ok(bytes) = std::fs::read(&canon_target) {
                                let lower = canon_target.to_string_lossy().to_lowercase();
                                let mime = if lower.ends_with(".pdf") { "application/pdf" }
                                    else if lower.ends_with(".png") { "image/png" }
                                    else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") { "image/jpeg" }
                                    else if lower.ends_with(".webp") { "image/webp" }
                                    else { "application/octet-stream" };
                                let header = tiny_http::Header::from_bytes(&b"Content-Type"[..], mime.as_bytes()).unwrap();
                                tiny_http::Response::from_data(bytes).with_header(header)
                            } else {
                                json_response(404, serde_json::json!({"error": "File not found"}))
                            }
                        } else {
                            json_response(403, serde_json::json!({"error": "File outside inbox"}))
                        }
                    } else {
                        json_response(404, serde_json::json!({"error": "File not found"}))
                    }
                } else {
                    json_response(500, serde_json::json!({"error": "Inbox unavailable"}))
                }
            } else {
                json_response(404, serde_json::json!({"error": "No file attached to this job"}))
            }
        } else {
            json_response(404, serde_json::json!({"error": "Job not found"}))
        }
    } else if method == tiny_http::Method::Post && path == "/api/upload" {
        handle_upload(request, &config, inbox)
    } else if method == tiny_http::Method::Post && path == "/api/reprint" {
        handle_reprint(request, shared, &config, inbox)
    } else {
        json_response(404, serde_json::json!({"error": "Not found"}))
    }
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
    if !customer_file_allowed(&lower) {
        return json_response(400, serde_json::json!({"error": "This file type is not supported. Use PDF, Office, text, or image files."}));
    }
    let bytes = match STANDARD.decode(payload.data_base64.trim()) {
        Ok(b) => b,
        Err(_) => return json_response(400, serde_json::json!({"error": "File data is corrupted"})),
    };
    if bytes.len() > MAX_UPLOAD_BYTES {
        return json_response(413, serde_json::json!({"error": format!("File is over the {} MB limit", MAX_UPLOAD_BYTES / (1024 * 1024))}));
    }
    if bytes.is_empty() {
        return json_response(400, serde_json::json!({"error": "The uploaded file is empty."}));
    }
    let upload_id = uuid::Uuid::new_v4();
    let (final_filename, final_mime, file_path) = match convert_and_store_upload(
        inbox,
        &upload_id,
        &payload.filename,
        &payload.mime,
        &bytes,
    ) {
        Ok(v) => v,
        Err(msg) => return json_response(400, serde_json::json!({"error": msg})),
    };
    let token = unique_inbox_token(inbox);
    // Sidecar metadata for the desktop app to pick up as a queue job.
    let meta = serde_json::json!({
        "token": token,
        "filename": final_filename,
        "mime": final_mime,
        "customerName": payload.customer_name,
        "options": payload.options,
        "addons": sanitize_addons(config, &payload.addons),
        "path": file_path.to_string_lossy(),
        "receivedAt": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    });
    let staging = inbox.join(format!("{upload_id}.meta"));
    let sidecar = inbox.join(format!("PB-{upload_id}.json"));
    if std::fs::write(&staging, meta.to_string()).and_then(|_| std::fs::rename(&staging, sidecar)).is_err() {
        let _ = std::fs::remove_file(staging);
        let _ = std::fs::remove_file(file_path);
        return json_response(500, serde_json::json!({"error": "Shop computer could not save the request"}));
    }
    json_response(200, serde_json::json!({"ok": true, "token": token}))
}

/// Push new branding, services and rates to the running customer page server in place, with no
/// restart. Customer phones pick the change up on their next `/api/status` poll. Returns false
/// (and does nothing) when the local server is not running.
#[tauri::command]
fn update_qr_server_config(state: State<'_, SharedServer>, update: QrLiveConfig) -> Result<bool, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    Ok(guard.apply_live_config(update))
}

#[tauri::command]
async fn stop_local_server(state: State<'_, SharedServer>) -> Result<ServerStatus, String> {
    let shared = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || {
        let mut guard = shared.lock().map_err(|_| "Server state locked".to_string())?;
        guard.running.store(false, Ordering::SeqCst);
        stop_tunnel_child(&mut guard.tunnel_child);
        guard.tunnel_origin = None;
        let mut status = guard.status.clone().unwrap_or(ServerStatus {
            running: false,
            address: String::new(),
            url: String::new(),
            port: 0,
            inbox: String::new(),
            tunnel_running: false,
            staff_url: String::new(),
            staff_key: String::new(),
            warning: None,
        });
        status.running = false;
        status.tunnel_running = false;
        guard.status = Some(status.clone());
        Ok(status)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
fn local_server_status(state: State<'_, SharedServer>) -> Result<ServerStatus, String> {
    let mut guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    let tunnel_alive = guard
        .tunnel_child
        .as_mut()
        .map(|c| c.try_wait().ok().flatten().is_none())
        .unwrap_or(false);
    if let Some(status) = guard.status.as_mut() {
        if status.running {
            status.tunnel_running = tunnel_alive;
        }
    }
    Ok(guard.status.clone().unwrap_or(ServerStatus {
        running: false,
        address: String::new(),
        url: String::new(),
        port: 0,
        inbox: String::new(),
        tunnel_running: false,
        staff_url: String::new(),
        staff_key: String::new(),
        warning: None,
    }))
}

fn is_office_or_text(lower_name: &str) -> bool {
    const EXT: &[&str] = &[
        ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".rtf", ".odt", ".ods", ".odp",
    ];
    EXT.iter().any(|e| lower_name.ends_with(e))
}

fn is_heic(lower_name: &str) -> bool {
    lower_name.ends_with(".heic") || lower_name.ends_with(".heif")
}

fn customer_file_allowed(lower_name: &str) -> bool {
    const NATIVE: &[&str] = &[
        ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".tif", ".tiff", ".bmp",
    ];
    NATIVE.iter().any(|e| lower_name.ends_with(e)) || is_heic(lower_name) || is_office_or_text(lower_name)
}

fn find_libreoffice() -> Option<PathBuf> {
    let candidates = [
        "soffice",
        "libreoffice",
        "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
        "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
    ];
    for c in candidates {
        let p = PathBuf::from(c);
        if p.is_file() {
            return Some(p);
        }
        if !c.contains('/') && !c.contains('\\') {
            if Command::new(c).arg("--version").output().map(|o| o.status.success()).unwrap_or(false) {
                return Some(p);
            }
        }
    }
    None
}

fn convert_office_to_pdf(src: &Path, out_dir: &Path) -> Result<PathBuf, String> {
    let bin = find_libreoffice().ok_or_else(|| {
        "Office documents (.doc/.docx/.xls/.xlsx/.ppt/.pptx) require LibreOffice on the shop PC. Please export to PDF and upload again.".to_string()
    })?;
    let out = Command::new(bin)
        .args(["--headless", "--norestore", "--convert-to", "pdf", "--outdir"])
        .arg(out_dir)
        .arg(src)
        .output()
        .map_err(|e| format!("Could not run LibreOffice to convert this file: {e}"))?;
    if !out.status.success() {
        return Err("Could not convert this Office document to PDF. Please export to PDF and upload again.".into());
    }
    let stem = src.file_stem().and_then(|s| s.to_str()).unwrap_or("document");
    let pdf_path = out_dir.join(format!("{stem}.pdf"));
    if !pdf_path.is_file() {
        return Err("Office conversion did not produce a PDF. Please upload a PDF instead.".into());
    }
    Ok(pdf_path)
}

fn convert_heic_to_jpg(src: &Path, dst: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        if Command::new("sips")
            .args(["-s", "format", "jpeg"])
            .arg(src)
            .arg("--out")
            .arg(dst)
            .output()
            .map(|o| o.status.success() && dst.is_file())
            .unwrap_or(false)
        {
            return Ok(());
        }
    }
    for (bin, args) in [
        ("magick", vec![src.as_os_str(), dst.as_os_str()]),
        ("heif-convert", vec![src.as_os_str(), dst.as_os_str()]),
    ] {
        if Command::new(bin)
            .args(&args)
            .output()
            .map(|o| o.status.success() && dst.is_file())
            .unwrap_or(false)
        {
            return Ok(());
        }
    }
    Err("HEIC/HEIF photos require macOS sips, ImageMagick, or libheif on the shop PC. Please upload JPG, PNG, or PDF instead.".into())
}

fn validate_pdf_header(bytes: &[u8]) -> Result<(), String> {
    // Allow leading whitespace/BOM before %PDF-
    let head = &bytes[..bytes.len().min(1024)];
    if head.windows(5).any(|w| w == b"%PDF-") {
        Ok(())
    } else {
        Err("This PDF appears corrupted or invalid. Please check the file and try again.".into())
    }
}

fn convert_and_store_upload(
    inbox: &Path,
    upload_id: &uuid::Uuid,
    filename: &str,
    mime: &str,
    bytes: &[u8],
) -> Result<(String, String, PathBuf), String> {
    let lower = filename.to_lowercase();
    let safe = safe_name(filename);
    let stem = Path::new(&safe)
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("document");

    if is_office_or_text(&lower) {
        let tmp_dir = inbox.join(format!("tmp-conv-{upload_id}"));
        std::fs::create_dir_all(&tmp_dir)
            .map_err(|_| "Shop computer could not prepare conversion folder.".to_string())?;
        let src_path = tmp_dir.join(&safe);
        let write_res = std::fs::write(&src_path, bytes);
        if write_res.is_err() {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return Err("Shop computer could not write temporary file for conversion.".into());
        }
        let conv = convert_office_to_pdf(&src_path, &tmp_dir);
        let pdf_tmp = match conv {
            Ok(p) => p,
            Err(e) => {
                let _ = std::fs::remove_dir_all(&tmp_dir);
                return Err(e);
            }
        };
        let pdf_bytes = std::fs::read(&pdf_tmp).unwrap_or_default();
        let _ = std::fs::remove_dir_all(&tmp_dir);
        validate_pdf_header(&pdf_bytes)?;
        let out_name = format!("{stem}.pdf");
        let dest = inbox.join(format!("{upload_id}-{}", safe_name(&out_name)));
        std::fs::write(&dest, &pdf_bytes)
            .map_err(|_| "Shop computer could not save the converted PDF.".to_string())?;
        return Ok((out_name, "application/pdf".into(), dest));
    }

    if is_heic(&lower) {
        let tmp_dir = inbox.join(format!("tmp-conv-{upload_id}"));
        std::fs::create_dir_all(&tmp_dir)
            .map_err(|_| "Shop computer could not prepare conversion folder.".to_string())?;
        let src_path = tmp_dir.join(&safe);
        let dst_tmp = tmp_dir.join(format!("{stem}.jpg"));
        if std::fs::write(&src_path, bytes).is_err() {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return Err("Shop computer could not write temporary HEIC file.".into());
        }
        let conv = convert_heic_to_jpg(&src_path, &dst_tmp);
        if let Err(e) = conv {
            let _ = std::fs::remove_dir_all(&tmp_dir);
            return Err(e);
        }
        let jpg_bytes = std::fs::read(&dst_tmp).unwrap_or_default();
        let _ = std::fs::remove_dir_all(&tmp_dir);
        if jpg_bytes.is_empty() {
            return Err("Converted HEIC photo was empty. Please upload JPG or PNG instead.".into());
        }
        let out_name = format!("{stem}.jpg");
        let dest = inbox.join(format!("{upload_id}-{}", safe_name(&out_name)));
        std::fs::write(&dest, &jpg_bytes)
            .map_err(|_| "Shop computer could not save the converted image.".to_string())?;
        return Ok((out_name, "image/jpeg".into(), dest));
    }

    if lower.ends_with(".pdf") {
        validate_pdf_header(bytes)?;
    }
    let file_path = inbox.join(format!("{upload_id}-{safe}"));
    std::fs::write(&file_path, bytes)
        .map_err(|_| "Shop computer could not save the file.".to_string())?;
    Ok((filename.to_string(), mime.to_string(), file_path))
}

fn unique_inbox_token(inbox: &Path) -> String {
    let mut existing = std::collections::HashSet::new();
    if let Ok(entries) = std::fs::read_dir(inbox) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.extension().and_then(|s| s.to_str()) == Some("json") {
                if let Ok(text) = std::fs::read_to_string(&p) {
                    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&text) {
                        if let Some(tok) = val.get("token").and_then(|v| v.as_str()) {
                            existing.insert(tok.to_string());
                        }
                    }
                }
            }
        }
    }
    for _ in 0..32 {
        let id = uuid::Uuid::new_v4();
        let tok = format!("PB-{:04}", (id.as_u128() % 9000) + 1000);
        if !existing.contains(&tok) {
            return tok;
        }
    }
    let id = uuid::Uuid::new_v4();
    format!("PB-{:06}", (id.as_u128() % 900_000) + 100_000)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConvertedFile {
    pub filename: String,
    pub mime: String,
    pub data_base64: String,
}

#[tauri::command]
async fn convert_file_to_printable(
    app: AppHandle,
    name: String,
    data_base64: String,
) -> Result<ConvertedFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = STANDARD
            .decode(data_base64.trim())
            .map_err(|e| format!("Invalid file data: {e}"))?;
        if bytes.is_empty() {
            return Err("This file is empty.".into());
        }
        if bytes.len() > MAX_UPLOAD_BYTES {
            return Err(format!("File is over the {} MB limit.", MAX_UPLOAD_BYTES / (1024 * 1024)));
        }
        let inbox = inbox_dir(&app)?;
        let id = uuid::Uuid::new_v4();
        let (out_name, out_mime, out_path) = convert_and_store_upload(&inbox, &id, &name, "", &bytes)?;
        let out_bytes = std::fs::read(&out_path).map_err(|e| format!("Could not read converted file: {e}"))?;
        let _ = std::fs::remove_file(&out_path);
        Ok(ConvertedFile {
            filename: out_name,
            mime: out_mime,
            data_base64: STANDARD.encode(&out_bytes),
        })
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

fn shop_initials(name: &str) -> String {
    let parts: Vec<&str> = name.split_whitespace().filter(|s| !s.is_empty()).collect();
    if parts.is_empty() {
        return "PH".into();
    }
    let mut s = String::new();
    for p in parts.iter().take(2) {
        if let Some(c) = p.chars().next() {
            s.extend(c.to_uppercase());
        }
    }
    if s.is_empty() { "PH".into() } else { s }
}

/// Sample video ad bytes (muted 480x270 H.264, 6 s). Embedded so the binary stays self-contained.
const SAMPLE_AD_MP4: &[u8] = include_bytes!("sample_ad.mp4");

/// Serve the sample ad with HTTP Range support (iOS Safari refuses to play video without 206 replies).
fn sample_ad_response(range: Option<&str>) -> tiny_http::Response<std::io::Cursor<Vec<u8>>> {
    let total = SAMPLE_AD_MP4.len();
    let hdr = |k: &str, v: &str| tiny_http::Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap();
    let (start, end, partial) = match range.and_then(|r| r.trim().strip_prefix("bytes=")) {
        Some(spec) => {
            let mut it = spec.splitn(2, '-');
            let a = it.next().unwrap_or("").trim();
            let b = it.next().unwrap_or("").trim();
            let parsed = if a.is_empty() {
                // suffix range: last N bytes
                b.parse::<usize>().ok().filter(|n| *n > 0).map(|n| (total.saturating_sub(n), total - 1))
            } else {
                a.parse::<usize>().ok().map(|s| {
                    let e = b.parse::<usize>().ok().map(|e| e.min(total - 1)).unwrap_or(total - 1);
                    (s, e)
                })
            };
            match parsed {
                Some((s, e)) if s <= e && s < total => (s, e, true),
                _ => {
                    return tiny_http::Response::from_data(Vec::new())
                        .with_status_code(416)
                        .with_header(hdr("Content-Range", &format!("bytes */{total}")));
                }
            }
        }
        None => (0, total - 1, false),
    };
    let mut resp = tiny_http::Response::from_data(SAMPLE_AD_MP4[start..=end].to_vec())
        .with_header(hdr("Content-Type", "video/mp4"))
        .with_header(hdr("Accept-Ranges", "bytes"))
        .with_header(hdr("Cache-Control", "no-store"));
    if partial {
        resp = resp
            .with_status_code(206)
            .with_header(hdr("Content-Range", &format!("bytes {start}-{end}/{total}")));
    }
    resp
}

/// Customer ads config for the local server. Ads default to OFF.
fn customer_ads_config(config: &ServerConfig) -> serde_json::Value {
    let mut ads: serde_json::Value = serde_json::from_str(config.ads_config_json.trim())
        .ok()
        .filter(|v: &serde_json::Value| v.is_object())
        .unwrap_or_else(|| serde_json::json!({"adsEnabled": false, "slots": {}}));
    let shop_on = ads.get("shopAdsEnabled").and_then(|v| v.as_bool()).unwrap_or(true);
    let enabled = ads.get("adsEnabled").and_then(|v| v.as_bool()).unwrap_or(false)
        && shop_on
        && ads["slots"]["customer_waiting_video"]["enabled"].as_bool().unwrap_or(false);
    ads["interstitialEnabled"] = serde_json::Value::Bool(enabled);
    ads["websiteUrl"] = serde_json::Value::String(customer_website_url());
    ads
}

fn customer_html(config: &ServerConfig) -> String {
    let pricing_js = if config.shop_mode && config.pricing_enabled {
        format!(
            "let RATES={{bw:{},colour:{},min:{},bwD:{},colourD:{}}};",
            config.bw_rate, config.colour_rate, config.minimum_order, config.bw_duplex_rate, config.colour_duplex_rate
        )
    } else {
        "let RATES=null;".to_string()
    };
    let logo_small = if config.shop_logo_data_url.starts_with("data:image/") {
        format!(
            r#"<img class="logo-sm" src="{}" alt="">"#,
            html_escape(&config.shop_logo_data_url)
        )
    } else {
        format!(
            r#"<span class="logo-sm">{}</span>"#,
            html_escape(&shop_initials(&config.shop_name))
        )
    };
    let services_json = if config.shop_mode {
        serde_json::to_string(&config.services).unwrap_or_else(|_| "[]".into())
    } else {
        "[]".into()
    };
    let featured_count = if config.featured_service_count == 4 { 4 } else { 2 };
    let auto_del = normalize_auto_delete_policy(&config.auto_delete_policy);
    let shop_lang = normalize_shop_language(&config.shop_language);
    let services_js = format!("let SHOP_SERVICES={services_json};let SHOP_FEATURED_COUNT={featured_count};let SHOP_MODE={};let AUTO_DELETE_POLICY={};let SHOP_LANG={};", config.shop_mode, serde_json::to_string(auto_del).unwrap_or_else(|_| "\"off\"".into()), serde_json::to_string(&shop_lang).unwrap_or_else(|_| "\"en\"".into()));
    let ads_raw = customer_ads_config(config).to_string().replace("</", "<\\/");
    let ads_js = format!("const ADS_CFG={ads_raw};let SAMPLE_ADS={};", config.sample_ads_preview);
    include_str!("customer_upload.html")
        .replace("{{SHOP}}", &html_escape(&config.shop_name))
        .replace("{{LOGO_SMALL}}", &logo_small)
        .replace("{{PRICING_JS}}", &pricing_js)
        .replace("{{SERVICES_JS}}", &services_js)
        .replace("{{ADS_JS}}", &ads_js)
        .replace("{{UPLOAD_TOKEN}}", &html_escape(&config.token))
}

/// Phone-facing job list: never exposes the PC's file path, only whether a printable file exists.
fn staff_jobs_for_phone(jobs: &[StaffJobSnapshot]) -> Vec<serde_json::Value> {
    jobs.iter()
        .map(|j| {
            let mut v = serde_json::to_value(j).unwrap_or(serde_json::Value::Null);
            if let Some(obj) = v.as_object_mut() {
                let has_file = j.saved_path.as_deref().map(|p| !p.trim().is_empty()).unwrap_or(false);
                obj.remove("savedPath");
                obj.insert("hasFile".into(), serde_json::json!(has_file));
            }
            v
        })
        .collect()
}

fn staff_html(config: &ServerConfig, staff_key: &str, identity: &hub::StaffKeyIdentity) -> String {
    let identity_json = match identity {
        hub::StaffKeyIdentity::Master => "null".to_string(),
        hub::StaffKeyIdentity::Worker { id, name, role } => serde_json::json!({
            "id": id,
            "name": name,
            "role": role
        })
        .to_string(),
    };
    include_str!("staff_companion.html")
        .replace("{{SHOP}}", &html_escape(&config.shop_name))
        .replace("{{STAFF_KEY}}", &html_escape(staff_key))
        .replace("{{STAFF_IDENTITY_JSON}}", &identity_json)
}

fn first_name_only(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let first = trimmed.split_whitespace().next().unwrap_or("");
    first.chars().take(18).collect()
}

/// Read-only public queue display payload for /queue TV & counter tablet boards.
/// STRICT PRIVACY: never exposes filenames, file paths, amounts, payment status, or private PII.
/// Token queue display customization (Settings → Shop & General → Token queue display).
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct QueueDisplayConfig {
    enabled: bool,
    theme: String,
    show_customer_name: bool,
    show_waiting_list: bool,
    footer_message: String,
    /// App dark mode, so a "match" board on a TV follows the PrintHub app theme.
    app_dark: bool,
}

impl Default for QueueDisplayConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            theme: "match".into(),
            show_customer_name: true,
            show_waiting_list: true,
            footer_message: QUEUE_DEFAULT_FOOTER.into(),
            app_dark: false,
        }
    }
}

const QUEUE_DEFAULT_FOOTER: &str = "Please collect your prints at the counter";

impl QueueDisplayConfig {
    fn normalized(mut self) -> Self {
        self.theme = match self.theme.trim().to_ascii_lowercase().as_str() {
            "light" => "light".into(),
            "dark" => "dark".into(),
            _ => "match".into(),
        };
        let footer: String = self.footer_message.trim().chars().take(120).collect();
        self.footer_message = if footer.is_empty() { QUEUE_DEFAULT_FOOTER.into() } else { footer };
        self
    }
}

fn queue_display_payload(
    shop_name: &str,
    online: bool,
    jobs: &[StaffJobSnapshot],
    queue_cfg: &QueueDisplayConfig,
) -> serde_json::Value {
    let mut ready: Vec<&StaffJobSnapshot> = Vec::new();
    let mut now_printing: Vec<&StaffJobSnapshot> = Vec::new();
    let mut waiting: Vec<&StaffJobSnapshot> = Vec::new();

    for j in jobs {
        if j.token.trim().is_empty() {
            continue;
        }
        match j.status.trim().to_ascii_lowercase().as_str() {
            "ready" => ready.push(j),
            "printing" => now_printing.push(j),
            "received" | "approved" => waiting.push(j),
            _ => {}
        }
    }

    ready.sort_by(|a, b| {
        let ta = if a.updated_at > 0 { a.updated_at } else { a.created_at };
        let tb = if b.updated_at > 0 { b.updated_at } else { b.created_at };
        tb.cmp(&ta)
    });
    now_printing.sort_by(|a, b| {
        let ta = if a.updated_at > 0 { a.updated_at } else { a.created_at };
        let tb = if b.updated_at > 0 { b.updated_at } else { b.created_at };
        tb.cmp(&ta)
    });
    // Waiting queue is FIFO (oldest first).
    waiting.sort_by(|a, b| a.created_at.cmp(&b.created_at));

    let to_card = |j: &&StaffJobSnapshot| {
        let ts = if j.updated_at > 0 { j.updated_at } else { j.created_at };
        serde_json::json!({
            "token": j.token,
            "customerName": first_name_only(&j.customer_name),
            "pages": j.pages,
            "copies": j.copies.max(1),
            "colour": if j.colour.eq_ignore_ascii_case("colour") { "colour" } else { "bw" },
            "updatedAt": ts,
        })
    };

    let cfg = queue_cfg.clone().normalized();
    let show_names = cfg.show_customer_name;
    let enabled = cfg.enabled;
    let strip = |mut v: serde_json::Value| {
        if !show_names {
            v["customerName"] = serde_json::Value::String(String::new());
        }
        v
    };
    let ready_cards: Vec<serde_json::Value> = if enabled { ready.iter().take(12).map(|j| strip(to_card(j))).collect() } else { vec![] };
    let printing_cards: Vec<serde_json::Value> = if enabled { now_printing.iter().take(12).map(|j| strip(to_card(j))).collect() } else { vec![] };
    let waiting_cards: Vec<serde_json::Value> = if enabled && cfg.show_waiting_list { waiting.iter().take(20).map(|j| strip(to_card(j))).collect() } else { vec![] };
    serde_json::json!({
        "shopName": if shop_name.trim().is_empty() { "PrintHub Shop" } else { shop_name.trim() },
        "online": online,
        "updatedAt": unix_secs() * 1000,
        "ready": ready_cards,
        "nowPrinting": printing_cards,
        "waiting": waiting_cards,
        "settings": {
            "enabled": cfg.enabled,
            "theme": cfg.theme,
            "showCustomerName": cfg.show_customer_name,
            "showWaitingList": cfg.show_waiting_list,
            "footerMessage": cfg.footer_message,
            "appDark": cfg.app_dark,
        },
    })
}

fn queue_display_html(config: &ServerConfig) -> String {
    let shop = if config.shop_name.trim().is_empty() {
        "PrintHub Shop"
    } else {
        config.shop_name.trim()
    };
    include_str!("queue_display.html").replace("{{SHOP}}", &html_escape(shop))
}

// ---------------------------------------------------------------- auto-delete privacy timer
pub(crate) fn normalize_shop_language(raw: &str) -> String {
    match raw.trim().to_ascii_lowercase().split(['-', '_']).next().unwrap_or("en") {
        "hi" => "hi",
        "te" => "te",
        "ta" => "ta",
        "kn" => "kn",
        "ml" => "ml",
        "mr" => "mr",
        "bn" => "bn",
        _ => "en",
    }
    .to_string()
}

pub(crate) fn normalize_auto_delete_policy(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "1h" => "1h",
        "6h" => "6h",
        "eod" => "eod",
        _ => "off",
    }
}

/// Only terminal/printed job statuses may have their stored files auto-deleted.
/// Waiting/unprinted/printing jobs ("received", "approved", "waiting", "printing") are NEVER touched.
fn is_auto_deletable_status(status: &str) -> bool {
    matches!(
        status.trim().to_ascii_lowercase().as_str(),
        "ready" | "collected" | "completed" | "printed" | "cancelled" | "rejected" | "failed"
    )
}

/// Returns the epoch-ms cutoff strictly older than which completed files should be deleted.
/// tz_offset_minutes follows JS Date#getTimezoneOffset() (UTC - local, e.g. -330 for IST).
fn auto_delete_cutoff_ms(policy: &str, now_ms: i64, tz_offset_minutes: i32) -> Option<i64> {
    match normalize_auto_delete_policy(policy) {
        "1h" => Some(now_ms - 3_600_000),
        "6h" => Some(now_ms - 21_600_000),
        "eod" => {
            let offset_ms = (tz_offset_minutes as i64) * 60_000;
            let local_ms = now_ms - offset_ms;
            let day_ms: i64 = 86_400_000;
            let local_midnight_ms = local_ms.div_euclid(day_ms) * day_ms;
            Some(local_midnight_ms + offset_ms)
        }
        _ => None,
    }
}

/// Safely removes stored files inside inbox for eligible completed jobs older than the policy window.
/// Job metadata/billing records are kept intact; only saved_path is cleared to None.
fn sweep_auto_delete_in_inbox(
    inbox: &Path,
    jobs: &mut [StaffJobSnapshot],
    policy: &str,
    now_ms: i64,
    tz_offset_minutes: i32,
) -> Vec<String> {
    let Some(cutoff) = auto_delete_cutoff_ms(policy, now_ms, tz_offset_minutes) else {
        return Vec::new();
    };
    let canon_inbox = std::fs::canonicalize(inbox).unwrap_or_else(|_| inbox.to_path_buf());
    let mut deleted_ids = Vec::new();

    for job in jobs.iter_mut() {
        if !is_auto_deletable_status(&job.status) {
            continue;
        }
        let Some(ref raw_path) = job.saved_path else {
            continue;
        };
        if raw_path.trim().is_empty() {
            continue;
        }
        let ts = if job.updated_at > 0 { job.updated_at } else { job.created_at };
        if ts <= 0 || ts >= cutoff {
            continue;
        }
        let target = PathBuf::from(raw_path);
        let inside_inbox = if target.exists() {
            std::fs::canonicalize(&target)
                .map(|c| c.starts_with(&canon_inbox))
                .unwrap_or(false)
        } else {
            target.starts_with(inbox) || target.starts_with(&canon_inbox)
        };
        if !inside_inbox {
            continue;
        }
        let removed_or_gone = match std::fs::remove_file(&target) {
            Ok(()) => true,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => true,
            Err(_) => false,
        };
        if removed_or_gone {
            job.saved_path = None;
            deleted_ids.push(job.id.clone());
        }
    }
    deleted_ids
}

fn run_auto_delete_sweep(app: &AppHandle, shared: &SharedServer) -> Result<AutoDeleteStatus, String> {
    let inbox = inbox_dir(app)?;
    let now_ms = (unix_secs() as i64) * 1000;
    let mut guard = shared.lock().map_err(|_| "Server state locked".to_string())?;
    let policy = normalize_auto_delete_policy(&guard.auto_delete.policy).to_string();
    let tz = guard.auto_delete.tz_offset_minutes;
    let deleted_ids = sweep_auto_delete_in_inbox(&inbox, &mut guard.staff.jobs, &policy, now_ms, tz);
    guard.auto_delete.deleted_count += deleted_ids.len() as u64;
    guard.auto_delete.last_run_at = unix_secs() * 1000;
    Ok(AutoDeleteStatus {
        policy,
        deleted_count: guard.auto_delete.deleted_count,
        last_run_at: guard.auto_delete.last_run_at,
        deleted_job_ids: deleted_ids,
    })
}

fn spawn_auto_delete_worker(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(300));
            if let Some(srv) = app.try_state::<SharedServer>() {
                let _ = run_auto_delete_sweep(&app, srv.inner());
            }
        }
    });
}

#[tauri::command]
async fn set_auto_delete_policy(
    app: AppHandle,
    state: State<'_, SharedServer>,
    policy: String,
    tz_offset_minutes: Option<i32>,
) -> Result<AutoDeleteStatus, String> {
    let shared = Arc::clone(state.inner());
    let norm = normalize_auto_delete_policy(&policy).to_string();
    tauri::async_runtime::spawn_blocking(move || {
        {
            let mut guard = shared.lock().map_err(|_| "Server state locked".to_string())?;
            guard.auto_delete.policy = norm.clone();
            if let Some(tz) = tz_offset_minutes {
                guard.auto_delete.tz_offset_minutes = tz.clamp(-840, 840);
            }
        }
        save_auto_delete_pref(&app, &norm);
        run_auto_delete_sweep(&app, &shared)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn run_auto_delete_now(
    app: AppHandle,
    state: State<'_, SharedServer>,
) -> Result<AutoDeleteStatus, String> {
    let shared = Arc::clone(state.inner());
    tauri::async_runtime::spawn_blocking(move || run_auto_delete_sweep(&app, &shared))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
fn get_auto_delete_status(state: State<'_, SharedServer>) -> Result<AutoDeleteStatus, String> {
    let guard = state.lock().map_err(|_| "Server state locked".to_string())?;
    Ok(AutoDeleteStatus {
        policy: normalize_auto_delete_policy(&guard.auto_delete.policy).to_string(),
        deleted_count: guard.auto_delete.deleted_count,
        last_run_at: guard.auto_delete.last_run_at,
        deleted_job_ids: Vec::new(),
    })
}

fn auto_delete_pref_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("auto_delete_policy.txt"))
}

fn load_auto_delete_pref(app: &AppHandle) -> String {
    auto_delete_pref_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .map(|s| normalize_auto_delete_policy(&s).to_string())
        .unwrap_or_else(|| "off".to_string())
}

fn save_auto_delete_pref(app: &AppHandle, policy: &str) {
    let Some(path) = auto_delete_pref_path(app) else { return };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(path, normalize_auto_delete_policy(policy));
}

fn is_allowed_local_queue_url(url: &str) -> bool {
    if url.len() > 200 || url.chars().any(|c| c.is_whitespace() || c == '<' || c == '>') {
        return false;
    }
    let Some(rest) = url.strip_prefix("http://") else {
        return false;
    };
    let Some((host_port, path)) = rest.split_once('/') else {
        return false;
    };
    if path != "queue" {
        return false;
    }
    let (host, port_str) = match host_port.rsplit_once(':') {
        Some((h, p)) => (h, p),
        None => return false,
    };
    if port_str.parse::<u16>().is_err() {
        return false;
    }
    host == "localhost"
        || host == "127.0.0.1"
        || host.parse::<std::net::Ipv4Addr>().is_ok()
}

#[tauri::command]
async fn open_local_url(url: String) -> Result<(), String> {
    if !is_allowed_local_queue_url(&url) {
        return Err("Only the local PrintHub queue display URL can be opened.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "macos")]
        let status = std::process::Command::new("open").arg(&url).status();
        #[cfg(target_os = "windows")]
        let status = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .status();
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let status = std::process::Command::new("xdg-open").arg(&url).status();
        match status {
            Ok(code) if code.success() || cfg!(target_os = "windows") => Ok(()),
            Ok(_) => Err("The browser did not open the Queue Display.".into()),
            Err(e) => Err(format!("Could not open the browser: {e}")),
        }
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

const ISSUE_PREFIX: &str = "https://github.com/mani1028/printhub/issues/new?";

/// Open a PrintHub download link (download page or installer) in the system browser.
/// Only http(s) links to the download page or the /downloads/ folder are allowed.
#[tauri::command]
async fn open_download_url(url: String) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    let web = lower.starts_with("https://") || lower.starts_with("http://");
    let download_target = lower.contains("/download");
    if !web
        || !download_target
        || url.len() > 2048
        || url.chars().any(|c| c.is_whitespace() || c.is_control() || c == '<' || c == '>' || c == '"' || c == '\'')
    {
        return Err("Only a PrintHub download link can be opened.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "macos")]
        let status = std::process::Command::new("open").arg(&url).status();
        #[cfg(target_os = "windows")]
        let status = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .status();
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let status = std::process::Command::new("xdg-open").arg(&url).status();
        match status {
            Ok(code) if code.success() || cfg!(target_os = "windows") => Ok(()),
            Ok(_) => Err("The browser did not open the download link.".into()),
            Err(e) => Err(format!("Could not open the browser: {e}")),
        }
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}


/// PrintHub website origin for Help Center / What's new links.
fn customer_website_url() -> String {
    let base = option_env!("PRINTHUB_WEBSITE_URL")
        .filter(|v| !v.trim().is_empty())
        .or_else(|| option_env!("VITE_WEBSITE_URL").filter(|v| !v.trim().is_empty()))
        .unwrap_or("https://printhub.app")
        .trim()
        .trim_end_matches('/');
    let lower = base.to_ascii_lowercase();
    if lower.starts_with("https://") || lower.starts_with("http://") {
        base.to_string()
    } else {
        "https://printhub.app".to_string()
    }
}

/// Build with PRINTHUB_WEBSITE_URL to match the desktop VITE_WEBSITE_URL. Default: https://printhub.app
fn website_origin() -> String {
    option_env!("PRINTHUB_WEBSITE_URL")
        .unwrap_or("https://printhub.app")
        .trim()
        .trim_end_matches('/')
        .to_ascii_lowercase()
}

fn website_origin_allowed(lower: &str) -> bool {
    let origin = website_origin();
    if !(origin.starts_with("https://") || origin.starts_with("http://")) {
        return false;
    }
    lower == origin || lower.starts_with(&(origin.clone() + "/")) || lower.starts_with(&(origin + "#")) || lower.starts_with(&(website_origin() + "?"))
}

fn validate_external_url(url: &str) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    let allowed = lower.starts_with("https://wa.me/")
        || lower.starts_with("https://api.whatsapp.com/")
        || website_origin_allowed(&lower);
    if !allowed
        || url.len() > 4096
        || url.chars().any(|c| c.is_whitespace() || c.is_control() || c == '<' || c == '>' || c == '"' || c == '\'')
    {
        return Err("Only WhatsApp links (https://wa.me/ or https://api.whatsapp.com/) can be opened.".into());
    }
    Ok(())
}

/// Open an allowlisted external link (WhatsApp click-to-chat) in the default browser.
#[tauri::command]
async fn open_external_url(url: String) -> Result<(), String> {
    validate_external_url(&url)?;
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "macos")]
        let status = std::process::Command::new("open").arg(&url).status();
        #[cfg(target_os = "windows")]
        let status = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .status();
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let status = std::process::Command::new("xdg-open").arg(&url).status();
        match status {
            Ok(code) if code.success() || cfg!(target_os = "windows") => Ok(()),
            Ok(_) => Err("Could not open WhatsApp in your browser.".into()),
            Err(e) => Err(format!("Could not open browser: {e}")),
        }
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn open_github_issue(url: String) -> Result<(), String> {
    // ASVS V1.2: only the PrintHub new-issue URL may leave the app.
    if !url.starts_with(ISSUE_PREFIX) || url.len() > 8000 || url.chars().any(|c| c.is_whitespace() || c == '<' || c == '>') {
        return Err("Only a PrintHub GitHub issue can be opened.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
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
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}


// ---------------------------------------------------------------- reliability
// All-day counter safeguards: crash-safe restart, tray keep-alive, launch on
// startup, and a lightweight UI-freeze watchdog. No new crates: the tray uses
// Tauri 2's built-in "tray-icon" feature and autostart uses OS-native entries.

use std::sync::atomic::{AtomicU64, AtomicU8};

/// Set once the user explicitly chooses Quit (tray menu), so CloseRequested
/// no longer hides the window to the tray.
static ALLOW_QUIT: AtomicBool = AtomicBool::new(false);
/// Hide to the tray instead of quitting when the window's X is clicked.
static KEEP_IN_TRAY: AtomicBool = AtomicBool::new(true);
/// Whether a tray icon was created successfully (only then may X hide the window).
static TRAY_AVAILABLE: AtomicBool = AtomicBool::new(false);
/// Unix seconds of the last UI heartbeat (0 = UI has not reported yet).
static LAST_UI_HEARTBEAT_SECS: AtomicU64 = AtomicU64::new(0);
static WATCHDOG_ENABLED: AtomicBool = AtomicBool::new(true);
static WATCHDOG_STRIKES: AtomicU8 = AtomicU8::new(0);

const WATCHDOG_TICK: Duration = Duration::from_secs(15);
const WATCHDOG_FREEZE_SECS: u64 = 60;
const WATCHDOG_SLEEP_GAP_SECS: u64 = 20;

#[derive(Serialize, Deserialize, Clone, Copy)]
struct ReliabilityPrefs {
    #[serde(default = "pref_true")]
    keep_in_tray: bool,
    #[serde(default = "pref_true")]
    watchdog_enabled: bool,
}

fn pref_true() -> bool {
    true
}

impl Default for ReliabilityPrefs {
    fn default() -> Self {
        Self { keep_in_tray: true, watchdog_enabled: true }
    }
}

fn reliability_prefs_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("reliability.json"))
}

fn load_reliability_prefs(app: &AppHandle) {
    let prefs = reliability_prefs_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<ReliabilityPrefs>(&s).ok())
        .unwrap_or_default();
    KEEP_IN_TRAY.store(prefs.keep_in_tray, Ordering::SeqCst);
    WATCHDOG_ENABLED.store(prefs.watchdog_enabled, Ordering::SeqCst);
}

fn save_reliability_prefs(app: &AppHandle) {
    let Some(path) = reliability_prefs_path(app) else { return };
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let prefs = ReliabilityPrefs {
        keep_in_tray: KEEP_IN_TRAY.load(Ordering::SeqCst),
        watchdog_enabled: WATCHDOG_ENABLED.load(Ordering::SeqCst),
    };
    if let Ok(json) = serde_json::to_string_pretty(&prefs) {
        let _ = std::fs::write(path, json);
    }
}

/// Signals the local server, tunnel and Cloud Bridge to stop so the process can exit cleanly.
fn stop_background_services(app: &AppHandle) {
    if let Some(srv) = app.try_state::<SharedServer>() {
        if let Ok(mut g) = srv.lock() {
            g.running.store(false, Ordering::SeqCst);
            stop_tunnel_child(&mut g.tunnel_child);
        }
    }
    if let Some(br) = app.try_state::<bridge::SharedBridge>() {
        if let Ok(g) = br.lock() {
            g.stop.store(true, Ordering::SeqCst);
            g.running.store(false, Ordering::SeqCst);
        }
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    // Give the freshly shown UI a full grace period before the watchdog judges it.
    if LAST_UI_HEARTBEAT_SECS.load(Ordering::Relaxed) != 0 {
        LAST_UI_HEARTBEAT_SECS.store(unix_secs(), Ordering::Relaxed);
    }
    WATCHDOG_STRIKES.store(0, Ordering::Relaxed);
}

fn restart_cleanly(app: &AppHandle) -> ! {
    ALLOW_QUIT.store(true, Ordering::SeqCst);
    stop_background_services(app);
    app.restart()
}

#[tauri::command]
fn restart_app(app: AppHandle) -> Result<(), String> {
    // Restart from a worker thread so ExitRequested/Exit run and cleanup happens.
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(150));
        restart_cleanly(&app);
    });
    Ok(())
}

#[tauri::command]
fn ui_heartbeat() {
    LAST_UI_HEARTBEAT_SECS.store(unix_secs().max(1), Ordering::Relaxed);
    WATCHDOG_STRIKES.store(0, Ordering::Relaxed);
}

#[tauri::command]
fn set_watchdog_enabled(app: AppHandle, enabled: bool) -> bool {
    WATCHDOG_ENABLED.store(enabled, Ordering::SeqCst);
    WATCHDOG_STRIKES.store(0, Ordering::Relaxed);
    save_reliability_prefs(&app);
    enabled
}

#[tauri::command]
fn get_watchdog_enabled() -> bool {
    WATCHDOG_ENABLED.load(Ordering::SeqCst)
}

#[tauri::command]
fn set_keep_in_tray(app: AppHandle, enabled: bool) -> bool {
    KEEP_IN_TRAY.store(enabled, Ordering::SeqCst);
    save_reliability_prefs(&app);
    enabled
}

#[tauri::command]
fn get_keep_in_tray() -> bool {
    KEEP_IN_TRAY.load(Ordering::SeqCst)
}

#[tauri::command]
fn tray_available() -> bool {
    TRAY_AVAILABLE.load(Ordering::SeqCst)
}

fn spawn_ui_watchdog(app: AppHandle) {
    std::thread::Builder::new()
        .name("printhub-ui-watchdog".into())
        .spawn(move || {
            let mut prev_mono = Instant::now();
            let mut prev_wall = std::time::SystemTime::now();
            let mut hidden_last_tick = false;
            loop {
                std::thread::sleep(WATCHDOG_TICK);
                let now_mono = Instant::now();
                let now_wall = std::time::SystemTime::now();
                let mono_elapsed = now_mono.duration_since(prev_mono).as_secs();
                // Wall clock keeps counting across OS sleep while the monotonic clock
                // may pause; a big jump of either clock means the machine slept or the
                // clock changed, which must never be mistaken for a frozen UI.
                let wall_elapsed = now_wall
                    .duration_since(prev_wall)
                    .map(|d| d.as_secs())
                    .unwrap_or(u64::MAX);
                prev_mono = now_mono;
                prev_wall = now_wall;
                let slept = wall_elapsed.abs_diff(mono_elapsed) > WATCHDOG_SLEEP_GAP_SECS
                    || mono_elapsed > WATCHDOG_TICK.as_secs() + WATCHDOG_SLEEP_GAP_SECS;

                let last = LAST_UI_HEARTBEAT_SECS.load(Ordering::Relaxed);
                if last == 0 {
                    continue; // UI has not started reporting yet.
                }
                let Some(win) = app.get_webview_window("main") else { continue };
                let visible = win.is_visible().unwrap_or(false) && !win.is_minimized().unwrap_or(false);
                if slept || !visible || hidden_last_tick || !WATCHDOG_ENABLED.load(Ordering::SeqCst) {
                    hidden_last_tick = !visible;
                    LAST_UI_HEARTBEAT_SECS.store(unix_secs().max(1), Ordering::Relaxed);
                    if slept || !visible {
                        WATCHDOG_STRIKES.store(0, Ordering::Relaxed);
                    }
                    continue;
                }
                let silent_for = unix_secs().saturating_sub(last);
                if silent_for < WATCHDOG_FREEZE_SECS {
                    continue;
                }
                let strikes = WATCHDOG_STRIKES.fetch_add(1, Ordering::SeqCst);
                LAST_UI_HEARTBEAT_SECS.store(unix_secs().max(1), Ordering::Relaxed);
                if strikes == 0 {
                    eprintln!("PrintHub watchdog: UI unresponsive for {silent_for}s, reloading interface");
                    let _ = win.eval("window.location.reload()");
                } else {
                    eprintln!("PrintHub watchdog: UI still unresponsive after reload, restarting PrintHub");
                    restart_cleanly(&app);
                }
            }
        })
        .ok();
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

    let open = MenuItemBuilder::with_id("tray_open", "Open PrintHub").build(app)?;
    let restart = MenuItemBuilder::with_id("tray_restart", "Restart PrintHub").build(app)?;
    let quit = MenuItemBuilder::with_id("tray_quit", "Quit PrintHub").build(app)?;
    let menu = MenuBuilder::new(app)
        .item(&open)
        .item(&restart)
        .separator()
        .item(&quit)
        .build()?;

    let mut builder = TrayIconBuilder::with_id("printhub-tray")
        .menu(&menu)
        .tooltip("PrintHub — Customer QR bridge running")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_open" => show_main_window(app),
            "tray_restart" => {
                let handle = app.clone();
                std::thread::spawn(move || restart_cleanly(&handle));
            }
            "tray_quit" => {
                ALLOW_QUIT.store(true, Ordering::SeqCst);
                stop_background_services(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    TRAY_AVAILABLE.store(true, Ordering::SeqCst);
    Ok(())
}

// ------------------------------------------------------- launch on startup

#[cfg(target_os = "macos")]
fn xml_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

#[cfg(target_os = "macos")]
fn launch_agent_path() -> Result<PathBuf, String> {
    let home = std::env::var_os("HOME").ok_or("Could not find your home folder.")?;
    Ok(PathBuf::from(home).join("Library/LaunchAgents/com.printhub.desktop.plist"))
}

#[cfg(target_os = "linux")]
fn autostart_desktop_path() -> Result<PathBuf, String> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .ok_or("Could not find your home folder.")?;
    Ok(base.join("autostart/printhub.desktop"))
}

#[cfg(target_os = "windows")]
fn reg_command() -> Command {
    use std::os::windows::process::CommandExt;
    let mut cmd = Command::new("reg.exe");
    cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    cmd
}

#[cfg(target_os = "windows")]
const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

fn launch_on_startup_enabled() -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        Ok(launch_agent_path()?.exists())
    }
    #[cfg(target_os = "linux")]
    {
        let path = autostart_desktop_path()?;
        if !path.exists() {
            return Ok(false);
        }
        let text = std::fs::read_to_string(&path).unwrap_or_default();
        Ok(!text.contains("Hidden=true") && !text.contains("X-GNOME-Autostart-enabled=false"))
    }
    #[cfg(target_os = "windows")]
    {
        let out = reg_command()
            .args(["query", RUN_KEY, "/v", "PrintHub"])
            .output()
            .map_err(|e| format!("Could not read the startup setting: {e}"))?;
        Ok(out.status.success())
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    {
        Ok(false)
    }
}

fn set_launch_on_startup_enabled(enabled: bool) -> Result<bool, String> {
    let exe = std::env::current_exe().map_err(|e| format!("Could not locate PrintHub: {e}"))?;
    let exe_str = exe.to_string_lossy().to_string();
    #[cfg(target_os = "macos")]
    {
        let path = launch_agent_path()?;
        if enabled {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir).map_err(|e| format!("Could not create LaunchAgents: {e}"))?;
            }
            let plist = format!(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\">\n<dict>\n\t<key>Label</key>\n\t<string>com.printhub.desktop</string>\n\t<key>ProgramArguments</key>\n\t<array>\n\t\t<string>{}</string>\n\t</array>\n\t<key>RunAtLoad</key>\n\t<true/>\n\t<key>ProcessType</key>\n\t<string>Interactive</string>\n</dict>\n</plist>\n",
                xml_escape(&exe_str)
            );
            std::fs::write(&path, plist).map_err(|e| format!("Could not enable launch on startup: {e}"))?;
        } else if path.exists() {
            std::fs::remove_file(&path).map_err(|e| format!("Could not disable launch on startup: {e}"))?;
        }
    }
    #[cfg(target_os = "linux")]
    {
        let path = autostart_desktop_path()?;
        if enabled {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir).map_err(|e| format!("Could not create autostart folder: {e}"))?;
            }
            let quoted = format!("\"{}\"", exe_str.replace('\\', "\\\\").replace('"', "\\\""));
            let entry = format!(
                "[Desktop Entry]\nType=Application\nName=PrintHub\nComment=PrintHub print desk and Customer QR bridge\nExec={quoted}\nTerminal=false\nX-GNOME-Autostart-enabled=true\n"
            );
            std::fs::write(&path, entry).map_err(|e| format!("Could not enable launch on startup: {e}"))?;
        } else if path.exists() {
            std::fs::remove_file(&path).map_err(|e| format!("Could not disable launch on startup: {e}"))?;
        }
    }
    #[cfg(target_os = "windows")]
    {
        if enabled {
            let out = reg_command()
                .args(["add", RUN_KEY, "/v", "PrintHub", "/t", "REG_SZ", "/d", &format!("\"{exe_str}\""), "/f"])
                .output()
                .map_err(|e| format!("Could not enable launch on startup: {e}"))?;
            if !out.status.success() {
                return Err("Windows did not allow changing the startup setting.".into());
            }
        } else if launch_on_startup_enabled()? {
            let out = reg_command()
                .args(["delete", RUN_KEY, "/v", "PrintHub", "/f"])
                .output()
                .map_err(|e| format!("Could not disable launch on startup: {e}"))?;
            if !out.status.success() {
                return Err("Windows did not allow changing the startup setting.".into());
            }
        }
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    {
        let _ = (enabled, exe_str);
        return Err("Launch on startup is not supported on this system.".into());
    }
    launch_on_startup_enabled()
}

#[tauri::command]
async fn get_launch_on_startup() -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(launch_on_startup_enabled)
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn set_launch_on_startup(enabled: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || set_launch_on_startup_enabled(enabled))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}


/// The URL to open in the system browser for a new-window request, if it is an http(s) URL.
fn popup_browser_url(url: &tauri::Url) -> Option<String> {
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    if url.host_str().map_or(true, |h| h.is_empty())
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    let value = url.as_str();
    if value.len() > 4096 || value.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return None;
    }
    Some(value.to_string())
}

fn same_origin(url: &tauri::Url, base: &tauri::Url) -> bool {
    url.scheme() == base.scheme()
        && url.host_str().is_some()
        && url.host_str() == base.host_str()
        && url.port() == base.port()
        && url.username().is_empty()
        && url.password().is_none()
}

/// The main window may only load the app's own bundled origin, or the Vite dev server in dev builds.
fn app_navigation_allowed(url: &tauri::Url, windows: bool, dev: Option<&tauri::Url>) -> bool {
    let own = tauri::Url::parse(if windows {
        "http://tauri.localhost/"
    } else {
        "tauri://localhost/"
    })
    .expect("valid app origin");
    if same_origin(url, &own) {
        return true;
    }
    dev.map_or(false, |d| same_origin(url, d))
}

/// Content that may load inside an embedded frame (ads, PDF previews, printing).
/// Never allowed for the main frame itself.
#[cfg(any(target_os = "macos", test))]
fn embedded_navigation_allowed(url: &tauri::Url) -> bool {
    match url.scheme() {
        "about" => matches!(url.as_str(), "about:blank" | "about:srcdoc"),
        "https" => url.host_str().is_some() && url.username().is_empty() && url.password().is_none(),
        "data" | "blob" => true,
        _ => false,
    }
}

/// The project has no opener or shell plugin; use the same OS launchers as the other commands.
fn open_popup_in_browser(url: String) {
    std::thread::spawn(move || {
        #[cfg(target_os = "macos")]
        let mut cmd = Command::new("open");
        #[cfg(target_os = "windows")]
        let mut cmd = {
            use std::os::windows::process::CommandExt;
            let mut c = Command::new("rundll32");
            c.arg("url.dll,FileProtocolHandler");
            c.creation_flags(0x08000000); // CREATE_NO_WINDOW
            c
        };
        #[cfg(not(any(target_os = "macos", target_os = "windows")))]
        let mut cmd = Command::new("xdg-open");
        if let Err(e) = cmd.arg(&url).status() {
            eprintln!("PrintHub: could not open link in the system browser: {e}");
        }
    });
}

/// A click on a GAM ad (or another link) requests a new window.
/// Forward http(s) links to the system browser and always deny the in-app window.
fn handle_new_window<R: tauri::Runtime>(url: &tauri::Url) -> tauri::webview::NewWindowResponse<R> {
    if let Some(target) = popup_browser_url(url) {
        open_popup_in_browser(target);
    }
    tauri::webview::NewWindowResponse::Deny
}

/// macOS WKWebView calls Tauri's navigation handler for both the main frame and subframes.
/// Record which kind of frame is navigating so embedded ads and previews still load,
/// while the main frame remains limited to the app's own origin.
#[cfg(target_os = "macos")]
mod macos_frames {
    use std::cell::Cell;
    use std::ffi::{c_char, c_void};
    use std::sync::atomic::{AtomicPtr, Ordering};

    type Id = *mut c_void;
    type Decision = unsafe extern "C" fn(Id, Id, Id, Id, Id);
    type MsgSend = unsafe extern "C" fn();

    #[link(name = "objc")]
    extern "C" {
        fn sel_registerName(name: *const c_char) -> Id;
        fn object_getClass(obj: Id) -> Id;
        fn class_getInstanceMethod(cls: Id, name: Id) -> Id;
        fn method_getImplementation(m: Id) -> Id;
        fn method_setImplementation(m: Id, imp: Id) -> Id;
        fn objc_msgSend();
    }

    static ORIGINAL: AtomicPtr<c_void> = AtomicPtr::new(std::ptr::null_mut());

    thread_local! {
        static SUBFRAME: Cell<bool> = const { Cell::new(false) };
    }

    unsafe fn sel(name: &[u8]) -> Id {
        sel_registerName(name.as_ptr() as *const c_char)
    }

    unsafe fn send_id(obj: Id, name: &[u8]) -> Id {
        if obj.is_null() {
            return std::ptr::null_mut();
        }
        let send = std::mem::transmute::<MsgSend, unsafe extern "C" fn(Id, Id) -> Id>(objc_msgSend);
        send(obj, sel(name))
    }

    unsafe fn is_main_frame(frame: Id) -> bool {
        let send = std::mem::transmute::<MsgSend, unsafe extern "C" fn(Id, Id) -> i8>(objc_msgSend);
        send(frame, sel(b"isMainFrame\0")) != 0
    }

    unsafe extern "C" fn decide(this: Id, cmd: Id, webview: Id, action: Id, handler: Id) {
        struct Restore(bool);
        impl Drop for Restore {
            fn drop(&mut self) {
                SUBFRAME.with(|c| c.set(self.0));
            }
        }
        let frame = send_id(action, b"targetFrame\0");
        let subframe = !frame.is_null() && !is_main_frame(frame);
        let _restore = Restore(SUBFRAME.with(|c| c.replace(subframe)));
        let original = ORIGINAL.load(Ordering::SeqCst);
        if !original.is_null() {
            let f = std::mem::transmute::<*mut c_void, Decision>(original);
            f(this, cmd, webview, action, handler);
        }
    }

    pub fn in_subframe() -> bool {
        SUBFRAME.with(|c| c.get())
    }

    pub fn install(webview: &tauri::webview::PlatformWebview) {
        if !ORIGINAL.load(Ordering::SeqCst).is_null() {
            return;
        }
        unsafe {
            let delegate = send_id(webview.inner(), b"navigationDelegate\0");
            if delegate.is_null() {
                return;
            }
            let cls = object_getClass(delegate);
            let method = class_getInstanceMethod(
                cls,
                sel(b"webView:decidePolicyForNavigationAction:decisionHandler:\0"),
            );
            if method.is_null() {
                return;
            }
            let original = method_getImplementation(method);
            if original.is_null() {
                return;
            }
            // If this hook cannot be installed, every navigation stays restricted to the app origin.
            ORIGINAL.store(original, Ordering::SeqCst);
            method_setImplementation(method, decide as *mut c_void);
        }
    }
}

fn main_navigation(url: &tauri::Url, dev: Option<&tauri::Url>) -> bool {
    if app_navigation_allowed(url, cfg!(target_os = "windows"), dev) {
        return true;
    }
    #[cfg(target_os = "macos")]
    {
        if macos_frames::in_subframe() {
            return embedded_navigation_allowed(url);
        }
    }
    false
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(SharedServer::default())
        .manage(bridge::SharedBridge::default())
        .setup(|app| {
            // Create the main window here (tauri.conf.json sets "create": false) so Tauri's
            // supported new-window and navigation handlers can be attached on every platform.
            let dev_url = if tauri::is_dev() {
                match &app.config().build.dev_url {
                    Some(url) => Some(url.clone()),
                    None => None,
                }
            } else {
                None
            };
            for window_config in &app.config().app.windows {
                if window_config.label == "main" {
                    let dev = dev_url.clone();
                    tauri::WebviewWindowBuilder::from_config(app.handle(), window_config)?
                        .on_navigation(move |url| main_navigation(url, dev.as_ref()))
                        .on_new_window(|url, _features| handle_new_window(&url))
                        .build()?;
                }
            }
            if let Ok(path) = hub_state_path(app.handle()) {
                if let Some(srv) = app.try_state::<SharedServer>() {
                    if let Ok(mut g) = srv.lock() {
                        g.hub = hub::HubState::load_or_init(path);
                    }
                }
            }
            load_reliability_prefs(app.handle());
            if let Err(e) = setup_tray(app.handle()) {
                eprintln!("PrintHub: tray icon unavailable, closing the window will quit: {e}");
            }
            if let Some(srv) = app.try_state::<SharedServer>() {
                if let Ok(mut g) = srv.lock() {
                    g.auto_delete.policy = load_auto_delete_pref(app.handle());
                }
            }
            #[cfg(target_os = "macos")]
            if let Some(win) = app.get_webview_window("main") {
                win.with_webview(|webview| macos_frames::install(&webview))?;
            }
            spawn_ui_watchdog(app.handle().clone());
            spawn_auto_delete_worker(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main"
                    && KEEP_IN_TRAY.load(Ordering::SeqCst)
                    && TRAY_AVAILABLE.load(Ordering::SeqCst)
                    && !ALLOW_QUIT.load(Ordering::SeqCst)
                {
                    // Keep the Customer QR bridge online; reopen from the tray icon.
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_printers,
            print_file,
            save_document,
            convert_file_to_printable,
            export_document,
            list_documents,
            read_original_document,
            delete_document,
            take_customer_uploads,
            acknowledge_customer_upload,
            get_local_ip,
            start_local_server,
            set_pay_board,
            sync_staff_board,
            take_staff_actions,
            rotate_staff_key,
            get_hub_info,
            sync_hub_snapshot,
            get_hub_snapshot,
            store_hub_file,
            save_data_backup,
            list_data_backups,
            stop_local_server,
            update_qr_server_config,
            local_server_status,
            open_github_issue,
            bridge::start_cloud_bridge,
            bridge::stop_cloud_bridge,
            bridge::cloud_bridge_status,
            bridge::update_bridge_token
            ,restart_app,
            ui_heartbeat,
            set_watchdog_enabled,
            get_watchdog_enabled,
            set_keep_in_tray,
            get_keep_in_tray,
            tray_available,
            get_launch_on_startup,
            set_launch_on_startup,
            set_auto_delete_policy,
            run_auto_delete_now,
            get_auto_delete_status,
            open_local_url,
            open_download_url,
            open_external_url
        ])
        .build(tauri::generate_context!())
        .expect("error while building PrintHub")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(srv) = app_handle.try_state::<SharedServer>() {
                    if let Ok(mut g) = srv.lock() {
                        g.running.store(false, Ordering::SeqCst);
                        stop_tunnel_child(&mut g.tunnel_child);
                    }
                }
                if let Some(br) = app_handle.try_state::<bridge::SharedBridge>() {
                    if let Ok(g) = br.lock() {
                        g.stop.store(true, Ordering::SeqCst);
                        g.running.store(false, Ordering::SeqCst);
                    }
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn popup_url_filter_allows_only_http_and_https() {
        let parse = |u: &str| tauri::Url::parse(u).unwrap();
        assert_eq!(
            popup_browser_url(&parse("https://www.googleadservices.com/pagead/aclk?sa=L&adurl=https%3A%2F%2Fexample.com")).as_deref(),
            Some("https://www.googleadservices.com/pagead/aclk?sa=L&adurl=https%3A%2F%2Fexample.com")
        );
        assert_eq!(
            popup_browser_url(&parse("http://example.com/offer")).as_deref(),
            Some("http://example.com/offer")
        );
        for blocked in [
            "about:blank",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "data:text/html,<h1>hi</h1>",
            "blob:https://example.com/1234",
            "mailto:someone@example.com",
            "tauri://localhost/",
            "ftp://example.com/file",
            "ms-settings:privacy",
            "https://user:pass@example.com/",
        ] {
            assert!(popup_browser_url(&parse(blocked)).is_none(), "{blocked}");
        }
        let long = format!("https://example.com/{}", "a".repeat(4096));
        assert!(popup_browser_url(&parse(&long)).is_none());
        assert!(matches!(
            handle_new_window::<tauri::Wry>(&parse("file:///etc/passwd")),
            tauri::webview::NewWindowResponse::Deny
        ));
    }

    #[test]
    fn main_window_navigation_stays_on_app_origin() {
        let parse = |u: &str| tauri::Url::parse(u).unwrap();
        let dev = parse("http://localhost:5173");
        assert!(app_navigation_allowed(&parse("tauri://localhost/index.html"), false, None));
        assert!(app_navigation_allowed(&parse("http://tauri.localhost/#/settings"), true, None));
        assert!(app_navigation_allowed(&parse("http://localhost:5173/src/main.tsx"), false, Some(&dev)));
        for blocked in [
            "https://example.com/",
            "https://securepubads.g.doubleclick.net/",
            "http://tauri.localhost.example.com/",
            "http://tauri.localhost:8080/",
            "http://localhost:5173/",
            "http://localhost:5174/",
            "tauri://evil/index.html",
            "file:///etc/passwd",
            "about:srcdoc",
            "data:text/html,hello",
            "javascript:alert(1)",
        ] {
            assert!(!app_navigation_allowed(&parse(blocked), false, None), "{blocked}");
            assert!(!app_navigation_allowed(&parse(blocked), true, None), "{blocked}");
        }
        assert!(!app_navigation_allowed(&parse("http://localhost:5174/"), false, Some(&dev)));
        assert!(embedded_navigation_allowed(&parse("about:srcdoc")));
        assert!(embedded_navigation_allowed(&parse("https://tpc.googlesyndication.com/")));
        assert!(!embedded_navigation_allowed(&parse("file:///etc/passwd")));
    }

    #[test]
    fn original_recovery_is_limited_to_supported_files_in_the_inbox() {
        let root = std::env::temp_dir().join(format!("printhub-recovery-{}", uuid::Uuid::new_v4()));
        let inbox = root.join("inbox");
        std::fs::create_dir_all(&inbox).unwrap();
        let original = inbox.join("PB-2505-Admit Card-1.pdf");
        let outside = root.join("Outside.pdf");
        let sidecar = inbox.join("PB-2505.json");
        for file in [&original, &outside, &sidecar] {
            std::fs::write(file, b"test file").unwrap();
        }
        let recovered = read_original_from_inbox(&inbox, &original);
        let outside_rejected = read_original_from_inbox(&inbox, &outside).is_err();
        let sidecar_rejected = read_original_from_inbox(&inbox, &sidecar).is_err();
        std::fs::remove_dir_all(&root).unwrap();
        let recovered = recovered.unwrap();
        assert_eq!(recovered["name"], "Admit Card-1.pdf");
        assert_eq!(recovered["dataBase64"], STANDARD.encode(b"test file"));
        assert!(outside_rejected && sidecar_rejected);
    }

    #[test]
    fn upload_acknowledgement_is_scoped_and_idempotent() {
        let inbox = std::env::temp_dir().join(format!("printhub-ack-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&inbox).unwrap();
        let id = format!("PB-{}", uuid::Uuid::new_v4());
        let sidecar = inbox.join(format!("{id}.json"));
        let other = inbox.join("PB-1234.json");
        let content = serde_json::json!({"token":"PB-1234", "filename":"Notes.pdf", "mime":"application/pdf", "customerName":"", "options":{}, "path":"notes.pdf"}).to_string();
        std::fs::write(&sidecar, &content).unwrap();
        std::fs::write(&other, &content).unwrap();
        let wrong_path = acknowledge_upload_in_inbox(&inbox, &id, "other.pdf");
        let kept_on_wrong_path = sidecar.exists();
        let matched_path = acknowledge_upload_in_inbox(&inbox, &id, "notes.pdf");
        let removed = !sidecar.exists() && other.exists();
        let retry = acknowledge_upload_in_inbox(&inbox, &id, "notes.pdf");
        let invalid = acknowledge_upload_in_inbox(&inbox, "PB-../1234", "notes.pdf");
        std::fs::remove_dir_all(&inbox).unwrap();
        assert!(wrong_path.is_ok() && kept_on_wrong_path);
        assert!(matched_path.is_ok() && removed && retry.is_ok() && invalid.is_err());
    }

    #[cfg(not(target_os = "windows"))]
    #[test]
    fn cups_print_command_sends_the_requested_colour_mode() {
        for (request, mode) in [
            ("\"bw\"", Some("print-color-mode=monochrome")),
            ("\"colour\"", Some("print-color-mode=color")),
            ("null", None),
        ] {
            let colour = serde_json::from_str(request).unwrap();
            let cmd = cups_print_command("/tmp/job.pdf", "Office", 2, true, false, colour, None);
            let mut expected = vec!["-P", "Office", "-#", "2", "-o", "sides=two-sided-long-edge"];
            if let Some(mode) = mode {
                expected.extend(["-o", mode]);
            }
            expected.push("/tmp/job.pdf");
            assert_eq!(cmd.get_args().collect::<Vec<_>>(), expected);
        }
    }

    #[cfg(not(target_os = "windows"))]
    #[test]
    fn cups_uses_short_edge_for_landscape_duplex_only() {
        let landscape = cups_print_command("/tmp/job.pdf", "", 1, true, true, None, Some("2-5, 8"));
        assert_eq!(landscape.get_args().collect::<Vec<_>>(), ["-#", "1", "-o", "sides=two-sided-short-edge", "-o", "page-ranges=2-5,8", "/tmp/job.pdf"]);
        let simplex = cups_print_command("/tmp/job.pdf", "", 1, false, true, None, None);
        assert_eq!(simplex.get_args().collect::<Vec<_>>(), ["-#", "1", "/tmp/job.pdf"]);
    }

    #[test]
    fn export_writes_the_selected_copy_and_cleans_up_on_failure() {
        let directory = std::env::temp_dir().join(format!("printhub-export-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&directory).unwrap();
        let target = directory.join("print.pdf");
        write_export(&target, b"first").unwrap();
        write_export(&target, b"replacement").unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"replacement");
        let invalid = directory.join("folder.pdf");
        std::fs::create_dir(&invalid).unwrap();
        assert!(write_export(&invalid, b"not a directory").is_err());
        assert!(invalid.is_dir());
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 2);
        std::fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn qr_branding_refresh_keeps_the_endpoint_and_existing_request_snapshot() {
        let config = |token: &str, name: &str| Arc::new(ServerConfig {
            token: token.into(),
            shop_name: name.into(),
            ..ServerConfig::default()
        });
        let status = ServerStatus {
            running: true,
            address: "127.0.0.1".into(),
            url: "http://127.0.0.1:8791/s/code".into(),
            port: 8791,
            inbox: String::new(),
            tunnel_running: false,
            staff_url: String::new(),
            staff_key: String::new(),
            warning: None,
        };
        let original = config("code", "Original Shop");
        let mut state = ServerState {
            running: Arc::new(AtomicBool::new(true)),
            status: Some(status.clone()),
            config: Some(original.clone()),
            tunnel_child: None,
            tunnel_origin: None,
            pay: PayBoard::default(),
            staff: StaffState::default(),
            hub: hub::HubState::default(),
            auto_delete: AutoDeleteState::default(),
            queue_display: QueueDisplayConfig::default(),
        };

        assert_eq!(
            customer_public_url("andheri.example.com", "abc", "192.0.2.10", 8791),
            "https://andheri.example.com/s/abc"
        );
        assert_eq!(
            customer_public_url("https://andheri.example.com/", "abc", "192.0.2.10", 8791),
            "https://andheri.example.com/s/abc"
        );
        assert_eq!(
            customer_public_url("", "abc", "192.0.2.10", 8791),
            "http://192.0.2.10:8791/s/abc"
        );
        assert_eq!(
            scan_url(
                Some("https://abc.trycloudflare.com"),
                "",
                "tok",
                "192.0.2.10",
                8791
            ),
            "https://abc.trycloudflare.com/s/tok"
        );
        assert_eq!(
            extract_trycloudflare_origin(
                "2024 INF |  https://xyz-123.trycloudflare.com\n"
            ),
            Some("https://xyz-123.trycloudflare.com".into())
        );
        assert!(state.refresh(8792, config("code", "Other Port")).is_err());
        assert!(state.refresh(8791, config("other", "Other Code")).is_err());
        assert!(Arc::ptr_eq(state.config.as_ref().unwrap(), &original));

        assert_eq!(state.refresh(8791, config("code", "Updated Shop")).unwrap().url, status.url);
        assert!(state.running.load(Ordering::SeqCst));
        assert!(customer_html(state.config.as_ref().unwrap()).contains("Updated Shop"));
        assert!(customer_html(&original).contains("Original Shop"));
    }

    fn ready_board() -> PayBoard {
        let mut bills = HashMap::new();
        bills.insert("PB-1234".into(), PayBill { paise: 1000, paid: false, cancelled: false });
        bills.insert("PB-2222".into(), PayBill { paise: 2500, paid: true, cancelled: false });
        bills.insert("PB-3333".into(), PayBill { paise: 1800, paid: false, cancelled: true });
        PayBoard {
            enabled: true,
            upi_id: "shop@upi".into(),
            shop_name: "Sample shop".into(),
            pricing_enabled: true,
            bills,
        }
    }

    #[test]
    fn upi_pay_lookup_keeps_amount_on_the_shop_computer() {
        let pay = ready_board();
        assert!(!valid_upi_id("not-a-upi"));
        assert!(!valid_upi_id("shop@"));
        assert!(valid_upi_id("shop@upi"));
        let (bad_code, _) = pay_lookup("wrong", "shop-token", "PB-1234", &pay);
        assert_eq!(bad_code, 403);
        let (_, waiting) = pay_lookup("shop-token", "shop-token", "PB-9999", &pay);
        assert_eq!(waiting["status"], "waiting");
        let (_, paid) = pay_lookup("shop-token", "shop-token", "PB-2222", &pay);
        assert_eq!(paid["status"], "paid");
        let (_, cancelled) = pay_lookup("shop-token", "shop-token", "PB-3333", &pay);
        assert_eq!(cancelled["status"], "unavailable");
        let (_, ready) = pay_lookup("shop-token", "shop-token", "PB-1234", &pay);
        assert_eq!(ready["status"], "ready");
        assert_eq!(ready["amount"], "10.00");
        let uri = ready["upiUri"].as_str().unwrap();
        assert!(uri.starts_with("upi://pay?"));
        assert!(uri.contains("am=10.00"));
        assert!(uri.contains("cu=INR"));
        assert!(uri.contains("pa=shop%40upi"));
        assert!(!uri.contains("am=1.00"));
        let mut off = pay.clone();
        off.enabled = false;
        let (_, disabled) = pay_lookup("shop-token", "shop-token", "PB-1234", &off);
        assert_eq!(disabled["status"], "off");
        assert_eq!(percent_decode("PB-1234"), "PB-1234");
        assert!(amount_paise(0.0).is_none());
        assert_eq!(amount_paise(10.0), Some(1000));
    }

    #[test]
    fn upi_pay_lookup_offers_manual_amount_when_pricing_is_off() {
        let mut pay = ready_board();
        pay.pricing_enabled = false;
        // Unknown / not-yet-synced job: open-amount UPI pay right away.
        let (_, manual) = pay_lookup("shop-token", "shop-token", "PB-9999", &pay);
        assert_eq!(manual["status"], "ready");
        assert_eq!(manual["manualAmount"], true);
        assert_eq!(manual["amount"], "");
        assert_eq!(manual["upiId"], "shop@upi");
        let uri = manual["upiUri"].as_str().unwrap();
        assert!(uri.starts_with("upi://pay?"));
        assert!(uri.contains("pa=shop%40upi"));
        assert!(uri.contains("cu=INR"));
        assert!(!uri.contains("am="));
        // Priced bill still pre-fills the amount.
        let (_, priced) = pay_lookup("shop-token", "shop-token", "PB-1234", &pay);
        assert_eq!(priced["status"], "ready");
        assert_eq!(priced["manualAmount"], false);
        assert_eq!(priced["amount"], "10.00");
        assert!(priced["upiUri"].as_str().unwrap().contains("am=10.00"));
        // Zero-amount synced job (pricing off) gets manual amount, but paid/cancelled still win.
        pay.bills.insert("PB-4444".into(), PayBill { paise: 0, paid: false, cancelled: false });
        pay.bills.insert("PB-5555".into(), PayBill { paise: 0, paid: true, cancelled: false });
        pay.bills.insert("PB-6666".into(), PayBill { paise: 0, paid: false, cancelled: true });
        let (_, zero) = pay_lookup("shop-token", "shop-token", "PB-4444", &pay);
        assert_eq!(zero["manualAmount"], true);
        let (_, paid) = pay_lookup("shop-token", "shop-token", "PB-5555", &pay);
        assert_eq!(paid["status"], "paid");
        let (_, cancelled) = pay_lookup("shop-token", "shop-token", "PB-6666", &pay);
        assert_eq!(cancelled["status"], "unavailable");
        // Priced shop: unknown job keeps waiting for the bill.
        let mut priced_shop = ready_board();
        priced_shop.bills.insert("PB-4444".into(), PayBill { paise: 0, paid: false, cancelled: false });
        let (_, waiting) = pay_lookup("shop-token", "shop-token", "PB-9999", &priced_shop);
        assert_eq!(waiting["status"], "waiting");
        let (_, zero_priced) = pay_lookup("shop-token", "shop-token", "PB-4444", &priced_shop);
        assert_eq!(zero_priced["status"], "unavailable");
        let open = upi_pay_uri_open("shop@upi", "", "PrintHub PB-1", "PB-1");
        assert_eq!(open, "upi://pay?pa=shop%40upi&pn=PrintHub%20shop&cu=INR&tn=PrintHub%20PB-1&tr=PB1");
        // Disabled phone pay stays off.
        pay.enabled = false;
        let (_, off) = pay_lookup("shop-token", "shop-token", "PB-9999", &pay);
        assert_eq!(off["status"], "off");
    }

    #[test]
    fn windows_print_options_map_colour_duplex_copies_and_page_range() {
        let bw_duplex = windows_sumatra_args(
            "C:\\inbox\\doc.pdf",
            "HP LaserJet",
            3,
            true,
            false,
            Some(PrintColour::Bw),
            Some("1-3, 5"),
        );
        assert_eq!(
            bw_duplex,
            vec![
                "-silent",
                "-print-to",
                "HP LaserJet",
                "-print-settings",
                "monochrome,duplexlong,3x,1-3,5",
                "C:\\inbox\\doc.pdf",
            ]
        );

        let colour_short = windows_sumatra_args(
            "C:\\inbox\\slides.pdf",
            "",
            2,
            true,
            true,
            Some(PrintColour::Colour),
            Some("all"),
        );
        assert_eq!(
            colour_short,
            vec![
                "-silent",
                "-print-to-default",
                "-print-settings",
                "color,duplexshort,2x",
                "C:\\inbox\\slides.pdf",
            ]
        );

        let ps_pdf = windows_powershell_print_script(
            "C:\\inbox\\doc.pdf",
            "Canon LBP",
            2,
            true,
            false,
            Some(PrintColour::Bw),
        );
        assert!(ps_pdf.contains("Set-PrintConfiguration"));
        assert!(ps_pdf.contains("-DuplexingMode TwoSidedLongEdge"));
        assert!(ps_pdf.contains("-Color $false"));

        let ps_img = windows_powershell_print_script(
            "C:\\inbox\\photo.jpg",
            "Epson L3250",
            4,
            false,
            false,
            Some(PrintColour::Colour),
        );
        assert!(ps_img.contains("System.Drawing.Printing.PrintDocument"));
        assert!(ps_img.contains("$doc.PrinterSettings.Copies = 4"));
        assert!(ps_img.contains("$doc.DefaultPageSettings.Color = $true"));
        assert!(ps_img.contains("Duplex]::Simplex"));
    }

    #[test]
    fn corrupt_pdf_is_rejected_and_unique_tokens_avoid_collisions() {
        assert!(validate_pdf_header(b"%PDF-1.7\n").is_ok());
        assert!(validate_pdf_header(b"not a pdf file").is_err());

        let inbox = std::env::temp_dir().join(format!("printhub-tok-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&inbox).unwrap();
        std::fs::write(inbox.join("PB-1.json"), r#"{"token":"PB-1234"}"#).unwrap();
        let tok = unique_inbox_token(&inbox);
        assert!(tok.starts_with("PB-"));
        assert_ne!(tok, "PB-1234");
        std::fs::remove_dir_all(&inbox).unwrap();
    }

    #[test]
    fn customer_html_includes_shop_services_and_ads_off_by_default() {
        let cfg = ServerConfig {
            token: "tok123".into(),
            shop_name: "Sai Print Hub".into(),
            shop_mode: true,
            services: vec![ShopServiceDto {
                id: "lamination".into(),
                name: "Lamination".into(),
                hint: "A4 lamination".into(),
                unit: "sheet".into(),
                price: 40.0,
                featured: false,
                variants: vec![],
            }],
            ..Default::default()
        };
        let html = customer_html(&cfg);
        assert!(html.contains("Lamination"));
                let marker = "const ADS_CFG=";
        let start = html.find(marker).expect("customer config") + marker.len();
        let end = start + html[start..].find(";let SAMPLE_ADS=").expect("end of customer config");
        let customer_cfg: serde_json::Value = serde_json::from_str(&html[start..end]).unwrap();
        assert_eq!(customer_cfg, serde_json::json!({"adsEnabled":false,"interstitialEnabled":false,"slots":{},"websiteUrl":customer_website_url()}));
        assert!(html.contains(r#"id="templatesLinkForm""#));
        assert!(html.contains(r#"id="templatesLinkReceipt""#));
        assert!(html.contains("Also available at this shop"));
    }

    #[test]
    fn customer_html_includes_service_variants_and_old_payloads_still_parse() {
        // Older payloads (no "variants") must still deserialize with an empty list.
        let old: ShopServiceDto = serde_json::from_str(
            r#"{"id":"lamination","name":"Lamination","hint":"","unit":"sheet","price":40,"featured":false}"#,
        )
        .unwrap();
        assert!(old.variants.is_empty());
        let svc: ShopServiceDto = serde_json::from_str(
            r#"{"id":"custom-1","name":"Photo frames","unit":"frame","price":120,"variants":[{"label":"4×6","price":120},{"label":"8×12","price":250}]}"#,
        )
        .unwrap();
        assert_eq!(svc.variants.len(), 2);
        assert_eq!(svc.variants[1].label, "8×12");
        let cfg = ServerConfig {
            token: "tok123".into(),
            shop_mode: true,
            services: vec![svc],
            ..Default::default()
        };
        let html = customer_html(&cfg);
        assert!(html.contains("Photo frames"));
        assert!(html.contains(r#""variants":[{"label":"4×6","price":120.0},{"label":"8×12","price":250.0}]"#));
    }

    fn svc(id: &str, name: &str, price: f64, variants: &[(&str, f64)]) -> ShopServiceDto {
        ShopServiceDto {
            id: id.into(),
            name: name.into(),
            hint: String::new(),
            unit: "job".into(),
            price,
            featured: false,
            variants: variants
                .iter()
                .map(|(l, p)| ShopServiceVariantDto { label: (*l).into(), price: *p })
                .collect(),
        }
    }

    fn shop_config(shop_mode: bool) -> ServerConfig {
        ServerConfig {
            token: "tok".into(),
            shop_name: "Acds".into(),
            shop_mode,
            pricing_enabled: true,
            bw_rate: 2.0,
            colour_rate: 8.0,
            minimum_order: 1.0,
            services: vec![
                svc("spiral", "Spiral binding", 60.0, &[]),
                svc("custom-frames", "Photo frames", 120.0, &[("4×6", 120.0), ("8×12", 250.0)]),
            ],
            ..Default::default()
        }
    }

    #[test]
    fn upload_addons_are_repriced_from_shop_config_and_round_trip_through_the_inbox_sidecar() {
        let cfg = shop_config(true);
        let sent: Vec<UploadAddonIn> = serde_json::from_str(
            r#"[{"id":"spiral","variant":"","price":1},{"id":"custom-frames","variant":"8×12"},{"id":"custom-frames","variant":"4×6"},{"id":"custom-frames","variant":"nope"},{"id":"ghost"}]"#,
        )
        .unwrap();
        let clean = sanitize_addons(&cfg, &sent);
        // Tampered price ignored, duplicate service dropped, unknown service / variant dropped.
        assert_eq!(clean.len(), 2);
        assert_eq!(clean[0]["id"], "spiral");
        assert_eq!(clean[0]["price"], 60.0);
        assert_eq!(clean[1]["label"], "Photo frames · 8×12");
        assert_eq!(clean[1]["price"], 250.0);
        // An upload JSON body with addons parses, and the sidecar meta hands them back untouched.
        let payload: UploadPayload = serde_json::from_str(
            r#"{"token":"tok","filename":"a.pdf","dataBase64":"AA==","options":{},"addons":[{"id":"spiral"}]}"#,
        )
        .unwrap();
        assert_eq!(payload.addons.len(), 1);
        let meta = serde_json::json!({
            "token": "PB-4821", "filename": "a.pdf", "mime": "application/pdf",
            "customerName": "", "options": {}, "addons": clean, "path": "/tmp/a.pdf", "receivedAt": 1
        });
        let back: InboxMeta = serde_json::from_str(&meta.to_string()).unwrap();
        assert_eq!(back.addons.as_array().unwrap().len(), 2);
        assert_eq!(back.addons[0]["label"], "Spiral binding");
        // Old sidecars without addons still load.
        let old: InboxMeta = serde_json::from_str(r#"{"token":"PB-1","filename":"a.pdf","path":"/x"}"#).unwrap();
        assert!(old.addons.is_null());
        // Pricing off: add-ons are kept but carry no price. Shop mode off: dropped entirely.
        let mut no_price = shop_config(true);
        no_price.pricing_enabled = false;
        assert_eq!(sanitize_addons(&no_price, &sent)[0]["price"], 0.0);
        assert!(sanitize_addons(&shop_config(false), &sent).is_empty());
    }

    #[test]
    fn live_config_update_clears_services_and_rates_when_shop_mode_is_off() {
        let old = shop_config(true);
        let live = |json: &str| -> QrLiveConfig { serde_json::from_str(json).unwrap() };
        let on = live_updated_config(
            &old,
            live(r#"{"shopName":"Acds","shopMode":true,"pricingEnabled":true,"bwRate":3,"colourRate":9,"minimumOrder":2,"bwDuplexRate":5,"colourDuplexRate":14,
                "services":[{"id":"spiral","name":"Spiral binding","price":70}]}"#),
        );
        assert_eq!(on.token, "tok");
        assert_eq!(on.services.len(), 1);
        assert_eq!(on.bw_rate, 3.0);
        assert!(customer_html(&on).contains("Spiral binding"));
        assert!(customer_html(&on).contains("let RATES={bw:3,colour:9,min:2,bwD:5,colourD:14};"));

        // Same call with Shop mode switched off: nothing is shown, even though services were sent.
        let off = live_updated_config(
            &on,
            live(r#"{"shopName":"Acds","shopMode":false,"pricingEnabled":true,"bwRate":3,"colourRate":9,"minimumOrder":2,
                "services":[{"id":"spiral","name":"Spiral binding","price":70}]}"#),
        );
        assert_eq!(off.token, "tok", "endpoint is kept");
        assert!(off.services.is_empty());
        assert!(!off.pricing_enabled);
        let html = customer_html(&off);
        assert!(html.contains("let SHOP_SERVICES=[];"));
        assert!(html.contains("let RATES=null;"));
        assert!(!html.contains("Spiral binding"), "no service leaks into the page");

        // And the running state is swapped in place: a refresh keeps the port and the Arc is replaced.
        let status = ServerStatus {
            running: true, address: "127.0.0.1".into(), url: "u".into(), port: 8791, inbox: String::new(),
            tunnel_running: false, staff_url: String::new(), staff_key: String::new(), warning: None,
        };
        let mut state = ServerState {
            running: Arc::new(AtomicBool::new(true)),
            status: Some(status),
            config: Some(Arc::new(on)),
            tunnel_child: None,
            tunnel_origin: None,
            pay: PayBoard::default(),
            staff: StaffState::default(),
            hub: hub::HubState::default(),
            auto_delete: AutoDeleteState::default(),
            queue_display: QueueDisplayConfig::default(),
        };
        let before = state.config.clone().unwrap();
        assert_eq!(before.services.len(), 1);
        assert!(state.apply_live_config(live(
            r#"{"shopName":"Acds","shopMode":false,"services":[{"id":"spiral","name":"Spiral binding","price":70}]}"#
        )));
        assert!(!Arc::ptr_eq(&before, state.config.as_ref().unwrap()));
        assert!(state.config.as_ref().unwrap().services.is_empty());
        assert_eq!(state.config.as_ref().unwrap().token, "tok");
        // A stopped server is left alone.
        state.running.store(false, Ordering::SeqCst);
        assert!(!state.apply_live_config(live(r#"{"shopMode":true}"#)));
    }

    #[test]
    fn staff_auth_actions_and_job_status_lookup() {
        let mut st = StaffState {
            key: "secret-staff-key".into(),
            jobs: vec![StaffJobSnapshot {
                id: "job-1".into(),
                token: "PB-4201".into(),
                request_no: 1048,
                title: "Resume.pdf".into(),
                customer_name: "Ravi".into(),
                pages: 2,
                copies: 1,
                colour: "bw".into(),
                sides: "single".into(),
                paper: "A4".into(),
                amount: 10.0,
                status: "received".into(),
                paid: false,
                payment_method: None,
                requested_services: vec!["Lamination".into()],
                saved_path: None,
                created_at: 1700000000,
                updated_at: 1700000000,
                acted_by_staff_id: None,
                acted_by_staff_name: None,
                station_name: None,
            }],
            pending_actions: Vec::new(),
            recent_actions: Vec::new(),
        };
        let mut hub_st = hub::HubState::default();

        // Wrong key rejected
        let (code_bad, _) = apply_staff_action(&mut st, &mut hub_st, "wrong", StaffActionIn {
            job_id: "job-1".into(),
            token: "PB-4201".into(),
            action: "paid_upi".into(),
            staff_id: None,
            staff_name: None,
        });
        assert_eq!(code_bad, 403);
        assert!(st.pending_actions.is_empty());

        // Valid key updates job and queues action
        let (code_ok, _) = apply_staff_action(&mut st, &mut hub_st, "secret-staff-key", StaffActionIn {
            job_id: "job-1".into(),
            token: "PB-4201".into(),
            action: "paid_upi".into(),
            staff_id: Some("w-1".into()),
            staff_name: Some("Ravi".into()),
        });
        assert_eq!(code_ok, 200);
        assert_eq!(st.pending_actions.len(), 1);
        assert!(st.jobs[0].paid);
        assert_eq!(st.jobs[0].payment_method.as_deref(), Some("upi"));

        // Job status lookup reflects live state
        let (st_code, st_body) = job_status_lookup("shop1", "shop1", "PB-4201", &st.jobs);
        assert_eq!(st_code, 200);
        assert_eq!(st_body["paid"], true);
        let (st_forbid, _) = job_status_lookup("bad", "shop1", "PB-4201", &st.jobs);
        assert_eq!(st_forbid, 403);
    }

    fn sample_staff_job(id: &str, token: &str, saved: Option<&str>) -> StaffJobSnapshot {
        StaffJobSnapshot {
            id: id.into(),
            token: token.into(),
            request_no: 1,
            title: "Passport photos x 1".into(),
            customer_name: String::new(),
            pages: 1,
            copies: 1,
            colour: "bw".into(),
            sides: "single".into(),
            paper: "A4".into(),
            amount: 60.0,
            status: "received".into(),
            paid: false,
            payment_method: None,
            requested_services: vec![],
            saved_path: saved.map(String::from),
            created_at: 1700000000,
            updated_at: 1700000000,
            acted_by_staff_id: None,
            acted_by_staff_name: None,
            station_name: None,
        }
    }

    #[test]
    fn personal_worker_key_paid_cash_updates_board_instantly_and_survives_stale_sync() {
        let mut hub_st = hub::HubState::default();
        hub_st.snapshot.staff = vec![serde_json::from_value(serde_json::json!({
            "id": "w-mani", "name": "Mani", "role": "cashier", "active": true,
            "phoneToken": "ph_personal_token_1"
        })).unwrap()];
        let mut st = StaffState {
            key: "master".into(),
            jobs: vec![sample_staff_job("job-9", "PB-4626", None)],
            ..Default::default()
        };
        // Client tries to impersonate another worker: personal link identity wins.
        let (code, body) = apply_staff_action(&mut st, &mut hub_st, "ph_personal_token_1", StaffActionIn {
            job_id: "job-9".into(),
            token: "PB-4626".into(),
            action: "paid_cash".into(),
            staff_id: Some("someone-else".into()),
            staff_name: Some("Someone".into()),
        });
        assert_eq!(code, 200, "{body}");
        assert!(st.jobs[0].paid);
        assert_eq!(st.jobs[0].payment_method.as_deref(), Some("cash"));
        assert_eq!(st.jobs[0].acted_by_staff_name.as_deref(), Some("Mani"));
        assert_eq!(st.pending_actions.len(), 1);

        // Desktop re-syncs a STALE board (job still unpaid) before it polled the action.
        st.replace_jobs_keeping_pending(vec![sample_staff_job("job-9", "PB-4626", None)]);
        assert!(st.jobs[0].paid, "pending action must survive a stale board sync");

        // Desktop takes the action; a second stale sync inside the TTL must still not revert it.
        let taken = std::mem::take(&mut st.pending_actions);
        st.recent_actions.extend(taken);
        st.replace_jobs_keeping_pending(vec![sample_staff_job("job-9", "PB-4626", None)]);
        assert!(st.jobs[0].paid);
        assert_eq!(st.jobs[0].payment_method.as_deref(), Some("cash"));

        // Same method again is idempotent (no 409); other method is a clean conflict.
        let (again, _) = apply_staff_action(&mut st, &mut hub_st, "ph_personal_token_1", StaffActionIn {
            job_id: "job-9".into(), token: String::new(), action: "paid_cash".into(), staff_id: None, staff_name: None,
        });
        assert_eq!(again, 200);
        let (conflict, _) = apply_staff_action(&mut st, &mut hub_st, "ph_personal_token_1", StaffActionIn {
            job_id: "job-9".into(), token: String::new(), action: "paid_upi".into(), staff_id: None, staff_name: None,
        });
        assert_eq!(conflict, 409);
        // Revoked / unknown personal token is rejected.
        let (bad, _) = apply_staff_action(&mut st, &mut hub_st, "ph_revoked", StaffActionIn {
            job_id: "job-9".into(), token: String::new(), action: "paid_cash".into(), staff_id: None, staff_name: None,
        });
        assert_eq!(bad, 403);
    }

    #[test]
    fn staff_action_payload_without_token_or_job_id_still_parses_and_phone_list_hides_paths() {
        let only_job: StaffActionIn = serde_json::from_str(r#"{"jobId":"j1","action":"paid_cash"}"#).unwrap();
        assert_eq!(only_job.token, "");
        let only_token: StaffActionIn = serde_json::from_str(r#"{"token":"PB-1","action":"mark_done"}"#).unwrap();
        assert_eq!(only_token.job_id, "");
        let list = staff_jobs_for_phone(&[
            sample_staff_job("a", "PB-1", Some("/Users/shop/inbox/file.pdf")),
            sample_staff_job("b", "PB-2", None),
        ]);
        assert_eq!(list[0]["hasFile"], true);
        assert_eq!(list[1]["hasFile"], false);
        assert!(list[0].get("savedPath").is_none());
    }

    #[test]
    fn backup_snapshots_retain_latest_five_and_preserve_data() {
        let dir = std::env::temp_dir().join(format!("printhub-backups-{}", uuid::Uuid::new_v4()));
        for i in 1..=7 {
            std::thread::sleep(std::time::Duration::from_millis(2));
            let payload = format!(r#"{{"schemaVersion":2,"seq":{i}}}"#);
            let meta = save_backup_to_dir(&dir, &format!("v{i}"), &payload, 5).unwrap();
            assert!(meta.bytes > 0);
        }
        let list = list_backups_in_dir(&dir);
        assert_eq!(list.len(), 5);
        let latest = std::fs::read_to_string(&list[0].path).unwrap();
        assert!(latest.contains(r#""seq":7"#));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn staff_key_is_preserved_when_passed_in() {
        let mut state = ServerState::default();
        let k1 = state.ensure_staff_key_with(Some("saved-shop-staff-key-123"));
        assert_eq!(k1, "saved-shop-staff-key-123");
        // Subsequent call without preferred key keeps the saved key
        let k2 = state.ensure_staff_key();
        assert_eq!(k2, "saved-shop-staff-key-123");
        // Passing empty/whitespace does not clobber an existing key
        let k3 = state.ensure_staff_key_with(Some("   "));
        assert_eq!(k3, "saved-shop-staff-key-123");
    }

    #[test]
    fn un_ingested_inbox_uploads_survive_short_retention_sweep() {
        let inbox = std::env::temp_dir().join(format!("printhub-ret-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&inbox).unwrap();

        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();

        // 3-day-old un-ingested upload (e.g. shop closed over a long weekend)
        let recent_pdf = inbox.join("weekend.pdf");
        let recent_meta = inbox.join("PB-weekend.json");
        std::fs::write(&recent_pdf, b"%PDF-1.4 weekend").unwrap();
        std::fs::write(
            &recent_meta,
            serde_json::json!({
                "token": "PB-1001",
                "filename": "weekend.pdf",
                "mime": "application/pdf",
                "customerName": "Ravi",
                "options": {},
                "path": recent_pdf.to_string_lossy(),
                "receivedAt": now.saturating_sub(3 * 86_400),
            })
            .to_string(),
        )
        .unwrap();

        // 45-day-old stale upload (older than the 30-day safety floor)
        let old_pdf = inbox.join("stale.pdf");
        let old_meta = inbox.join("PB-stale.json");
        std::fs::write(&old_pdf, b"%PDF-1.4 stale").unwrap();
        std::fs::write(
            &old_meta,
            serde_json::json!({
                "token": "PB-1002",
                "filename": "stale.pdf",
                "mime": "application/pdf",
                "customerName": "Old",
                "options": {},
                "path": old_pdf.to_string_lossy(),
                "receivedAt": now.saturating_sub(45 * 86_400),
            })
            .to_string(),
        )
        .unwrap();

        // Even when retention_days=1 is passed, un-ingested files < 30 days are preserved
        purge_expired_inbox(&inbox, 1);
        assert!(recent_pdf.exists(), "3-day-old un-ingested PDF must be preserved");
        assert!(recent_meta.exists(), "3-day-old un-ingested sidecar must be preserved");
        assert!(!old_pdf.exists(), "45-day-old stale PDF should be cleaned up");
        assert!(!old_meta.exists(), "45-day-old stale sidecar should be cleaned up");

        let _ = std::fs::remove_dir_all(&inbox);
    }

    #[test]
    fn sample_ads_preview_flag_reaches_the_page_and_follows_live_updates() {
        let on = ServerConfig { sample_ads_preview: true, ..shop_config(false) };
        assert!(customer_html(&on).contains("let SAMPLE_ADS=true;"));
        assert!(customer_html(&on).contains(r#"id="sampleAdBanner""#));
        assert!(customer_html(&on).contains(r#"id="sampleAdVideo""#));
        let live = |json: &str| -> QrLiveConfig { serde_json::from_str(json).unwrap() };
        // Independent of Shop mode: toggling it live flips only the sample-ads flag.
        let off = live_updated_config(&on, live(r#"{"shopName":"Acds","shopMode":false,"sampleAdsPreview":false}"#));
        assert!(!off.sample_ads_preview);
        assert!(customer_html(&off).contains("let SAMPLE_ADS=false;"));
        let back = live_updated_config(&off, live(r#"{"shopName":"Acds","sampleAdsPreview":true}"#));
        assert!(back.sample_ads_preview);
        // Payloads from older callers (no field) default to OFF on the server.
        assert!(!live_updated_config(&on, live(r#"{"shopName":"Acds"}"#)).sample_ads_preview);
    }

    #[test]
    fn video_interstitial_follows_platform_shop_and_slot() {
        let base = shop_config(false);
        let with = |raw: &str| ServerConfig { ads_config_json: raw.to_string(), ..shop_config(false) };
        let empty = ServerConfig { ads_config_json: String::new(), ..base };
        assert_eq!(customer_ads_config(&empty)["interstitialEnabled"], serde_json::json!(false));
        assert!(customer_html(&empty).contains(r#""interstitialEnabled":false"#));

        for raw in [
            "not json",
            r#"{"adsEnabled":false,"shopAdsEnabled":true,"slots":{"customer_waiting_video":{"enabled":true,"unit_id":"u1"}}}"#,
            r#"{"adsEnabled":true,"shopAdsEnabled":false,"slots":{"customer_waiting_video":{"enabled":true,"unit_id":"u1"}}}"#,
            r#"{"adsEnabled":true,"shopAdsEnabled":true,"slots":{"customer_waiting_video":{"enabled":false,"unit_id":"u1"}}}"#,
            r#"{"adsEnabled":true,"shopAdsEnabled":true,"slots":{}}"#,
        ] {
            let cfg = with(raw);
            assert_eq!(customer_ads_config(&cfg)["interstitialEnabled"], serde_json::json!(false), "{raw}");
            assert!(customer_html(&cfg).contains(r#""interstitialEnabled":false"#));
        }

        let on = with(r#"{"adsEnabled":true,"shopAdsEnabled":true,"slots":{"customer_waiting_video":{"enabled":true,"unit_id":"u1"}}}"#);
        assert_eq!(customer_ads_config(&on)["interstitialEnabled"], serde_json::json!(true));
        let html = customer_html(&on);
        assert!(html.contains(r#""interstitialEnabled":true"#));
        assert!(html.contains(r#""unit_id":"u1""#));
        assert!(html.contains("let SAMPLE_ADS=false;"));

        let no_unit = with(r#"{"adsEnabled":true,"shopAdsEnabled":true,"slots":{"customer_waiting_video":{"enabled":true,"unit_id":""}}}"#);
        assert_eq!(customer_ads_config(&no_unit)["interstitialEnabled"], serde_json::json!(true));
    }

    #[test]
    fn sample_ad_video_is_tiny_and_served_with_byte_ranges() {
        assert!(SAMPLE_AD_MP4.len() < 80_000, "sample ad must stay under 80 KB");
        assert_eq!(&SAMPLE_AD_MP4[4..8], b"ftyp");
        let full = sample_ad_response(None);
        assert_eq!(full.status_code().0, 200);
        let part = sample_ad_response(Some("bytes=0-99"));
        assert_eq!(part.status_code().0, 206);
        let tail = sample_ad_response(Some("bytes=100-"));
        assert_eq!(tail.status_code().0, 206);
        let bad = sample_ad_response(Some("bytes=99999999-"));
        assert_eq!(bad.status_code().0, 416);
    }

    #[test]
    fn auto_delete_1h_deletes_old_completed_file_and_keeps_waiting_file() {
        let root = std::env::temp_dir().join(format!("printhub-autodel-{}", uuid::Uuid::new_v4()));
        let inbox = root.join("inbox");
        std::fs::create_dir_all(&inbox).unwrap();

        let old_completed_file = inbox.join("PB-1001-done.pdf");
        let recent_completed_file = inbox.join("PB-1002-recent.pdf");
        let old_waiting_file = inbox.join("PB-1003-waiting.pdf");
        let old_printing_file = inbox.join("PB-1004-printing.pdf");
        let outside_file = root.join("outside.pdf");
        for f in [&old_completed_file, &recent_completed_file, &old_waiting_file, &old_printing_file, &outside_file] {
            std::fs::write(f, b"pdf-bytes").unwrap();
        }

        let now_ms: i64 = 1_760_000_000_000;
        let two_hours_ago = now_ms - 7_200_000;
        let ten_mins_ago = now_ms - 600_000;

        let make_job = |id: &str, token: &str, status: &str, path: &Path, ts: i64| StaffJobSnapshot {
            id: id.into(),
            token: token.into(),
            request_no: 1,
            title: "Secret_Aadhaar.pdf".into(),
            customer_name: "Rahul Sharma".into(),
            pages: 2,
            copies: 1,
            colour: "bw".into(),
            sides: "single".into(),
            paper: "A4".into(),
            amount: 20.0,
            status: status.into(),
            paid: true,
            payment_method: Some("upi".into()),
            requested_services: vec![],
            saved_path: Some(path.to_string_lossy().into_owned()),
            created_at: ts,
            updated_at: ts,
            acted_by_staff_id: None,
            acted_by_staff_name: None,
            station_name: None,
        };

        let mut jobs = vec![
            make_job("j1", "PB-1001", "collected", &old_completed_file, two_hours_ago),
            make_job("j2", "PB-1002", "collected", &recent_completed_file, ten_mins_ago),
            make_job("j3", "PB-1003", "received", &old_waiting_file, two_hours_ago),
            make_job("j4", "PB-1004", "printing", &old_printing_file, two_hours_ago),
            make_job("j5", "PB-1005", "collected", &outside_file, two_hours_ago),
        ];

        let deleted = sweep_auto_delete_in_inbox(&inbox, &mut jobs, "1h", now_ms, -330);
        assert_eq!(deleted, vec!["j1".to_string()]);
        assert!(!old_completed_file.exists(), "Old completed file must be deleted");
        assert!(jobs[0].saved_path.is_none(), "Metadata stays intact while saved_path is cleared");
        assert_eq!(jobs[0].amount, 20.0, "Billing metadata must remain intact");
        assert!(recent_completed_file.exists(), "Recent completed file (<1h) must stay");
        assert!(old_waiting_file.exists(), "Waiting job file must NEVER be deleted");
        assert!(old_printing_file.exists(), "Printing job file must NEVER be deleted");
        assert!(outside_file.exists(), "File outside inbox must NEVER be deleted");

        let eod_cutoff = auto_delete_cutoff_ms("eod", now_ms, -330).unwrap();
        assert!(eod_cutoff <= now_ms && now_ms - eod_cutoff < 86_400_000);

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn queue_display_payload_respects_settings() {
        let jobs: Vec<StaffJobSnapshot> = vec![];
        let cfg = QueueDisplayConfig { enabled: false, theme: "DARK".into(), show_customer_name: false, show_waiting_list: false, footer_message: "  ".into(), app_dark: false };
        let payload = queue_display_payload("Shop", true, &jobs, &cfg);
        assert_eq!(payload["settings"]["enabled"], false);
        assert_eq!(payload["settings"]["theme"], "dark");
        assert_eq!(payload["settings"]["showCustomerName"], false);
        assert_eq!(payload["settings"]["footerMessage"], QUEUE_DEFAULT_FOOTER);
        let d = queue_display_payload("Shop", true, &jobs, &QueueDisplayConfig::default());
        assert_eq!(d["settings"]["enabled"], true);
        assert_eq!(d["settings"]["theme"], "match");
    }

    #[test]
    fn queue_display_payload_strips_filenames_and_buckets_tokens() {
        let make = |token: &str, status: &str, name: &str, ts: i64| StaffJobSnapshot {
            id: format!("id-{token}"),
            token: token.into(),
            request_no: 1,
            title: "Confidential_Bank_Statement_2026.pdf".into(),
            customer_name: name.into(),
            pages: 5,
            copies: 2,
            colour: "colour".into(),
            sides: "single".into(),
            paper: "A4".into(),
            amount: 150.0,
            status: status.into(),
            paid: false,
            payment_method: None,
            requested_services: vec![],
            saved_path: Some("/secret/path/file.pdf".into()),
            created_at: ts,
            updated_at: ts,
            acted_by_staff_id: None,
            acted_by_staff_name: None,
            station_name: None,
        };
        let jobs = vec![
            make("PB-8221", "ready", "Ananya Rao", 3000),
            make("PB-8224", "printing", "Rahul Verma", 2000),
            make("PB-8225", "received", "Priya", 1000),
            make("PB-8226", "approved", "Kiran", 1500),
            make("PB-8200", "collected", "Done User", 500),
        ];
        let payload = queue_display_payload("Campus Xerox", true, &jobs, &QueueDisplayConfig::default());
        let serialized = payload.to_string();
        assert!(!serialized.contains("Confidential_Bank_Statement"), "Filename must NEVER leak");
        assert!(!serialized.contains("/secret/path"), "File path must NEVER leak");
        assert!(!serialized.contains("\"amount\""), "Amount field must NEVER leak");
        assert!(!serialized.contains("\"title\""), "Title/filename field must NEVER leak");
        assert!(!serialized.contains("\"savedPath\""), "File path field must NEVER leak");
        assert!(!serialized.contains("PB-8200"), "Collected jobs must not show on active board");
        assert_eq!(payload["ready"].as_array().unwrap().len(), 1);
        assert_eq!(payload["ready"][0]["token"], "PB-8221");
        assert_eq!(payload["ready"][0]["customerName"], "Ananya");
        assert_eq!(payload["nowPrinting"][0]["token"], "PB-8224");
        assert_eq!(payload["waiting"].as_array().unwrap().len(), 2);
        assert_eq!(payload["waiting"][0]["token"], "PB-8225");
        assert_eq!(payload["waiting"][1]["token"], "PB-8226");
        assert!(is_allowed_local_queue_url("http://127.0.0.1:8791/queue"));
        assert!(is_allowed_local_queue_url("http://192.168.1.12:8791/queue"));
        assert!(!is_allowed_local_queue_url("https://evil.com/queue"));
        assert!(!is_allowed_local_queue_url("http://127.0.0.1:8791/staff"));
    }

    #[test]
    fn external_url_validator_allows_only_whatsapp_https() {
        assert!(validate_external_url("https://wa.me/919876543210?text=Hello%20Shop").is_ok());
        assert!(validate_external_url("https://api.whatsapp.com/send?phone=919876543210&text=Hi").is_ok());
        assert!(validate_external_url("http://wa.me/919876543210").is_err());
        assert!(validate_external_url("https://evil.example.com/wa.me/919876543210").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("https://wa.me/919876543210?text=hello world").is_err());
    }

    #[test]
    fn customer_html_includes_price_preview_breakdown_and_hides_when_pricing_off() {
        let mut on = shop_config(true);
        on.pricing_enabled = true;
        on.bw_rate = 2.0;
        let html_on = customer_html(&on);
        assert!(html_on.contains("estItems"), "line-item breakdown container present");
        assert!(html_on.contains("Final amount confirmed at counter"));
        assert!(html_on.contains("let RATES={bw:2,"));

        let mut off = shop_config(true);
        off.pricing_enabled = false;
        let html_off = customer_html(&off);
        assert!(html_off.contains("let RATES=null;"), "rates omitted when pricing is off");
    }

    #[test]
    fn customer_pages_include_language_switcher_and_shop_language() {
        assert_eq!(normalize_shop_language("hi-IN"), "hi");
        assert_eq!(normalize_shop_language("kn_IN"), "kn");
        assert_eq!(normalize_shop_language("unknown"), "en");
        for html in [
            include_str!("customer_upload.html"),
            include_str!("queue_display.html"),
            include_str!("staff_companion.html"),
        ] {
            assert!(html.contains(r#"id="langSel""#));
            for code in ["en", "hi", "te", "ta", "kn", "ml", "mr", "bn"] {
                assert!(html.contains(&format!(r#"value="{code}""#)));
            }
        }
    }

    #[test]
    fn job_status_and_reprint_respect_file_lifecycle() {
        let dir = std::env::temp_dir().join(format!("ph-reprint-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let sample_file = dir.join("orig-sample.pdf");
        std::fs::write(&sample_file, b"%PDF-1.4
%test
").unwrap();

        let job = StaffJobSnapshot {
            id: "job-1".into(),
            token: "PB-1234".into(),
            request_no: 1,
            title: "notes.pdf".into(),
            customer_name: "Asha".into(),
            pages: 3,
            copies: 2,
            colour: "bw".into(),
            sides: "single".into(),
            paper: "A4".into(),
            amount: 12.0,
            status: "ready".into(),
            paid: false,
            payment_method: None,
            requested_services: vec![],
            saved_path: Some(sample_file.to_string_lossy().to_string()),
            created_at: 1,
            updated_at: 2,
            acted_by_staff_id: None,
            acted_by_staff_name: None,
            station_name: None,
        };

        let (code, body) = job_status_lookup("shop1", "shop1", "PB-1234", std::slice::from_ref(&job));
        assert_eq!(code, 200);
        assert_eq!(body["status"], "ready");
        assert_eq!(body["tokenNumber"], "PB-1234");
        assert_eq!(body["reprintAvailable"], true);

        let shared: SharedServer = Arc::new(Mutex::new(ServerState::default()));
        {
            let mut st = shared.lock().unwrap();
            st.config = Some(Arc::new(shop_config(true)));
            st.staff.jobs = vec![job];
        }

        // File exists -> reprint succeeds and writes sidecar with reprintOf
        let new_tok = create_reprint_from_staff(
            &shared,
            &dir,
            "PB-1234",
            "",
            &serde_json::json!({"copies": 2, "colour": "bw"}),
            &serde_json::json!([]),
        )
        .expect("reprint should succeed while original file exists");
        assert!(new_tok.starts_with("PB-"));

        let sidecars: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().ends_with(".json"))
            .collect();
        assert_eq!(sidecars.len(), 1);
        let meta: InboxMeta = serde_json::from_str(&std::fs::read_to_string(sidecars[0].path()).unwrap()).unwrap();
        assert_eq!(meta.reprint_of.as_deref(), Some("PB-1234"));

        // After auto-delete removes original file -> reprint returns expired=true
        std::fs::remove_file(&sample_file).unwrap();
        let err = create_reprint_from_staff(
            &shared,
            &dir,
            "PB-1234",
            "",
            &serde_json::json!({}),
            &serde_json::json!([]),
        )
        .unwrap_err();
        assert!(err.0, "expected expired=true when original file was deleted");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
