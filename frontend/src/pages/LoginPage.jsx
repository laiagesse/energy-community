import { useId, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock, Mail, User, AlertCircle } from "lucide-react";
import { api } from "../api/api";

export default function LoginPage({ onLoginSuccess }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";
  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();

  const [mode, setMode] = useState("login");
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
      setError(t("login.errorRequired"));
      return;
    }
    if (isRegister && !name.trim()) {
      setError(t("login.errorName"));
      return;
    }
    if (password.length < 6) {
      setError(t("login.errorPassword"));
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
      setError(err.message || t("login.errorConnect"));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <header className="login-header">
          <span className="eyebrow">{t("common.eyebrowPlatform")}</span>
          <h1 id="login-title">
            {isRegister ? t("login.registerTitle") : t("login.loginTitle")}
          </h1>
          <p>
            {isRegister ? t("login.registerSubtitle") : t("login.loginSubtitle")}
          </p>
        </header>

        <div className="login-tabs" role="tablist" aria-label={t("login.modeAria")}>
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={!isRegister ? "active" : ""}
            onClick={() => switchMode("login")}
          >
            {t("login.tabLogin")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={isRegister ? "active" : ""}
            onClick={() => switchMode("register")}
          >
            {t("login.tabRegister")}
          </button>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <div className="login-field">
              <label htmlFor={nameId}>{t("login.name")}</label>
              <div className="login-input-wrap">
                <User size={16} aria-hidden="true" />
                <input
                  id={nameId}
                  type="text"
                  autoComplete="name"
                  placeholder={t("login.namePlaceholder")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isPending}
                />
              </div>
            </div>
          )}

          <div className="login-field">
            <label htmlFor={emailId}>{t("login.email")}</label>
            <div className="login-input-wrap">
              <Mail size={16} aria-hidden="true" />
              <input
                id={emailId}
                type="email"
                autoComplete="email"
                placeholder={t("login.emailPlaceholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isPending}
              />
            </div>
          </div>

          <div className="login-field">
            <label htmlFor={passwordId}>{t("login.password")}</label>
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
              ? t("login.submitting")
              : isRegister
                ? t("login.tabRegister")
                : t("login.tabLogin")}
          </button>
        </form>
      </section>
    </main>
  );
}
