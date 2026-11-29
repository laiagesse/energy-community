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

export function ProsumerFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { prosumers, setProsumers } = useWizard();

  const existing = prosumers.find((prosumer) => prosumer.id === id);

  // Form state
  const [form, setForm] = useState(() =>
    existing ? { ...existing } : createInitialForm(prosumers)
  );
  const [consumptionSource, setConsumptionSource] = useState(
    form.consumption?.endsWith(".csv") ? "csv" : "profile"
  );
  const [tariff, setTariff] = useState(form.tariff || "Dynamic");

  // Uploaded files
  const [consumptionFile, setConsumptionFile] = useState(null);
  const [buyFile, setBuyFile] = useState(null);
  const [sellFile, setSellFile] = useState(null);

  const [dynamicPriceSource, setDynamicPriceSource] = useState(
    form.tariffDetails?.priceSource || "ESIOS 2023"
  );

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
    setDynamicPriceSource("ESIOS 2023");
    setTariff("Time-of-use");
  };

  const goBack = () => {
    navigate("/configure/prosumers");
  };

  // ------------------------------------------------
  // Save prosumer
  // ------------------------------------------------

  const save = () => {
    if (
      !form.id.trim() ||
      (!(form.consumption || "").trim() && !consumptionFile)
    ) {
      window.alert(
        "Enter an ID and select a profile or upload a consumption file."
      );
      return;
    }

    const saved = {
      ...form,
      consumption: consumptionFile?.name || form.consumption,
      tariff,
      tariffDetails: {
        ...form.tariffDetails,
        dynamicSource: tariff === "Dynamic" ? dynamicPriceSource : form.tariffDetails?.dynamicSource,
        buyFile: tariff === "Dynamic" && dynamicPriceSource === "upload" ? buyFile?.name : undefined,
        sellFile: tariff === "Dynamic" && dynamicPriceSource === "upload" ? sellFile?.name : undefined,
      },
    };

    setProsumers((prev) =>
      existing
        ? prev.map((prosumer) => (prosumer.id === id ? saved : prosumer))
        : [...prev, saved]
    );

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
        <Field
          label="Prosumer ID"
          type="text"
          value={form.id}
          onChange={(value) => update("id", value)}
          placeholder={`e.g. P-${String(prosumers.length + 1).padStart(2, "0")}`}
        />

          <Field
            label="Share of community installations (α)"
            value={form.alpha}
            onChange={(value) => update("alpha", value)}
            placeholder="e.g. 0.200"
            min="0"
            max="1"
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
            onChange={setConsumptionSource}
            title="Example profile"
            description="Real profiles of 1 year."
          />

          <RadioCard
            name="consumptionSource"
            value="csv"
            selected={consumptionSource === "csv"}
            onChange={setConsumptionSource}
            title="Upload my CSV"
            description="Upload your own hourly consumption data."
          />
        </div>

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
          />
        )}
      </SectionCard>

      <SectionCard
        title="Individual installations"
        description="Actual installed capacity for this prosumer."
      >
        <div className="wizard-fields three-cols">
          <Field
            label="Solar PV"
            value={form.pv}
            onChange={(value) => update("pv", value)}
            unit="kW"
            placeholder="e.g. 3.00"
          />

          <Field
            label="Wind"
            value={form.wind}
            onChange={(value) => update("wind", value)}
            unit="kW"
            placeholder="e.g. 2.00"
          />

          <Field
            label="Battery"
            value={form.battery}
            onChange={(value) => update("battery", value)}
            unit="kWh"
            placeholder="e.g. 5.00"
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
              <Field
                label="Purchase price"
                value={form.tariffDetails?.buy || ""}
                onChange={(value) => updateTariffDetail("buy", value)}
                unit="€/kWh"
                placeholder="e.g. 0.1800"
              />

              <Field
                label="Selling price"
                value={form.tariffDetails?.sell || ""}
                onChange={(value) => updateTariffDetail("sell", value)}
                unit="€/kWh"
                placeholder="e.g. 0.0800"
              />
            </div>
          )}

          {tariff === "Time-of-use" && (
            <div className="tariff-periods">
              {periods.map((period) => (
                <div className="tariff-period" key={period}>
                  <h4>{period}</h4>

                  <div className="wizard-fields two-cols">
                    <Field
                      label="Purchase price"
                      value={form.tariffDetails?.[period]?.purchasePrice || ""}
                      onChange={(value) =>
                        updateTariffDetail(period, value, "purchasePrice")
                      }
                      unit="€/kWh"
                      placeholder={
                        period === "Off-peak"
                          ? "e.g. 0.1200"
                          : period === "Mid-peak"
                            ? "e.g. 0.1800"
                            : "e.g. 0.2500"
                      }
                    />

                    <Field
                      label="Selling price"
                      value={form.tariffDetails?.[period]?.sellingPrice || ""}
                      onChange={(value) =>
                        updateTariffDetail(period, value, "sellingPrice")
                      }
                      unit="€/kWh"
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
              />

              <UploadRow
                title="Selling price"
                file={sellFile}
                onFile={(file) => { setSellFile(file); if (file) setDynamicPriceSource("upload"); }}
              />

              <button
                type="button"
                className={`button-secondary dynamic-example-button ${
                  dynamicPriceSource === "example" ? "selected" : ""
                }`}
                onClick={() => {
                  setDynamicPriceSource("example");
                  setBuyFile(null);
                  setSellFile(null);
                }}
              >
                Use example prices (ESIOS 2023)
              </button>
            </div>
          )}
        </div>
      </SectionCard>


      {/* -------------------------------------------- */}
      {/* Form actions */}
      {/* -------------------------------------------- */}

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
  const [bulkCSVFile, setBulkCSVFile] = useState(null);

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
          file={bulkCSVFile}
          onFile={(file) => {
            setBulkCSVFile(file || null);
            if (file) {
              window.alert(`File selected: ${file.name}. Import will be connected to the backend.`);
            }
          }}
        />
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
                      className="prosumer-inline-input prosumer-id-input"
                      aria-label={`ID for ${prosumer.id}`}
                      value={prosumer.id}
                      onChange={(event) => updateProsumer(prosumer.id, "id", event.target.value)}
                    />
                  </td>

                  <td>
                    <input
                      className="prosumer-inline-input prosumer-number-input"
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
                      className="prosumer-inline-input prosumer-number-input"
                      aria-label={`Solar PV for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.pv ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "pv", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="prosumer-inline-input prosumer-number-input"
                      aria-label={`Wind for ${prosumer.id}`}
                      inputMode="decimal"
                      value={prosumer.wind ?? ""}
                      onChange={(event) => updateProsumer(prosumer.id, "wind", event.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      className="prosumer-inline-input prosumer-number-input"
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
        disabled={
          !prosumers.length ||
          !validAllocation ||
          complete !== prosumers.length
        }
      />
    </main>
  );
}