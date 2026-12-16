import { useEffect, useId, useRef, useState } from "react";

export default function IndicatorCard({
  section,
  title,
  description,
  value,
  icon,
  info,
  className = "",
  children
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRef = useRef(null);
  const popupId = useId();

  useEffect(() => {
    if (!infoOpen) return;

    function handleClickOutside(event) {
      if (infoRef.current && !infoRef.current.contains(event.target)) {
        setInfoOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setInfoOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [infoOpen]);

  const cardClasses = [
    "result-card",
    "indicator-card",
    section ? `indicator-card-section-${section}` : "",
    className
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article className={cardClasses}>
      <div className="indicator-card-header">
        <div className="indicator-card-heading">
          <div className="indicator-card-title-row">
            {icon && (
              <span className="indicator-card-icon" aria-hidden="true">
                {icon}
              </span>
            )}
            <h3>{title}</h3>
          </div>
        </div>

        {info && (
          <div className="info-button-wrapper" ref={infoRef}>
            <button
              type="button"
              className="info-button"
              aria-label={`More information about ${title}`}
              aria-expanded={infoOpen}
              aria-controls={popupId}
              onClick={() => setInfoOpen(prev => !prev)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </button>

            {infoOpen && (
              <div id={popupId} className="info-button-popup" role="tooltip">
                {typeof info === "string" ? <p>{info}</p> : info}
              </div>
            )}
          </div>
        )}
      </div>

      {description && (
        <p className="indicator-card-description">{description}</p>
      )}

      {(value != null || children) && (
        <div className="indicator-card-content">
          {value != null && (
            <strong className="large-number indicator-card-value">{value}</strong>
          )}
          {children}
        </div>
      )}
    </article>
  );
}