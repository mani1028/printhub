import { useState } from "react";
import { Link } from "../Link";
import { apiConfigured, login, register, type Profile } from "../lib/api";

export function Auth({ mode, onDone }: { mode: "login" | "register"; onDone: (p: Profile) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shop, setShop] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      onDone(mode === "register" ? await register(email, password, shop) : await login(email, password));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="section narrow auth-page">
      <form className="card form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <h1>{mode === "register" ? "Create free account" : "Sign in"}</h1>
        <p className="muted small">{mode === "register" ? "Create an account to link shop computers. To print at the counter, install and open the " : "Sign in here to manage devices. To print at the counter, install and open the "}<strong>desktop app</strong> with the same login.</p>
        {!apiConfigured && <p className="notice">Account server is not configured on this build. Device login will fail until the site is built with the API address.</p>}
        {mode === "register" && (
          <label>Shop name<input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="e.g. Sri Sai Xerox" /></label>
        )}
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Password<input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn big" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
        <p className="muted small">
          {mode === "register" ? "Already have an account? " : "New to PrintHub? "}
          <Link to={mode === "register" ? "/login" : "/register"} className="link">
            {mode === "register" ? "Sign in" : "Create free account"}
          </Link>
        </p>
      </form>
    </main>
  );
}
