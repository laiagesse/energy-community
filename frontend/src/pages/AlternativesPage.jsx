import { useEffect, useMemo } from "react";
import { Check, Plus, Copy, X, Percent, Info } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const MONTHS = [
  { id: "january", label: "January" },
  { id: "february", label: "February" },
  { id: "march", label: "March" },
  { id: "april", label: "April" },
  { id: "may", label: "May" },
  { id: "june", label: "June" },
  { id: "july", label: "July" },
  { id: "august", label: "August" },
  { id: "september", label: "September" },
  { id: "october", label: "October" },
  { id: "november", label: "November" },
  { id: "december", label: "December" },
];

const P2P_RULES = [
  {
    id: "market",
    name: "Market price",
    desc: "Each member sells at their own price.",
  },
  {
    id: "one-price",
    name: "Single price",
    desc: "One price for everyone.",
  },
  {
    id: "social",
    name: "Social priority",
    desc: "Priority for those who have saved the least.",
  },
  {
    id: "environmental",
    name: "Environmental priority",
    desc: "Surplus energy goes to other members first.",
  },
];

function parsePositiveVariance(raw) {
  if (raw === "" || raw == null) return null;
  const num = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(num) || num <= 0 || num > 100) return null;
  return num;
}

function getVarianceScenarios(raw) {
  const v = parsePositiveVariance(raw);
  if (v === null) return [];
  return [
    { key: "low", label: `−${v}%`, multiplier: 1 - v / 100, isBase: false },
    { key: "base", label: "Base (0%)", multiplier: 1, isBase: true },
    { key: "high", label: `+${v}%`, multiplier: 1 + v / 100, isBase: false },
  ];
}

function buildDefaultRows(communityVal, prosumers, field, count = 2) {
  const baseValues = prosumers.map((p) => String(p[field] ?? "0"));
  const baseComm = String(communityVal || "0");

  const rows = [
    {
      id: "base",
      label: "Current installation",
      isBase: true,
      community: baseComm,
      values: baseValues,
    },
  ];

  for (let i = 1; i <= count; i++) {
    rows.push({
      id: `alt-${i}`,
      label: `Alternative ${i}`,
      isBase: false,
      community: baseComm,
      values: [...baseValues],
    });
  }

  return rows;
}

function syncBaseRow(rows, communityVal, prosumers, field, count) {
  if (!rows) return buildDefaultRows(communityVal, prosumers, field, count);
  const index = rows.findIndex((row) => row.isBase);
  if (index < 0) return rows;

  const base = rows[index];
  const values = prosumers.map((prosumer) => String(prosumer[field] ?? "0"));
  const community = String(communityVal || "0");
  if (
    String(base.community) === community &&
    base.values.length === values.length &&
    base.values.every((value, valueIndex) => String(value) === values[valueIndex])
  ) {
    return rows;
  }
  return rows.map((row, rowIndex) => rowIndex === index
    ? { ...row, community, values }
    : row);
}

export default function AlternativesPage() {
  const { alternatives, setAlternatives, community, prosumers } = useWizard();

  useEffect(() => {
    setAlternatives((prev) => {
      const next = { ...prev };
      let changed = false;

      const pvRows = syncBaseRow(prev.pvRows, community.communityPv, prosumers, "pv", 2);
      if (pvRows !== prev.pvRows) {
        next.pvRows = pvRows;
        changed = true;
      }
      const windRows = syncBaseRow(prev.windRows, community.communityWind, prosumers, "wind", 1);
      if (windRows !== prev.windRows) {
        next.windRows = windRows;
        changed = true;
      }
      const batteryRows = syncBaseRow(
        prev.batteryRows,
          community.communityBattery,
          prosumers,
          "battery",
          3
        );
      if (batteryRows !== prev.batteryRows) {
        next.batteryRows = batteryRows;
        changed = true;
      }
      if (prev.priceVariance === undefined) {
        next.priceVariance = "20";
        changed = true;
      }
      if (prev.consumptionVariance === undefined) {
        next.consumptionVariance = "15";
        changed = true;
      }

      return changed ? next : prev;
    });
  }, [community, prosumers, setAlternatives]);

  const pvRows = alternatives.pvRows ?? buildDefaultRows(community.communityPv, prosumers, "pv", 2);
  const windRows = alternatives.windRows ?? buildDefaultRows(community.communityWind, prosumers, "wind", 1);
  const batteryRows =
    alternatives.batteryRows ?? buildDefaultRows(community.communityBattery, prosumers, "battery", 3);

  const priceVariance = alternatives.priceVariance ?? "20";
  const consumptionVariance = alternatives.consumptionVariance ?? "15";

  const priceScenarios = useMemo(() => getVarianceScenarios(priceVariance), [priceVariance]);
  const consumptionScenarios = useMemo(
    () => getVarianceScenarios(consumptionVariance),
    [consumptionVariance]
  );

  const toggle = (key) =>
    setAlternatives((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));

  const toggleListItem = (key, item) =>
    setAlternatives((prev) => ({
      ...prev,
      [key]: prev[key].includes(item)
        ? prev[key].filter((x) => x !== item)
        : [...prev[key], item],
    }));

  const setRowsFor = (rowsKey, updater) =>
    setAlternatives((prev) => {
      const current = prev[rowsKey] ?? [];
      return {
        ...prev,
        [rowsKey]: typeof updater === "function" ? updater(current) : updater,
      };
    });

  const factorMeta = [
    {
      key: "months",
      title: "Months",
      summary: alternatives.months
        ? `${alternatives.selectedMonths.length} months`
        : "All 12 months",
    },
    {
      key: "p2p",
      title: "P2P sharing rule",
      summary: alternatives.p2p
        ? `${alternatives.selectedP2P.length} rules`
        : "Unchanged",
    },
    {
      key: "pv",
      title: "Solar PV",
      summary: alternatives.pv ? `${pvRows.length} alternatives` : "Unchanged",
    },
    {
      key: "wind",
      title: "Wind",
      summary: alternatives.wind ? `${windRows.length} alternatives` : "Unchanged",
    },
    {
      key: "battery",
      title: "Battery",
      summary: alternatives.battery
        ? `${batteryRows.length} alternatives`
        : "Unchanged",
    },
    {
      key: "price",
      title: "Tariff",
      summary: alternatives.price
        ? priceScenarios.length
          ? `${priceScenarios.length} alternatives`
          : "Invalid %"
        : "Unchanged",
    },
    {
      key: "consumption",
      title: "Consumption",
      summary: alternatives.consumption
        ? consumptionScenarios.length
          ? `${consumptionScenarios.length} alternatives`
          : "Invalid %"
        : "Unchanged",
    },
  ];

  const totalSimulations =
    (alternatives.months ? alternatives.selectedMonths.length : 12) *
    (alternatives.p2p ? alternatives.selectedP2P.length : 1) *
    (alternatives.pv ? pvRows.length : 1) *
    (alternatives.wind ? windRows.length : 1) *
    (alternatives.battery ? batteryRows.length : 1) *
    (alternatives.price ? priceScenarios.length : 1) *
    (alternatives.consumption ? consumptionScenarios.length : 1);

  const formulaParts = [
    `${alternatives.months ? alternatives.selectedMonths.length : 12} monthly experiments`,
    alternatives.months && `${alternatives.selectedMonths.length} months selected`,
    alternatives.p2p && `${alternatives.selectedP2P.length} P2P rules`,
    alternatives.pv && `${pvRows.length} solar PV`,
    alternatives.wind && `${windRows.length} wind`,
    alternatives.battery && `${batteryRows.length} battery`,
    alternatives.price && `${priceScenarios.length} tariff`,
    alternatives.consumption && `${consumptionScenarios.length} consumption`,
  ].filter(Boolean);

  const sizeTone =
    totalSimulations <= 120
      ? { label: "Manageable size", cls: "tone-ok" }
      : totalSimulations <= 500
      ? { label: "Extensive comparison", cls: "tone-warn" }
      : { label: "Very large comparison", cls: "tone-danger" };
  const estimatedMinutes = totalSimulations * 2;

  const hasInvalidPrice = alternatives.price && priceScenarios.length === 0;
  const hasInvalidConsumption =
    alternatives.consumption && consumptionScenarios.length === 0;

  const isDisabled =
    totalSimulations < 1 ||
    (alternatives.months && !alternatives.selectedMonths.length) ||
    (alternatives.p2p && !alternatives.selectedP2P.length) ||
    hasInvalidPrice ||
    hasInvalidConsumption;

  return (
    <main className="page-width">
      <DataHeader
        step={4}
        title="Alternatives to compare"
        description="Select the factors you want to vary at the top, then configure each active section below at full width."
      />
      <StepProgress current={4} />

      <div className="alternatives-overview">
        <SectionCard
          title="What would you like to compare?"
          description="Toggle the factors you want to vary. Unselected settings remain as defined for the current community."
          className="overview-factors-card"
        >
          <div className="factor-grid">
            {factorMeta.map((f) => {
              const selected = !!alternatives[f.key];
              return (
                <label
                  key={f.key}
                  className={`factor-row ${selected ? "selected" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggle(f.key)}
                  />
                  <span className="factor-checkbox" aria-hidden="true">
                    {selected && <Check size={11} strokeWidth={3} />}
                  </span>
                  <span className="factor-name">{f.title}</span>
                  <span className={`factor-count ${selected ? "active" : ""}`}>
                    {f.summary}
                  </span>
                </label>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard title="Comparison summary" className="overview-summary-card">
          <div className="simulation-count">
            <strong>{totalSimulations}</strong>
            <span>{totalSimulations === 1 ? "simulation" : "simulations"}</span>
          </div>

          <p className="combination-summary">
            {formulaParts.join(" × ") || "Current configuration only"}
          </p>

          <hr className="summary-divider" />

          <div className="summary-meta">
            <span className={`size-indicator ${sizeTone.cls}`}>
              {sizeTone.label}
            </span>
            <span className="estimated-time">
              Estimated time: {estimatedMinutes < 60
                ? `about ${Math.max(1, Math.ceil(estimatedMinutes))} min`
                : `about ${(estimatedMinutes / 60).toFixed(1)} h`}
            </span>
          </div>
        </SectionCard>
      </div>

      <div className="alternatives-sections">
        {alternatives.months && (
          <SectionCard
            title="Months"
            description="Choose the months you want to simulate."
          >
            <div className="check-chip-grid">
              {MONTHS.map((month) => {
                const selected = alternatives.selectedMonths.includes(month.id);
                return (
                  <label
                    key={month.id}
                    className={`check-chip ${selected ? "selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleListItem("selectedMonths", month.id)}
                    />
                    <span className="factor-checkbox" aria-hidden="true">
                      {selected && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span>{month.label}</span>
                  </label>
                );
              })}
            </div>
          </SectionCard>
        )}

        {alternatives.p2p && (
          <SectionCard
            title="P2P sharing rule"
            description="Choose the energy-sharing rules you want to compare."
          >
            <div className="rule-grid">
              {P2P_RULES.map((rule) => {
                const selected = alternatives.selectedP2P.includes(rule.id);
                return (
                  <label
                    key={rule.id}
                    className={`rule-option ${selected ? "selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleListItem("selectedP2P", rule.id)}
                    />
                    <span className="factor-checkbox" aria-hidden="true">
                      {selected && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="rule-option-content">
                      <strong>{rule.name}</strong>
                      <span>{rule.desc}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </SectionCard>
        )}

        {(alternatives.price || alternatives.consumption) && (
          <div
            className={`variance-grid ${
              alternatives.price && alternatives.consumption ? "two-cols" : ""
            }`}
          >
            {alternatives.price && (
              <VarianceCard
                title="Tariff"
                description="Set a percentage variance to test how tariff changes affect the community."
                fieldLabel="Tariff variance"
                subject="tariff"
                value={priceVariance}
                scenarios={priceScenarios}
                onChange={(val) =>
                  setAlternatives((prev) => ({ ...prev, priceVariance: val }))
                }
              />
            )}

            {alternatives.consumption && (
              <VarianceCard
                title="Consumption"
                description="Set a percentage variance to test how consumption changes affect the community."
                fieldLabel="Consumption variance"
                subject="consumption"
                value={consumptionVariance}
                scenarios={consumptionScenarios}
                onChange={(val) =>
                  setAlternatives((prev) => ({
                    ...prev,
                    consumptionVariance: val,
                  }))
                }
              />
            )}
          </div>
        )}

        {alternatives.pv && (
          <AlternativeMatrix
            title="Solar PV"
            unit="kW"
            prosumers={prosumers}
            rows={pvRows}
            onChangeRows={(updater) => setRowsFor("pvRows", updater)}
          />
        )}

        {alternatives.wind && (
          <AlternativeMatrix
            title="Wind"
            unit="kW"
            prosumers={prosumers}
            rows={windRows}
            onChangeRows={(updater) => setRowsFor("windRows", updater)}
          />
        )}

        {alternatives.battery && (
          <AlternativeMatrix
            title="Battery"
            unit="kWh"
            prosumers={prosumers}
            rows={batteryRows}
            onChangeRows={(updater) => setRowsFor("batteryRows", updater)}
          />
        )}
      </div>

      {totalSimulations > 600 && <p className="validation-summary" role="alert">Reduce the comparison to 600 or fewer monthly experiments before continuing.</p>}
      <DataFooter
        step={4}
        status={`${totalSimulations} simulations ready`}
        detail="Next step: review your configuration"
        nextTo="/configure/review"
        previousTo="/configure/prosumers"
        disabled={isDisabled}
      />
    </main>
  );
}

function VarianceCard({
  title,
  description,
  fieldLabel,
  subject,
  value,
  scenarios,
  onChange,
}) {
  const isValid = scenarios.length > 0;

  return (
    <SectionCard title={title} description={description}>
      <div className="variance-control-row">
        <label className="variance-field-label">
          <Percent size={14} className="variation-icon" aria-hidden="true" />
          <span>{fieldLabel}</span>
        </label>

        <div className={`variance-input-wrap ${!isValid ? "is-invalid" : ""}`}>
          <span className="variance-prefix">±</span>
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            className="variance-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="20"
          />
          <span className="variance-suffix">%</span>
        </div>
      </div>

      {!isValid ? (
        <p className="field-error variance-error" role="alert">
          Enter a variance between 1% and 100%.
        </p>
      ) : (
        <div className="variance-info-box">
          <div className="variance-info-header">
            <span>
              <strong>{scenarios.length} scenarios</strong> will be calculated for{" "}
              {subject}:
            </span>
          </div>
          <div className="variance-pills">
            {scenarios.map((sc) => (
              <span
                key={sc.key}
                className={`variation-pill ${sc.isBase ? "base" : "active"}`}
              >
                {sc.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </SectionCard>
  );
}

function AlternativeMatrix({ title, unit, prosumers, rows, onChangeRows }) {
  const addRow = () =>
    onChangeRows((prev) => [
      ...prev,
      {
        id: `alt-${Date.now()}`,
        label: `Alternative ${prev.length}`,
        isBase: false,
        community: "0",
        values: prosumers.map(() => "0"),
      },
    ]);

  const duplicate = (index) =>
    onChangeRows((prev) => {
      const source = prev[index];
      const copy = {
        ...source,
        id: `alt-${Date.now()}`,
        label: `Alternative ${prev.length}`,
        isBase: false,
        values: [...source.values],
      };
      return [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)];
    });

  const remove = (index) =>
    onChangeRows((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)
    );

  const update = (index, key, value, memberIndex) =>
    onChangeRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        if (key === "member") {
          return {
            ...row,
            values: row.values.map((v, j) => (j === memberIndex ? value : v)),
          };
        }
        return { ...row, [key]: value };
      })
    );

  return (
    <SectionCard
      title={title}
      description={`Each alternative represents a new installation: enter the ${unit} capacity for the community and each prosumer.`}
      action={
        <button
          className="button-secondary icon-text-button"
          type="button"
          onClick={addRow}
        >
          <Plus size={14} />
          Add alternative
        </button>
      }
    >
      <div className="table-scroll">
        <table className="wizard-table alternative-table">
          <thead>
            <tr>
              <th>ALTERNATIVE</th>
              <th>COMMUNITY</th>
              {prosumers.map((p) => (
                <th key={p.id}>{p.id}</th>
              ))}
              <th>TOTAL</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row, i) => {
              const total =
                (Number(String(row.community).replace(",", ".")) || 0) +
                row.values.reduce(
                  (sum, v) => sum + (Number(String(v).replace(",", ".")) || 0),
                  0
                );

              return (
                <tr
                  key={row.id || i}
                  className={row.isBase ? "base-alternative-row" : ""}
                >
                  <td>
                    {row.isBase ? (
                      <>
                        <strong>{row.label}</strong>
                        <span className="row-sublabel">
                          Defined in steps 2 and 3
                        </span>
                      </>
                    ) : (
                      <input
                        className="matrix-label-input"
                        type="text"
                        value={row.label}
                        onChange={(e) => update(i, "label", e.target.value)}
                      />
                    )}
                  </td>

                  <td>
                    {row.isBase ? (
                      <span className="matrix-readonly">{row.community}</span>
                    ) : (
                      <input
                        className="matrix-input"
                        type="number"
                        min="0"
                        step="any"
                        value={row.community}
                        onChange={(e) => update(i, "community", e.target.value)}
                      />
                    )}
                  </td>

                  {row.values.map((value, j) => (
                    <td key={j}>
                      {row.isBase ? (
                        <span className="matrix-readonly">{value}</span>
                      ) : (
                        <input
                          className="matrix-input"
                          type="number"
                          min="0"
                          step="any"
                          value={value}
                          onChange={(e) =>
                            update(i, "member", e.target.value, j)
                          }
                        />
                      )}
                    </td>
                  ))}

                  <td className="matrix-total-cell">
                    {total.toLocaleString("en-GB", {
                      maximumFractionDigits: 3,
                    })}{" "}
                    {unit}
                  </td>

                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="matrix-action-btn"
                        title="Duplicate alternative"
                        onClick={() => duplicate(i)}
                      >
                        <Copy size={14} />
                      </button>

                      {!row.isBase && (
                        <button
                          type="button"
                          className="matrix-action-btn danger"
                          title="Delete alternative"
                          onClick={() => remove(i)}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}