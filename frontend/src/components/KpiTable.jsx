import { formatKpiValue } from "../utils/formatKpi";

export function SortableTh({ label, sortKey, sort, onSortChange, extraControl }) {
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
        <span>{label}</span>

        <span className="table-sort-triangles" aria-label={`Sort ${label}`}>
          <button
            type="button"
            className={`table-sort-triangle${isAscending ? " is-active" : ""}`}
            aria-label="Sort from lowest to highest"
            title="Sort from lowest to highest"
            aria-pressed={isAscending}
            onClick={() => onSortChange?.({ key: sortKey, direction: "asc" })}
          >
            ▲
          </button>
          <button
            type="button"
            className={`table-sort-triangle${isDescending ? " is-active" : ""}`}
            aria-label="Sort from highest to lowest"
            title="Sort from highest to lowest"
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
                  sortKey={column.key}
                  sort={sort}
                  onSortChange={onSortChange}
                  extraControl={
                    !isProsumerColumn && (
                      <button
                        type="button"
                        className={`kpi-chart-toggle${isChartSelected ? " is-selected" : ""}`}
                        aria-label={`${isChartSelected ? "Remove" : "Compare"} ${column.label} in chart`}
                        aria-pressed={isChartSelected}
                        title="Compare this indicator in a chart"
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
                        title={`Open ${row.prosumer} details`}
                      >
                        {row[column.key]}
                      </button>
                    ) : (
                      row[column.key]
                    )
                  ) : (
                    formatKpiValue(row[column.key], column.key, period)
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