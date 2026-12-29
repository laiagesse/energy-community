import { useState } from "react";
import { useNavigate } from "react-router-dom";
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

const MONTHS = [
  { id: "january", short: "Jan", label: "January" },
  { id: "february", short: "Feb", label: "February" },
  { id: "march", short: "Mar", label: "March" },
  { id: "april", short: "Apr", label: "April" },
  { id: "may", short: "May", label: "May" },
  { id: "june", short: "Jun", label: "June" },
  { id: "july", short: "Jul", label: "July" },
  { id: "august", short: "Aug", label: "August" },
  { id: "september", short: "Sep", label: "September" },
  { id: "october", short: "Oct", label: "October" },
  { id: "november", short: "Nov", label: "November" },
  { id: "december", short: "Dec", label: "December" },
];

const MONTH_ORDER = MONTHS.map((m) => m.id);

const P2P_RULE_ORDER = ["market", "one-price", "social", "environmental"];

const RULE_LABELS = {
  market: "Market price",
  "one-price": "Single price",
  social: "Social priority",
  environmental: "Environmental priority",
};

const CONSUMPTION_PROFILE_LABELS = {
  working_couple_2: "Working couple · 2 people",
  family_3_children_5: "Family with 3 children · 5 people",
  couple_child_grandparents_5: "Couple, 1 child and 2 grandparents · 5 people",
  single_retiree_1: "Single retiree · 1 person",
  retired_couple_2: "Retired couple · 2 people",
};

function formatConsumption(consumption) {
  if (consumption?.source === "profile") {
    return CONSUMPTION_PROFILE_LABELS[consumption.profileId] || "Profile not selected";
  }
  if (consumption?.source === "file") {
    return consumption.file?.name || "No file selected";
  }
  return "Pending";
}

function formatTariff(tariff) {
  return (
    {
      fixed: "Fixed",
      time_of_use: "Time-of-use",
      dynamic: "Dynamic",
    }[tariff?.type] || "Not configured"
  );
}

function formatDuration(totalMinutes) {
  if (totalMinutes === 0) return "0 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export default function ReviewPage() {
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
    (a, b) => MONTH_ORDER.indexOf(a) - MONTH_ORDER.indexOf(b)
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

  const simulations = orderedMonths.length * orderedSelectedP2P.length;
  const estimatedMinutes = simulations * 2;
  const canRun = prosumers.length > 0 && simulations > 0;

  const isDefaultData = (data.source || "example") === "example";
  const solarDatasetLabel = isDefaultData
    ? "Default"
    : data.solarFile?.name || "No file uploaded";
  const windDatasetLabel = isDefaultData
    ? "Default"
    : data.windFile?.name || "No file uploaded";

  const simulate = async () => {
    if (!canRun) {
      setSubmitError(
        prosumers.length === 0
          ? "Add at least one prosumer before running the simulation."
          : "Select at least one month and sharing rule before running."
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
        title="Review and run"
        description="Check the summary of everything you have configured before launching the simulation."
      />
      <StepProgress current={5} />

      <div className="review-top-grid">
        <SectionCard
          title="Simulation identification"
          description="Give this run a recognizable name to find it easily in the results selector."
        >
          <div className="wizard-fields one-col">
            <Field
              label="Simulation name"
              type="text"
              value={simulationName ?? ""}
              onChange={setSimulationName}
              placeholder="e.g. Barcelona community"
            />
          </div>
        </SectionCard>

        <SectionCard
          title="Data"
          description="Renewable generation input series."
          action={
            <button
              type="button"
              className="text-action"
              onClick={() => navigate("/configure/data")}
            >
              <Pencil size={14} />
              Edit
            </button>
          }
        >
          <dl className="review-data-list">
            <div className="review-data-item">
              <dt>
                <Sun size={15} aria-hidden="true" />
                <span>Solar production</span>
              </dt>
              <dd className={!isDefaultData && !data.solarFile ? "is-missing" : ""}>
                {solarDatasetLabel}
              </dd>
            </div>
            <div className="review-data-item">
              <dt>
                <Wind size={15} aria-hidden="true" />
                <span>Wind production</span>
              </dt>
              <dd className={!isDefaultData && !data.windFile ? "is-missing" : ""}>
                {windDatasetLabel}
              </dd>
            </div>
          </dl>
        </SectionCard>
      </div>

      <SectionCard
        title="Community"
        description="Shared installations, investment parameters and baseline trading rule."
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/community")}
          >
            <Pencil size={14} />
            Edit
          </button>
        }
      >
        <div className="review-assets-grid">
          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">Solar PV</span>
              <Sun size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityPv || "0"} <span>kW</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>Investment cost</dt>
                <dd>{community.pvCost ? `${community.pvCost} €/kW` : "—"}</dd>
              </div>
              <div>
                <dt>Lifespan</dt>
                <dd>{community.pvLife ? `${community.pvLife} years` : "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">Wind</span>
              <Wind size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityWind || "0"} <span>kW</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>Investment cost</dt>
                <dd>{community.windCost ? `${community.windCost} €/kW` : "—"}</dd>
              </div>
              <div>
                <dt>Lifespan</dt>
                <dd>{community.windLife ? `${community.windLife} years` : "—"}</dd>
              </div>
            </dl>
          </div>

          <div className="review-asset-box">
            <div className="review-asset-head">
              <span className="review-asset-name">Battery storage</span>
              <BatteryCharging size={15} aria-hidden="true" />
            </div>
            <strong className="review-asset-capacity">
              {community.communityBattery || "0"} <span>kWh</span>
            </strong>
            <dl className="review-asset-specs">
              <div>
                <dt>Investment cost</dt>
                <dd>
                  {community.batteryCost ? `${community.batteryCost} €/kWh` : "—"}
                </dd>
              </div>
              <div>
                <dt>Lifespan</dt>
                <dd>
                  {community.batteryLife ? `${community.batteryLife} years` : "—"}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <dl className="review-community-params">
          <div>
            <dt>Baseline sharing rule</dt>
            <dd>{communityRule ? RULE_LABELS[communityRule] || communityRule : "—"}</dd>
          </div>
          <div>
            <dt>Battery charging threshold</dt>
            <dd>
              {community.batteryChargePrice
                ? `${community.batteryChargePrice} €/kWh`
                : "—"}
            </dd>
          </div>
        </dl>
      </SectionCard>

      <SectionCard
        title={`Prosumers (${prosumers.length})`}
        description="Community participants, allocation coefficients, installations and electricity tariffs."
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/prosumers")}
          >
            <Pencil size={14} />
            Edit
          </button>
        }
      >
        {prosumers.length === 0 ? (
          <p className="review-empty-note">
            No prosumers configured yet. Edit Step 3 to add community members.
          </p>
        ) : (
          <div className="table-scroll prosumer-table-scroll">
            <table className="wizard-table prosumer-editable-table review-prosumers-table">
              <thead>
                <tr>
                  <th>
                    <div className="table-sort-heading">
                      <span>ID</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>SHARE (α)</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>CONSUMPTION</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>PV [kW]</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>WIND [kW]</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>BATTERY [kWh]</span>
                    </div>
                  </th>
                  <th>
                    <div className="table-sort-heading">
                      <span>TARIFF</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {prosumers.map((prosumer) => {
                  const fileConsumption = prosumer.consumption?.source === "file";
                  return (
                    <tr key={prosumer.id}>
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
        title="Scenarios"
        description="Evaluation period and energy-sharing rules to compare in the simulation."
        action={
          <button
            type="button"
            className="text-action"
            onClick={() => navigate("/configure/alternatives")}
          >
            <Pencil size={14} />
            Edit
          </button>
        }
      >
        <div className="review-scenarios-layout">
          <div className="review-scenario-block">
            <div className="review-scenario-head">
              <span>Evaluation months</span>
              <strong>{orderedMonths.length} of 12 selected</strong>
            </div>
            <div
              className="review-month-strip"
              role="list"
              aria-label="Selected evaluation months"
            >
              {MONTHS.map((m) => {
                const active = selectedMonthsSet.has(m.id);
                return (
                  <div
                    key={m.id}
                    role="listitem"
                    className={`review-month-cell ${active ? "is-active" : ""}`}
                    title={`${m.label}: ${active ? "Included" : "Excluded"}`}
                  >
                    {m.short}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="review-scenario-block">
            <div className="review-scenario-head">
              <span>Energy sharing rules</span>
              <strong>{orderedSelectedP2P.length} of 4 selected</strong>
            </div>
            {orderedSelectedP2P.length > 0 ? (
              <div className="review-rules-list">
                {orderedSelectedP2P.map((ruleId) => {
                  const isBaseline = ruleId === communityRule;
                  return (
                    <div key={ruleId} className="review-rule-row">
                      <span>{RULE_LABELS[ruleId] || ruleId}</span>
                      {isBaseline && (
                        <span className="baseline-badge">
                          <Lock size={11} aria-hidden="true" />
                          Baseline
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="review-empty-note">No sharing rules selected</p>
            )}
          </div>
        </div>
      </SectionCard>

      <section
        className="review-run-summary"
        aria-label="Simulation execution summary"
      >
        <div className="review-run-metric">
          <span className="review-run-label">Community size</span>
          <div className="review-run-value">
            <strong>{prosumers.length}</strong>
            <span>{prosumers.length === 1 ? "prosumer" : "prosumers"}</span>
          </div>
        </div>

        <div className="review-run-metric">
          <span className="review-run-label">Evaluation months</span>
          <div className="review-run-value">
            <strong>{orderedMonths.length}</strong>
            <span>of 12 months</span>
          </div>
        </div>

        <div className="review-run-metric">
          <span className="review-run-label">Sharing rules</span>
          <div className="review-run-value">
            <strong>{orderedSelectedP2P.length}</strong>
            <span>
              {orderedSelectedP2P.length === 1 ? "rule" : "rules"} compared
            </span>
          </div>
        </div>

        <div className="review-run-metric is-highlight">
          <span className="review-run-label">Total scenarios</span>
          <div className="review-run-value">
            <strong>{simulations}</strong>
            <span>~{formatDuration(estimatedMinutes)} est.</span>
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
          canRun ? "Ready to run the simulation" : "Configuration incomplete"
        }
        detail={
          simulations === 1
            ? "1 scenario configured"
            : `${simulations} scenarios configured`
        }
        nextLabel={submitting ? "Starting…" : "Simulate community"}
        previousTo="/configure/alternatives"
        onNext={simulate}
        disabled={submitting || !canRun}
      />
    </main>
  );
}