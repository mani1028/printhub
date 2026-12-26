import { useEffect, useState } from "react";
import { Link } from "../Link";
import {
  apiConfigured,
  forgotPassword,
  login,
  register,
  resetPassword,
  type Profile,
} from "../lib/api";

export function Auth({ mode, onDone }: { mode: "login" | "register"; onDone: (p: Profile) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shop, setShop] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [resetMode, setResetMode] = useState<"none" | "request" | "confirm">("none");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("reset_token");
    if (mode === "login" && token) {
      setResetToken(token);
      setResetMode("confirm");
    }
  }, [mode]);

  const submit = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      onDone(mode === "register" ? await register(email, password, shop) : await login(email, password));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const requestReset = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await forgotPassword(email);
      setNotice(res.message || "If an account exists for that email, a reset code has been sent.");
      if (res.dev_reset_token) setResetToken(res.dev_reset_token);
      setResetMode("confirm");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not request password reset.");
    } finally {
      setBusy(false);
    }
  };

  const confirmReset = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await resetPassword(resetToken, newPassword);
      setNotice(res.message || "Password updated. Sign in with your new password.");
      setResetToken("");
      setNewPassword("");
      setPassword("");
      setResetMode("none");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  };

  if (mode === "login" && resetMode !== "none") {
    return (
      <main className="section narrow auth-page">
        <form
          className="card form"
          onSubmit={(e) => {
            e.preventDefault();
            void (resetMode === "request" ? requestReset() : confirmReset());
          }}
        >
          <h1>{resetMode === "request" ? "Reset password" : "Enter reset code"}</h1>
          <p className="muted small">
            {resetMode === "request"
              ? "Enter your account email to receive a single-use password reset code."
              : "Paste the reset code from your email and choose a new password (8+ characters with a letter and a number or symbol)."}
          </p>
          {!apiConfigured && <p className="notice">Account server is not configured on this build.</p>}
          {resetMode === "request" ? (
            <label>
              Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
          ) : (
            <>
              <label>
                Reset code
                <input required value={resetToken} onChange={(e) => setResetToken(e.target.value)} autoComplete="one-time-code" />
              </label>
              <label>
                New password
                <input type="password" required minLength={8} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
              </label>
            </>
          )}
          {notice && <p className="notice" role="status">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className="btn big" disabled={busy}>
            {busy ? "Please wait…" : resetMode === "request" ? "Send reset code" : "Update password"}
          </button>
          <p className="muted small">
            {resetMode === "request" ? (
              <>
                Already have a code?{" "}
                <button type="button" className="link" onClick={() => { setError(""); setResetMode("confirm"); }}>
                  Enter reset code
                </button>
                {" · "}
              </>
            ) : null}
            <button type="button" className="link" onClick={() => { setError(""); setNotice(""); setResetMode("none"); }}>
              Back to sign in
            </button>
          </p>
        </form>
      </main>
    );
  }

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
        <label>Password<input type="password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} /></label>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn big" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}</button>
        {mode === "login" && (
          <p className="muted small">
            <button type="button" className="link" onClick={() => { setError(""); setNotice(""); setResetMode("request"); }}>
              Forgot password?
            </button>
          </p>
        )}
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
