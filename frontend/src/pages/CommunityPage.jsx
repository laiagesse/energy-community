import { useState } from "react";
import { useWizard } from "../context/WizardContext";
import {Field, SectionCard, DataFooter, DataHeader, RadioCard} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const groups = [
  {
    title: "Community installations",
    description: "Installed capacity of each technology shared by the community.",
    fields: [
      ["communityPv", "Solar PV", "kW", "0"],
      ["communityWind", "Wind", "kW", "1.58"],
      ["communityBattery", "Battery", "kWh", "0"],
    ],
  },
  {
    title: "Investment costs",
    description: "Initial investment cost for each technology.",
    fields: [
      ["pvCost", "Solar PV", "€/kW", "1000"],
      ["windCost", "Wind", "€/kW", "2000"],
      ["batteryCost", "Battery", "€/kWh", "800"],
    ],
  },
  {
    title: "Lifespan",
    description:
      "Expected operational lifetime of each technology.",
    fields: [
      ["pvLife", "Solar PV", "years", "25"],
      ["windLife", "Wind", "years", "30"],
      ["batteryLife", "Battery", "years", "10"],
    ],
  },
];

const rules = [
  {
    id: "market",
    title: "Market price",
    description:
      "Members set their own selling prices, and energy is purchased from the cheapest available offer first.",
  },
  {
    id: "one-price",
    title: "Single price",
    description:
      "All energy exchanges use the same price, determined by supply and demand.",
  },
  {
    id: "social",
    title: "Social priority",
    description:
      "Priority is given to members who have achieved the lowest savings so far.",
  },
  {
    id: "environmental",
    title: "Environmental priority",
    description:
      "Surplus energy is traded with other community members before being exported to the grid.",
  },
];

const exampleValues = {
  pvCost: "1000",
  windCost: "2000",
  batteryCost: "800",

  pvLife: "25",
  windLife: "30",
  batteryLife: "10",

  communityPv: "0",
  communityWind: "1.58",
  communityBattery: "0",

  batteryChargePrice: "0.1677",
  p2pRule: "market",
};

export default function CommunityPage() {
  const { community, setCommunity } = useWizard();
  const form = community;
  const update = (key, value) => {
    setCommunity((previous) => ({ ...previous, [key]: value }));
  };
  const fillExample = () => {
    setCommunity({ ...exampleValues });
  };

  const [showErrors, setShowErrors] = useState(false);

  // verificació fields
  const numericError = (key) => {
    const value = String(form[key] ?? "").trim().replace(",", ".");
    if (!value) return "This field is required.";
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return "Enter a valid number (zero or a positive value).";
    if (["pvCost", "windCost", "batteryCost"].includes(key) && Number(value) <= 0) return "Enter a value greater than 0.";
    if (["pvLife", "windLife", "batteryLife"].includes(key) && (!Number.isInteger(Number(value)) || Number(value) <= 0)) return "Enter a whole number greater than 0.";
    return "";
  };
  
  const errors = Object.fromEntries([
    ...groups.flatMap(g => g.fields.map(([key]) => key)),
    "batteryChargePrice"
  ].map(key => [key, numericError(key)]));

  const hasErrors =
    Object.values(errors).some(Boolean) ||
    !rules.some(rule => rule.id === form.p2pRule);

  // nomes mira si es un numero enter pel comentari final
  const count = Object.entries(form).filter(
    ([key, value]) =>
      key !== "p2pRule" && String(value).trim() !== "" &&
      Number.isFinite(Number(value))
  ).length;

  const canContinue = !hasErrors;

  const next = () => {
    setShowErrors(true);
    return canContinue;
  };

  return (
    <main className="page-width">
      <DataHeader
        step={2}
        title="Community"
        description="Configure the community's installations, investment costs and energy-sharing strategy."
      />
      <StepProgress current={2} />

      <div className="section-title">
        <h2>Community configuration</h2>
        <button 
          className="button-secondary"
          type="button"
          onClick={fillExample}
        >
          Fill with example values
        </button>
      </div>

      <div className="card-grid">
        {groups.map((group) => (
          <SectionCard
            key={group.title}
            title={group.title}
            description={group.description}
          >
            <div className="wizard-fields three-cols">
              {group.fields.map(
                ([key, label, unit, placeholder]) => (
                  <div key={key} className={showErrors && errors[key] ? "validation-field-invalid" : ""}>
                  <Field
                    key={key}
                    label={label}
                    value={form[key]}
                    onChange={(value) => update(key, value)}
                    unit={unit}
                    placeholder={`e.g. ${placeholder}`}
                  />
                  {showErrors && errors[key] && <p className="field-error">{errors[key]}</p>}
                  </div>
                )
              )}
            </div>
          </SectionCard>
        ))}
        <SectionCard
          title="Battery strategy"
          description="Maximum electricity price at which the battery can charge from the grid."
        >
          <div className="wizard-fields one-col">
            <div className={showErrors && errors.batteryChargePrice ? "validation-field-invalid" : ""}>
            <Field
              label="Maximum purchase price for charging"
              value={form.batteryChargePrice}
              onChange={(value) =>
                update("batteryChargePrice", value)
              }
              unit="€/kWh"
              placeholder="e.g. 0.1677"
            />
            {showErrors && errors.batteryChargePrice && <p className="field-error">{errors.batteryChargePrice}</p>}
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Energy sharing rule between members"
        description="Choose how surplus energy is allocated and traded between community members."
      >
        <div className="rule-grid">
          {rules.map((rule) => (
            <RadioCard
              key={rule.id}
              name="p2pRule"
              value={rule.id}
              selected={form.p2pRule === rule.id}
              onChange={(value) => update("p2pRule", value)}
              title={rule.title}
              description={rule.description}
            />
          ))}
        </div>
      </SectionCard>

      <details className="advanced-locked">
        <summary>
          Advanced model parameters · 7 locked values (read-only)
        </summary>

        <p>
          The model's internal parameters remain fixed to
          ensure simulation consistency.
        </p>
      </details>

      <DataFooter
        step={2}
        status={`${count} of 10 fields completed`}
        detail="Enter your own values or continue with the example configuration."
        nextTo="/configure/prosumers"
        previousTo="/configure/data"
        onNext={next}
      />
    </main>
  );
}
