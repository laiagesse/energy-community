import { useState, useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Home,
  SlidersHorizontal,
  BarChart3,
  Info,
  BookOpen,
  Mail,
  Globe,
  ChevronDown,
  Check,
  User,
  LogOut,
} from "lucide-react";
import SiteFooter from "./SiteFooter";
import { SUPPORTED_LANGUAGES, normalizeLanguage } from "../i18n";

const NAV_ITEMS = [
  { to: "/", labelKey: "nav.home", icon: Home, end: true },
  {
    to: "/configure/data",
    labelKey: "nav.simulation",
    icon: SlidersHorizontal,
    matchPrefix: "/configure",
  },
  { to: "/results", labelKey: "nav.results", icon: BarChart3 },
  { to: "/how-it-works", labelKey: "nav.howItWorks", icon: Info },
  { to: "/manual", labelKey: "nav.manual", icon: BookOpen },
  { to: "/contact", labelKey: "nav.contact", icon: Mail },
];

export default function SiteLayout({ user, onLogout }) {
  const { t, i18n } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const currentLangCode = normalizeLanguage(i18n.language);
  const currentLang =
    SUPPORTED_LANGUAGES.find((item) => item.code === currentLangCode) ||
    SUPPORTED_LANGUAGES[1];

  const langRef = useRef(null);
  const userMenuRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
    setLangOpen(false);
    setUserMenuOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 1250) {
        setMenuOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (langRef.current && !langRef.current.contains(event.target)) {
        setLangOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setLangOpen(false);
        setUserMenuOpen(false);
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSelectLanguage = (code) => {
    i18n.changeLanguage(code);
    setLangOpen(false);
  };

  const handleSignOut = () => {
    setUserMenuOpen(false);
    onLogout?.();
    navigate("/");
  };

  const getNavLinkClass = (matchPrefix) => ({ isActive }) => {
    const matchesSection =
      Boolean(matchPrefix) &&
      (location.pathname === matchPrefix ||
        location.pathname.startsWith(`${matchPrefix}/`));

    return isActive || matchesSection ? "active" : undefined;
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="topbar">
          <NavLink to="/" className="brand" end>
            <span className="brand-icon">E</span>
            <span>{t("common.brand")}</span>
          </NavLink>

          <nav className="main-nav" aria-label={t("nav.mainAria")}>
            {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end, matchPrefix }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={getNavLinkClass(matchPrefix)}
              >
                <span className="nav-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={1.9} />
                </span>
                <span>{t(labelKey)}</span>
              </NavLink>
            ))}
          </nav>

          <div className="topbar-actions">
            <div className="language-switcher" ref={langRef}>
              <button
                className={`language-button ${langOpen ? "open" : ""}`}
                type="button"
                aria-label={t("nav.selectLanguage")}
                aria-haspopup="listbox"
                aria-expanded={langOpen}
                onClick={() => {
                  setLangOpen((prev) => !prev);
                  setUserMenuOpen(false);
                  setMenuOpen(false);
                }}
              >
                <Globe size={14} strokeWidth={1.9} aria-hidden="true" />
                <span>{currentLang.short}</span>
                <ChevronDown
                  size={13}
                  strokeWidth={2}
                  className="language-chevron"
                  aria-hidden="true"
                />
              </button>

              {langOpen && (
                <ul
                  className="language-menu"
                  role="listbox"
                  aria-label={t("nav.availableLanguages")}
                >
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected = lang.code === currentLangCode;
                    return (
                      <li key={lang.code} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          className={`language-option ${isSelected ? "selected" : ""}`}
                          onClick={() => handleSelectLanguage(lang.code)}
                        >
                          <span className="language-code">{lang.short}</span>
                          <span className="language-name">{lang.label}</span>
                          {isSelected && (
                            <span className="language-check" aria-hidden="true">
                              <Check size={13} strokeWidth={2.5} />
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {user ? (
              <div className="user-menu" ref={userMenuRef}>
                <button
                  type="button"
                  className={`auth-button auth-icon-button ${userMenuOpen ? "is-open" : ""}`}
                  aria-label={user.name || user.email}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setUserMenuOpen((prev) => !prev);
                    setLangOpen(false);
                    setMenuOpen(false);
                  }}
                >
                  <User size={17} strokeWidth={1.9} aria-hidden="true" />
                </button>

                {userMenuOpen && (
                  <div className="user-dropdown" role="menu">
                    <div className="user-dropdown-header">
                      <span className="user-dropdown-name" title={user.email}>
                        {user.name || user.email}
                      </span>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      className="user-dropdown-item is-logout"
                      onClick={handleSignOut}
                    >
                      <LogOut size={15} strokeWidth={1.9} aria-hidden="true" />
                      <span>{t("nav.logout")}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <NavLink to="/login" className="auth-button auth-button-primary">
                {t("nav.login")}
              </NavLink>
            )}

            <button
              className={`menu-toggle ${menuOpen ? "open" : ""}`}
              type="button"
              aria-label={t("nav.toggleMenu")}
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setLangOpen(false);
                setUserMenuOpen(false);
              }}
            >
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>
        </div>

        <nav
          className={`mobile-nav ${menuOpen ? "visible" : ""}`}
          aria-label={t("nav.mobileAria")}
          aria-hidden={!menuOpen}
        >
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end, matchPrefix }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={getNavLinkClass(matchPrefix)}
              tabIndex={menuOpen ? 0 : -1}
              onClick={() => setMenuOpen(false)}
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon size={17} strokeWidth={1.9} />
              </span>
              <span>{t(labelKey)}</span>
            </NavLink>
          ))}
        </nav>
      </header>

      <div
        className={`mobile-nav-backdrop ${menuOpen ? "visible" : ""}`}
        aria-hidden="true"
        onClick={() => setMenuOpen(false)}
      />

      <div className="app-main">
        <Outlet />
      </div>

      <SiteFooter />
    </div>
  );
}