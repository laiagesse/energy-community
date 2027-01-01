import { useTranslation } from "react-i18next";
import { formatKpiValue } from "../utils/formatKpi";
import KpiTooltip from "./KpiTooltip";

export function SortableTh({ label, sortKey, sort, onSortChange, extraControl, info }) {
  const { t } = useTranslation();
  const isAscending = sort?.key === sortKey && sort?.direction === "asc";
  const isDescending = sort?.key === sortKey && sort?.direction === "desc";

  return (
    <th
      aria-sort={
        sort?.key === sortKey
          ? isAscending
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <div className="table-sort-heading kpi-table-heading">
        {info ? <KpiTooltip content={info}>{label}</KpiTooltip> : <span>{label}</span>}

        <span className="table-sort-triangles" aria-label={label}>
          <button
            type="button"
            className={`table-sort-triangle${isAscending ? " is-active" : ""}`}
            aria-label={t("results.prosumers.sortAsc")}
            title={t("results.prosumers.sortAsc")}
            aria-pressed={isAscending}
            onClick={() => onSortChange?.({ key: sortKey, direction: "asc" })}
          >
            ▲
          </button>
          <button
            type="button"
            className={`table-sort-triangle${isDescending ? " is-active" : ""}`}
            aria-label={t("results.prosumers.sortDesc")}
            title={t("results.prosumers.sortDesc")}
            aria-pressed={isDescending}
            onClick={() => onSortChange?.({ key: sortKey, direction: "desc" })}
          >
            ▼
          </button>
        </span>

        {extraControl}
      </div>
    </th>
  );
}

export default function KpiTable({
  columns,
  rows,
  label,
  sort = { key: null, direction: "asc" },
  onSortChange,
  selectedKpis = [],
  onKpiToggle,
  onProsumerClick,
  period,
}) {
  const { t, i18n } = useTranslation();

  return (
    <div className="kpi-table-scroll">
      <table className="kpi-table" aria-label={label}>
        <thead>
          <tr>
            {columns.map((column) => {
              const isProsumerColumn = column.key === "prosumer";
              const isChartSelected = selectedKpis.includes(column.key);

              return (
                <SortableTh
                  key={column.key}
                  label={column.label}
                  info={!isProsumerColumn ? column.info : undefined}
                  sortKey={column.key}
                  sort={sort}
                  onSortChange={onSortChange}
                  extraControl={
                    !isProsumerColumn && (
                      <button
                        type="button"
                        className={`kpi-chart-toggle${isChartSelected ? " is-selected" : ""}`}
                        aria-label={`${column.label} · ${t("results.prosumers.compareInChart")}`}
                        aria-pressed={isChartSelected}
                        title={t("results.prosumers.compareInChart")}
                        onClick={() => onKpiToggle?.(column.key)}
                      >
                        <svg viewBox="0 0 18 18" aria-hidden="true">
                          <path d="M2.5 15.5h13M4 13V8.5M8 13V3.5M12 13V6M16 13V1.8" />
                        </svg>
                      </button>
                    )
                  }
                />
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.prosumer}>
              {columns.map((column, index) => (
                <td key={column.key} className={index === 0 ? "prosumer-name-cell" : ""}>
                  {index === 0 ? (
                    onProsumerClick ? (
                      <button
                        type="button"
                        className="prosumer-name-button"
                        onClick={() => onProsumerClick(row.prosumer)}
                        title={t("results.prosumers.openDetails", { name: row.prosumer })}
                      >
                        {row[column.key]}
                      </button>
                    ) : (
                      row[column.key]
                    )
                  ) : (
                    formatKpiValue(row[column.key], column.key, period, i18n.language)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
