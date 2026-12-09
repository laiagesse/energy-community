import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Plus, Pencil, Trash2, Copy } from "lucide-react";

import { useWizard } from "../context/WizardContext";
import { Field, SectionCard, DataFooter, DataHeader, UploadRow, RadioCard} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { FileFormatGuide } from "../components/FileFormatGuide";


const PROFILES = [
  { id: "working_couple_2", label: "Working couple · 2 people" },
  { id: "family_3_children_5", label: "Family with 3 children · 5 people" },
  { id: "couple_child_grandparents_5", label: "Couple, 1 child and 2 grandparents · 5 people" },
  { id: "single_retiree_1", label: "Single retiree · 1 person" },
  { id: "retired_couple_2", label: "Retired couple · 2 people" },
];

const TARIFF_OPTIONS = [
  { id: "fixed", label: "Fixed", description: "A constant price per kWh." },
  { id: "time_of_use", label: "Time-of-use", description: "Off-peak, mid-peak and peak prices." },
  { id: "dynamic", label: "Dynamic", description: "Hourly market prices." },
];

const PROSUMER_SORT_COLUMNS = [
  ["ID", "id"],
  ["SHARE (α)", "alpha"],
  ["CONSUMPTION", "consumption"],
  ["PV [kW]", "pv"],
  ["WIND [kW]", "wind"],
  ["BATTERY [kWh]", "battery"],
  ["TARIFF", "tariff"],
];

const PERIODS = [
  { id: "offPeak", label: "Off-peak", placeholderBuy: "e.g. 0.1200", placeholderSell: "e.g. 0.0700" },
  { id: "midPeak", label: "Mid-peak", placeholderBuy: "e.g. 0.1800", placeholderSell: "e.g. 0.0800" },
  { id: "peak", label: "Peak", placeholderBuy: "e.g. 0.2500", placeholderSell: "e.g. 0.1000" },
];

const CSV_HEADERS = [
  "Prosumer ID", "alpha", "MPW_PV", "MPW_WT", "ME_B",
  "pw_pv", "pw_wt", "ic_B", "tariff",
];

const createFixedTariff = (purchasePrice = "", sellingPrice = "") => ({
  type: "fixed",
  purchasePrice,
  sellingPrice,
});

const createTimeOfUseTariff = (values = {}) => ({
  type: "time_of_use",
  periods: Object.fromEntries(PERIODS.map(({ id }) => [
    id,
    {
      purchasePrice: values[id]?.purchasePrice ?? "",
      sellingPrice: values[id]?.sellingPrice ?? "",
    },
  ])),
});

const createDynamicTariff = (priceSource = "example", purchaseFile = null, sellingFile = null) => ({
  type: "dynamic",
  priceSource,
  purchaseFile,
  sellingFile,
});

const getNextProsumerId = (prosumers) => {
  let number = prosumers.length + 1;
  while (prosumers.some(({ id }) => id === `P-${String(number).padStart(2, "0")}`)) number += 1;
  return `P-${String(number).padStart(2, "0")}`;
};

// The only definition of the five example prosumers.
const DEFAULT_PROSUMERS = [
  {
    id: "P-01", alpha: "0.200",
    consumption: { source: "profile", profileId: "working_couple_2", file: null },
    pv: "0.3971", wind: "0.0948", battery: "0",
    tariff: createFixedTariff("0.1699", "0.0800"),
  },
  {
    id: "P-02", alpha: "0.200",
    consumption: { source: "profile", profileId: "family_3_children_5", file: null },
    pv: "0.0000", wind: "1.8300", battery: "0",
    tariff: createTimeOfUseTariff({
      offPeak: { purchasePrice: "0.1279", sellingPrice: "0.0700" },
      midPeak: { purchasePrice: "0.1677", sellingPrice: "0.0800" },
      peak: { purchasePrice: "0.2186", sellingPrice: "0.1000" },
    }),
  },
  {
    id: "P-03", alpha: "0.200",
    consumption: { source: "profile", profileId: "couple_child_grandparents_5", file: null },
    pv: "0.1195", wind: "1.5111", battery: "0",
    tariff: createFixedTariff("0.1750", "0.0750"),
  },
  {
    id: "P-04", alpha: "0.200",
    consumption: { source: "profile", profileId: "single_retiree_1", file: null },
    pv: "0.2784", wind: "0.1940", battery: "0",
    tariff: createTimeOfUseTariff({
      offPeak: { purchasePrice: "0.1250", sellingPrice: "0.0680" },
      midPeak: { purchasePrice: "0.1700", sellingPrice: "0.0780" },
      peak: { purchasePrice: "0.2250", sellingPrice: "0.0950" },
    }),
  },
  {
    id: "P-05", alpha: "0.200",
    consumption: { source: "profile", profileId: "retired_couple_2", file: null },
    pv: "0.3542", wind: "0.3720", battery: "0",
    tariff: createDynamicTariff(),
  },
];

const createInitialForm = () => ({
  id: "",
  alpha: "",
  consumption: { source: "profile", profileId: "", file: null },
  pv: "",
  wind: "",
  battery: "",
  tariff: createFixedTariff(),
});

// validació
function isValidNumber(value, min = 0, max = Infinity) {
  const normalized = String(value ?? "").trim().replace(",", ".");
  return normalized !== ""
    && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)
    && Number(normalized) >= min
    && Number(normalized) <= max;
}

function ValidatedField({ invalid = false, error, ...props }) {
  return (
    <div className={invalid ? "validation-field-invalid" : ""}>
      <Field {...props} />
      {invalid && error && <p className="field-error">{error}</p>}
    </div>
  );
}

// CSV row parser supporting quoted values and commas inside quotes.
function parseCsvRow(line) {
  const values = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  values.push(value.trim());
  return values;
}

async function parseProsumerImport(file) {
  const rows = (await file.text())
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map(parseCsvRow);

  if (rows.length < 2 || rows[0].join("|") !== CSV_HEADERS.join("|")) {
    throw new Error(`Use the provided template with these headers: ${CSV_HEADERS.join(", ")}.`);
  }

  if (rows.length - 1 > 1000) {
    throw new Error("The backend supports at most 1,000 prosumers.");
  }

  const imported = rows.slice(1).map((row, index) => {
    const rowNumber = index + 2;
    if (row.length !== CSV_HEADERS.length) {
      throw new Error(`Row ${rowNumber} must contain ${CSV_HEADERS.length} columns.`);
    }

    const [id, alpha, maxPv, maxWind, maxBattery, pv, wind, battery, tariffCode] = row;
    const numbers = [alpha, maxPv, maxWind, maxBattery, pv, wind, battery];

    if (!id || !["1", "2", "3"].includes(tariffCode)) {
      throw new Error(`Row ${rowNumber} has an invalid ID or tariff code.`);
    }
    if (numbers.some((value) => !isValidNumber(value))) {
      throw new Error(`Row ${rowNumber} contains an invalid numeric value.`);
    }
    if (!isValidNumber(alpha, 0, 1)) {
      throw new Error(`Row ${rowNumber}: alpha must be between 0 and 1.`);
    }

    return {
      id,
      alpha,
      MPW_PV: maxPv,
      MPW_WT: maxWind,
      ME_B: maxBattery,
      consumption: {
        source: "profile",
        profileId: PROFILES[index % PROFILES.length].id,
        file: null,
      },
      pv,
      wind,
      battery,
      tariff: tariffCode === "1"
        ? createFixedTariff("0.1699", "0.0800")
        : tariffCode === "2"
          ? createTimeOfUseTariff({
              offPeak: { purchasePrice: "0.1279", sellingPrice: "0.0700" },
              midPeak: { purchasePrice: "0.1677", sellingPrice: "0.0800" },
              peak: { purchasePrice: "0.2186", sellingPrice: "0.1000" },
            })
          : createDynamicTariff(),
    };
  });

  if (new Set(imported.map(({ id }) => id)).size !== imported.length) {
    throw new Error("The CSV contains duplicated prosumer IDs.");
  }

  return imported;
}

export function ProsumerFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { prosumers, setProsumers } = useWizard();
  const existing = prosumers.find((prosumer) => prosumer.id === id);
  
  // Form state stays local until the user presses Save.
  const [form, setForm] = useState(() =>
    existing ? { ...existing } : createInitialForm()
  );
  const [tariffType, setTariffType] = useState(existing?.tariff?.type || "fixed");
  const [tariffDrafts, setTariffDrafts] = useState(() => ({
    fixed: existing?.tariff?.type === "fixed"
      ? { ...existing.tariff }
      : createFixedTariff(),
    time_of_use: existing?.tariff?.type === "time_of_use"
      ? {
          ...existing.tariff,
          periods: Object.fromEntries(PERIODS.map(({ id: periodId }) => [
            periodId, { ...existing.tariff.periods[periodId] },
          ])),
        }
      : createTimeOfUseTariff(),
    dynamic: existing?.tariff?.type === "dynamic"
      ? { ...existing.tariff }
      : createDynamicTariff(),
  }));
  const activeTariff = tariffDrafts[tariffType];

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateConsumption = (changes) => {
    setForm((current) => ({
      ...current,
      consumption: { ...current.consumption, ...changes },
    }));
  };

  const updateTariff = (changes) => {
    setTariffDrafts((current) => ({
      ...current,
      [tariffType]: { ...current[tariffType], ...changes },
    }));
  };

  const updatePeriodPrice = (periodId, field, value) => {
    setTariffDrafts((current) => ({
      ...current,
      time_of_use: {
        ...current.time_of_use,
        periods: {
          ...current.time_of_use.periods,
          [periodId]: {
            ...current.time_of_use.periods[periodId],
            [field]: value,
          },
        },
      },
    }));
  };

  const fillExample = () => {
    setForm({
      id: getNextProsumerId(prosumers),
      alpha: "0.200",
      consumption: { source: "profile", profileId: PROFILES[0].id, file: null },
      pv: "3.00",
      wind: "2.00",
      battery: "5.00",
    });
    setTariffType("fixed");
    setTariffDrafts((current) => ({
      ...current,
      fixed: createFixedTariff("0.1750", "0.0750"),
    }));
    setShowErrors(false);
  };

  const [showErrors, setShowErrors] = useState(false);

  const normalizedId = String(form.id ?? "").trim();
  const duplicateId = prosumers.some(({ id: otherId }) => otherId === normalizedId && otherId !== id);
  const invalidId = !normalizedId || duplicateId;
  const invalidAlpha = !isValidNumber(form.alpha, 0, 1);
  const invalidPv = !isValidNumber(form.pv);
  const invalidWind = !isValidNumber(form.wind);
  const invalidBattery = !isValidNumber(form.battery);

  const invalidConsumption = form.consumption.source === "profile"
    ? !form.consumption.profileId
    : !form.consumption.file;

  const priceValues = tariffType === "fixed"
    ? [activeTariff.purchasePrice, activeTariff.sellingPrice]
    : tariffType === "time_of_use"
      ? PERIODS.flatMap(({ id: periodId }) => [
          activeTariff.periods[periodId].purchasePrice,
          activeTariff.periods[periodId].sellingPrice,
        ])
      : [];

  const invalidPrices = priceValues.some((value) => !isValidNumber(value));
  const invalidDynamicFiles = tariffType === "dynamic"
    && activeTariff.priceSource === "custom"
    && (!activeTariff.purchaseFile || !activeTariff.sellingFile);

  const goBack = () => navigate("/configure/prosumers");

  const save = () => {
    setShowErrors(true);

    if (
      invalidId || invalidAlpha || invalidPv || invalidWind || invalidBattery
      || invalidConsumption || invalidPrices || invalidDynamicFiles
    ) return;

    const savedProsumer = {
      ...form,
      id: normalizedId,
      tariff: activeTariff,
    };

    setProsumers((current) => (
      id
        ? current.map((prosumer) => prosumer.id === id ? savedProsumer : prosumer)
        : [...current, savedProsumer]
    ));

    goBack();
  };

  return (
    <main className="page-width">
      <DataHeader
        step={3}
        title={existing ? "Edit prosumer" : "Add prosumer"}
        description="Create a new member: identification, consumption, installations and electricity tariff."
        className="prosumer-form-page"
      />
      <StepProgress current={3} />


      <div className="section-title">
        <Link className="results-back-link" to="/configure/prosumers">
          ← Back to the prosumer table
        </Link>
        <button type="button" className="button-secondary" onClick={fillExample}>
          Fill with example values
        </button>
      </div>

      <SectionCard title="Identification and share">
        <div className="wizard-fields two-cols">
          <ValidatedField
            label="Prosumer ID"
            type="text"
            value={form.id}
            onChange={(value) => updateForm("id", value)}
            placeholder={`e.g. ${getNextProsumerId(prosumers)}`}
            invalid={showErrors && invalidId}
            error={showErrors && invalidId
              ? duplicateId ? "This ID is already in use." : "Enter a prosumer ID."
              : undefined}
          />
          <ValidatedField
            label="Share of community installations (α)"
            value={form.alpha}
            onChange={(value) => updateForm("alpha", value)}
            placeholder="e.g. 0.200"
            min="0"
            max="1"
            invalid={showErrors && invalidAlpha}
            error={showErrors && invalidAlpha ? "Enter a number between 0 and 1." : undefined}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Consumption"
        description="Upload this prosumer's hourly consumption data or choose an example household profile."
      >
        <div className="source-options">
          <RadioCard
            name="consumptionSource"
            value="profile"
            selected={form.consumption.source === "profile"}
            onChange={() => updateForm("consumption", {
              source: "profile",
              profileId: form.consumption.profileId,
              file: null,
            })}
            title="Example profile"
            description="Real profiles of 1 year."
          />
          <RadioCard
            name="consumptionSource"
            value="file"
            selected={form.consumption.source === "file"}
            onChange={() => updateForm("consumption", {
              source: "file",
              profileId: null,
              file: form.consumption.file,
            })}
            title="Upload my CSV"
            description="Upload your own hourly consumption data."
          />
        </div>

        {showErrors && invalidConsumption && form.consumption.source === "profile" && (
          <p className="field-error" role="alert">Choose a consumption profile.</p>
        )}

        {form.consumption.source === "profile" ? (
          <div className="profile-grid">
            {PROFILES.map((profile) => (
              <button
                type="button"
                key={profile.id}
                className={`profile-option ${form.consumption.profileId === profile.id ? "selected" : ""}`}
                onClick={() => updateConsumption({ profileId: profile.id })}
              >
                {profile.label}
              </button>
            ))}
          </div>
        ) : (
          <>
            <UploadRow
              title="Hourly consumption in kWh · at least 1 year"
              file={form.consumption.file}
              onFile={(file) => updateConsumption({ file: file || null })}
              templateUrl="/templates/consumption.csv"
              error={showErrors && invalidConsumption ? "Upload the consumption CSV file." : undefined}
            />
            <FileFormatGuide preset="consumption" />
          </>
        )}
      </SectionCard>

      <SectionCard title="Individual installations" description="Actual installed capacity for this prosumer.">
        <div className="wizard-fields three-cols">
          <ValidatedField
            label="Solar PV"
            value={form.pv}
            onChange={(value) => updateForm("pv", value)}
            unit="kW"
            placeholder="e.g. 3.00"
            invalid={showErrors && invalidPv}
            error={showErrors && invalidPv ? "Enter a valid non-negative capacity." : undefined}
          />
          <ValidatedField
            label="Wind"
            value={form.wind}
            onChange={(value) => updateForm("wind", value)}
            unit="kW"
            placeholder="e.g. 2.00"
            invalid={showErrors && invalidWind}
            error={showErrors && invalidWind ? "Enter a valid non-negative capacity." : undefined}
          />
          <ValidatedField
            label="Battery"
            value={form.battery}
            onChange={(value) => updateForm("battery", value)}
            unit="kWh"
            placeholder="e.g. 5.00"
            invalid={showErrors && invalidBattery}
            error={showErrors && invalidBattery ? "Enter a valid non-negative capacity." : undefined}
          />
        </div>
      </SectionCard>

      <SectionCard title="Electricity tariff" description="Choose a tariff type and enter its prices.">
        <div className="tariff-options">
          {TARIFF_OPTIONS.map((option) => (
            <RadioCard
              key={option.id}
              name="tariffType"
              value={option.id}
              selected={tariffType === option.id}
              onChange={setTariffType}
              title={option.label}
              description={option.description}
            />
          ))}
        </div>

        <div className="tariff-details">
          {tariffType === "fixed" && (
            <div className="wizard-fields two-cols">
              <ValidatedField
                label="Purchase price"
                value={activeTariff.purchasePrice}
                onChange={(value) => updateTariff({ purchasePrice: value })}
                unit="€/kWh"
                placeholder="e.g. 0.1800"
                invalid={showErrors && !isValidNumber(activeTariff.purchasePrice)}
                error={showErrors && !isValidNumber(activeTariff.purchasePrice)
                  ? "Enter a valid non-negative price." : undefined}
              />
              <ValidatedField
                label="Selling price"
                value={activeTariff.sellingPrice}
                onChange={(value) => updateTariff({ sellingPrice: value })}
                unit="€/kWh"
                placeholder="e.g. 0.0800"
                invalid={showErrors && !isValidNumber(activeTariff.sellingPrice)}
                error={showErrors && !isValidNumber(activeTariff.sellingPrice)
                  ? "Enter a valid non-negative price." : undefined}
              />
            </div>
          )}

          {tariffType === "time_of_use" && (
            <div className="tariff-periods">
              {PERIODS.map((period) => {
                const prices = activeTariff.periods[period.id];

                return (
                  <div className="tariff-period" key={period.id}>
                    <h4>{period.label}</h4>
                    <div className="wizard-fields two-cols">
                      <ValidatedField
                        label="Purchase price"
                        value={prices.purchasePrice}
                        onChange={(value) => updatePeriodPrice(period.id, "purchasePrice", value)}
                        unit="€/kWh"
                        placeholder={period.placeholderBuy}
                        invalid={showErrors && !isValidNumber(prices.purchasePrice)}
                        error={showErrors && !isValidNumber(prices.purchasePrice)
                          ? "Enter a valid non-negative price." : undefined}
                      />
                      <ValidatedField
                        label="Selling price"
                        value={prices.sellingPrice}
                        onChange={(value) => updatePeriodPrice(period.id, "sellingPrice", value)}
                        unit="€/kWh"
                        placeholder={period.placeholderSell}
                        invalid={showErrors && !isValidNumber(prices.sellingPrice)}
                        error={showErrors && !isValidNumber(prices.sellingPrice)
                          ? "Enter a valid non-negative price." : undefined}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tariffType === "dynamic" && (
            <div className="dynamic-tariff-fields">
              <UploadRow
                title="Purchase price"
                file={activeTariff.purchaseFile}
                onFile={(file) => updateTariff({
                  priceSource: "custom",
                  purchaseFile: file || null,
                })}
                templateUrl="/templates/buying_price.csv"
                error={showErrors && invalidDynamicFiles && !activeTariff.purchaseFile
                  ? "Upload the purchase-price CSV." : undefined}
              />
              <UploadRow
                title="Selling price"
                file={activeTariff.sellingFile}
                onFile={(file) => updateTariff({
                  priceSource: "custom",
                  sellingFile: file || null,
                })}
                templateUrl="/templates/selling_price.csv"
                error={showErrors && invalidDynamicFiles && !activeTariff.sellingFile
                  ? "Upload the selling-price CSV." : undefined}
              />
              <FileFormatGuide preset="price" />
              <button
                type="button"
                className={`button-secondary dynamic-example-button radio-card ${activeTariff.priceSource === "example" ? "selected" : ""}`}
                onClick={() => setTariffDrafts((current) => ({
                  ...current,
                  dynamic: {
                    ...current.dynamic,
                    priceSource: current.dynamic.priceSource === "example" ? "custom" : "example",
                  },
                }))}
              >
                Use example prices (ESIOS 2023)
              </button>
            </div>
          )}
        </div>
      </SectionCard>

      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={goBack}>Cancel</button>
        <button type="button" className="button-primary" onClick={save}>Save</button>
      </div>
    </main>
  );
}

export default function ProsumersPage() {
  const navigate = useNavigate();
  const {prosumers, setProsumers,
    bulkProsumerFile, setBulkProsumerFile,
    prosumerExamplesLoaded, setProsumerExamplesLoaded,
  } = useWizard();

  const [showErrors, setShowErrors] = useState(false);
  const [bulkImportError, setBulkImportError] = useState("");
  const [prosumerSort, setProsumerSort] = useState({ key: null, direction: "asc" });

  useEffect(() => {
    if (!prosumerExamplesLoaded) {
      if (prosumers.length === 0) {
        setProsumers(DEFAULT_PROSUMERS.map((prosumer) => ({
          ...prosumer,
        })));
      }
      setProsumerExamplesLoaded(true);
    }
  }, [prosumerExamplesLoaded, prosumers.length, setProsumerExamplesLoaded, setProsumers]);


  //helpers
  const alphaTotal = prosumers.reduce(
    (total, prosumer) => total + (isValidNumber(prosumer.alpha) ? Number(String(prosumer.alpha).trim().replace(",", ".")) : 0),
    0
  );

  const configuredConsumption = prosumers.filter(({ consumption }) => (
    consumption.source === "profile"
      ? Boolean(consumption.profileId)
      : Boolean(consumption.file)
  )).length;

  //validacions
  const allocationIsValid = alphaTotal === 1;
  const sortedProsumers = prosumerSort.key
    ? [...prosumers].sort((a, b) => {
        const getSortValue = (prosumer) => {
          if (["alpha", "pv", "wind", "battery"].includes(prosumerSort.key)) {
            return isValidNumber(prosumer[prosumerSort.key])
              ? Number(String(prosumer[prosumerSort.key]).trim().replace(",", "."))
              : null;
          }
          if (prosumerSort.key === "consumption") {
            return prosumer.consumption.source === "file"
              ? prosumer.consumption.file?.name || ""
              : PROFILES.find(({ id }) => id === prosumer.consumption.profileId)?.label || "";
          }
          if (prosumerSort.key === "tariff") {
            return TARIFF_OPTIONS.find(({ id }) => id === prosumer.tariff?.type)?.label || "";
          }
          return prosumer.id;
        };
        const aValue = getSortValue(a);
        const bValue = getSortValue(b);
        if (aValue === null || bValue === null) {
          return aValue === bValue ? 0 : aValue === null ? 1 : -1;
        }
        const result = typeof aValue === "number"
          ? aValue - bValue
          : String(aValue).localeCompare(String(bValue), undefined, {
              numeric: true,
              sensitivity: "base",
            });
        return prosumerSort.direction === "asc" ? result : -result;
      })
    : prosumers;

  const prosumersAreValid = prosumers.every((prosumer, index) => {
    const uniqueId = prosumers.every((other, otherIndex) => (
      otherIndex === index || other.id !== prosumer.id
    ));
    const validConsumption = prosumer.consumption.source === "profile"
      ? Boolean(prosumer.consumption.profileId)
      : Boolean(prosumer.consumption.file);

    return Boolean(prosumer.id.trim())
      && uniqueId
      && isValidNumber(prosumer.alpha, 0, 1)
      && isValidNumber(prosumer.pv)
      && isValidNumber(prosumer.wind)
      && isValidNumber(prosumer.battery)
      && validConsumption;
  });

  const goToNextStep = () => {
    setShowErrors(true);
    if (!prosumers.length || !allocationIsValid || !prosumersAreValid) return false;
    return true;
  };

  const updateProsumer = (id, field, value) => {
    setProsumers((current) => current.map((prosumer) => (
      prosumer.id === id ? { ...prosumer, [field]: value } : prosumer
    )));
  };

  const removeProsumer = (id) => {
    setProsumers((current) => current.filter((prosumer) => prosumer.id !== id));
  };

  const duplicateProsumer = (id) => {
    setProsumers((current) => {
      const sourceIndex = current.findIndex((prosumer) => prosumer.id === id);
      if (sourceIndex === -1) return current;

      const source = current[sourceIndex];
      const copy = {
        ...source,
        id: getNextProsumerId(current),
        consumption: { ...source.consumption },
        tariff: source.tariff?.type === "time_of_use"
          ? {
              ...source.tariff,
              periods: Object.fromEntries(PERIODS.map(({ id: periodId }) => [
                periodId,
                { ...source.tariff.periods[periodId] },
              ])),
            }
          : source.tariff ? { ...source.tariff } : source.tariff,
      };

      return [...current.slice(0, sourceIndex + 1), copy, ...current.slice(sourceIndex + 1)];
    });
  };

  const importProsumers = async (file) => {
    setBulkProsumerFile(file || null);
    setBulkImportError("");
    if (!file) return;

    try {
      setProsumers(await parseProsumerImport(file));
      setShowErrors(false);
    } catch (error) {
      setBulkImportError(error.message || "The CSV file could not be imported.");
    }
  };

  return (
    <main className="page-width">
      <DataHeader
        step={3}
        title="Prosumers"
        description="Define each community member: consumption, installations and electricity tariff."
      />
      <StepProgress current={3} />

      <div className="prosumer-summary-grid">
        <div className="prosumer-summary-card">
          <small>Members</small>
          <strong>{prosumers.length}</strong>
          <span>prosumers configured</span>
        </div>
        <div className={`prosumer-summary-card ${
          !allocationIsValid
            ? showErrors ? "allocation-error" : "allocation-warning"
            : ""
        }`}>
          <small>Sum of α coefficients</small>
          <strong>{alphaTotal.toFixed(2).replace(".", ",")}</strong>
          <span className={
            allocationIsValid
              ? "summary-valid"
              : showErrors ? "summary-error" : "summary-invalid"
          }>
            {allocationIsValid ? "Allocation correct" : "Check the allocation"}
          </span>
        </div>
      </div>

      <SectionCard
        title="Import all prosumers at once"
        description="Upload a CSV file containing the data for all community members."
      >
        <UploadRow
          title="Prosumer data · CSV file"
          file={bulkProsumerFile}
          onFile={importProsumers}
          templateUrl="/templates/prosumers.csv"
        />
        {bulkImportError && <p className="field-error" role="alert">{bulkImportError}</p>}
        <FileFormatGuide preset="prosumers" />
      </SectionCard>

      <SectionCard
        title="Community members"
        action={(
          <button type="button" className="button-primary" onClick={() => navigate("/configure/prosumers/new")}>
            <Plus size={15} />
            Add prosumer
          </button>
        )}
      >
        <div className="table-scroll prosumer-table-scroll">
          <table className="wizard-table prosumer-editable-table">
            <thead>
              <tr>
                {PROSUMER_SORT_COLUMNS.map(([label, key]) => (
                  <th
                    key={key}
                    aria-sort={prosumerSort.key === key
                      ? prosumerSort.direction === "asc" ? "ascending" : "descending"
                      : "none"}
                  >
                    <div className="table-sort-heading">
                      <span>{label}</span>
                      <span className="table-sort-triangles">
                        <button
                          type="button"
                          className={`table-sort-triangle${prosumerSort.key === key && prosumerSort.direction === "asc" ? " is-active" : ""}`}
                          aria-label={`Sort ${label} ascending`}
                          title={`Sort ${label} ascending`}
                          aria-pressed={prosumerSort.key === key && prosumerSort.direction === "asc"}
                          onClick={() => setProsumerSort({ key, direction: "asc" })}
                        >▲</button>
                        <button
                          type="button"
                          className={`table-sort-triangle${prosumerSort.key === key && prosumerSort.direction === "desc" ? " is-active" : ""}`}
                          aria-label={`Sort ${label} descending`}
                          title={`Sort ${label} descending`}
                          aria-pressed={prosumerSort.key === key && prosumerSort.direction === "desc"}
                          onClick={() => setProsumerSort({ key, direction: "desc" })}
                        >▼</button>
                      </span>
                    </div>
                  </th>
                ))}
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {sortedProsumers.map((prosumer) => {
                const fileConsumption = prosumer.consumption.source === "file";

                return (
                  <tr key={prosumer.id}>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-id-input ${showErrors && !prosumer.id.trim() ? "input-invalid" : ""}`}
                        aria-label={`ID for ${prosumer.id}`}
                        value={prosumer.id}
                        onChange={(event) => updateProsumer(prosumer.id, "id", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.alpha, 0, 1) ? "input-invalid" : ""}`}
                        aria-label={`Share for ${prosumer.id}`}
                        inputMode="decimal"
                        value={prosumer.alpha}
                        onChange={(event) => updateProsumer(prosumer.id, "alpha", event.target.value)}
                      />
                    </td>
                    <td>
                      <span className={`prosumer-table-value ${fileConsumption ? "value-file" : ""}`}>
                        {prosumer.consumption.source === "file"
                          ? prosumer.consumption.file?.name || "No file selected"
                          : PROFILES.find(({ id }) => id === prosumer.consumption.profileId)?.label || "Choose a profile"}
                      </span>
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.pv) ? "input-invalid" : ""}`}
                        aria-label={`Solar PV for ${prosumer.id}`}
                        inputMode="decimal"
                        value={prosumer.pv}
                        onChange={(event) => updateProsumer(prosumer.id, "pv", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.wind) ? "input-invalid" : ""}`}
                        aria-label={`Wind for ${prosumer.id}`}
                        inputMode="decimal"
                        value={prosumer.wind}
                        onChange={(event) => updateProsumer(prosumer.id, "wind", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.battery) ? "input-invalid" : ""}`}
                        inputMode="decimal"
                        value={prosumer.battery}
                        onChange={(event) => updateProsumer(prosumer.id, "battery", event.target.value)}
                      />
                    </td>
                    <td>
                      <span className="prosumer-tariff-summary">{TARIFF_OPTIONS.find(({ id }) => id === prosumer.tariff?.type)?.label || "Not configured"}</span>
                    </td>
                    <td>
                      <div className="prosumer-row-actions">
                        <button
                          type="button"
                          className="prosumer-copy-button"
                          title="Duplicate prosumer"
                          aria-label={`Duplicate ${prosumer.id}`}
                          onClick={() => duplicateProsumer(prosumer.id)}
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-detail-button"
                          title="Edit full prosumer details"
                          aria-label={`Edit ${prosumer.id}`}
                          onClick={() => navigate(`/configure/prosumers/${encodeURIComponent(prosumer.id)}`)}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-delete-button"
                          title="Delete prosumer"
                          aria-label={`Delete ${prosumer.id}`}
                          onClick={() => removeProsumer(prosumer.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {showErrors && (!prosumers.length || !allocationIsValid || !prosumersAreValid) && (
        <p className="validation-summary" role="alert">
          Review the highlighted issues: each member needs a unique ID, valid non-negative numeric values,
          consumption data, and all α shares must add up to 1.00.
        </p>
      )}

      <DataFooter
        step={3}
        status=""
        detail=""
        nextTo="/configure/alternatives"
        previousTo="/configure/community"
        onNext={goToNextStep}
      />
    </main>
  );
}
