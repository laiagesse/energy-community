import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function KpiTooltip({ content, children }) {
  const tooltipId = useId();
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const closeTimeoutRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  const keepOpen = () => {
    window.clearTimeout(closeTimeoutRef.current);
    setIsOpen(true);
  };

  const scheduleClose = () => {
    window.clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = window.setTimeout(() => setIsOpen(false), 180);
  };

  useEffect(() => () => window.clearTimeout(closeTimeoutRef.current), []);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popupRef.current) return undefined;

    const updatePosition = () => {
      const trigger = triggerRef.current.getBoundingClientRect();
      const popup = popupRef.current.getBoundingClientRect();
      const margin = 8;
      const left = Math.max(
        margin,
        Math.min(trigger.left, window.innerWidth - popup.width - margin)
      );
      const above = trigger.top - popup.height - margin;
      const top =
        above >= margin
          ? above
          : Math.max(
              margin,
              Math.min(trigger.bottom + margin, window.innerHeight - popup.height - margin)
            );

      setPosition({ left, top });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, content]);

  return (
    <span
      ref={triggerRef}
      className="kpi-tooltip-label"
      tabIndex={0}
      aria-describedby={tooltipId}
      onMouseEnter={keepOpen}
      onMouseLeave={scheduleClose}
      onFocus={keepOpen}
      onBlur={scheduleClose}
    >
      {children}
      {isOpen &&
        createPortal(
          <span
            ref={popupRef}
            id={tooltipId}
            className="kpi-tooltip-popup"
            role="tooltip"
            style={{ left: position.left, top: position.top }}
            onMouseEnter={keepOpen}
            onMouseLeave={scheduleClose}
          >
            {content}
          </span>,
          document.body
        )}
    </span>
  );
}
