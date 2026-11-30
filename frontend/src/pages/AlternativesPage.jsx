
import { useMemo, useState } from "react";
import { Plus, Copy, X } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import {
  SectionCard,
  DataFooter,
  DataHeader
} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const factors = [
  { key: "seasons", title: "Season", count: "4 seasons" },
  { key: "p2p", title: "P2P sharing rule", count: "2 rules" },
  { key: "pv", title: "Solar PV", count: "3 alternatives" },
  { key: "wind", title: "Wind", count: "Unchanged" },
  { key: "battery", title: "Battery", count: "4 alternatives" },
  { key: "price", title: "Electricity price", count: "Unchanged" },
  { key: "consumption", title: "Household consumption", count: "Unchanged" },
];

const seasons = [
  "Winter",
  "Spring",
  "Summer",
  "Autumn"
];

const p2p = [
  {
    id: "market",
    name: "Market price",
    desc: "Each member sells at their own price."
  },
  {
    id: "one-price",
    name: "Single price",
    desc: "One price for everyone."
  },
  {
    id: "social",
    name: "Social priority",
    desc: "Priority for those who have saved the least."
  },
  {
    id: "environmental",
    name: "Environmental priority",
    desc: "Surplus energy goes to other members first."
  }
];

export default function AlternativesPage() {
  const {
    alternatives,
    setAlternatives,
    prosumers
  } = useWizard();

  const toggle = (key) =>
    setAlternatives(prev => ({
      ...prev,
      [key]: !prev[key]
    }));

  const setList = (key, item) =>
    setAlternatives(prev => ({
      ...prev,
      [key]: prev[key].includes(item)
        ? prev[key].filter(x => x !== item)
        : [...prev[key], item]
    }));

  const factorsCount =
    (alternatives.seasons ? alternatives.selectedSeasons.length : 1) *
    (alternatives.p2p ? alternatives.selectedP2P.length : 1) *
    (alternatives.pv ? 3 : 1) *
    (alternatives.battery ? 4 : 1) *
    (alternatives.wind ? 2 : 1) *
    (alternatives.price ? 2 : 1) *
    (alternatives.consumption ? 2 : 1);

  const rows = useMemo(
    () => [
      "Current installation",
      "Alternativa 1",
      "Alternativa 2"
    ],
    []
  );

  return <main className="page-width">
    <DataHeader
      step={4}
      title="Alternatives to compare"
      description="Define the community variations you want to simulate. Each factor you select on the left will appear on the right for you to configure."
    />
    <StepProgress current={4} />

    <div className="alternatives-layout">
      <SectionCard
        title="What would you like to compare?"
        description="Select what you want to vary. Each selected factor appears on the right for configuration. All other settings remain as defined for the current community."
      >
        <div className="factor-list">
          {factors.map(f => (
            <label
              key={f.key}
              className={`factor-row ${
                alternatives[f.key] ? "selected" : ""
              }`}
            >
              <input
                type="checkbox"
                checked={!!alternatives[f.key]}
                onChange={() => toggle(f.key)}
              />
              <span className="factor-name">
                {f.title}
              </span>
              <small>{f.count}</small>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Comparison summary">
        <div className="simulation-count">
          <strong>{factorsCount}</strong>
          <span>simulations</span>
        </div>

        <p className="combination-summary">
          {[
            alternatives.seasons &&
              `${alternatives.selectedSeasons.length} seasons`,
            alternatives.p2p &&
              `${alternatives.selectedP2P.length} P2P rules`,
            alternatives.pv && "3 solar PV",
            alternatives.battery && "4 battery"
          ]
            .filter(Boolean)
            .join(" × ") || "Current configuration only"}
        </p>

        <span className="size-indicator">
          {factorsCount <= 120
            ? "Manageable size"
            : factorsCount <= 500
              ? "Extensive comparison"
              : "Very large comparison"}
        </span>

        <small>
          Estimated time:{" "}
          {Math.max(1, Math.ceil(factorsCount / 50))}
          –
          {Math.max(2, Math.ceil(factorsCount / 30))} min (estimate)
        </small>
      </SectionCard>
    </div>

    {alternatives.seasons && (
      <SectionCard
        title="Season"
        description="Choose the seasons you want to simulate."
      >
        <div className="check-chip-grid">
          {seasons.map(s => (
            <label key={s} className="check-chip">
              <input
                type="checkbox"
                checked={alternatives.selectedSeasons.includes(s)}
                onChange={() => setList("selectedSeasons", s)}
              />
              {s}
            </label>
          ))}
        </div>
      </SectionCard>
    )}

    {alternatives.p2p && (
      <SectionCard
        title="P2P sharing rule"
        description="Choose the energy-sharing rules you want to compare."
      >
        <div className="rule-grid">
          {p2p.map(rule => (
            <label
              key={rule.id}
              className={`rule-option ${
                alternatives.selectedP2P.includes(rule.id)
                  ? "selected"
                  : ""
              }`}
            >
              <input
                type="checkbox"
                checked={alternatives.selectedP2P.includes(rule.id)}
                onChange={() => setList("selectedP2P", rule.id)}
              />

              <span>
                <strong>{rule.name}</strong>
                <small>{rule.desc}</small>
              </span>
            </label>
          ))}
        </div>
      </SectionCard>
    )}

    {alternatives.pv && (
      <AlternativeMatrix
        title="Solar PV"
        unit="kW"
        prosumers={prosumers}
        rows={rows}
      />
    )}

    {alternatives.battery && (
      <AlternativeMatrix
        title="Battery"
        unit="kWh"
        prosumers={prosumers}
        rows={[
          "Current installation",
          "Alternativa 1",
          "Alternativa 2",
          "Alternativa 3"
        ]}
      />
    )}

    <DataFooter
      step={4}
      status={`${factorsCount} simulations preparades`}
      detail="Next step: review your configuration"
      nextTo="/configure/review"
      previousTo="/configure/prosumers"
      disabled={
        factorsCount < 1 ||
        (alternatives.seasons &&
          !alternatives.selectedSeasons.length) ||
        (alternatives.p2p &&
          !alternatives.selectedP2P.length)
      }
    />
  </main>
}

function AlternativeMatrix({
  title,
  unit,
  prosumers,
  rows: initialRows
}) {
  const [rows, setRows] = useState(
    initialRows.map(label => ({
      label,
      community: "0",
      values: prosumers.map(p =>
        title === "Solar PV" ? p.pv : p.battery
      )
    }))
  );

  const addRow = () =>
    setRows(prev => [
      ...prev,
      {
        label: `Alternativa ${prev.length}`,
        community: "0",
        values: prosumers.map(() => "0")
      }
    ]);

  const duplicate = index =>
    setRows(prev => {
      const copy = {
        ...prev[index],
        label: `Alternativa ${prev.length}`,
        values: [...prev[index].values]
      };

      return [
        ...prev.slice(0, index + 1),
        copy,
        ...prev.slice(index + 1)
      ];
    });

  const remove = index =>
    setRows(prev =>
      prev.length <= 1
        ? prev
        : prev.filter((_, i) => i !== index)
    );

  const update = (index, key, value, memberIndex) =>
    setRows(prev =>
      prev.map((row, i) => {
        if (i !== index) return row;

        if (key === "member") {
          return {
            ...row,
            values: row.values.map((v, j) =>
              j === memberIndex ? value : v
            )
          };
        }

        return {
          ...row,
          [key]: value
        };
      })
    );

  return (
    <SectionCard
      title={title}
      description={`Each alternative represents a new installation: enter the ${unit} capacity for the community and each prosumer.`}
      action={
        <button
          className="button-secondary"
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
              <th>ALTERNATIVA</th>
              <th>COMUNITAT</th>

              {prosumers.map(p => (
                <th key={p.id}>{p.id}</th>
              ))}

              <th>TOTAL</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row, i) => {
              const total =
                (Number(row.community) || 0) +
                row.values.reduce(
                  (sum, v) =>
                    sum +
                    (Number(String(v).replace(",", ".")) || 0),
                  0
                );

              return (
                <tr key={`${row.label}-${i}`}>
                  <td>
                    <strong>{row.label}</strong>

                    {i === 0 && (
                      <small>
                        Defined in steps 2 and 3
                      </small>
                    )}
                  </td>

                  <td>
                    <input
                      className="matrix-input"
                      type="number"
                      min="0"
                      step="any"
                      value={row.community}
                      onChange={e =>
                        update(i, "community", e.target.value)
                      }
                    />
                  </td>

                  {row.values.map((value, j) => (
                    <td key={j}>
                      <input
                        className="matrix-input"
                        type="number"
                        min="0"
                        step="any"
                        value={value}
                        onChange={e =>
                          update(i, "member", e.target.value, j)
                        }
                      />
                    </td>
                  ))}

                  <td>
                    {total.toLocaleString("en-GB", {
                      maximumFractionDigits: 3
                    })}{" "}
                    {unit}
                  </td>

                  <td>
                    <div className="table-actions">
                      <button
                        title="Duplicate alternative"
                        onClick={() => duplicate(i)}
                      >
                        <Copy size={14} />
                      </button>

                      {i > 0 && (
                        <button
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
