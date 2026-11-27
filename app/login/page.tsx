"use client";

import { useMemo, useState } from "react";
import { AlertCircle, ArrowRight, GraduationCap, LayoutDashboard, Lock, Mail, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const supabase = useMemo(() => createClient(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }
      window.location.assign("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach Supabase authentication.");
      setLoading(false);
    }
  }

  async function handleMicrosoft() {
    setError("");
    setLoading(true);
    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "azure",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (oauthError) {
        setError(oauthError.message);
        setLoading(false);
        return;
      }
      if (data?.url && data.url !== "/") {
        window.location.assign(data.url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "OAuth sign-in failed.");
      setLoading(false);
    }
  }

  return (
    <main className="login-shell">
      <div className="login-glow" />
      <section className="login-card">
        <div className="login-brand">
          <span><ShieldCheck size={22} /></span>
          <div>
            <strong>PROCA<span>.</span></strong>
            <small>CONTROL CENTER · SUPABASE LIVE</small>
          </div>
        </div>

        <div style={{ display: "grid", gap: "8px", marginBottom: "18px" }}>
          <a
            href="/school-dashboard.html"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(57, 214, 161, 0.45)",
              background: "linear-gradient(120deg, rgba(16, 78, 66, 0.55), rgba(14, 44, 62, 0.72))",
              color: "#d1fae5",
              textDecoration: "none",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <GraduationCap size={16} />
              Open ACCESS UG School Dashboard
            </span>
            <ArrowRight size={15} />
          </a>

          <a
            href="/admin-login.html?portal=school"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              padding: "10px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(148, 163, 184, 0.25)",
              background: "rgba(15, 23, 42, 0.55)",
              color: "#e2e8f0",
              textDecoration: "none",
              fontSize: "11px",
              fontWeight: 600,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Lock size={14} />
              School &amp; Admin Login Portal (ACCESS UG)
            </span>
            <ArrowRight size={14} />
          </a>

          <a
            href="/accessug-admin.html"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              padding: "10px 14px",
              borderRadius: "10px",
              border: "1px solid rgba(37, 201, 232, 0.35)",
              background: "linear-gradient(120deg, rgba(18, 72, 108, 0.45), rgba(14, 34, 62, 0.65))",
              color: "#c8f4ff",
              textDecoration: "none",
              fontSize: "11px",
              fontWeight: 700,
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <LayoutDashboard size={15} />
              Open ACCESS UG Unified Admin + PROCA
            </span>
            <ArrowRight size={14} />
          </a>
        </div>

        <div className="login-eyebrow">SCHOOL ADMINISTRATOR ACCESS</div>
        <h1>Sign in</h1>
        <p className="login-subtitle">Access your school device policies, fleet status, and kiosk controls.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Email address</label>
          <div className="login-input">
            <Mail size={16} />
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@school.edu"
              required
            />
          </div>

          <label htmlFor="password">Password</label>
          <div className="login-input">
            <Lock size={16} />
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
            />
          </div>

          {error && <div className="login-error"><AlertCircle size={15} /><span>{error}</span></div>}

          <button className="login-submit" type="submit" disabled={loading}>
            <span>{loading ? "Signing in..." : "Sign in to Control Center"}</span>
            <ArrowRight size={15} />
          </button>
        </form>

        <div className="login-divider"><span />OR<span /></div>

        <button className="microsoft-button" type="button" onClick={handleMicrosoft} disabled={loading}>
          <span className="ms-mark"><i /><i /><i /><i /></span>
          <span>Continue with Microsoft</span>
        </button>

        <div className="login-footer">
          <ShieldCheck size={14} />
          <span>Connected to Supabase · School-scoped access controls</span>
        </div>
      </section>
      <div className="login-bottom">PROCA CONTROL PLANE <span>·</span> SECURE ACCESS</div>
    </main>
  );
}
