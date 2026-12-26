//! Shared Shop Hub state, atomic disk persistence, conflict-safe job actions,
//! per-worker revocable phone tokens, and 4-digit PIN verification.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const HUB_VERSION: &str = "1.0";
const CLIENT_TTL_MS: u64 = 18_000;

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Clone, Serialize, Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct HubStaffMember {
    pub id: String,
    pub name: String,
    pub role: String,
    #[serde(default)]
    pub pin: String,
    #[serde(default = "default_true")]
    pub active: bool,
    #[serde(default)]
    pub phone_token: String,
    #[serde(default)]
    pub created_at: i64,
}

fn default_true() -> bool {
    true
}

#[derive(Clone, Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HubStaffPublic {
    pub id: String,
    pub name: String,
    pub role: String,
    pub active: bool,
}

impl From<&HubStaffMember> for HubStaffPublic {
    fn from(m: &HubStaffMember) -> Self {
        Self {
            id: m.id.clone(),
            name: m.name.clone(),
            role: m.role.clone(),
            active: m.active,
        }
    }
}

#[derive(Clone, Serialize, Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct HubSnapshot {
    #[serde(default)]
    pub shop_name: String,
    #[serde(default)]
    pub hub_name: String,
    #[serde(default)]
    pub jobs: Vec<Value>,
    #[serde(default)]
    pub services: Vec<Value>,
    #[serde(default)]
    pub staff: Vec<HubStaffMember>,
    #[serde(default)]
    pub hub_updated_at: u64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedHubFile {
    hub_token: String,
    snapshot: HubSnapshot,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum StaffKeyIdentity {
    Master,
    Worker {
        id: String,
        name: String,
        role: String,
    },
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HubActionInput {
    pub action: String,
    #[serde(default)]
    pub staff_id: Option<String>,
    #[serde(default)]
    pub staff_name: Option<String>,
    #[serde(default)]
    pub station_name: Option<String>,
    #[serde(default)]
    pub expected_version: Option<u64>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct HubSyncInput {
    #[serde(default)]
    pub shop_name: Option<String>,
    #[serde(default)]
    pub hub_name: Option<String>,
    #[serde(default)]
    pub jobs: Option<Vec<Value>>,
    #[serde(default)]
    pub services: Option<Vec<Value>>,
    #[serde(default)]
    pub staff: Option<Vec<HubStaffMember>>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct VerifyPinInput {
    pub pin: String,
    #[serde(default)]
    pub staff_id: Option<String>,
}

#[derive(Clone, Default)]
pub struct HubState {
    pub hub_token: String,
    pub snapshot: HubSnapshot,
    pub connected_clients: HashMap<String, u64>,
    pub persist_path: Option<PathBuf>,
}

impl HubState {
    pub fn load_or_init(persist_path: PathBuf) -> Self {
        if let Ok(raw) = std::fs::read_to_string(&persist_path) {
            if let Ok(saved) = serde_json::from_str::<PersistedHubFile>(&raw) {
                let token = if saved.hub_token.trim().is_empty() {
                    generate_hub_token()
                } else {
                    saved.hub_token
                };
                return Self {
                    hub_token: token,
                    snapshot: saved.snapshot,
                    connected_clients: HashMap::new(),
                    persist_path: Some(persist_path),
                };
            }
        }
        let state = Self {
            hub_token: generate_hub_token(),
            snapshot: HubSnapshot::default(),
            connected_clients: HashMap::new(),
            persist_path: Some(persist_path),
        };
        let _ = state.persist();
        state
    }

    pub fn ensure_token(&mut self) -> String {
        if self.hub_token.trim().is_empty() {
            self.hub_token = generate_hub_token();
            let _ = self.persist();
        }
        self.hub_token.clone()
    }

    pub fn check_hub_token(&self, provided: &str) -> bool {
        let p = provided.trim();
        !self.hub_token.trim().is_empty() && !p.is_empty() && p == self.hub_token
    }

    /// Resolve a /staff?key=... token against active per-worker phone tokens first,
    /// then fall back to the shop master staff key for backwards compatibility.
    pub fn resolve_staff_key(&self, master_key: &str, provided: &str) -> Option<StaffKeyIdentity> {
        let p = provided.trim();
        if p.is_empty() {
            return None;
        }
        for m in &self.snapshot.staff {
            if m.active && !m.phone_token.trim().is_empty() && m.phone_token.trim() == p {
                return Some(StaffKeyIdentity::Worker {
                    id: m.id.clone(),
                    name: m.name.clone(),
                    role: m.role.clone(),
                });
            }
        }
        if !master_key.trim().is_empty() && master_key.trim() == p {
            return Some(StaffKeyIdentity::Master);
        }
        None
    }

    pub fn record_client(&mut self, client_id: &str) {
        let id = client_id.trim();
        if id.is_empty() {
            return;
        }
        let now = now_ms();
        self.connected_clients.insert(id.chars().take(80).collect(), now);
        self.connected_clients
            .retain(|_, seen| now.saturating_sub(*seen) <= CLIENT_TTL_MS);
    }

    pub fn active_client_count(&self) -> usize {
        let now = now_ms();
        self.connected_clients
            .values()
            .filter(|seen| now.saturating_sub(**seen) <= CLIENT_TTL_MS)
            .count()
    }

    pub fn public_staff(&self) -> Vec<HubStaffPublic> {
        self.snapshot
            .staff
            .iter()
            .filter(|m| m.active)
            .map(HubStaffPublic::from)
            .collect()
    }

    pub fn state_json(&self) -> Value {
        json!({
            "ok": true,
            "shopName": self.snapshot.shop_name,
            "hubName": self.snapshot.hub_name,
            "jobs": self.snapshot.jobs,
            "services": self.snapshot.services,
            "staff": self.public_staff(),
            "hubUpdatedAt": self.snapshot.hub_updated_at,
            "connectedCount": self.active_client_count(),
            "version": HUB_VERSION
        })
    }

    pub fn apply_sync(&mut self, input: HubSyncInput) -> u64 {
        if let Some(name) = input.shop_name {
            self.snapshot.shop_name = name;
        }
        if let Some(hub_name) = input.hub_name {
            self.snapshot.hub_name = hub_name;
        }
        if let Some(jobs) = input.jobs {
            self.snapshot.jobs = jobs;
        }
        if let Some(services) = input.services {
            self.snapshot.services = services;
        }
        if let Some(staff) = input.staff {
            self.snapshot.staff = staff;
        }
        self.snapshot.hub_updated_at = now_ms();
        let _ = self.persist();
        self.snapshot.hub_updated_at
    }

    pub fn upsert_job(&mut self, mut job: Value) -> Result<Value, String> {
        let id = job
            .get("id")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| "Job is missing id".to_string())?
            .to_string();
        let now = now_ms();
        if let Some(obj) = job.as_object_mut() {
            if !obj.contains_key("version") {
                obj.insert("version".into(), json!(1));
            }
            if !obj.contains_key("updatedAt") {
                obj.insert("updatedAt".into(), json!(now));
            }
        }
        if let Some(existing) = self
            .snapshot
            .jobs
            .iter_mut()
            .find(|j| j.get("id").and_then(|v| v.as_str()) == Some(id.as_str()))
        {
            *existing = job.clone();
        } else {
            self.snapshot.jobs.insert(0, job.clone());
            if self.snapshot.jobs.len() > 500 {
                self.snapshot.jobs.truncate(500);
            }
        }
        self.snapshot.hub_updated_at = now;
        let _ = self.persist();
        Ok(job)
    }

    /// Idempotent, conflict-checked job action handler shared by Station PCs and Mobile Counter.
    pub fn apply_job_action(&mut self, job_id_or_token: &str, input: &HubActionInput) -> (u16, Value) {
        let needle = job_id_or_token.trim();
        let Some(job) = self.snapshot.jobs.iter_mut().find(|j| {
            j.get("id").and_then(|v| v.as_str()) == Some(needle)
                || j.get("token").and_then(|v| v.as_str()) == Some(needle)
        }) else {
            return (404, json!({ "ok": false, "error": "Job not found" }));
        };

        let Some(obj) = job.as_object_mut() else {
            return (500, json!({ "ok": false, "error": "Corrupt job record" }));
        };

        let current_version = obj.get("version").and_then(|v| v.as_u64()).unwrap_or(1);
        if let Some(expected) = input.expected_version {
            if current_version > expected {
                let by = obj
                    .get("actedByStaffName")
                    .and_then(|v| v.as_str())
                    .unwrap_or("another counter");
                return (
                    409,
                    json!({
                        "ok": false,
                        "conflict": true,
                        "message": format!("Updated just now by {by}"),
                        "currentStatus": obj.get("status").cloned().unwrap_or(json!("received")),
                        "paymentMethod": obj.get("paymentMethod").cloned().unwrap_or(Value::Null),
                        "version": current_version
                    }),
                );
            }
        }

        let current_status = obj
            .get("status")
            .and_then(|v| v.as_str())
            .unwrap_or("received")
            .to_string();
        let current_paid = obj.get("paid").and_then(|v| v.as_bool()).unwrap_or(false);
        let current_method = obj
            .get("paymentMethod")
            .and_then(|v| v.as_str())
            .map(String::from);
        let current_by = obj
            .get("actedByStaffName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let current_station = obj
            .get("claimedByStation")
            .or_else(|| obj.get("stationName"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let action = input.action.trim();
        let staff_id = input
            .staff_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        let staff_name = input
            .staff_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);
        let station_name = input
            .station_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from);

        let now = now_ms();
        let mut new_history_status: Option<&str> = None;

        match action {
            "paid_cash" | "paid_upi" => {
                let want = if action == "paid_upi" { "upi" } else { "cash" };
                if current_paid {
                    if current_method.as_deref() == Some(want) {
                        return (
                            200,
                            json!({
                                "ok": true,
                                "idempotent": true,
                                "message": format!("Already Paid ({})", want.to_uppercase()),
                                "job": Value::Object(obj.clone())
                            }),
                        );
                    }
                    let existing_label = current_method
                        .as_deref()
                        .map(|m| m.to_uppercase())
                        .unwrap_or_else(|| "PAID".into());
                    let by_suffix = if current_by.is_empty() {
                        String::new()
                    } else {
                        format!(" by {current_by}")
                    };
                    return (
                        409,
                        json!({
                            "ok": false,
                            "conflict": true,
                            "message": format!("Already marked Paid ({existing_label}){by_suffix}"),
                            "currentStatus": current_status,
                            "paymentMethod": current_method,
                            "actedByStaffName": current_by
                        }),
                    );
                }
                obj.insert("paid".into(), json!(true));
                obj.insert("paymentMethod".into(), json!(want));
            }
            "undo_paid" => {
                obj.insert("paid".into(), json!(false));
                obj.remove("paymentMethod");
            }
            "claim" => {
                if current_status == "printing"
                    && !current_station.is_empty()
                    && station_name.as_deref() != Some(current_station.as_str())
                {
                    let by_suffix = if current_by.is_empty() {
                        String::new()
                    } else {
                        format!(" by {current_by}")
                    };
                    return (
                        409,
                        json!({
                            "ok": false,
                            "conflict": true,
                            "message": format!("Already printing on {current_station}{by_suffix}"),
                            "currentStatus": current_status,
                            "claimedByStation": current_station,
                            "actedByStaffName": current_by
                        }),
                    );
                }
                if let Some(ref st) = station_name {
                    obj.insert("claimedByStation".into(), json!(st));
                }
            }
            "print" | "print_pc" => {
                if current_status == "printing" {
                    let on_suffix = if current_station.is_empty() {
                        String::new()
                    } else {
                        format!(" on {current_station}")
                    };
                    let by_suffix = if current_by.is_empty() {
                        String::new()
                    } else {
                        format!(" by {current_by}")
                    };
                    return (
                        409,
                        json!({
                            "ok": false,
                            "conflict": true,
                            "message": format!("Already printing{on_suffix}{by_suffix}"),
                            "currentStatus": current_status,
                            "claimedByStation": current_station,
                            "actedByStaffName": current_by
                        }),
                    );
                }
                obj.insert("status".into(), json!("printing"));
                if let Some(ref st) = station_name {
                    obj.insert("claimedByStation".into(), json!(st));
                }
                new_history_status = Some("printing");
            }
            "mark_ready" | "ready" => {
                obj.insert("status".into(), json!("ready"));
                new_history_status = Some("ready");
            }
            "done" | "mark_done" => {
                if current_status == "collected" {
                    return (
                        200,
                        json!({
                            "ok": true,
                            "idempotent": true,
                            "message": "Already marked Done",
                            "job": Value::Object(obj.clone())
                        }),
                    );
                }
                obj.insert("status".into(), json!("collected"));
                new_history_status = Some("collected");
            }
            "cancel" => {
                if current_status == "collected" {
                    return (
                        409,
                        json!({
                            "ok": false,
                            "conflict": true,
                            "message": "Cannot cancel — already marked Done",
                            "currentStatus": current_status
                        }),
                    );
                }
                obj.insert("status".into(), json!("cancelled"));
                new_history_status = Some("cancelled");
            }
            _ => {
                return (400, json!({ "ok": false, "error": "Unsupported hub action" }));
            }
        }

        if let Some(sid) = staff_id {
            obj.insert("actedByStaffId".into(), json!(sid));
        }
        if let Some(ref sname) = staff_name {
            obj.insert("actedByStaffName".into(), json!(sname));
        }
        if let Some(ref st) = station_name {
            obj.insert("stationName".into(), json!(st));
        }
        obj.insert("updatedAt".into(), json!(now));
        obj.insert("version".into(), json!(current_version + 1));

        if let Some(hist_status) = new_history_status {
            let mut entry = json!({ "status": hist_status, "at": now });
            if let Some(ref sname) = staff_name {
                entry["staffName"] = json!(sname);
            }
            if let Some(ref st) = station_name {
                entry["stationName"] = json!(st);
            }
            let hist = obj.entry("history").or_insert_with(|| json!([]));
            if let Some(arr) = hist.as_array_mut() {
                arr.push(entry);
            }
        }

        let updated_job = Value::Object(obj.clone());
        self.snapshot.hub_updated_at = now;
        let _ = self.persist();

        let msg = match action {
            "paid_cash" => "Marked Paid (Cash)",
            "paid_upi" => "Marked Paid (UPI)",
            "undo_paid" => "Payment undone",
            "print" | "print_pc" => "Sent to printer",
            "claim" => "Claimed job",
            "mark_ready" | "ready" => "Marked Ready",
            "done" | "mark_done" => "Marked Done",
            "cancel" => "Request cancelled",
            _ => "Updated",
        };
        (
            200,
            json!({
                "ok": true,
                "message": msg,
                "job": updated_job,
                "hubUpdatedAt": now
            }),
        )
    }

    pub fn verify_pin(&self, input: &VerifyPinInput) -> Option<HubStaffPublic> {
        let pin = input.pin.trim();
        if pin.is_empty() {
            return None;
        }
        let target_id = input
            .staff_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());
        self.snapshot
            .staff
            .iter()
            .find(|m| {
                m.active
                    && !m.pin.trim().is_empty()
                    && m.pin.trim() == pin
                    && (target_id.is_none() || target_id == Some(m.id.as_str()))
            })
            .map(HubStaffPublic::from)
    }

    pub fn persist(&self) -> Result<(), String> {
        let Some(ref path) = self.persist_path else {
            return Ok(());
        };
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Could not create hub dir: {e}"))?;
        }
        let payload = PersistedHubFile {
            hub_token: self.hub_token.clone(),
            snapshot: self.snapshot.clone(),
        };
        let text = serde_json::to_string(&payload)
            .map_err(|e| format!("Could not serialize hub state: {e}"))?;
        let tmp = path.with_extension("json.tmp");
        std::fs::write(&tmp, text.as_bytes())
            .map_err(|e| format!("Could not write hub temp file: {e}"))?;
        std::fs::rename(&tmp, path)
            .map_err(|e| format!("Could not commit hub state: {e}"))?;
        Ok(())
    }
}

pub fn generate_hub_token() -> String {
    let raw = uuid::Uuid::new_v4().simple().to_string();
    format!("HUB-{}", raw[..16].to_uppercase())
}

pub fn safe_doc_id(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .take(96)
        .collect();
    if cleaned.is_empty() || cleaned.contains("..") {
        None
    } else {
        Some(cleaned)
    }
}

pub fn store_hub_file_bytes(hub_files_dir: &Path, doc_id: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    let safe = safe_doc_id(doc_id).ok_or_else(|| "Invalid docId".to_string())?;
    std::fs::create_dir_all(hub_files_dir)
        .map_err(|e| format!("Could not create hub_files dir: {e}"))?;
    let target = hub_files_dir.join(safe);
    let tmp = target.with_extension("part");
    std::fs::write(&tmp, bytes).map_err(|e| format!("Could not write hub file: {e}"))?;
    std::fs::rename(&tmp, &target).map_err(|e| format!("Could not save hub file: {e}"))?;
    Ok(target)
}

pub fn read_hub_file_bytes(
    hub_files_dir: &Path,
    inbox: &Path,
    snapshot: &HubSnapshot,
    doc_id: &str,
) -> Option<(Vec<u8>, &'static str)> {
    let safe = safe_doc_id(doc_id)?;
    let direct = hub_files_dir.join(&safe);
    if direct.is_file() {
        if let Ok(bytes) = std::fs::read(&direct) {
            let mime = sniff_mime(&bytes, &safe);
            return Some((bytes, mime));
        }
    }
    // Fallback: locate matching job's originalPath inside inbox
    for job in &snapshot.jobs {
        let j_doc = job.get("docId").and_then(|v| v.as_str()).unwrap_or("");
        let j_id = job.get("id").and_then(|v| v.as_str()).unwrap_or("");
        if j_doc != doc_id && j_id != doc_id {
            continue;
        }
        if let Some(saved) = job.get("originalPath").and_then(|v| v.as_str()) {
            let target = PathBuf::from(saved);
            if let (Ok(canon_inbox), Ok(canon_target)) =
                (std::fs::canonicalize(inbox), std::fs::canonicalize(&target))
            {
                if canon_target.starts_with(&canon_inbox) {
                    if let Ok(bytes) = std::fs::read(&canon_target) {
                        let name = canon_target.to_string_lossy().to_string();
                        let mime = sniff_mime(&bytes, &name);
                        return Some((bytes, mime));
                    }
                }
            }
        }
    }
    None
}

fn sniff_mime(bytes: &[u8], name: &str) -> &'static str {
    if bytes.starts_with(b"%PDF") {
        return "application/pdf";
    }
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return "image/png";
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return "image/jpeg";
    }
    let lower = name.to_lowercase();
    if lower.ends_with(".pdf") {
        "application/pdf"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else {
        "application/octet-stream"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_hub() -> HubState {
        let mut hub = HubState {
            hub_token: "HUB-TEST1234".into(),
            snapshot: HubSnapshot {
                shop_name: "Sri Sai Xerox".into(),
                hub_name: "Reception PC".into(),
                jobs: vec![json!({
                    "id": "job-1",
                    "token": "PB-1001",
                    "title": "Notes.pdf",
                    "status": "received",
                    "paid": false,
                    "amount": 40,
                    "version": 1
                })],
                services: vec![],
                staff: vec![
                    HubStaffMember {
                        id: "w-1".into(),
                        name: "Ravi".into(),
                        role: "cashier".into(),
                        pin: "1234".into(),
                        active: true,
                        phone_token: "tok-ravi".into(),
                        created_at: 1,
                    },
                    HubStaffMember {
                        id: "w-2".into(),
                        name: "Kiran".into(),
                        role: "operator".into(),
                        pin: "5678".into(),
                        active: false,
                        phone_token: "tok-kiran".into(),
                        created_at: 2,
                    },
                ],
                hub_updated_at: 100,
            },
            connected_clients: HashMap::new(),
            persist_path: None,
        };
        hub.record_client("Counter 2");
        hub
    }

    #[test]
    fn duplicate_payment_method_conflict_is_blocked() {
        let mut hub = sample_hub();
        let (s1, _) = hub.apply_job_action(
            "job-1",
            &HubActionInput {
                action: "paid_cash".into(),
                staff_id: Some("w-1".into()),
                staff_name: Some("Ravi".into()),
                station_name: Some("Mobile".into()),
                expected_version: None,
            },
        );
        assert_eq!(s1, 200);

        // Concurrent UPI tap must return 409 conflict instead of overwriting Cash
        let (s2, body2) = hub.apply_job_action(
            "job-1",
            &HubActionInput {
                action: "paid_upi".into(),
                staff_id: Some("w-2".into()),
                staff_name: Some("Kiran".into()),
                station_name: Some("Counter 2".into()),
                expected_version: None,
            },
        );
        assert_eq!(s2, 409);
        assert_eq!(body2["conflict"], json!(true));
        assert!(body2["message"].as_str().unwrap().contains("Ravi"));
        assert_eq!(hub.snapshot.jobs[0]["paymentMethod"], json!("cash"));
    }

    #[test]
    fn double_print_is_blocked_with_conflict() {
        let mut hub = sample_hub();
        let (s1, _) = hub.apply_job_action(
            "job-1",
            &HubActionInput {
                action: "print".into(),
                staff_id: Some("w-1".into()),
                staff_name: Some("Ravi".into()),
                station_name: Some("Counter 1".into()),
                expected_version: None,
            },
        );
        assert_eq!(s1, 200);

        let (s2, body2) = hub.apply_job_action(
            "job-1",
            &HubActionInput {
                action: "print".into(),
                staff_id: Some("w-2".into()),
                staff_name: Some("Kiran".into()),
                station_name: Some("Counter 2".into()),
                expected_version: None,
            },
        );
        assert_eq!(s2, 409);
        assert_eq!(body2["conflict"], json!(true));
        assert!(body2["message"].as_str().unwrap().contains("Counter 1"));
    }

    #[test]
    fn per_worker_phone_token_and_pin_respect_active_flag() {
        let hub = sample_hub();
        assert_eq!(
            hub.resolve_staff_key("master-key", "tok-ravi"),
            Some(StaffKeyIdentity::Worker {
                id: "w-1".into(),
                name: "Ravi".into(),
                role: "cashier".into(),
            })
        );
        // Inactive worker token is rejected
        assert_eq!(hub.resolve_staff_key("master-key", "tok-kiran"), None);
        // Master key still works
        assert_eq!(
            hub.resolve_staff_key("master-key", "master-key"),
            Some(StaffKeyIdentity::Master)
        );
        // PIN verification ignores inactive workers
        assert!(hub
            .verify_pin(&VerifyPinInput {
                pin: "1234".into(),
                staff_id: None
            })
            .is_some());
        assert!(hub
            .verify_pin(&VerifyPinInput {
                pin: "5678".into(),
                staff_id: None
            })
            .is_none());
    }
}
