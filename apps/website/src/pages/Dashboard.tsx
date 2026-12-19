import { Download, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "../Link";
import { createPairingCode, listDevices, revokeDevice, type DeviceInfo, type Profile } from "../lib/api";

export function Dashboard({ profile }: { profile: Profile }) {
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
  const [error, setError] = useState("");
  const [pairing, setPairing] = useState<{ code: string; qr_payload: string; expires_in_minutes: number } | null>(null);
  useEffect(() => {
    listDevices().then(setDevices).catch((e) => setError(e instanceof Error ? e.message : "Could not load devices."));
  }, []);
  return (
    <main className="section">
      <article className="card notice-app">
        <h1 className="notice-app-title">This page is your online account</h1>
        <p>
          Printing, QR receive, queue, and customer files run in the <strong>PrintHub desktop app</strong> on your shop PC.
          Use the same email and password there to sign in.
        </p>
        <div className="row">
          <Link to="/download" className="btn ghost"><Download size={18} aria-hidden /> Get the desktop app</Link>
        </div>
      </article>
      <h2>{profile.shop_name || profile.display_name || "My account"}</h2>
      <p className="muted">Linked computers and pairing codes for the desktop app on each shop PC.</p>
      <div className="grid two">
        <article className="card">
          <h3>Linked accounts</h3>
          {profile.identities.length === 0 && <p className="muted">No linked accounts shown.</p>}
          {profile.identities.map((i) => (
            <p key={i.provider + i.email}><strong>{i.provider}</strong> · {i.email}</p>
          ))}
          <p className="muted small">Link another Google or email account from the desktop app. Any linked account signs into this same profile.</p>
        </article>
        <article className="card">
          <h3>Link a new computer</h3>
          <p className="muted">Install PrintHub on the new computer, choose “Pair with code”, and enter this code.</p>
          {pairing ? (
            <p className="code">{pairing.code}<span className="muted small"> valid {pairing.expires_in_minutes} minutes, single use</span></p>
          ) : (
            <button type="button" className="btn" onClick={() => createPairingCode().then(setPairing).catch((e) => setError(e instanceof Error ? e.message : "Could not create a pairing code."))}>
              <KeyRound size={18} aria-hidden /> Create pairing code
            </button>
          )}
        </article>
      </div>

      <h3 className="mt">My Devices</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {devices === null && !error && <p className="muted">Loading devices…</p>}
      {devices?.length === 0 && <p className="muted">No computers linked yet. Install the desktop app and sign in, or use a pairing code.</p>}
      <div className="grid">
        {devices?.map((d) => (
          <article className="card device-card" key={d.id}>
            <h4>{d.name} <span className={d.online ? "badge on" : "badge"}>{d.online ? "Online" : "Offline"}</span></h4>
            <p className="muted small">{d.platform}{d.last_seen_at ? ` · last seen ${new Date(d.last_seen_at).toLocaleString()}` : ""}</p>
            <p className="small">{d.printers.length ? d.printers.map((p) => p.name ?? "Printer").join(", ") : "No printers reported"}</p>
            {!d.revoked && (
              <button type="button" className="btn ghost" onClick={() => revokeDevice(d.id).then(() => listDevices().then(setDevices)).catch((e) => setError(e instanceof Error ? e.message : "Could not load devices."))}>
                Disconnect device
              </button>
            )}
          </article>
        ))}
      </div>
    </main>
  );
}
