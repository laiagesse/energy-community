import { useState } from "react";
import { useWizard } from "../context/WizardContext";
import { Field, SectionCard, DataFooter, DataHeader, RadioCard } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const defaultValues = {
  communityPv: "40",
  communityWind: "5",
  communityBattery: "25",

  pvCost: "950",
  windCost: "2500",
  batteryCost: "550",

  pvLife: "25",
  windLife: "20",
  batteryLife: "12",

  batteryChargePrice: "0.15",
  p2pRule: "market",
};

const groups = [
  {
    title: "Community installations",
    description: "Installed capacity of each technology shared by the community.",
    fields: [
      ["communityPv", "Solar PV", "kW", defaultValues.communityPv],
      ["communityWind", "Wind", "kW", defaultValues.communityWind],
      ["communityBattery", "Battery", "kWh", defaultValues.communityBattery],
    ],
  },
  {
    title: "Investment costs",
    description: "Initial investment cost for each technology.",
    fields: [
      ["pvCost", "Solar PV", "€/kW", defaultValues.pvCost],
      ["windCost", "Wind", "€/kW", defaultValues.windCost],
      ["batteryCost", "Battery", "€/kWh", defaultValues.batteryCost],
    ],
  },
  {
    title: "Lifespan",
    description: "Expected lifespan of each technology.",
    fields: [
      ["pvLife", "Solar PV", "years", defaultValues.pvLife],
      ["windLife", "Wind", "years", defaultValues.windLife],
      ["batteryLife", "Battery", "years", defaultValues.batteryLife],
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

export default function CommunityPage() {
  const { community, setCommunity } = useWizard();
  const form = community;

  const update = (key, value) => {
    const normalized = typeof value === "string" ? value.replace(",", ".") : value;
    setCommunity((previous) => ({ ...previous, [key]: normalized }));
  };

  const [showErrors, setShowErrors] = useState(false);

  const fillDefaults = () => {
    setCommunity({ ...defaultValues });
    setShowErrors(false);
  };

  const numericError = (key) => {
    const value = String(form[key] ?? "").trim().replace(",", ".");
    if (!value) return "This field is required.";

    const isNonNegativeFormat = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
    const num = Number(value);

    if (["pvLife", "windLife", "batteryLife"].includes(key)) {
      if (!isNonNegativeFormat || !Number.isInteger(num) || num <= 0) {
        return "Enter a whole number greater than 0.";
      }
      return "";
    }

    if (!isNonNegativeFormat) return "Enter 0 or a positive value.";
    return "";
  };

  const fieldKeys = [
    ...groups.flatMap((g) => g.fields.map(([key]) => key)),
    "batteryChargePrice",
  ];

  const errors = Object.fromEntries(
    fieldKeys.map((key) => [key, numericError(key)])
  );

  const hasErrors =
    Object.values(errors).some(Boolean) ||
    !rules.some((rule) => rule.id === form.p2pRule);

  const count = fieldKeys.filter((key) => !errors[key]).length;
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
        action={
          <button
            className="button-secondary"
            type="button"
            onClick={fillDefaults}
          >
            Fill with default values
          </button>
        }
      />
      <StepProgress current={2} />

      <div className="card-grid">
        {groups.map((group) => (
          <SectionCard
            key={group.title}
            title={group.title}
            description={group.description}
          >
            <div className="wizard-fields three-cols">
              {group.fields.map(([key, label, unit, placeholder]) => (
                <Field
                  key={key}
                  label={label}
                  value={form[key]}
                  onChange={(value) => update(key, value)}
                  unit={unit}
                  placeholder={`e.g. ${placeholder}`}
                  error={showErrors ? errors[key] : ""}
                />
              ))}
            </div>
          </SectionCard>
        ))}

        <SectionCard
          title="Battery strategy"
          description="Maximum electricity price at which the battery can charge from the grid."
        >
          <div className="wizard-fields one-col">
            <Field
              label="Maximum purchase price for charging"
              value={form.batteryChargePrice}
              onChange={(value) => update("batteryChargePrice", value)}
              unit="€/kWh"
              placeholder={`e.g. ${defaultValues.batteryChargePrice}`}
              error={showErrors ? errors.batteryChargePrice : ""}
            />
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title="Energy sharing rule"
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

      <DataFooter
        step={2}
        status={`${count} of 10 fields completed`}
        detail="Enter your own values or continue with the default configuration."
        nextTo="/configure/prosumers"
        previousTo="/configure/data"
        onNext={next}
      />
    </main>
  );
}