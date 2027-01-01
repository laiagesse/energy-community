import { useState } from "react";
import { useTranslation } from "react-i18next";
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

const RULE_IDS = ["market", "one-price", "social", "environmental"];

export default function CommunityPage() {
  const { t } = useTranslation();
  const { community, setCommunity } = useWizard();
  const form = community;

  const groups = [
    {
      key: "installations",
      title: t("wizard.community.installationsTitle"),
      description: t("wizard.community.installationsDesc"),
      fields: [
        ["communityPv", t("common.solarPv"), "kW", defaultValues.communityPv],
        ["communityWind", t("common.wind"), "kW", defaultValues.communityWind],
        ["communityBattery", t("common.battery"), "kWh", defaultValues.communityBattery],
      ],
    },
    {
      key: "costs",
      title: t("wizard.community.costsTitle"),
      description: t("wizard.community.costsDesc"),
      fields: [
        ["pvCost", t("common.solarPv"), "€/kW", defaultValues.pvCost],
        ["windCost", t("common.wind"), "€/kW", defaultValues.windCost],
        ["batteryCost", t("common.battery"), "€/kWh", defaultValues.batteryCost],
      ],
    },
    {
      key: "lifespan",
      title: t("wizard.community.lifespanTitle"),
      description: t("wizard.community.lifespanDesc"),
      fields: [
        ["pvLife", t("common.solarPv"), t("common.years"), defaultValues.pvLife],
        ["windLife", t("common.wind"), t("common.years"), defaultValues.windLife],
        ["batteryLife", t("common.battery"), t("common.years"), defaultValues.batteryLife],
      ],
    },
  ];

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
    if (!value) return t("validation.required");

    const isNonNegativeFormat = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
    const num = Number(value);

    if (["pvLife", "windLife", "batteryLife"].includes(key)) {
      if (!isNonNegativeFormat || !Number.isInteger(num) || num <= 0) {
        return t("validation.wholePositive");
      }
      return "";
    }

    if (!isNonNegativeFormat) return t("validation.nonNegative");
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
    !RULE_IDS.includes(form.p2pRule);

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
        title={t("wizard.community.title")}
        description={t("wizard.community.description")}
        action={
          <button
            className="button-secondary"
            type="button"
            onClick={fillDefaults}
          >
            {t("common.fillDefaults")}
          </button>
        }
      />
      <StepProgress current={2} />

      <div className="card-grid">
        {groups.map((group) => (
          <SectionCard
            key={group.key}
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
                  placeholder={t("wizard.community.example", { value: placeholder })}
                  error={showErrors ? errors[key] : ""}
                />
              ))}
            </div>
          </SectionCard>
        ))}

        <SectionCard
          title={t("wizard.community.batteryTitle")}
          description={t("wizard.community.batteryDesc")}
        >
          <div className="wizard-fields one-col">
            <Field
              label={t("wizard.community.batteryChargePrice")}
              value={form.batteryChargePrice}
              onChange={(value) => update("batteryChargePrice", value)}
              unit="€/kWh"
              placeholder={t("wizard.community.example", {
                value: defaultValues.batteryChargePrice,
              })}
              error={showErrors ? errors.batteryChargePrice : ""}
            />
          </div>
        </SectionCard>
      </div>

      <SectionCard
        title={t("wizard.community.sharingTitle")}
        description={t("wizard.community.sharingDesc")}
      >
        <div className="rule-grid">
          {RULE_IDS.map((ruleId) => (
            <RadioCard
              key={ruleId}
              name="p2pRule"
              value={ruleId}
              selected={form.p2pRule === ruleId}
              onChange={(value) => update("p2pRule", value)}
              title={t(`rules.${ruleId}.label`)}
              description={t(`rules.${ruleId}.description`)}
            />
          ))}
        </div>
      </SectionCard>

      <DataFooter
        step={2}
        status={t("wizard.community.fieldsCompleted", { count })}
        detail={t("wizard.community.footerDetail")}
        nextTo="/configure/prosumers"
        previousTo="/configure/data"
        onNext={next}
      />
    </main>
  );
}
