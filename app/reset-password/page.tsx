"use client";
import { useEffect, useMemo, useState } from "react";
import { getSupabase } from "../../lib/supabase";

export default function ResetPassword() {
  const client = useMemo(() => { try { return getSupabase(); } catch { return null; } }, []);
  const [valid, setValid] = useState(false);
  const [message, setMessage] = useState("Checking recovery link…");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!client) { setMessage("Service unavailable."); return; }
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session) { setValid(true); setMessage(""); }
    });
    const timeout = window.setTimeout(() => setMessage(prev => prev === "Checking recovery link…" ? "This recovery link is invalid or expired. Request a new link from the login page." : prev), 5000);
    return () => { data.subscription.unsubscribe(); window.clearTimeout(timeout); };
  }, [client]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!client || !valid || busy) return;
    if (password.length < 8 || password !== confirm) { setMessage("Use at least 8 characters and make sure both passwords match."); return; }
    setBusy(true);
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) { setMessage(error.message); return; }
      setValid(false); setPassword(""); setConfirm("");
      await client.auth.signOut();
      setMessage("Password updated. Return to sign in with your new password.");
    } catch { setMessage("Unable to update password. Please try again."); }
    finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-card">
    <div className="brand-lockup"><div className="brand-mark" style={{background:"#142b46",color:"#fff"}}>RK</div><div><strong>RK Workspace</strong><span>RK ASSOCIATES</span></div></div>
    <div className="login-copy"><h1>Reset password</h1><p>Choose a new password for your work account.</p></div>
    {valid && <form className="login-form" onSubmit={submit}>
      <label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)}/>
      <label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirm} onChange={e=>setConfirm(e.target.value)}/>
      <button className="primary-button" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
    </form>}
    {message && <div className="notice" role="status">{message}</div>}
    <a href="/">Return to sign in</a>
  </section></main>;
}
