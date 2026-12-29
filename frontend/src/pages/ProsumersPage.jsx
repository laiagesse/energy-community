import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Plus, Pencil, Trash2, Copy } from "lucide-react";

import { useWizard } from "../context/WizardContext";
import { Field, SectionCard, DataFooter, DataHeader, UploadRow, RadioCard } from "../components/WizardUI";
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
  { id: "fixed", label: "Fixed", description: "Constant purchase and selling prices per kWh." },
  { id: "time_of_use", label: "Time-of-use", description: "Different prices for off-peak, mid-peak and peak periods." },
  { id: "dynamic", label: "Dynamic", description: "Hourly prices from default market data or CSV files." },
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
  "Prosumer ID", "alpha",
  "pw_pv", "pw_wt", "ic_B", "tariff",
];

let uidFallbackCounter = 0;
function createUid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  uidFallbackCounter += 1;
  return `prosumer-${Date.now()}-${uidFallbackCounter}`;
}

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
  uid: createUid(),
  id: "",
  alpha: "",
  consumption: { source: "profile", profileId: "", file: null },
  pv: "",
  wind: "",
  battery: "",
  tariff: createFixedTariff(),
});

const normalizeDecimal = (value) =>
  typeof value === "string" ? value.replace(",", ".") : value;

function isValidNumber(value, min = 0, max = Infinity) {
  const normalized = String(value ?? "").trim().replace(",", ".");
  return normalized !== ""
    && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)
    && Number(normalized) >= min
    && Number(normalized) <= max;
}

function validateCsvFile(file) {
  if (!file) return "";
  if (!file.name.toLowerCase().endsWith(".csv")) return "Please select a .csv file.";
  if (file.size === 0) return "The selected CSV file is empty.";
  return "";
}

// CSV row parser supporting quoted values and configurable delimiter ("," or ";").
function parseCsvRow(line, delimiter = ",") {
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
    } else if (char === delimiter && !quoted) {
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
  const lines = (await file.text())
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());

  if (lines.length === 0) {
    throw new Error(`Use the provided template with these headers: ${CSV_HEADERS.join("; ")}.`);
  }

  const headerLine = lines[0];
  const delimiter = headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const rows = lines.map((line) => parseCsvRow(line, delimiter));

  if (rows.length < 2 || rows[0].join("|") !== CSV_HEADERS.join("|")) {
    throw new Error(`Use the provided template with these headers: ${CSV_HEADERS.join(delimiter)}.`);
  }

  if (rows.length - 1 > 1000) {
    throw new Error("The backend supports at most 1,000 prosumers.");
  }

  const imported = rows.slice(1).map((row, index) => {
    const rowNumber = index + 2;
    if (row.length !== CSV_HEADERS.length) {
      throw new Error(`Row ${rowNumber} must contain ${CSV_HEADERS.length} columns.`);
    }

    const [id, alpha, pv, wind, battery, tariffCode] = row;
    const numbers = [alpha, pv, wind, battery];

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
      uid: createUid(),
      id,
      alpha: normalizeDecimal(alpha),
      consumption: {
        source: "profile",
        profileId: PROFILES[index % PROFILES.length].id,
        file: null,
      },
      pv: normalizeDecimal(pv),
      wind: normalizeDecimal(wind),
      battery: normalizeDecimal(battery),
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
  const { uid } = useParams();
  const navigate = useNavigate();

  const { prosumers, setProsumers } = useWizard();
  const existing = uid ? prosumers.find((prosumer) => prosumer.uid === uid) : null;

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
  const [showErrors, setShowErrors] = useState(false);
  const [fileErrors, setFileErrors] = useState({});

  const activeTariff = tariffDrafts[tariffType];

  const updateForm = (field, value) => {
    const nextValue = field === "id" ? value : normalizeDecimal(value);
    setForm((current) => ({ ...current, [field]: nextValue }));
  };

  const updateConsumption = (changes) => {
    setForm((current) => ({
      ...current,
      consumption: { ...current.consumption, ...changes },
    }));
  };

  const updateTariff = (changes) => {
    const normalizedChanges = { ...changes };
    if ("purchasePrice" in normalizedChanges) {
      normalizedChanges.purchasePrice = normalizeDecimal(normalizedChanges.purchasePrice);
    }
    if ("sellingPrice" in normalizedChanges) {
      normalizedChanges.sellingPrice = normalizeDecimal(normalizedChanges.sellingPrice);
    }
    setTariffDrafts((current) => ({
      ...current,
      [tariffType]: { ...current[tariffType], ...normalizedChanges },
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
            [field]: normalizeDecimal(value),
          },
        },
      },
    }));
  };

  const handleFileSelect = (kind, file, onValid) => {
    const error = validateCsvFile(file);
    setFileErrors((prev) => ({ ...prev, [kind]: error }));
    onValid(error ? null : file);
  };

  const fillDefaults = () => {
    setForm((current) => ({
      uid: current.uid || createUid(),
      id: existing ? current.id : getNextProsumerId(prosumers),
      alpha: "0.200",
      consumption: { source: "profile", profileId: PROFILES[0].id, file: null },
      pv: "3.00",
      wind: "2.00",
      battery: "5.00",
    }));
    setTariffType("fixed");
    setTariffDrafts((current) => ({
      ...current,
      fixed: createFixedTariff("0.1750", "0.0750"),
    }));
    setFileErrors({});
    setShowErrors(false);
  };

  const normalizedId = String(form.id ?? "").trim();
  const duplicateId = prosumers.some(
    (other) => other.id === normalizedId && other.uid !== uid
  );
  const invalidId = !normalizedId || duplicateId;
  const invalidAlpha = !isValidNumber(form.alpha, 0, 1);
  const invalidPv = !isValidNumber(form.pv);
  const invalidWind = !isValidNumber(form.wind);
  const invalidBattery = !isValidNumber(form.battery);

  const invalidConsumption = form.consumption.source === "profile"
    ? !form.consumption.profileId
    : !form.consumption.file || Boolean(fileErrors.consumption);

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
    && (
      !activeTariff.purchaseFile
      || !activeTariff.sellingFile
      || Boolean(fileErrors.purchase)
      || Boolean(fileErrors.selling)
    );

  const goBack = () => navigate("/configure/prosumers");

  const save = () => {
    setShowErrors(true);

    if (
      invalidId || invalidAlpha || invalidPv || invalidWind || invalidBattery
      || invalidConsumption || invalidPrices || invalidDynamicFiles
    ) return;

    const savedProsumer = {
      ...form,
      uid: existing ? existing.uid : (form.uid || createUid()),
      id: normalizedId,
      tariff: activeTariff,
    };

    setProsumers((current) => (
      uid
        ? current.map((prosumer) => (prosumer.uid === uid ? savedProsumer : prosumer))
        : [...current, savedProsumer]
    ));

    goBack();
  };

  return (
    <main className="page-width">
      <Link className="results-back-link" to="/configure/prosumers">
        ← Back to prosumers
      </Link>

      <DataHeader
        eyebrow=""
        title={existing ? "Edit prosumer" : "Add prosumer"}
        description={
          existing
            ? "Edit this member's consumption, installations and electricity tariff."
            : "Configure a new member's consumption, installations and electricity tariff."
        }
        action={
          <button type="button" className="button-secondary" onClick={fillDefaults}>
            Fill with default values
          </button>
        }
      />
      <StepProgress current={3} />

      <SectionCard
        title="Identification and share"
        description="Set a unique identifier and this member's share of community installations."
      >
        <div className="wizard-fields two-cols">
          <Field
            label="Prosumer ID"
            type="text"
            value={form.id}
            onChange={(value) => updateForm("id", value)}
            placeholder={`e.g. ${getNextProsumerId(prosumers)}`}
            error={showErrors && invalidId
              ? (duplicateId ? "This ID is already in use." : "Enter a prosumer ID.")
              : ""}
          />
          <Field
            label="Share of community installations (α)"
            value={form.alpha}
            onChange={(value) => updateForm("alpha", value)}
            placeholder="e.g. 0.200"
            min="0"
            max="1"
            error={showErrors && invalidAlpha ? "Enter a number between 0 and 1." : ""}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Consumption"
        description="Choose a default household profile or upload this member's hourly consumption data."
      >
        <div className="source-options">
          <RadioCard
            name="consumptionSource"
            value="profile"
            selected={form.consumption.source === "profile"}
            onChange={() => {
              updateForm("consumption", {
                source: "profile",
                profileId: form.consumption.profileId,
                file: null,
              });
              setFileErrors((prev) => ({ ...prev, consumption: "" }));
            }}
            title="Default profile"
            description="Explore the simulation using predefined 1-year household consumption profiles."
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
            title="Upload your own data"
            description="Upload hourly consumption data for this member in CSV format."
          />
        </div>

        {showErrors && invalidConsumption && form.consumption.source === "profile" && (
          <p className="field-error">Choose a consumption profile.</p>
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
              title="Hourly consumption"
              file={form.consumption.file}
              onFile={(file) =>
                handleFileSelect("consumption", file, (validFile) =>
                  updateConsumption({ file: validFile })
                )
              }
              templateUrl="/templates/consumption.csv"
              error={fileErrors.consumption || (showErrors && !form.consumption.file ? "Upload the consumption CSV file." : "")}
            />
            <FileFormatGuide preset="consumption" />
          </>
        )}
      </SectionCard>

      <SectionCard
        title="Individual installations"
        description="Installed capacity of each technology owned by this member."
      >
        <div className="wizard-fields three-cols">
          <Field
            label="Solar PV"
            value={form.pv}
            onChange={(value) => updateForm("pv", value)}
            unit="kW"
            placeholder="e.g. 3.00"
            error={showErrors && invalidPv ? "Enter 0 or a positive value." : ""}
          />
          <Field
            label="Wind"
            value={form.wind}
            onChange={(value) => updateForm("wind", value)}
            unit="kW"
            placeholder="e.g. 2.00"
            error={showErrors && invalidWind ? "Enter 0 or a positive value." : ""}
          />
          <Field
            label="Battery"
            value={form.battery}
            onChange={(value) => updateForm("battery", value)}
            unit="kWh"
            placeholder="e.g. 5.00"
            error={showErrors && invalidBattery ? "Enter 0 or a positive value." : ""}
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
              <Field
                label="Purchase price"
                value={activeTariff.purchasePrice}
                onChange={(value) => updateTariff({ purchasePrice: value })}
                unit="€/kWh"
                placeholder="e.g. 0.1800"
                error={showErrors && !isValidNumber(activeTariff.purchasePrice)
                  ? "Enter 0 or a positive value." : ""}
              />
              <Field
                label="Selling price"
                value={activeTariff.sellingPrice}
                onChange={(value) => updateTariff({ sellingPrice: value })}
                unit="€/kWh"
                placeholder="e.g. 0.0800"
                error={showErrors && !isValidNumber(activeTariff.sellingPrice)
                  ? "Enter 0 or a positive value." : ""}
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
                    <div className="wizard-fields">
                      <Field
                        label="Purchase price"
                        value={prices.purchasePrice}
                        onChange={(value) => updatePeriodPrice(period.id, "purchasePrice", value)}
                        unit="€/kWh"
                        placeholder={period.placeholderBuy}
                        error={showErrors && !isValidNumber(prices.purchasePrice)
                          ? "Enter 0 or a positive value." : ""}
                      />
                      <Field
                        label="Selling price"
                        value={prices.sellingPrice}
                        onChange={(value) => updatePeriodPrice(period.id, "sellingPrice", value)}
                        unit="€/kWh"
                        placeholder={period.placeholderSell}
                        error={showErrors && !isValidNumber(prices.sellingPrice)
                          ? "Enter 0 or a positive value." : ""}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tariffType === "dynamic" && (
            <div className="dynamic-tariff-fields">
              <h4>Hourly price source</h4>
              <div className="source-options">
                <RadioCard
                  name="dynamicPriceSource"
                  value="example"
                  selected={activeTariff.priceSource === "example"}
                  onChange={() => {
                    updateTariff({ priceSource: "example" });
                    setFileErrors((prev) => ({ ...prev, purchase: "", selling: "" }));
                  }}
                  title="Default prices"
                  description="Use predefined hourly market prices (ESIOS 2023)."
                />
                <RadioCard
                  name="dynamicPriceSource"
                  value="custom"
                  selected={activeTariff.priceSource === "custom"}
                  onChange={() => updateTariff({ priceSource: "custom" })}
                  title="Upload your own data"
                  description="Upload hourly purchase and selling price files in CSV format."
                />
              </div>

              {activeTariff.priceSource === "custom" && (
                <>
                  <UploadRow
                    title="Hourly purchase price"
                    file={activeTariff.purchaseFile}
                    onFile={(file) =>
                      handleFileSelect("purchase", file, (validFile) =>
                        updateTariff({ priceSource: "custom", purchaseFile: validFile })
                      )
                    }
                    templateUrl="/templates/buying_price.csv"
                    error={fileErrors.purchase || (showErrors && !activeTariff.purchaseFile
                      ? "Upload the purchase price CSV file." : "")}
                  />
                  <UploadRow
                    title="Hourly selling price"
                    file={activeTariff.sellingFile}
                    onFile={(file) =>
                      handleFileSelect("selling", file, (validFile) =>
                        updateTariff({ priceSource: "custom", sellingFile: validFile })
                      )
                    }
                    templateUrl="/templates/selling_price.csv"
                    error={fileErrors.selling || (showErrors && !activeTariff.sellingFile
                      ? "Upload the selling price CSV file." : "")}
                  />
                  <FileFormatGuide preset="price" />
                </>
              )}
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
  const {
    prosumers, setProsumers,
    bulkProsumerFile, setBulkProsumerFile,
    prosumerExamplesLoaded, setProsumerExamplesLoaded,
  } = useWizard();

  const [showErrors, setShowErrors] = useState(false);
  const [bulkImportError, setBulkImportError] = useState("");
  const [bulkImportSuccess, setBulkImportSuccess] = useState("");
  const [prosumerSort, setProsumerSort] = useState({ key: null, direction: "asc" });

  useEffect(() => {
    if (!prosumerExamplesLoaded) {
      if (prosumers.length === 0) {
        setProsumers(DEFAULT_PROSUMERS.map((prosumer) => ({
          ...prosumer,
          uid: createUid(),
        })));
      }
      setProsumerExamplesLoaded(true);
    }
  }, [prosumerExamplesLoaded, prosumers.length, setProsumerExamplesLoaded, setProsumers]);

  const alphaTotal = prosumers.reduce(
    (total, prosumer) => total + (isValidNumber(prosumer.alpha) ? Number(String(prosumer.alpha).trim().replace(",", ".")) : 0),
    0
  );

  const allocationIsValid = Math.abs(alphaTotal - 1) < 1e-6;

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

    return Boolean(String(prosumer.id ?? "").trim())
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

  const updateProsumer = (uid, field, value) => {
    const nextValue = field === "id" ? value : normalizeDecimal(value);
    setProsumers((current) => current.map((prosumer) => (
      prosumer.uid === uid ? { ...prosumer, [field]: nextValue } : prosumer
    )));
  };

  const removeProsumer = (uid) => {
    setProsumers((current) => current.filter((prosumer) => prosumer.uid !== uid));
  };

  const duplicateProsumer = (uid) => {
    setProsumers((current) => {
      const sourceIndex = current.findIndex((prosumer) => prosumer.uid === uid);
      if (sourceIndex === -1) return current;
      const targetProsumer = current[sourceIndex];

      const copy = {
        ...targetProsumer,
        uid: createUid(),
        id: getNextProsumerId(current),
        consumption: { ...targetProsumer.consumption },
        tariff: targetProsumer.tariff?.type === "time_of_use"
          ? {
              ...targetProsumer.tariff,
              periods: Object.fromEntries(PERIODS.map(({ id: periodId }) => [
                periodId,
                { ...targetProsumer.tariff.periods[periodId] },
              ])),
            }
          : targetProsumer.tariff ? { ...targetProsumer.tariff } : targetProsumer.tariff,
      };

      return [...current.slice(0, sourceIndex + 1), copy, ...current.slice(sourceIndex + 1)];
    });
  };

  const importProsumers = async (file) => {
    setBulkImportError("");
    setBulkImportSuccess("");
    if (!file) {
      setBulkProsumerFile(null);
      return;
    }

    const fileError = validateCsvFile(file);
    if (fileError) {
      setBulkProsumerFile(null);
      setBulkImportError(fileError);
      return;
    }

    try {
      const imported = await parseProsumerImport(file);
      setBulkProsumerFile(file);
      setProsumers(imported);
      setShowErrors(false);
      setBulkImportSuccess(
        `${imported.length} ${imported.length === 1 ? "prosumer has" : "prosumers have"} been loaded into the table below with default consumption profiles and tariff prices. You can edit any member directly in the table or open their full details.`
      );
    } catch (error) {
      setBulkProsumerFile(null);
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
          <span>{prosumers.length === 1 ? "Member configured" : "Members configured"}</span>
        </div>
        <div className={`prosumer-summary-card ${
          !allocationIsValid
            ? showErrors ? "allocation-error" : "allocation-warning"
            : ""
        }`}>
          <small>Total share (α)</small>
          <strong>{alphaTotal.toFixed(2)}</strong>
          <span className={
            allocationIsValid
              ? "summary-valid"
              : showErrors ? "summary-error" : "summary-invalid"
          }>
            {allocationIsValid ? "Valid allocation" : "Must equal 1.00"}
          </span>
        </div>
      </div>

      <SectionCard
        title="Import prosumers from CSV"
        description="Upload a CSV file to load all community members at once."
      >
        <UploadRow
          title="Prosumers CSV file"
          file={bulkProsumerFile}
          onFile={importProsumers}
          templateUrl="/templates/prosumers.csv"
          error={bulkImportError}
        />
        {bulkImportSuccess && (
          <p className="import-success-message" role="status">
            {bulkImportSuccess}
          </p>
        )}
        <FileFormatGuide preset="prosumers" />
      </SectionCard>

      <SectionCard
        title="Community members"
        description="Edit values directly in the table or open a member's full configuration."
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
                  <th key={key}>
                    <div className="table-sort-heading">
                      <span>{label}</span>
                      <span className="table-sort-triangles">
                        <button
                          type="button"
                          className={`table-sort-triangle${prosumerSort.key === key && prosumerSort.direction === "asc" ? " is-active" : ""}`}
                          title={`Sort ${label} ascending`}
                          onClick={() => setProsumerSort({ key, direction: "asc" })}
                        >▲</button>
                        <button
                          type="button"
                          className={`table-sort-triangle${prosumerSort.key === key && prosumerSort.direction === "desc" ? " is-active" : ""}`}
                          title={`Sort ${label} descending`}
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
                  <tr key={prosumer.uid}>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-id-input ${showErrors && !prosumer.id.trim() ? "input-invalid" : ""}`}
                        value={prosumer.id}
                        onChange={(event) => updateProsumer(prosumer.uid, "id", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.alpha, 0, 1) ? "input-invalid" : ""}`}
                        inputMode="decimal"
                        value={prosumer.alpha}
                        onChange={(event) => updateProsumer(prosumer.uid, "alpha", event.target.value)}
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
                        inputMode="decimal"
                        value={prosumer.pv}
                        onChange={(event) => updateProsumer(prosumer.uid, "pv", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.wind) ? "input-invalid" : ""}`}
                        inputMode="decimal"
                        value={prosumer.wind}
                        onChange={(event) => updateProsumer(prosumer.uid, "wind", event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        className={`prosumer-inline-input prosumer-number-input ${showErrors && !isValidNumber(prosumer.battery) ? "input-invalid" : ""}`}
                        inputMode="decimal"
                        value={prosumer.battery}
                        onChange={(event) => updateProsumer(prosumer.uid, "battery", event.target.value)}
                      />
                    </td>
                    <td>
                      <span className="prosumer-tariff-summary">
                        {TARIFF_OPTIONS.find(({ id }) => id === prosumer.tariff?.type)?.label || "Not configured"}
                      </span>
                    </td>
                    <td>
                      <div className="prosumer-row-actions">
                        <button
                          type="button"
                          className="prosumer-copy-button"
                          title="Duplicate prosumer"
                          onClick={() => duplicateProsumer(prosumer.uid)}
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-detail-button"
                          title="Edit full prosumer details"
                          onClick={() => navigate(`/configure/prosumers/edit/${encodeURIComponent(prosumer.uid)}`)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-delete-button"
                          title="Delete prosumer"
                          onClick={() => removeProsumer(prosumer.uid)}
                        >
                          <Trash2 size={16} />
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
        <p className="validation-summary">
          Review the highlighted issues: each member needs a unique ID, valid non-negative numeric values,
          consumption data, and all α shares must add up to 1.00.
        </p>
      )}

      <DataFooter
        step={3}
        status={`${prosumers.length} ${prosumers.length === 1 ? "member" : "members"} · α = ${alphaTotal.toFixed(2)}`}
        detail={
          prosumers.length > 0 && allocationIsValid && prosumersAreValid
            ? "Next step: Scenarios"
            : "Ensure all members are valid and α sums to 1.00."
        }
        nextTo="/configure/alternatives"
        previousTo="/configure/community"
        onNext={goToNextStep}
      />
    </main>
  );
}