import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Plus, Pencil, Trash2, Copy } from "lucide-react";

import { useWizard } from "../context/WizardContext";
import { Field, SectionCard, DataFooter, DataHeader, UploadRow, RadioCard } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { FileFormatGuide } from "../components/FileFormatGuide";
import { formatNumber } from "../utils/formatKpi";

const PROFILE_IDS = [
  "working_couple_2",
  "family_3_children_5",
  "couple_child_grandparents_5",
  "single_retiree_1",
  "retired_couple_2",
];

const TARIFF_IDS = ["fixed", "time_of_use", "dynamic"];

const PROSUMER_SORT_KEYS = [
  ["id", "id"],
  ["alpha", "alpha"],
  ["consumption", "consumption"],
  ["pv", "pv"],
  ["wind", "wind"],
  ["battery", "battery"],
  ["tariff", "tariff"],
];

const PERIODS = [
  { id: "offPeak", placeholderBuy: "0.1200", placeholderSell: "0.0700" },
  { id: "midPeak", placeholderBuy: "0.1800", placeholderSell: "0.0800" },
  { id: "peak", placeholderBuy: "0.2500", placeholderSell: "0.1000" },
];

const CSV_HEADERS = ["Prosumer ID", "alpha", "pw_pv", "pw_wt", "ic_B", "tariff"];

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
  periods: Object.fromEntries(
    PERIODS.map(({ id }) => [
      id,
      {
        purchasePrice: values[id]?.purchasePrice ?? "",
        sellingPrice: values[id]?.sellingPrice ?? "",
      },
    ])
  ),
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
  return (
    normalized !== "" &&
    /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) &&
    Number(normalized) >= min &&
    Number(normalized) <= max
  );
}

function validateCsvFileKey(file) {
  if (!file) return "";
  if (!file.name.toLowerCase().endsWith(".csv")) return "validation.csvOnly";
  if (file.size === 0) return "validation.csvEmpty";
  return "";
}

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

async function parseProsumerImport(file, t) {
  const lines = (await file.text())
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim());

  if (lines.length === 0) {
    throw new Error(t("wizard.prosumers.importErrors.headers", { headers: CSV_HEADERS.join("; ") }));
  }

  const headerLine = lines[0];
  const delimiter = headerLine.split(";").length > headerLine.split(",").length ? ";" : ",";
  const rows = lines.map((line) => parseCsvRow(line, delimiter));

  if (rows.length < 2 || rows[0].join("|") !== CSV_HEADERS.join("|")) {
    throw new Error(t("wizard.prosumers.importErrors.headers", { headers: CSV_HEADERS.join(delimiter) }));
  }

  if (rows.length - 1 > 1000) {
    throw new Error(t("wizard.prosumers.importErrors.maxRows"));
  }

  const imported = rows.slice(1).map((row, index) => {
    const rowNumber = index + 2;
    if (row.length !== CSV_HEADERS.length) {
      throw new Error(t("wizard.prosumers.importErrors.columns", { row: rowNumber, count: CSV_HEADERS.length }));
    }

    const [id, alpha, pv, wind, battery, tariffCode] = row;
    const numbers = [alpha, pv, wind, battery];

    if (!id || !["1", "2", "3"].includes(tariffCode)) {
      throw new Error(t("wizard.prosumers.importErrors.idOrTariff", { row: rowNumber }));
    }
    if (numbers.some((value) => !isValidNumber(value))) {
      throw new Error(t("wizard.prosumers.importErrors.numeric", { row: rowNumber }));
    }
    if (!isValidNumber(alpha, 0, 1)) {
      throw new Error(t("wizard.prosumers.importErrors.alpha", { row: rowNumber }));
    }

    return {
      uid: createUid(),
      id,
      alpha: normalizeDecimal(alpha),
      consumption: {
        source: "profile",
        profileId: PROFILE_IDS[index % PROFILE_IDS.length],
        file: null,
      },
      pv: normalizeDecimal(pv),
      wind: normalizeDecimal(wind),
      battery: normalizeDecimal(battery),
      tariff:
        tariffCode === "1"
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
    throw new Error(t("wizard.prosumers.importErrors.duplicates"));
  }

  return imported;
}

export function ProsumerFormPage() {
  const { t } = useTranslation();
  const { uid } = useParams();
  const navigate = useNavigate();

  const { prosumers, setProsumers } = useWizard();
  const existing = uid ? prosumers.find((prosumer) => prosumer.uid === uid) : null;

  const [form, setForm] = useState(() => (existing ? { ...existing } : createInitialForm()));
  const [tariffType, setTariffType] = useState(existing?.tariff?.type || "fixed");
  const [tariffDrafts, setTariffDrafts] = useState(() => ({
    fixed: existing?.tariff?.type === "fixed" ? { ...existing.tariff } : createFixedTariff(),
    time_of_use:
      existing?.tariff?.type === "time_of_use"
        ? {
            ...existing.tariff,
            periods: Object.fromEntries(
              PERIODS.map(({ id: periodId }) => [periodId, { ...existing.tariff.periods[periodId] }])
            ),
          }
        : createTimeOfUseTariff(),
    dynamic: existing?.tariff?.type === "dynamic" ? { ...existing.tariff } : createDynamicTariff(),
  }));
  const [showErrors, setShowErrors] = useState(false);
  const [fileErrorKeys, setFileErrorKeys] = useState({});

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
    const errorKey = validateCsvFileKey(file);
    setFileErrorKeys((prev) => ({ ...prev, [kind]: errorKey }));
    onValid(errorKey ? null : file);
  };

  const fillDefaults = () => {
    setForm((current) => ({
      uid: current.uid || createUid(),
      id: existing ? current.id : getNextProsumerId(prosumers),
      alpha: "0.200",
      consumption: { source: "profile", profileId: PROFILE_IDS[0], file: null },
      pv: "3.00",
      wind: "2.00",
      battery: "5.00",
    }));
    setTariffType("fixed");
    setTariffDrafts((current) => ({
      ...current,
      fixed: createFixedTariff("0.1750", "0.0750"),
    }));
    setFileErrorKeys({});
    setShowErrors(false);
  };

  const normalizedId = String(form.id ?? "").trim();
  const duplicateId = prosumers.some((other) => other.id === normalizedId && other.uid !== uid);
  const invalidId = !normalizedId || duplicateId;
  const invalidAlpha = !isValidNumber(form.alpha, 0, 1);
  const invalidPv = !isValidNumber(form.pv);
  const invalidWind = !isValidNumber(form.wind);
  const invalidBattery = !isValidNumber(form.battery);

  const invalidConsumption =
    form.consumption.source === "profile"
      ? !form.consumption.profileId
      : !form.consumption.file || Boolean(fileErrorKeys.consumption);

  const priceValues =
    tariffType === "fixed"
      ? [activeTariff.purchasePrice, activeTariff.sellingPrice]
      : tariffType === "time_of_use"
        ? PERIODS.flatMap(({ id: periodId }) => [
            activeTariff.periods[periodId].purchasePrice,
            activeTariff.periods[periodId].sellingPrice,
          ])
        : [];

  const invalidPrices = priceValues.some((value) => !isValidNumber(value));
  const invalidDynamicFiles =
    tariffType === "dynamic" &&
    activeTariff.priceSource === "custom" &&
    (!activeTariff.purchaseFile ||
      !activeTariff.sellingFile ||
      Boolean(fileErrorKeys.purchase) ||
      Boolean(fileErrorKeys.selling));

  const goBack = () => navigate("/configure/prosumers");

  const save = () => {
    setShowErrors(true);

    if (
      invalidId || invalidAlpha || invalidPv || invalidWind || invalidBattery ||
      invalidConsumption || invalidPrices || invalidDynamicFiles
    ) return;

    const savedProsumer = {
      ...form,
      uid: existing ? existing.uid : form.uid || createUid(),
      id: normalizedId,
      tariff: activeTariff,
    };

    setProsumers((current) =>
      uid
        ? current.map((prosumer) => (prosumer.uid === uid ? savedProsumer : prosumer))
        : [...current, savedProsumer]
    );

    goBack();
  };

  return (
    <main className="page-width">
      <Link className="results-back-link" to="/configure/prosumers">
        {t("wizard.prosumerForm.back")}
      </Link>

      <DataHeader
        eyebrow=""
        title={existing ? t("wizard.prosumerForm.editTitle") : t("wizard.prosumerForm.addTitle")}
        description={existing ? t("wizard.prosumerForm.editDesc") : t("wizard.prosumerForm.addDesc")}
        action={
          <button type="button" className="button-secondary" onClick={fillDefaults}>
            {t("common.fillDefaults")}
          </button>
        }
      />
      <StepProgress current={3} />

      <SectionCard
        title={t("wizard.prosumerForm.idShareTitle")}
        description={t("wizard.prosumerForm.idShareDesc")}
      >
        <div className="wizard-fields two-cols">
          <Field
            label={t("wizard.prosumerForm.prosumerId")}
            type="text"
            value={form.id}
            onChange={(value) => updateForm("id", value)}
            placeholder={t("wizard.community.example", { value: getNextProsumerId(prosumers) })}
            error={
              showErrors && invalidId
                ? duplicateId
                  ? t("validation.duplicateId")
                  : t("validation.enterProsumerId")
                : ""
            }
          />
          <Field
            label={t("wizard.prosumerForm.alphaLabel")}
            value={form.alpha}
            onChange={(value) => updateForm("alpha", value)}
            placeholder={t("wizard.community.example", { value: "0.200" })}
            min="0"
            max="1"
            error={showErrors && invalidAlpha ? t("validation.between0and1") : ""}
          />
        </div>
      </SectionCard>

      <SectionCard
        title={t("wizard.prosumerForm.consumptionTitle")}
        description={t("wizard.prosumerForm.consumptionDesc")}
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
              setFileErrorKeys((prev) => ({ ...prev, consumption: "" }));
            }}
            title={t("wizard.prosumerForm.defaultProfileTitle")}
            description={t("wizard.prosumerForm.defaultProfileDesc")}
          />
          <RadioCard
            name="consumptionSource"
            value="file"
            selected={form.consumption.source === "file"}
            onChange={() =>
              updateForm("consumption", {
                source: "file",
                profileId: null,
                file: form.consumption.file,
              })
            }
            title={t("wizard.data.customTitle")}
            description={t("wizard.prosumerForm.customConsumptionDesc")}
          />
        </div>

        {showErrors && invalidConsumption && form.consumption.source === "profile" && (
          <p className="field-error">{t("validation.chooseProfile")}</p>
        )}

        {form.consumption.source === "profile" ? (
          <div className="profile-grid">
            {PROFILE_IDS.map((profileId) => (
              <button
                type="button"
                key={profileId}
                className={`profile-option ${form.consumption.profileId === profileId ? "selected" : ""}`}
                onClick={() => updateConsumption({ profileId })}
              >
                {t(`profiles.${profileId}`)}
              </button>
            ))}
          </div>
        ) : (
          <>
            <UploadRow
              title={t("wizard.prosumerForm.hourlyConsumption")}
              file={form.consumption.file}
              onFile={(file) =>
                handleFileSelect("consumption", file, (validFile) =>
                  updateConsumption({ file: validFile })
                )
              }
              templateUrl="/templates/consumption.csv"
              error={
                fileErrorKeys.consumption
                  ? t(fileErrorKeys.consumption)
                  : showErrors && !form.consumption.file
                    ? t("wizard.prosumerForm.consumptionFileError")
                    : ""
              }
            />
            <FileFormatGuide preset="consumption" />
          </>
        )}
      </SectionCard>

      <SectionCard
        title={t("wizard.prosumerForm.installationsTitle")}
        description={t("wizard.prosumerForm.installationsDesc")}
      >
        <div className="wizard-fields three-cols">
          <Field
            label={t("common.solarPv")}
            value={form.pv}
            onChange={(value) => updateForm("pv", value)}
            unit="kW"
            placeholder={t("wizard.community.example", { value: "3.00" })}
            error={showErrors && invalidPv ? t("validation.nonNegative") : ""}
          />
          <Field
            label={t("common.wind")}
            value={form.wind}
            onChange={(value) => updateForm("wind", value)}
            unit="kW"
            placeholder={t("wizard.community.example", { value: "2.00" })}
            error={showErrors && invalidWind ? t("validation.nonNegative") : ""}
          />
          <Field
            label={t("common.battery")}
            value={form.battery}
            onChange={(value) => updateForm("battery", value)}
            unit="kWh"
            placeholder={t("wizard.community.example", { value: "5.00" })}
            error={showErrors && invalidBattery ? t("validation.nonNegative") : ""}
          />
        </div>
      </SectionCard>

      <SectionCard
        title={t("wizard.prosumerForm.tariffTitle")}
        description={t("wizard.prosumerForm.tariffDesc")}
      >
        <div className="tariff-options">
          {TARIFF_IDS.map((id) => (
            <RadioCard
              key={id}
              name="tariffType"
              value={id}
              selected={tariffType === id}
              onChange={setTariffType}
              title={t(`tariffs.${id}.label`)}
              description={t(`tariffs.${id}.description`)}
            />
          ))}
        </div>

        <div className="tariff-details">
          {tariffType === "fixed" && (
            <div className="wizard-fields two-cols">
              <Field
                label={t("wizard.prosumerForm.purchasePrice")}
                value={activeTariff.purchasePrice}
                onChange={(value) => updateTariff({ purchasePrice: value })}
                unit="€/kWh"
                placeholder={t("wizard.community.example", { value: "0.1800" })}
                error={
                  showErrors && !isValidNumber(activeTariff.purchasePrice)
                    ? t("validation.nonNegative")
                    : ""
                }
              />
              <Field
                label={t("wizard.prosumerForm.sellingPrice")}
                value={activeTariff.sellingPrice}
                onChange={(value) => updateTariff({ sellingPrice: value })}
                unit="€/kWh"
                placeholder={t("wizard.community.example", { value: "0.0800" })}
                error={
                  showErrors && !isValidNumber(activeTariff.sellingPrice)
                    ? t("validation.nonNegative")
                    : ""
                }
              />
            </div>
          )}

          {tariffType === "time_of_use" && (
            <div className="tariff-periods">
              {PERIODS.map((period) => {
                const prices = activeTariff.periods[period.id];

                return (
                  <div className="tariff-period" key={period.id}>
                    <h4>{t(`tariffs.periods.${period.id}`)}</h4>
                    <div className="wizard-fields">
                      <Field
                        label={t("wizard.prosumerForm.purchasePrice")}
                        value={prices.purchasePrice}
                        onChange={(value) =>
                          updatePeriodPrice(period.id, "purchasePrice", value)
                        }
                        unit="€/kWh"
                        placeholder={t("wizard.community.example", {
                          value: period.placeholderBuy,
                        })}
                        error={
                          showErrors && !isValidNumber(prices.purchasePrice)
                            ? t("validation.nonNegative")
                            : ""
                        }
                      />
                      <Field
                        label={t("wizard.prosumerForm.sellingPrice")}
                        value={prices.sellingPrice}
                        onChange={(value) =>
                          updatePeriodPrice(period.id, "sellingPrice", value)
                        }
                        unit="€/kWh"
                        placeholder={t("wizard.community.example", {
                          value: period.placeholderSell,
                        })}
                        error={
                          showErrors && !isValidNumber(prices.sellingPrice)
                            ? t("validation.nonNegative")
                            : ""
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tariffType === "dynamic" && (
            <div className="dynamic-tariff-fields">
              <h4>{t("wizard.prosumerForm.hourlyPriceSource")}</h4>
              <div className="source-options">
                <RadioCard
                  name="dynamicPriceSource"
                  value="example"
                  selected={activeTariff.priceSource === "example"}
                  onChange={() => {
                    updateTariff({ priceSource: "example" });
                    setFileErrorKeys((prev) => ({ ...prev, purchase: "", selling: "" }));
                  }}
                  title={t("wizard.prosumerForm.defaultPricesTitle")}
                  description={t("wizard.prosumerForm.defaultPricesDesc")}
                />
                <RadioCard
                  name="dynamicPriceSource"
                  value="custom"
                  selected={activeTariff.priceSource === "custom"}
                  onChange={() => updateTariff({ priceSource: "custom" })}
                  title={t("wizard.data.customTitle")}
                  description={t("wizard.prosumerForm.customPricesDesc")}
                />
              </div>

              {activeTariff.priceSource === "custom" && (
                <>
                  <UploadRow
                    title={t("wizard.prosumerForm.hourlyPurchase")}
                    file={activeTariff.purchaseFile}
                    onFile={(file) =>
                      handleFileSelect("purchase", file, (validFile) =>
                        updateTariff({ priceSource: "custom", purchaseFile: validFile })
                      )
                    }
                    templateUrl="/templates/buying_price.csv"
                    error={
                      fileErrorKeys.purchase
                        ? t(fileErrorKeys.purchase)
                        : showErrors && !activeTariff.purchaseFile
                          ? t("wizard.prosumerForm.purchaseFileError")
                          : ""
                    }
                  />
                  <UploadRow
                    title={t("wizard.prosumerForm.hourlySelling")}
                    file={activeTariff.sellingFile}
                    onFile={(file) =>
                      handleFileSelect("selling", file, (validFile) =>
                        updateTariff({ priceSource: "custom", sellingFile: validFile })
                      )
                    }
                    templateUrl="/templates/selling_price.csv"
                    error={
                      fileErrorKeys.selling
                        ? t(fileErrorKeys.selling)
                        : showErrors && !activeTariff.sellingFile
                          ? t("wizard.prosumerForm.sellingFileError")
                          : ""
                    }
                  />
                  <FileFormatGuide preset="price" />
                </>
              )}
            </div>
          )}
        </div>
      </SectionCard>

      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={goBack}>
          {t("common.cancel")}
        </button>
        <button type="button" className="button-primary" onClick={save}>
          {t("common.save")}
        </button>
      </div>
    </main>
  );
}

export default function ProsumersPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const {
    prosumers, setProsumers,
    bulkProsumerFile, setBulkProsumerFile,
    prosumerExamplesLoaded, setProsumerExamplesLoaded,
  } = useWizard();

  const [showErrors, setShowErrors] = useState(false);
  const [bulkImportError, setBulkImportError] = useState("");
  const [bulkImportCount, setBulkImportCount] = useState(null);
  const [prosumerSort, setProsumerSort] = useState({ key: null, direction: "asc" });

  useEffect(() => {
    if (!prosumerExamplesLoaded) {
      if (prosumers.length === 0) {
        setProsumers(DEFAULT_PROSUMERS.map((prosumer) => ({ ...prosumer, uid: createUid() })));
      }
      setProsumerExamplesLoaded(true);
    }
  }, [prosumerExamplesLoaded, prosumers.length, setProsumerExamplesLoaded, setProsumers]);

  const alphaTotal = prosumers.reduce(
    (total, prosumer) =>
      total +
      (isValidNumber(prosumer.alpha)
        ? Number(String(prosumer.alpha).trim().replace(",", "."))
        : 0),
    0
  );

  const allocationIsValid = Math.abs(alphaTotal - 1) < 1e-6;
  const formattedAlpha = formatNumber(alphaTotal, 2, i18n.language);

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
              : prosumer.consumption.profileId
                ? t(`profiles.${prosumer.consumption.profileId}`)
                : "";
          }
          if (prosumerSort.key === "tariff") {
            return prosumer.tariff?.type ? t(`tariffs.${prosumer.tariff.type}.label`) : "";
          }
          return prosumer.id;
        };
        const aValue = getSortValue(a);
        const bValue = getSortValue(b);
        if (aValue === null || bValue === null) {
          return aValue === bValue ? 0 : aValue === null ? 1 : -1;
        }
        const result =
          typeof aValue === "number"
            ? aValue - bValue
            : String(aValue).localeCompare(String(bValue), undefined, {
                numeric: true,
                sensitivity: "base",
              });
        return prosumerSort.direction === "asc" ? result : -result;
      })
    : prosumers;

  const prosumersAreValid = prosumers.every((prosumer, index) => {
    const uniqueId = prosumers.every(
      (other, otherIndex) => otherIndex === index || other.id !== prosumer.id
    );
    const validConsumption =
      prosumer.consumption.source === "profile"
        ? Boolean(prosumer.consumption.profileId)
        : Boolean(prosumer.consumption.file);

    return (
      Boolean(String(prosumer.id ?? "").trim()) &&
      uniqueId &&
      isValidNumber(prosumer.alpha, 0, 1) &&
      isValidNumber(prosumer.pv) &&
      isValidNumber(prosumer.wind) &&
      isValidNumber(prosumer.battery) &&
      validConsumption
    );
  });

  const goToNextStep = () => {
    setShowErrors(true);
    if (!prosumers.length || !allocationIsValid || !prosumersAreValid) return false;
    return true;
  };

  const updateProsumer = (uid, field, value) => {
    const nextValue = field === "id" ? value : normalizeDecimal(value);
    setProsumers((current) =>
      current.map((prosumer) =>
        prosumer.uid === uid ? { ...prosumer, [field]: nextValue } : prosumer
      )
    );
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
        tariff:
          targetProsumer.tariff?.type === "time_of_use"
            ? {
                ...targetProsumer.tariff,
                periods: Object.fromEntries(
                  PERIODS.map(({ id: periodId }) => [
                    periodId,
                    { ...targetProsumer.tariff.periods[periodId] },
                  ])
                ),
              }
            : targetProsumer.tariff
              ? { ...targetProsumer.tariff }
              : targetProsumer.tariff,
      };

      return [...current.slice(0, sourceIndex + 1), copy, ...current.slice(sourceIndex + 1)];
    });
  };

  const importProsumers = async (file) => {
    setBulkImportError("");
    setBulkImportCount(null);
    if (!file) {
      setBulkProsumerFile(null);
      return;
    }

    const fileErrorKey = validateCsvFileKey(file);
    if (fileErrorKey) {
      setBulkProsumerFile(null);
      setBulkImportError(t(fileErrorKey));
      return;
    }

    try {
      const imported = await parseProsumerImport(file, t);
      setBulkProsumerFile(file);
      setProsumers(imported);
      setShowErrors(false);
      setBulkImportCount(imported.length);
    } catch (error) {
      setBulkProsumerFile(null);
      setBulkImportError(error.message || t("wizard.prosumers.importErrors.generic"));
    }
  };

  return (
    <main className="page-width">
      <DataHeader
        step={3}
        title={t("wizard.prosumers.title")}
        description={t("wizard.prosumers.description")}
      />
      <StepProgress current={3} />

      <div className="prosumer-summary-grid">
        <div className="prosumer-summary-card">
          <small>{t("wizard.prosumers.members")}</small>
          <strong>{prosumers.length}</strong>
          <span>
            {prosumers.length === 1
              ? t("wizard.prosumers.memberConfigured")
              : t("wizard.prosumers.membersConfigured")}
          </span>
        </div>
        <div
          className={`prosumer-summary-card ${
            !allocationIsValid ? (showErrors ? "allocation-error" : "allocation-warning") : ""
          }`}
        >
          <small>{t("wizard.prosumers.totalShare")}</small>
          <strong>{formattedAlpha}</strong>
          <span
            className={
              allocationIsValid ? "summary-valid" : showErrors ? "summary-error" : "summary-invalid"
            }
          >
            {allocationIsValid
              ? t("wizard.prosumers.validAllocation")
              : t("wizard.prosumers.mustEqualOne")}
          </span>
        </div>
      </div>

      <SectionCard
        title={t("wizard.prosumers.importTitle")}
        description={t("wizard.prosumers.importDesc")}
      >
        <UploadRow
          title={t("wizard.prosumers.importRow")}
          file={bulkProsumerFile}
          onFile={importProsumers}
          templateUrl="/templates/prosumers.csv"
          error={bulkImportError}
        />
        {bulkImportCount !== null && (
          <p className="import-success-message" role="status">
            {t("wizard.prosumers.importSuccess", { count: bulkImportCount })}
          </p>
        )}
        <FileFormatGuide preset="prosumers" />
      </SectionCard>

      <SectionCard
        title={t("wizard.prosumers.tableTitle")}
        description={t("wizard.prosumers.tableDesc")}
        action={
          <button
            type="button"
            className="button-primary"
            onClick={() => navigate("/configure/prosumers/new")}
          >
            <Plus size={15} />
            {t("wizard.prosumers.addProsumer")}
          </button>
        }
      >
        <div className="table-scroll prosumer-table-scroll">
          <table className="wizard-table prosumer-editable-table">
            <thead>
              <tr>
                {PROSUMER_SORT_KEYS.map(([colKey, sortKey]) => {
                  const label = t(`wizard.prosumers.columns.${colKey}`);
                  return (
                    <th key={sortKey}>
                      <div className="table-sort-heading">
                        <span>{label}</span>
                        <span className="table-sort-triangles">
                          <button
                            type="button"
                            className={`table-sort-triangle${prosumerSort.key === sortKey && prosumerSort.direction === "asc" ? " is-active" : ""}`}
                            title={t("wizard.prosumers.sortAsc", { label })}
                            onClick={() => setProsumerSort({ key: sortKey, direction: "asc" })}
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            className={`table-sort-triangle${prosumerSort.key === sortKey && prosumerSort.direction === "desc" ? " is-active" : ""}`}
                            title={t("wizard.prosumers.sortDesc", { label })}
                            onClick={() => setProsumerSort({ key: sortKey, direction: "desc" })}
                          >
                            ▼
                          </button>
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th>{t("wizard.prosumers.columns.actions")}</th>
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
                          ? prosumer.consumption.file?.name || t("wizard.prosumers.noFileSelected")
                          : prosumer.consumption.profileId
                            ? t(`profiles.${prosumer.consumption.profileId}`)
                            : t("wizard.prosumers.chooseProfile")}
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
                        {prosumer.tariff?.type
                          ? t(`tariffs.${prosumer.tariff.type}.label`)
                          : t("tariffs.notConfigured")}
                      </span>
                    </td>
                    <td>
                      <div className="prosumer-row-actions">
                        <button
                          type="button"
                          className="prosumer-copy-button"
                          title={t("wizard.prosumers.duplicateTitle")}
                          onClick={() => duplicateProsumer(prosumer.uid)}
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-detail-button"
                          title={t("wizard.prosumers.editTitle")}
                          onClick={() =>
                            navigate(`/configure/prosumers/edit/${encodeURIComponent(prosumer.uid)}`)
                          }
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="prosumer-delete-button"
                          title={t("wizard.prosumers.deleteTitle")}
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
        <p className="validation-summary">{t("wizard.prosumers.validationSummary")}</p>
      )}

      <DataFooter
        step={3}
        status={t("wizard.prosumers.status", {
          count: prosumers.length,
          label:
            prosumers.length === 1
              ? t("wizard.prosumers.member")
              : t("wizard.prosumers.membersLower"),
          alpha: formattedAlpha,
        })}
        detail={
          prosumers.length > 0 && allocationIsValid && prosumersAreValid
            ? t("wizard.prosumers.nextStep")
            : t("wizard.prosumers.invalidDetail")
        }
        nextTo="/configure/alternatives"
        previousTo="/configure/community"
        onNext={goToNextStep}
      />
    </main>
  );
}
