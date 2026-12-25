import { useState, useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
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
} from "lucide-react";
import SiteFooter from "./SiteFooter";
import ThemeSwitcher from "./ThemeSwitcher";

const LANGUAGES = [
  { code: "EN", label: "English" },
  { code: "ES", label: "Español" },
];

const NAV_ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  {
    to: "/configure/data",
    label: "Simulation",
    icon: SlidersHorizontal,
    matchPrefix: "/configure",
  },
  { to: "/results", label: "Results", icon: BarChart3 },
  { to: "/how-it-works", label: "How It Works", icon: Info },
  { to: "/examples", label: "Manual", icon: BookOpen },
  { to: "/contact", label: "Contact", icon: Mail },
];

export default function SiteLayout({ user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem("community-twin-language");
    return LANGUAGES.some((item) => item.code === saved) ? saved : "EN";
  });

  const langRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
    setLangOpen(false);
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
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setLangOpen(false);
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
    setLanguage(code);
    localStorage.setItem("community-twin-language", code);
    document.documentElement.lang = code.toLowerCase();
    setLangOpen(false);
  };

  const handleSignOut = () => {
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
            <span>Community Twin</span>
          </NavLink>

          <nav className="main-nav" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end, matchPrefix }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={getNavLinkClass(matchPrefix)}
              >
                <span className="nav-icon" aria-hidden="true">
                  <Icon size={16} strokeWidth={1.9} />
                </span>
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="topbar-actions">
            <div className="language-switcher" ref={langRef}>
              <button
                className={`language-button ${langOpen ? "open" : ""}`}
                type="button"
                aria-label="Select language"
                aria-haspopup="listbox"
                aria-expanded={langOpen}
                onClick={() => {
                  setLangOpen((prev) => !prev);
                  setMenuOpen(false);
                }}
              >
                <Globe size={14} strokeWidth={1.9} aria-hidden="true" />
                <span>{language}</span>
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
                  aria-label="Available languages"
                >
                  {LANGUAGES.map((lang) => {
                    const isSelected = lang.code === language;
                    return (
                      <li key={lang.code} role="option" aria-selected={isSelected}>
                        <button
                          type="button"
                          className={`language-option ${isSelected ? "selected" : ""}`}
                          onClick={() => handleSelectLanguage(lang.code)}
                        >
                          <span className="language-code">{lang.code}</span>
                          <span className="language-name">{lang.label}</span>
                          {isSelected && (
                            <span className="language-check" aria-hidden="true">
                              ✓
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
              <div className="auth-actions">
                <span className="auth-user-name" title={user.email}>
                  {user.name || user.email}
                </span>
                <button
                  type="button"
                  className="auth-button"
                  onClick={handleSignOut}
                >
                  Log out
                </button>
              </div>
            ) : (
              <NavLink to="/login" className="auth-button auth-button-primary">
                Log in
              </NavLink>
            )}

            <button
              className={`menu-toggle ${menuOpen ? "open" : ""}`}
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setLangOpen(false);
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
          aria-label="Mobile navigation"
          aria-hidden={!menuOpen}
        >
          {NAV_ITEMS.map(({ to, label, icon: Icon, end, matchPrefix }) => (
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
              <span>{label}</span>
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