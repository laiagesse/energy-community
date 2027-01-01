import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "lucide-react";

const P2P_RULE_KEYS = {
  market: "rules.market.label",
  p2p_market: "rules.market.label",
  "one-price": "rules.one-price.label",
  one_price: "rules.one-price.label",
  "one price": "rules.one-price.label",
  p2p_one_price: "rules.one-price.label",
  social: "rules.social.label",
  p2p_social: "rules.social.label",
  environmental: "rules.environmental.label",
  enviromental: "rules.environmental.label",
  p2p_environmental: "rules.environmental.label",
  p2p_enviromental: "rules.environmental.label",
};

const PERIOD_KEYS = {
  annual: "common.annual",
  jan: "months.january",
  january: "months.january",
  feb: "months.february",
  february: "months.february",
  mar: "months.march",
  march: "months.march",
  apr: "months.april",
  april: "months.april",
  may: "months.may",
  jun: "months.june",
  june: "months.june",
  jul: "months.july",
  july: "months.july",
  aug: "months.august",
  august: "months.august",
  sep: "months.september",
  sept: "months.september",
  september: "months.september",
  oct: "months.october",
  october: "months.october",
  nov: "months.november",
  november: "months.november",
  dec: "months.december",
  december: "months.december",
  winter: "months.seasons.winter",
  spring: "months.seasons.spring",
  summer: "months.seasons.summer",
  autumn: "months.seasons.autumn",
  fall: "months.seasons.fall",
};

export const P2P_LABELS = {
  market: "Market price",
  p2p_market: "Market price",
  "one-price": "Single price",
  one_price: "Single price",
  p2p_one_price: "Single price",
  social: "Social priority",
  p2p_social: "Social priority",
  environmental: "Environmental priority",
  enviromental: "Environmental priority",
  p2p_environmental: "Environmental priority",
  p2p_enviromental: "Environmental priority",
};

export function formatRuleLabel(item, t) {
  if (!item) return "";

  const translateRule = (raw) => {
    const key = P2P_RULE_KEYS[String(raw || "").trim().toLowerCase()];
    if (key && typeof t === "function") return t(key);
    return P2P_LABELS[String(raw || "").trim().toLowerCase()] || raw;
  };

  const factorRule = String(item.factors?.["P2P Method"] ?? "").trim();
  if (factorRule) return translateRule(factorRule);

  const rawName = String(item.name ?? "")
    .replace(/^(Experiment|Scenario)\s+\d+\s*[—–-]\s*/i, "")
    .trim();

  if (rawName) return translateRule(rawName);

  const rawId = String(item.id ?? "").trim();
  return translateRule(rawId) || item.id || "";
}

export function formatPeriodLabel(item, t, short = false) {
  const raw = String(item?.label ?? item?.id ?? "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const key = PERIOD_KEYS[lower];
  if (key && typeof t === "function") {
    if (short && key.startsWith("months.") && !key.startsWith("months.seasons.")) {
      return t(`months.short.${key.slice("months.".length)}`);
    }
    return t(key);
  }
  const idKey = PERIOD_KEYS[String(item?.id ?? "").trim().toLowerCase()];
  if (idKey && typeof t === "function") {
    if (short && idKey.startsWith("months.") && !idKey.startsWith("months.seasons.")) {
      return t(`months.short.${idKey.slice("months.".length)}`);
    }
    return t(idKey);
  }
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function CustomDropdown({
  id,
  label,
  options = [],
  value,
  onChange,
  disabled = false,
  placeholder,
  fullWidth = false,
  labelPosition = "inside",
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const selectedOption = options.find((opt) => opt.id === value);
  const displayValue = selectedOption?.label || placeholder || t("common.select");
  const isOutsideLabel = labelPosition === "outside";

  const dropdownElement = (
    <div
      className={`results-dropdown${fullWidth ? " is-full-width" : ""}`}
      ref={containerRef}
    >
      <button
        id={id}
        type="button"
        className={`results-dropdown-button${isOutsideLabel ? " is-compact" : ""}${open ? " open" : ""}`}
        aria-label={`${label}: ${displayValue}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled || options.length === 0}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="results-dropdown-text">
          {!isOutsideLabel && (
            <span className="results-dropdown-label">{label}</span>
          )}
          <span className="results-dropdown-value">
            {selectedOption?.isCommunity && (
              <span
                className="results-dropdown-community-dot"
                title={t("results.communityDefaultRule")}
                aria-hidden="true"
              />
            )}
            <span>{displayValue}</span>
          </span>
        </span>

        <ChevronDown
          size={14}
          strokeWidth={2}
          className="results-dropdown-chevron"
          aria-hidden="true"
        />
      </button>

      {open && options.length > 0 && (
        <ul
          className="results-dropdown-menu"
          role="listbox"
          aria-label={label}
        >
          {options.map((option) => {
            const isSelected = option.id === value;
            const isOptionDisabled = Boolean(option.disabled && !isSelected);

            return (
              <li key={option.id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  disabled={isOptionDisabled}
                  className={`results-dropdown-option ${isSelected ? "selected" : ""}`}
                  onClick={() => {
                    if (isOptionDisabled) return;
                    onChange?.(option.id);
                    setOpen(false);
                  }}
                >
                  <span className="results-dropdown-option-main">
                    <span className="results-dropdown-option-label">
                      {option.label}
                    </span>
                    {option.isCommunity && (
                      <span className="results-dropdown-badge">{t("common.community")}</span>
                    )}
                    {isOptionDisabled && (
                      <span className="results-dropdown-hint">{t("common.inUse")}</span>
                    )}
                  </span>

                  {isSelected && (
                    <Check
                      size={14}
                      strokeWidth={2.5}
                      className="results-dropdown-check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  if (isOutsideLabel) {
    return (
      <div className="results-dropdown-field">
        {label && (
          <label className="results-dropdown-outside-label" htmlFor={id}>
            {label}
          </label>
        )}
        {dropdownElement}
      </div>
    );
  }

  return dropdownElement;
}
