import { Fragment, useState } from "react";
import { Check, ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react";
import {
  formatComparisonValue,
  getBestColumnIndex,
  getComparisonIndicatorValue,
} from "../utils/comparisonHelpers";

export function IndicatorCatalogPicker({
  sections,
  selectedIds,
  onChangeSelected,
  onApply,
}) {
  const [open, setOpen] = useState(false);
  const allIds = sections.flatMap((section) =>
    section.indicators.map((indicator) => indicator.id)
  );

  const toggleSection = (section) => {
    const ids = section.indicators.map((indicator) => indicator.id);
    const allSelected = ids.every((id) => selectedIds.includes(id));
    onChangeSelected(
      allSelected
        ? selectedIds.filter((id) => !ids.includes(id))
        : [...new Set([...selectedIds, ...ids])]
    );
  };

  const toggleIndicator = (id) => {
    onChangeSelected(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    );
  };

  return (
    <div className={`indicator-catalog${open ? " is-open" : " is-collapsed"}`}>
      <button
        type="button"
        className="catalog-heading"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="catalog-heading-title">
          <SlidersHorizontal size={15} />
          <strong>Full indicator catalogue</strong>
          <span className="catalog-count">
            {selectedIds.length} / {allIds.length} selected
          </span>
        </span>
        <span className="catalog-chevron" aria-hidden="true">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {open && (
        <>
          <div className="catalog-actions">
            <button type="button" onClick={() => onChangeSelected(allIds)}>
              Select all
            </button>
            <button type="button" onClick={() => onChangeSelected([])}>
              Deselect all
            </button>
          </div>

          <div className="indicator-groups">
            {sections.map((section) => {
              const selectedCount = section.indicators.filter((indicator) =>
                selectedIds.includes(indicator.id)
              ).length;
              const allSelected = selectedCount === section.indicators.length;
              const someSelected = selectedCount > 0 && !allSelected;

              return (
                <section className="indicator-group" key={section.id}>
                  <button
                    type="button"
                    className="indicator-group-title"
                    onClick={() => toggleSection(section)}
                    style={{
                      "--section-color": section.color,
                      color: section.color,
                    }}
                    aria-pressed={allSelected}
                  >
                    <span
                      className={`section-check${
                        allSelected
                          ? " is-checked"
                          : someSelected
                            ? " is-partial"
                            : ""
                      }`}
                      aria-hidden="true"
                    >
                      {allSelected ? "✓" : someSelected ? "−" : ""}
                    </span>
                    <span>{section.title}</span>
                    <span className="section-count">
                      {selectedCount}/{section.indicators.length}
                    </span>
                  </button>

                  {section.indicators.map((indicator) => (
                    <label className="indicator-option" key={indicator.id}>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(indicator.id)}
                        onChange={() => toggleIndicator(indicator.id)}
                      />
                      <span>{indicator.label}</span>
                    </label>
                  ))}
                </section>
              );
            })}
          </div>

          <div className="catalog-footer">
            <button
              type="button"
              className="apply-button"
              onClick={() => {
                onApply(selectedIds);
                setOpen(false);
              }}
            >
              <Check size={15} />
              <span>Apply filters</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function ComparisonMatrixTable({
  sections,
  appliedIds,
  columns,
  getColumnKpiData,
  period,
}) {
  const groupedSections = sections
    .map((section) => ({
      ...section,
      rows: section.indicators.filter((indicator) =>
        appliedIds.includes(indicator.id)
      ),
    }))
    .filter((section) => section.rows.length > 0);

  const totalRows = groupedSections.reduce(
    (sum, section) => sum + section.rows.length,
    0
  );

  return (
    <div className="comparison-table-scroll">
      <table className="comparison-table">
        <thead>
          <tr>
            <th className="indicator-column">Indicator</th>
            {columns.map((col) => (
              <th key={col.id}>
                <span className="scenario-table-name">
                  <i style={{ color: col.color }}>{col.marker}</i>
                  <span>{col.label}</span>
                </span>
                {col.sublabel && <small>{col.sublabel}</small>}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {groupedSections.map((section) => (
            <Fragment key={section.id}>
              <tr
                className="comparison-section-row"
                style={{ "--section-color": section.color }}
              >
                <td colSpan={columns.length + 1}>
                  <span className="comparison-section-badge">
                    <i style={{ background: section.color }} />
                    {section.title}
                  </span>
                </td>
              </tr>

              {section.rows.map((indicator) => {
                const rawValues = columns.map((col) =>
                  getComparisonIndicatorValue(
                    indicator,
                    getColumnKpiData(col),
                    period
                  )
                );
                const bestIdx = getBestColumnIndex(indicator, rawValues);
                const numericValues = rawValues.filter(
                  (val) => typeof val === "number" && Number.isFinite(val)
                );
                const maxAbs = Math.max(
                  0,
                  ...numericValues.map((val) => Math.abs(val))
                );

                return (
                  <tr key={indicator.id}>
                    <td className="indicator-column">
                      <strong style={{ borderColor: section.color }}>
                        {indicator.label}
                      </strong>
                      <small>
                        {indicator.direction === "higher"
                          ? "↑ Higher is better"
                          : indicator.direction === "lower"
                            ? "↓ Lower is better"
                            : indicator.direction === "closestOne"
                              ? "→ Closer to 1 is better"
                              : "Reference metric"}
                      </small>
                    </td>

                    {columns.map((col, idx) => {
                      const val = rawValues[idx];
                      const isBest = bestIdx === idx && val !== null;
                      const barPct =
                        val != null && maxAbs > 0
                          ? Math.min(100, Math.max(4, (Math.abs(val) / maxAbs) * 100))
                          : 0;

                      return (
                        <td key={col.id} className="comparison-value-cell">
                          <div className="comparison-cell-content">
                            <div className="comparison-value-row">
                              <span className={isBest ? "best-value" : ""}>
                                {formatComparisonValue(val, indicator.format)}
                              </span>
                              {isBest && <span className="best-pill">Best</span>}
                            </div>
                            {val != null && maxAbs > 0 && (
                              <div className="comparison-mini-bar" aria-hidden="true">
                                <span
                                  style={{
                                    width: `${barPct}%`,
                                    background: isBest
                                      ? section.color
                                      : "var(--color-border-strong)",
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </Fragment>
          ))}

          {totalRows === 0 && (
            <tr>
              <td colSpan={columns.length + 1} className="empty-table">
                Select indicators from the catalogue above and click “Apply filters”.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}