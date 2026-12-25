import { useId, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Lock, Mail, User, AlertCircle } from "lucide-react";
import { api } from "../api/api";

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";
  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();


  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isPending, setIsPending] = useState(false);

  const isRegister = mode === "register";

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isPending) return;

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError("Please fill in your email and password.");
      return;
    }
    if (isRegister && !name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setError("");
    setIsPending(true);

    try {
      const data = isRegister
        ? await api.register(name.trim(), cleanEmail, password)
        : await api.login(cleanEmail, password);

      localStorage.setItem("auth_token", data.access_token);
      localStorage.setItem("auth_user", JSON.stringify(data.user));
      onLoginSuccess?.(data.user);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || "Could not connect to the server.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <header className="login-header">
          <span className="eyebrow">ENERGY COMMUNITY DIGITAL TWIN</span>
          <h1 id="login-title">
            {isRegister ? "Create an account" : "Log in"}
          </h1>
          <p>
            {isRegister
              ? "Save your simulations and compare scenarios anytime."
              : "Access your saved simulations and community results."}
          </p>
        </header>

        <div className="login-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={!isRegister ? "active" : ""}
            onClick={() => switchMode("login")}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={isRegister ? "active" : ""}
            onClick={() => switchMode("register")}
          >
            Create account
          </button>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <div className="login-field">
              <label htmlFor={nameId}>Name</label>
              <div className="login-input-wrap">
                <User size={16} aria-hidden="true" />
                <input
                  id={nameId}
                  type="text"
                  autoComplete="name"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isPending}
                />
              </div>
            </div>
          )}

          <div className="login-field">
            <label htmlFor={emailId}>Email</label>
            <div className="login-input-wrap">
              <Mail size={16} aria-hidden="true" />
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isPending}
              />
            </div>
          </div>

          <div className="login-field">
            <label htmlFor={passwordId}>Password</label>
            <div className="login-input-wrap">
              <Lock size={16} aria-hidden="true" />
              <input
                id={passwordId}
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isPending}
              />
            </div>
          </div>

          {error && (
            <p className="login-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </p>
          )}

          <button type="submit" className="button-primary login-submit" disabled={isPending}>
            {isPending
              ? "Please wait..."
              : isRegister
                ? "Create account"
                : "Log in"}
          </button>
        </form>
      </section>
    </main>
  );
}