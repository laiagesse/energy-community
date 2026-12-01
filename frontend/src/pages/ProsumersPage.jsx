import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Plus, Pencil, Trash2 } from "lucide-react";

import { useWizard } from "../context/WizardContext";
import { Field, SectionCard, DataFooter, DataHeader, UploadRow, RadioCard} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const profiles = [
  "Working couple · 2 people",
  "Family with 3 children · 5 people",
  "Couple, 1 child and 2 grandparents · 5 people",
  "Single retiree · 1 person",
  "Retired couple · 2 people",
];

const tariffs = [
  {
    id: "Fixed",
    description: "A constant price per kWh.",
  },
  {
    id: "Time-of-use",
    description: "Off-peak, mid-peak and peak prices.",
  },
  {
    id: "Dynamic",
    description:
      "Hourly market prices.",
  },
];

const periods = ["Off-peak", "Mid-peak", "Peak"];

// Initial example community: five complete prosumers with equal allocation.
// Installed capacities follow the five reference values used by the original model.
const DEFAULT_PROSUMERS = [
  {
    id: "P-01",
    alpha: "0.200",
    consumption: "Working couple · 2 people",
    pv: "0.3971",
    wind: "0.0948",
    battery: "0",
    tariff: "Fixed",
    tariffDetails: { buy: "0.1699", sell: "0.0800" },
  },
  {
    id: "P-02",
    alpha: "0.200",
    consumption: "Family with 3 children · 5 people",
    pv: "0.0000",
    wind: "1.8300",
    battery: "0",
    tariff: "Time-of-use",
    tariffDetails: {
      "Off-peak": { purchasePrice: "0.1279", sellingPrice: "0.0700" },
      "Mid-peak": { purchasePrice: "0.1677", sellingPrice: "0.0800" },
      Peak: { purchasePrice: "0.2186", sellingPrice: "0.1000" },
    },
  },
  {
    id: "P-03",
    alpha: "0.200",
    consumption: "Couple, 1 child and 2 grandparents · 5 people",
    pv: "0.1195",
    wind: "1.5111",
    battery: "0",
    tariff: "Fixed",
    tariffDetails: { buy: "0.1750", sell: "0.0750" },
  },
  {
    id: "P-04",
    alpha: "0.200",
    consumption: "Single retiree · 1 person",
    pv: "0.2784",
    wind: "0.1940",
    battery: "0",
    tariff: "Time-of-use",
    tariffDetails: {
      "Off-peak": { purchasePrice: "0.1250", sellingPrice: "0.0680" },
      "Mid-peak": { purchasePrice: "0.1700", sellingPrice: "0.0780" },
      Peak: { purchasePrice: "0.2250", sellingPrice: "0.0950" },
    },
  },
  {
    id: "P-05",
    alpha: "0.200",
    consumption: "Retired couple · 2 people",
    pv: "0.3542",
    wind: "0.3720",
    battery: "0",
    tariff: "Dynamic",
    tariffDetails: {
      priceSource: "ESIOS 2023",
      buyFile: "Spanish_Buying_price_ESIOS.csv",
      sellFile: "Spanish_Selling_price_ESIOS.csv",
    },
  },
];

const createInitialForm = () => ({
  id: "",
  alpha: "",
  consumption: "",
  pv: "",
  wind: "",
  battery: "",
  tariff: "Fixed",
  tariffDetails: {},
});

async function parseProsumerImport(file) {
  const rows = (await file.text())
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => line.split(",").map((value) => value.trim()));
  const expectedHeaders = ["Prosumer ID", "alpha", "MPW_PV", "MPW_WT", "ME_B", "pw_pv", "pw_wt", "ic_B", "tariff"];
  if (rows.length < 2 || rows[0].join("|") !== expectedHeaders.join("|")) {
    throw new Error(`Use the provided template with these headers: ${expectedHeaders.join(", ")}.`);
  }
  const tariffNames = { "1": "Fixed", "2": "Time-of-use", "3": "Dynamic" };
  const imported = rows.slice(1).map((row, index) => {
    if (row.length !== expectedHeaders.length) throw new Error(`Row ${index + 2} must contain ${expectedHeaders.length} columns.`);
    const [id, alpha, maxPv, maxWind, maxBattery, pv, wind, battery, tariffCode] = row;
    if (!id || !tariffNames[tariffCode]) throw new Error(`Row ${index + 2} has an invalid ID or tariff code.`);
    const values = [alpha, maxPv, maxWind, maxBattery, pv, wind, battery];
    if (values.some((value) => value === "" || !Number.isFinite(Number(value)) || Number(value) < 0)) {
      throw new Error(`Row ${index + 2} contains an invalid numeric value.`);
    }
    return {
      id,
      alpha,
      MPW_PV: maxPv,
      MPW_WT: maxWind,
      ME_B: maxBattery,
      consumption: profiles[index % profiles.length],
      pv,
      wind,
      battery,
      tariff: tariffNames[tariffCode],
      tariffDetails: tariffNames[tariffCode] === "Fixed"
        ? { buy: "0.1699", sell: "0.0800" }
        : tariffNames[tariffCode] === "Time-of-use"
          ? {
              "Off-peak": { purchasePrice: "0.1279", sellingPrice: "0.0700" },
              "Mid-peak": { purchasePrice: "0.1677", sellingPrice: "0.0800" },
              Peak: { purchasePrice: "0.2186", sellingPrice: "0.1000" },
            }
          : { dynamicSource: "ESIOS 2023" },
    };
  });
  if (imported.length > 1000) throw new Error("The backend supports at most 1,000 prosumers.");
  return imported;
}


function ValidatedField({ invalid = false, error, ...fieldProps }) {
  return (
    <div className={invalid ? "validation-field-invalid" : ""}>
      <Field {...fieldProps} />
      {invalid && error && <p className="field-error">{error}</p>}
    </div>
  );
}

export function ProsumerFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { prosumers, setProsumers, prosumerDrafts, setProsumerDrafts } = useWizard();

  const existing = prosumers.find((prosumer) => prosumer.id === id);
  const draftKey = id || "new";
  const savedDraft = prosumerDrafts[draftKey];

  // Form state
  const [form, setForm] = useState(() =>
    savedDraft?.form || (existing ? { ...existing } : createInitialForm(prosumers))
  );
  const [consumptionSource, setConsumptionSource] = useState(
    savedDraft?.consumptionSource || (form.consumption?.endsWith(".csv") ? "csv" : "profile")
  );
  const [tariff, setTariff] = useState(savedDraft?.tariff || form.tariff || "Dynamic");

  // Uploaded files
  const [consumptionFile, setConsumptionFile] = useState(savedDraft?.consumptionFile || form.consumptionFile || null);
  const [buyFile, setBuyFile] = useState(savedDraft?.buyFile || form.buyFile || null);
  const [sellFile, setSellFile] = useState(savedDraft?.sellFile || form.sellFile || null);

  const [dynamicPriceSource, setDynamicPriceSource] = useState(
    savedDraft?.dynamicPriceSource || (form.tariffDetails?.dynamicSource === "upload" ? "upload" : "example")
  );
  const [showErrors, setShowErrors] = useState(false);

  const numberIsValid = (value, min = 0, max = Infinity) => {
    const normalized = String(value ?? "").trim().replace(",", ".");
    return normalized !== "" && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) && Number(normalized) >= min && Number(normalized) <= max;
  };
  const duplicateId = prosumers.some(item => item.id === String(form.id ?? "").trim() && item.id !== id);
  const invalidId = !String(form.id ?? "").trim() || duplicateId;
  const invalidAlpha = !numberIsValid(form.alpha, 0, 1);
  const invalidPv = !numberIsValid(form.pv);
  const invalidWind = !numberIsValid(form.wind);
  const invalidBattery = !numberIsValid(form.battery);
  const invalidConsumption = consumptionSource === "profile"
    ? !(form.consumption || "").trim()
    : !consumptionFile;
  const requiredPriceValues = tariff === "Fixed"
    ? [form.tariffDetails?.buy, form.tariffDetails?.sell]
    : tariff === "Time-of-use"
      ? periods.flatMap(period => [form.tariffDetails?.[period]?.purchasePrice, form.tariffDetails?.[period]?.sellingPrice])
      : [];
  const invalidPrices = requiredPriceValues.some(value => !numberIsValid(value));
  const invalidDynamicFiles = tariff === "Dynamic" && dynamicPriceSource === "upload" && (!buyFile || !sellFile);

  useEffect(() => {
    setProsumerDrafts((previous) => ({
      ...previous,
      [draftKey]: {
        form,
        consumptionSource,
        tariff,
        consumptionFile,
        buyFile,
        sellFile,
        dynamicPriceSource,
      },
    }));
  }, [draftKey, form, consumptionSource, tariff, consumptionFile, buyFile, sellFile, dynamicPriceSource, setProsumerDrafts]);

  // ------------------------------------------------
  // Form handlers
  // ------------------------------------------------

  const update = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const updateTariffDetail = (key, value, field = null) => {
    setForm((prev) => ({
      ...prev,
      tariffDetails: field
        ? {
            ...prev.tariffDetails,
            [key]: {
              ...prev.tariffDetails?.[key],
              [field]: value,
            },
          }
        : {
            ...prev.tariffDetails,
            [key]: value,
          },
    }));
  };

  // Fill the complete prosumer form with an illustrative configuration.
  const fillExample = () => {
    setForm((prev) => ({
      ...prev,
      id: `P-${String(prosumers.length + 1).padStart(2, "0")}`,
      alpha: "0.200",
      consumption: "Working couple · 2 people",
      pv: "3.00",
      wind: "2.00",
      battery: "5.00",
      tariffDetails: {
        "Off-peak": {
          purchasePrice: "0.1200",
          sellingPrice: "0.0700",
        },
        "Mid-peak": {
          purchasePrice: "0.1800",
          sellingPrice: "0.0800",
        },
        Peak: {
          purchasePrice: "0.2500",
          sellingPrice: "0.1000",
        },
      },
    }));
    setConsumptionSource("profile");
    setConsumptionFile(null);
    setBuyFile(null);
    setSellFile(null);
    setDynamicPriceSource("example");
    setTariff("Time-of-use");
  };

  const goBack = () => {
    navigate("/configure/prosumers");
  };

  // ------------------------------------------------
  // Save prosumer
  // ------------------------------------------------

  const save = () => {
    setShowErrors(true);
    const invalid = invalidId || invalidAlpha || invalidPv || invalidWind || invalidBattery ||
      invalidConsumption || invalidPrices || invalidDynamicFiles;
    if (invalid) return;

    const saved = {
      ...form,
      consumption: consumptionSource === "csv" ? consumptionFile?.name || "" : form.consumption,
      consumptionFile: consumptionSource === "csv" ? consumptionFile : null,
      buyFile,
      sellFile,
      tariff,
      tariffDetails: {
        ...form.tariffDetails,
        dynamicSource: tariff === "Dynamic"
          ? (dynamicPriceSource === "example" ? "ESIOS 2023" : "upload")
          : form.tariffDetails?.dynamicSource,
        buyFile: tariff === "Dynamic" && dynamicPriceSource === "upload" ? buyFile?.name : undefined,
        sellFile: tariff === "Dynamic" && dynamicPriceSource === "upload" ? sellFile?.name : undefined,
      },
    };

    setProsumers((prev) =>
      existing
        ? prev.map((prosumer) => (prosumer.id === id ? saved : prosumer))
        : [...prev, saved]
    );
    setProsumerDrafts((previous) => {
      const next = { ...previous };
      delete next[draftKey];
      return next;
    });

    goBack();
  };

  // ------------------------------------------------
  // Form rendering
  // ------------------------------------------------

  return (
    <main className="page-width">
      <DataHeader
        step={3}
        title={existing ? "Edit prosumer" : "Add prosumer"}
        description="Create a new member: identification, consumption, installations and electricity tariff."
        className="prosumer-form-page"
      />
      <StepProgress current={3} />
      <Link className="results-back-link" to="/configure/prosumers">← Back to the prosumer table</Link>

      <div className="section-title">
        <h2>Prosumer configuration</h2>
        <button
          type="button"
          className="button-secondary"
          onClick={fillExample}
        >
          Fill with example values
        </button>
      </div>

      <SectionCard title="Identification and share">
        <div className="wizard-fields two-cols">
        <ValidatedField
          label="Prosumer ID"
          type="text"
          value={form.id}
          onChange={(value) => update("id", value)}
          placeholder={`e.g. P-${String(prosumers.length + 1).padStart(2, "0")}`}
          invalid={showErrors && invalidId}
          error={showErrors && invalidId ? (duplicateId ? "This ID is already in use." : "Enter a prosumer ID.") : undefined}
        />

          <ValidatedField
            label="Share of community installations (α)"
            value={form.alpha}
            onChange={(value) => update("alpha", value)}
            placeholder="e.g. 0.200"
            min="0"
            max="1"
            invalid={showErrors && invalidAlpha}
            error={showErrors && invalidAlpha ? "Enter a number between 0 and 1." : undefined}
          />

          <p className="field-help full-span">
            α must be between 0 and 1. The sum of all
            prosumer shares must equal 1.00.
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Consumption"
        description="Upload this prosumer's hourly consumption data or choose an example household profile.">
        
        <div className="source-options">
          <RadioCard
            name="consumptionSource"
            value="profile"
            selected={consumptionSource === "profile"}
            onChange={(value) => {
              setConsumptionSource(value);
              if (value === "profile") update("consumption", "");
            }}
            title="Example profile"
            description="Real profiles of 1 year."
          />

          <RadioCard
            name="consumptionSource"
            value="csv"
            selected={consumptionSource === "csv"}
            onChange={(value) => {
              setConsumptionSource(value);
              if (value === "csv") update("consumption", "");
            }}
            title="Upload my CSV"
            description="Upload your own hourly consumption data."
          />
        </div>
        {showErrors && invalidConsumption && consumptionSource === "profile" && <p className="field-error" role="alert">Choose a consumption profile.</p>}

        {consumptionSource === "profile" ? (
          <div className="profile-grid">
            {profiles.map((profile) => (
              <button
                type="button"
                key={profile}
                className={`profile-option ${
                  form.consumption === profile ? "selected" : ""
                }`}
                onClick={() => update("consumption", profile)}
              >
                {profile}
              </button>
            ))}
          </div>
        ) : (
          <UploadRow
            title="Hourly consumption in kWh · at least 1 year"
            file={consumptionFile}
            onFile={setConsumptionFile}
            templateUrl="/templates/consumption.csv"
            error={showErrors && invalidConsumption ? "Upload the consumption CSV file." : undefined}
          />
        )}
      </SectionCard>

      <SectionCard
        title="Individual installations"
        description="Actual installed capacity for this prosumer."
      >
        <div className="wizard-fields three-cols">
          <ValidatedField
            label="Solar PV"
            value={form.pv}
            onChange={(value) => update("pv", value)}
            unit="kW"
            placeholder="e.g. 3.00"
            invalid={showErrors && invalidPv}
            error={showErrors && invalidPv ? "Enter a valid non-negative capacity." : undefined}
          />

          <ValidatedField
            label="Wind"
            value={form.wind}
            onChange={(value) => update("wind", value)}
            unit="kW"
            placeholder="e.g. 2.00"
            invalid={showErrors && invalidWind}
            error={showErrors && invalidWind ? "Enter a valid non-negative capacity." : undefined}
          />

          <ValidatedField
            label="Battery"
            value={form.battery}
            onChange={(value) => update("battery", value)}
            unit="kWh"
            placeholder="e.g. 5.00"
            invalid={showErrors && invalidBattery}
            error={showErrors && invalidBattery ? "Enter a valid non-negative capacity." : undefined}
          />
        </div>
      </SectionCard>


      <SectionCard
        title="Electricity tariff"
        description="Choose a tariff type and enter its prices."
      >
        {/* Tariff type selector */}
        <div className="tariff-options">
          {tariffs.map((option) => (
            <RadioCard
              key={option.id}
              name="tariff"
              value={option.id}
              selected={tariff === option.id}
              onChange={setTariff}
              title={option.id}
              description={option.description}
            />
          ))}
        </div>

        {/* Fields depending on the selected tariff */}
        <div className="tariff-details">
          {tariff === "Fixed" && (
            <div className="wizard-fields two-cols">
              <ValidatedField
                label="Purchase price"
                value={form.tariffDetails?.buy || ""}
                onChange={(value) => updateTariffDetail("buy", value)}
                unit="€/kWh"
                placeholder="e.g. 0.1800"
                invalid={showErrors && !numberIsValid(form.tariffDetails?.buy)}
                error={showErrors && !numberIsValid(form.tariffDetails?.buy) ? "Enter a valid non-negative price." : undefined}
              />

              <ValidatedField
                label="Selling price"
                value={form.tariffDetails?.sell || ""}
                onChange={(value) => updateTariffDetail("sell", value)}
                unit="€/kWh"
                placeholder="e.g. 0.0800"
                invalid={showErrors && !numberIsValid(form.tariffDetails?.sell)}
                error={showErrors && !numberIsValid(form.tariffDetails?.sell) ? "Enter a valid non-negative price." : undefined}
              />
            </div>
          )}

          {tariff === "Time-of-use" && (
            <div className="tariff-periods">
              {periods.map((period) => (
                <div className="tariff-period" key={period}>
                  <h4>{period}</h4>

                  <div className="wizard-fields two-cols">
                    <ValidatedField
                      label="Purchase price"
                      value={form.tariffDetails?.[period]?.purchasePrice || ""}
                      onChange={(value) =>
                        updateTariffDetail(period, value, "purchasePrice")
                      }
                      unit="€/kWh"
                      invalid={showErrors && !numberIsValid(form.tariffDetails?.[period]?.purchasePrice)}
                      error={showErrors && !numberIsValid(form.tariffDetails?.[period]?.purchasePrice) ? "Enter a valid non-negative price." : undefined}
                      placeholder={
                        period === "Off-peak"
                          ? "e.g. 0.1200"
                          : period === "Mid-peak"
                            ? "e.g. 0.1800"
                            : "e.g. 0.2500"
                      }
                    />

                    <ValidatedField
                      label="Selling price"
                      value={form.tariffDetails?.[period]?.sellingPrice || ""}
                      onChange={(value) =>
                        updateTariffDetail(period, value, "sellingPrice")
                      }
                      unit="€/kWh"
                      invalid={showErrors && !numberIsValid(form.tariffDetails?.[period]?.sellingPrice)}
                      error={showErrors && !numberIsValid(form.tariffDetails?.[period]?.sellingPrice) ? "Enter a valid non-negative price." : undefined}
                      placeholder={
                        period === "Off-peak"
                          ? "e.g. 0.0700"
                          : period === "Mid-peak"
                            ? "e.g. 0.0800"
                            : "e.g. 0.1000"
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {tariff === "Dynamic" && (
            <div className="dynamic-tariff-fields">
              <UploadRow
                title="Purchase price"
                file={buyFile}
                onFile={(file) => { setBuyFile(file); if (file) setDynamicPriceSource("upload"); }}
                templateUrl="/templates/price.csv"
                error={showErrors && invalidDynamicFiles && !buyFile ? "Upload the purchase-price CSV." : undefined}
              />

              <UploadRow
                title="Selling price"
                file={sellFile}
                onFile={(file) => { setSellFile(file); if (file) setDynamicPriceSource("upload"); }}
                templateUrl="/templates/price.csv"
                error={showErrors && invalidDynamicFiles && !sellFile ? "Upload the selling-price CSV." : undefined}
              />
              <button
                type="button"
                className={`button-secondary dynamic-example-button radio-card ${
                  dynamicPriceSource === "example" ? "selected" : ""
                }`}
                aria-pressed={dynamicPriceSource === "example"}
                onClick={() => {
                  if (dynamicPriceSource === "example") {
                    setDynamicPriceSource("upload");
                  } else {
                    setDynamicPriceSource("example");
                    setBuyFile(null);
                    setSellFile(null);
                  }
                }}
              >
                Use example prices (ESIOS 2023)
              </button>
            </div>
          )}
        </div>
      </SectionCard>
      <div className="form-actions">
        <button
          className="button-secondary"
          onClick={goBack}
        >
          Cancel
        </button>

        <span>
          {form.id && form.consumption
            ? "Form ready"
            : "ID and consumption data are required"}
        </span>

        <button
          className="button-primary"
          onClick={save}
        >
          Save
        </button>
      </div>
    </main>
  );
}

// ==================================================
// Prosumers overview page
// ==================================================

export default function ProsumersPage() {
  const navigate = useNavigate();
  const { prosumers, setProsumers } = useWizard();
  const [showErrors, setShowErrors] = useState(false);
  const { bulkProsumerFile, setBulkProsumerFile } = useWizard();
  const [bulkImportError, setBulkImportError] = useState("");

  // Populate the example community when this step is first opened and no members exist.
  useEffect(() => {
    const demoIds = ["P-01", "P-02", "P-03", "P-04", "P-05"];
    const isOldDemoData =
      prosumers.length === demoIds.length &&
      demoIds.every((id) => prosumers.some((prosumer) => prosumer.id === id)) &&
      prosumers.some((prosumer) =>
        typeof prosumer.consumption === "string" &&
        prosumer.consumption.toLowerCase().endsWith(".csv")
      );

    if (prosumers.length === 0 || isOldDemoData) {
      setProsumers(DEFAULT_PROSUMERS.map((prosumer) => ({ ...prosumer })));
    }
  }, []);

  // ------------------------------------------------
  // Community calculations
  // ------------------------------------------------

  const alpha = useMemo(() => {
    return prosumers.reduce(
      (sum, prosumer) =>
        sum + (Number(String(prosumer.alpha ?? "").replace(",", ".")) || 0),
      0
    );
  }, [prosumers]);

  const complete = prosumers.filter(
    (prosumer) => Boolean((prosumer.consumption || "").trim())
  ).length;

  const validAllocation = Math.abs(alpha - 1) < 0.001;
  const validProsumerRows = prosumers.every((prosumer, index) => {
    const numeric = key => {
      const value = String(prosumer[key] ?? "").trim().replace(",", ".");
      return value !== "" && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) && Number(value) >= 0;
    };
    const idsUnique = prosumers.every((other, otherIndex) => otherIndex === index || other.id !== prosumer.id);
    return Boolean(prosumer.id?.trim()) && idsUnique && numeric("alpha") && Number(String(prosumer.alpha).replace(",", ".")) <= 1 &&
      numeric("pv") && numeric("wind") && numeric("battery") && Boolean(prosumer.consumption?.trim());
  });
  const nextOverview = () => {
    setShowErrors(true);
    if (!prosumers.length || !validAllocation || !validProsumerRows) return false;
    navigate("/configure/alternatives");
  };

  // Update a field directly from the community table.
  const updateProsumer = (id, key, value) => {
    setProsumers((prev) =>
      prev.map((prosumer) =>
        prosumer.id === id ? { ...prosumer, [key]: value } : prosumer
      )
    );
  };



  // ------------------------------------------------
  // Prosumer actions
  // ------------------------------------------------

  const addProsumer = () => {
    navigate("/configure/prosumers/new");
  };

  const editProsumer = (id) => {
    navigate(`/configure/prosumers/${encodeURIComponent(id)}`);
  };

  const removeProsumer = (id) => {
    if (window.confirm(`Are you sure you want to delete ${id}?`)) {
      setProsumers((prev) =>
        prev.filter((prosumer) => prosumer.id !== id)
      );
    }
  };


  // ==================================================
  // Overview rendering
  // ==================================================

  return (
    <main className="page-width">
      <DataHeader
        step={3}
        title="Prosumers"
        description="Define each community member: consumption, installations and electricity tariff."
      />

      <StepProgress current={3} />

      {/* -------------------------------------------- */}
      {/* Community summary */}
      {/* -------------------------------------------- */}

      <div className="prosumer-summary-grid">
        <div className="prosumer-summary-card">
          <small>Members</small>
          <strong>{prosumers.length}</strong>
          <span>{complete} prosumers configured</span>
        </div>

        <div className="prosumer-summary-card">
          <small>Sum of α coefficients</small>
          <strong>{alpha.toFixed(2).replace(".", ",")}</strong>
          <span className={validAllocation ? "summary-valid" : "summary-invalid"}>
            {validAllocation ? "Allocation correct" : "Check the allocation"}
          </span>
        </div>
      </div>

      {/* -------------------------------------------- */}
      {/* Import prosumers */}
      {/* -------------------------------------------- */}

      <SectionCard
        title="Import all prosumers at once"
        description="Upload a CSV file containing the data for all community members."
      >
        <UploadRow
          title="Prosumer data · CSV file"
          file={bulkProsumerFile}
          onFile={async (file) => {
            setBulkProsumerFile(file || null);
            setBulkImportError("");
            if (!file) return;
            try {
              setProsumers(await parseProsumerImport(file));
            } catch (error) {
              setBulkImportError(error.message);
            }
          }}
          templateUrl="/templates/prosumer_configuration.csv"
        />
        {bulkImportError && <p className="field-error" role="alert">{bulkImportError}</p>}
      </SectionCard>

      {/* -------------------------------------------- */}
      {/* Community members table */}
      {/* -------------------------------------------- */}

      <SectionCard
        title="Community members"
        action={
          <button
            className="button-primary"
            onClick={addProsumer}
          >
            <Plus size={15} />
            Add prosumer
          </button>
        }
      >
        <div className="table-scroll prosumer-table-scroll">
          <table className="wizard-table prosumer-editable-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>SHARE (α)</th>
                <th>CONSUMPTION</th>
                <th>PV [kW]</th>
                <th>WIND [kW]</th>
                <th>BATTERY [kWh]</th>
                <th>TARIFF</th>
                <th>EDIT / DELETE</th>
              </tr>
            </thead>

            <tbody>
              {prosumers.map((prosumer) => (
                <tr key={prosumer.id}>
                  <td>
                    <input
                      className={`prosumer-inline-input prosumer-id-input ${showErrors && !prosumer.id?.trim() ? "input-invalid" : ""}`}
                      aria-label={`ID for ${prosumer.id}`}
                      value={prosumer.id}
                      onChange={(event) => updateProsumer(prosumer.id, "id", event.target.value)}
                    />
                  </td>

                  <td>
                    <input
                      className={`prosumer-inline-input prosumer-number-input ${showErrors && (!String(prosumer.alpha ?? "").trim() || !Number.isFinite(Number(String(prosumer.alpha).replace(",", "."))) || Number(String(prosumer.alpha).replace(",", ".")) < 0 || Number(String(prosumer.alpha).replace(",", ".")) > 1) ? "input-invalid" : ""}`}
                      aria-label={`Share for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.alpha ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "alpha", event.target.value)}
                    />
                  </td>

                  <td>
                    <span className={`prosumer-table-value ${!prosumer.consumption ? "value-missing" : prosumer.consumption.toLowerCase().endsWith(".csv") ? "value-file" : ""}`}>
                      {prosumer.consumption || "Consumption data missing"}
                    </span>
                  </td>

                  <td>
                    <input
                      className={`prosumer-inline-input prosumer-number-input ${showErrors && (!String(prosumer.pv ?? "").trim() || !Number.isFinite(Number(String(prosumer.pv).replace(",", "."))) || Number(String(prosumer.pv).replace(",", ".")) < 0) ? "input-invalid" : ""}`}
                      aria-label={`Solar PV for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.pv ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "pv", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={`prosumer-inline-input prosumer-number-input ${showErrors && (!String(prosumer.wind ?? "").trim() || !Number.isFinite(Number(String(prosumer.wind).replace(",", "."))) || Number(String(prosumer.wind).replace(",", ".")) < 0) ? "input-invalid" : ""}`}
                      aria-label={`Wind for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.wind ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "wind", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className={`prosumer-inline-input prosumer-number-input ${showErrors && (!String(prosumer.battery ?? "").trim() || !Number.isFinite(Number(String(prosumer.battery).replace(",", "."))) || Number(String(prosumer.battery).replace(",", ".")) < 0) ? "input-invalid" : ""}`}
                      aria-label={`Battery for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.battery ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "battery", event.target.value)}
                    />
                  </td>
                  <td>
                    <span className="prosumer-tariff-summary">
                      {prosumer.tariff || "Fixed"}
                    </span>
                  </td>

                  <td>
                    <div className="prosumer-row-actions">
                      <button
                        className="prosumer-detail-button"
                        title="Edit full prosumer details"
                        onClick={() => editProsumer(prosumer.id)}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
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
              ))}
            </tbody>
          </table>
        </div>

      </SectionCard>

      {/* -------------------------------------------- */}
      {/* Wizard navigation */}
      {/* -------------------------------------------- */}

      {showErrors && (!prosumers.length || !validAllocation || !validProsumerRows) && <p className="validation-summary" role="alert">Review the highlighted issues: each member needs a unique ID, valid non-negative numeric values, consumption data, and all α shares must add up to 1.00.</p>}
      <DataFooter
        step={3}
        status={
          complete === prosumers.length
            ? "Consumption data configured"
            : "Some consumption data is still missing"
        }
        detail={`Sum α = ${alpha.toFixed(2).replace(".", ",")}`}
        nextTo="/configure/alternatives"
        previousTo="/configure/community"
        onNext={nextOverview}
      />
    </main>
  );
}