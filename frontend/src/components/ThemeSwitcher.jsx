import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const THEMES = [
  { id: 'default', label: 'Warm Forest (Original)', swatch: '#356a45' },
  { id: 'nordic', label: 'Nordic Blue', swatch: '#1d5fa7' },
  { id: 'solar', label: 'Solar Terracotta', swatch: '#b8561e' },
  { id: 'dark', label: 'Dark Mode', swatch: '#1c2228' },
];

const STORAGE_KEY = 'app-theme';

export default function ThemeSwitcher() {
  const [theme, setTheme] = useState(() => localStorage.getItem(STORAGE_KEY) || 'default');
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'default') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const currentTheme = THEMES.find((t) => t.id === theme) || THEMES[0];

  return (
    <div className="language-switcher" ref={containerRef}>
      <button
        type="button"
        className={`language-button${open ? ' open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Select theme"
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Change visual theme"
      >
        <span
          className="theme-swatch"
          style={{ backgroundColor: currentTheme.swatch }}
          aria-hidden="true"
        />
        <span>Theme</span>
        <ChevronDown
          size={13}
          strokeWidth={2}
          className="language-chevron"
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className="language-menu" role="listbox" aria-label="Available themes">
          {THEMES.map((item) => {
            const isSelected = item.id === theme;
            return (
              <li key={item.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`language-option${isSelected ? ' selected' : ''}`}
                  onClick={() => {
                    setTheme(item.id);
                    setOpen(false);
                  }}
                >
                  <span
                    className="theme-swatch"
                    style={{ backgroundColor: item.swatch }}
                    aria-hidden="true"
                  />
                  <span className="language-name">{item.label}</span>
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
  );
}