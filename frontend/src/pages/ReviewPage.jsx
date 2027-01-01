import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Lock, Pencil, Sun, Wind, BatteryCharging } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import {
  SectionCard,
  DataFooter,
  DataHeader,
  Field,
} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { api } from "../api/api";

const MONTH_IDS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

const P2P_RULE_ORDER = ["market", "one-price", "social", "environmental"];

function formatDuration(totalMinutes) {
  if (totalMinutes === 0) return "0 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export default function ReviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const {
    data,
    community,
    prosumers,
    alternatives,
    simulationName,
    setSimulationName,
    resetWizard,
  } = useWizard();

  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedMonthsSet = new Set(alternatives?.selectedMonths ?? []);
  const orderedMonths = [...selectedMonthsSet].sort(
    (a, b) => MONTH_IDS.indexOf(a) - MONTH_IDS.indexOf(b)
  );

  const rawSelectedP2P = alternatives?.selectedP2P ?? [];
  const communityRule = community?.p2pRule;
  const effectiveSelectedP2P =
    communityRule && !rawSelectedP2P.includes(communityRule)
      ? [communityRule, ...rawSelectedP2P]
      : rawSelectedP2P;

  const orderedSelectedP2P = [...new Set(effectiveSelectedP2P)].sort((a, b) => {
    if (a === communityRule) return -1;
    if (b === communityRule) return 1;
    return P2P_RULE_ORDER.indexOf(a) - P2P_RULE_ORDER.indexOf(b);
  });

  const scenariosCount = orderedMonths.length * orderedSelectedP2P.length;
  const estimatedMinutes = scenariosCount * 2;
  const canRun = prosumers.length > 0 && scenariosCount > 0;

  const isDefaultData = (data.source || "example") === "example";
  const solarDatasetLabel = isDefaultData
    ? t("wizard.review.defaultLabel")
    : data.solarFile?.name || t("wizard.review.noFileUploaded");
  const windDatasetLabel = isDefaultData
    ? t("wizard.review.defaultLabel")
    : data.windFile?.name || t("wizard.review.noFileUploaded");

  const formatConsumption = (consumption) => {
    if (consumption?.source === "profile") {
      return consumption.profileId
        ? t(`profiles.${consumption.profileId}`, { defaultValue: t("wizard.review.profileNotSelected") })
        : t("wizard.review.profileNotSelected");
    }
    if (consumption?.source === "file") {
      return consumption.file?.name || t("wizard.prosumers.noFileSelected");
    }
    return t("wizard.review.pending");
  };

  const formatTariff = (tariff) => {
    if (!tariff?.type) return t("tariffs.notConfigured");
    return t(`tariffs.${tariff.type}.label`, { defaultValue: t("tariffs.notConfigured") });
  };

  const simulate = async () => {
    if (!canRun) {
      setSubmitError(
        prosumers.length === 0
          ? t("wizard.review.errorNoProsumers")
          : t("wizard.review.errorNoScenarios")
      );
      return false;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const { simulation_id: simulationId } = await api.startSimulation({
        simulationName,
        data,
        community,
        prosumers,
        alternatives: {
          ...alternatives,
          selectedP2P: orderedSelectedP2P,
        },
      });
      resetWizard();
      navigate(`/results?simulation=${encodeURIComponent(simulationId)}`);
      return false;
    } catch (error) {
      setSubmitError(error.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="page-width review-page">
      <DataHeader
        step={5}
        title={t("wizard.review.title")}
        description={t("wizard.review.description")}
      />
      <StepProgress current={5} />

      <div className="review-top-grid">
        <SectionCard
          title={t("wizard.review.idTitle")}
          description={t("wizard.review.idDesc")}
        >
          <div className="wizard-fields one-col">
            <Field
              label={t("wizard.review.simName")}
              type="text"
              value={simulationName ?? ""}
              onChange={setSimulationName}
              placeholder={t("wizard.review.simNamePlaceholder")}
            />
          </div>
        </SectionCard>

        <SectionCard
          title={t("steps.data")}
          description={t("wizard.review.dataDesc")}
          action={
            <button
              type="button"
              className="text-action"
              onClick={() => navigate("/configure/data")}
            >
              <Pencil size={14} />
              {t("common.edit")}
            </button>
          }
        >
          <dl className="review-data-list">
            <div className="review-data-item">
              <dt>
                <Sun size={15} aria-hidden="true" />
                <span>{t("wizard.review.solarProduction")}</span>
              </dt>
              <dd className={!isDefaultData && !data.solarFile ? "is-missing" : ""}>
                {solarDatasetLabel}
              </dd>
            </div>
            <div className="review-data-item">
              <dt>
                <Wind size={15} aria-hidden="true" />
                <span>{t("wizard.review.windProduction")}</span>
              </dt>
              <dd className={!isDefaultData && !data.windFile ? "is-missing" : ""}>
                {windDatasetLabel}
              </dd>
            </div>
          </dl>
        </SectionCard>
      </div>

      <SectionCard
        title={t("steps.community")}
        description={t("wizard.review.communityDesc")}
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/community")}
          >
            <Pencil size={14} />
            {t("common.edit")}
          </button>
        }
      >
        <div className="review-assets-grid">
          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">{t("common.solarPv")}</span>
              <Sun size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityPv || "0"} <span>kW</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>{t("wizard.review.investmentCost")}</dt>
                <dd>{community.pvCost ? `${community.pvCost} €/kW` : "—"}</dd>
              </div>
              <div>
                <dt>{t("wizard.review.lifespan")}</dt>
                <dd>{community.pvLife ? `${community.pvLife} ${t("common.years")}` : "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">{t("common.wind")}</span>
              <Wind size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityWind || "0"} <span>kW</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>{t("wizard.review.investmentCost")}</dt>
                <dd>{community.windCost ? `${community.windCost} €/kW` : "—"}</dd>
              </div>
              <div>
                <dt>{t("wizard.review.lifespan")}</dt>
                <dd>{community.windLife ? `${community.windLife} ${t("common.years")}` : "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">{t("common.batteryStorage")}</span>
              <BatteryCharging size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityBattery || "0"} <span>kWh</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>{t("wizard.review.investmentCost")}</dt>
                <dd>
                  {community.batteryCost ? `${community.batteryCost} €/kWh` : "—"}
                </dd>
              </div>
              <div>
                <dt>{t("wizard.review.lifespan")}</dt>
                <dd>
                  {community.batteryLife ? `${community.batteryLife} ${t("common.years")}` : "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <dl className="review-community-params">
          <div>
            <dt>{t("wizard.review.baselineRule")}</dt>
            <dd>
              {communityRule
                ? t(`rules.${communityRule}.label`, { defaultValue: communityRule })
                : "—"}
            </dd>
          </div>
          <div>
            <dt>{t("wizard.review.batteryThreshold")}</dt>
            <dd>
              {community.batteryChargePrice
                ? `${community.batteryChargePrice} €/kWh`
                : "—"}
            </dd>
          </div>
        </dl>
      </SectionCard>

      <SectionCard
        title={t("wizard.review.prosumersTitle", { count: prosumers.length })}
        description={t("wizard.review.prosumersDesc")}
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/prosumers")}
          >
            <Pencil size={14} />
            {t("common.edit")}
          </button>
        }
      >
        {prosumers.length === 0 ? (
          <p className="review-empty-note">{t("wizard.review.noProsumers")}</p>
        ) : (
          <div className="table-scroll prosumer-table-scroll">
            <table className="wizard-table prosumer-editable-table review-prosumers-table">
              <thead>
                <tr>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.id")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.alpha")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.consumption")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.pv")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.wind")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.battery")}</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>{t("wizard.prosumers.columns.tariff")}</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {prosumers.map((prosumer) => {
                  const fileConsumption = prosumer.consumption?.source === "file";
                  return (
                    <tr key={prosumer.uid || prosumer.id}>
                      <td>
                        <span className="review-prosumer-id">{prosumer.id}</span>
                      </td>
                      <td>
                        <span className="review-prosumer-num">{prosumer.alpha || "0"}</span>
                      </td>
                      <td>
                        <span
                          className={`prosumer-table-value ${
                            fileConsumption ? "value-file" : ""
                          }`}
                        >
                          {formatConsumption(prosumer.consumption)}
                        </span>
                      </td>
                      <td>
                        <span className="review-prosumer-num">{prosumer.pv || "0"}</span>
                      </td>
                      <td>
                        <span className="review-prosumer-num">{prosumer.wind || "0"}</span>
                      </td>
                      <td>
                        <span className="review-prosumer-num">{prosumer.battery || "0"}</span>
                      </td>
                      <td>
                        <span className="prosumer-tariff-summary">
                          {formatTariff(prosumer.tariff)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={t("steps.scenarios")}
        description={t("wizard.review.scenariosDesc")}
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/alternatives")}
          >
            <Pencil size={14} />
            {t("common.edit")}
          </button>
        }
      >
        <div className="review-scenarios-layout">
          <div className="review-scenario-block">
            <div className="review-scenario-head">
              <span>{t("wizard.alternatives.monthsTitle")}</span>
              <strong>
                {t("wizard.review.selectedOf", { count: orderedMonths.length, total: 12 })}
              </strong>
            </div>
            <div
              className="review-month-strip"
              role="list"
              aria-label={t("wizard.alternatives.monthsTitle")}
            >
              {MONTH_IDS.map((monthId) => {
                const active = selectedMonthsSet.has(monthId);
                return (
                  <div
                    key={monthId}
                    role="listitem"
                    className={`review-month-cell ${active ? "is-active" : ""}`}
                    title={`${t(`months.${monthId}`)}: ${active ? t("wizard.review.included") : t("wizard.review.excluded")}`}
                  >
                    {t(`months.short.${monthId}`)}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="review-scenario-block">
            <div className="review-scenario-head">
              <span>{t("common.sharingRules")}</span>
              <strong>
                {t("wizard.review.selectedOf", { count: orderedSelectedP2P.length, total: 4 })}
              </strong>
            </div>
            {orderedSelectedP2P.length > 0 ? (
              <div className="review-rules-list">
                {orderedSelectedP2P.map((ruleId) => {
                  const isBaseline = ruleId === communityRule;
                  return (
                    <div key={ruleId} className="review-rule-row">
                      <span>{t(`rules.${ruleId}.label`, { defaultValue: ruleId })}</span>
                      {isBaseline && (
                        <span className="baseline-badge">
                          <Lock size={11} aria-hidden="true" />
                          {t("common.baseline")}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="review-empty-note">{t("wizard.review.noRulesSelected")}</p>
            )}
          </div>
        </div>
      </SectionCard>

      <section
        className="review-run-summary"
        aria-label={t("wizard.review.summaryAria")}
      >
        <div className="review-run-metric">
          <span className="review-run-label">{t("wizard.review.communitySize")}</span>
          <div className="review-run-value">
            <strong>{prosumers.length}</strong>
            <span>
              {prosumers.length === 1
                ? t("wizard.review.prosumerSingular")
                : t("wizard.review.prosumerPlural")}
            </span>
          </div>
        </div>

        <div className="review-run-metric">
          <span className="review-run-label">{t("wizard.alternatives.monthsTitle")}</span>
          <div className="review-run-value">
            <strong>{orderedMonths.length}</strong>
            <span>{t("wizard.alternatives.ofMonths", { total: 12 })}</span>
          </div>
        </div>

        <div className="review-run-metric">
          <span className="review-run-label">{t("common.sharingRules")}</span>
          <div className="review-run-value">
            <strong>{orderedSelectedP2P.length}</strong>
            <span>
              {orderedSelectedP2P.length === 1
                ? t("wizard.review.ruleSingular")
                : t("wizard.review.rulePlural")}
            </span>
          </div>
        </div>

        <div className="review-run-metric is-highlight">
          <span className="review-run-label">{t("wizard.review.totalScenarios")}</span>
          <div className="review-run-value">
            <strong>{scenariosCount}</strong>
            <span>
              {t("wizard.review.estSuffix", { time: formatDuration(estimatedMinutes) })}
            </span>
          </div>
        </div>
      </section>

      {submitError && (
        <p className="validation-summary" role="alert">
          {submitError}
        </p>
      )}

      <DataFooter
        step={5}
        status={
          canRun
            ? t("wizard.review.readyStatus")
            : t("wizard.review.incompleteStatus")
        }
        detail={t("wizard.alternatives.configured", { count: scenariosCount })}
        nextLabel={submitting ? t("wizard.review.starting") : t("wizard.review.runButton")}
        previousTo="/configure/alternatives"
        onNext={simulate}
        disabled={submitting || !canRun}
      />
    </main>
  );
}
