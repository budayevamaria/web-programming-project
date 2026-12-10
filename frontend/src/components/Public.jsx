import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../lib/auth";
import { t } from "../lib/i18n";
import { LangToggle } from "./ThemeSwitch";
import "../styles/landing.css";
import "../styles/auth.css";

export function HomeIcon({ size = 23 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path d="M3 10L12 3L21 10V21H14V14H10V21H3Z" />
    </svg>
  );
}

export function Header() {
  const { user } = useAuth();
  return (
    <header className="hs-header">
      <Link to="/" className="hs-logo">
        <HomeIcon />
        HomeSync
      </Link>

      {/* <p className="hs-tagline">{t('A little less to carry. A lot more together.')}</p> */}

      <nav className="hs-nav">
        <LangToggle className="hs-button hs-button-light hs-lang-button" />
        {user ? (
          <Link to={user.family ? "/app" : "/onboarding"} className="hs-button">
            {t("Open HomeSync")}
          </Link>
        ) : (
          <>
            <Link to="/login" className="hs-button hs-button-light">
              {t("Log in")}
            </Link>
            <Link to="/register" className="hs-button">
              {t("Get started")}
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="hs-footer">
      <strong>{t("HomeSync · One home. One team.")}</strong>
      <div className="hs-footer-bottom">
        <span>{t("© 2026 HomeSync")}</span>
        <span>{t("Privacy")}</span>
        <span>{t("Terms")}</span>
      </div>
    </footer>
  );
}

export function AuthLayout({ children }) {
  return (
    <div className="hs-landing hs-auth">
      <Header />
      <main className="auth-layout auth-layout-single">
        <section className="auth-form-card">{children}</section>
      </main>
    </div>
  );
}

/** Password field with a button to show or hide what was typed. */
export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="auth-password">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        className="auth-password-toggle"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? t("Hide password") : t("Show password")}
        title={visible ? t("Hide password") : t("Show password")}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={18} strokeWidth={1.7} /> : <Eye size={18} strokeWidth={1.7} />}
      </button>
    </div>
  );
}

/** Server error under a form, in the new design. */
export function AuthError({ error }) {
  if (!error) return null;
  return (
    <p className="auth-error" role="alert">
      {error.message || String(error)}
    </p>
  );
}
