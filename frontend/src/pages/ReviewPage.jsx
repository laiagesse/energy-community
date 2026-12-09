
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import {
  SectionCard,
  DataFooter,
  DataHeader, Field
} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { api } from "../api/api";

const MONTH_ORDER = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

const CONSUMPTION_PROFILE_LABELS = {
  working_couple_2: "Working couple · 2 people",
  family_3_children_5: "Family with 3 children · 5 people",
  couple_child_grandparents_5: "Couple, 1 child and 2 grandparents · 5 people",
  single_retiree_1: "Single retiree · 1 person",
  retired_couple_2: "Retired couple · 2 people",
};

function formatConsumption(consumption) {
  if (consumption?.source === "profile") {
    return CONSUMPTION_PROFILE_LABELS[consumption.profileId] || "Choose a profile";
  }
  if (consumption?.source === "file") {
    return consumption.file?.name || "Custom consumption CSV";
  }
  return "Pending";
}

function formatTariff(tariff) {
  return {
    fixed: "Fixed",
    time_of_use: "Time-of-use",
    dynamic: "Dynamic",
  }[tariff?.type] || "Tariff not configured";
}

export default function ReviewPage() {
  const navigate = useNavigate();

  const { data, community, prosumers, alternatives, simulationName, setSimulationName } = useWizard();

  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const simulate = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const { simulation_id: simulationId } = await api.startSimulation({
        simulationName,
        data,
        community,
        prosumers,
        alternatives,
      });
      navigate(`/simulation/${encodeURIComponent(simulationId)}`);
      return false;
    } catch (error) {
      setSubmitError(error.message);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const active = [
    `${alternatives.selectedMonths.length} months`,
    `${alternatives.selectedP2P.length} P2P rules`,
  ];

  const alpha = prosumers.reduce(
    (sum, p) =>
      sum + (Number(String(p.alpha).replace(",", ".")) || 0),
    0
  );

  const simulations =
    alternatives.selectedMonths.length * alternatives.selectedP2P.length;

  return <main className="page-width">
    <DataHeader
      step={5}
      title="Review and run"
      description="Check the summary of everything you have configured before launching the simulation."
    />
    <StepProgress current={5} />

    <SectionCard
      title="Simulation identification"
      description="Give this run a recognizable name to find it easily later in the results selector."
    >
      <div className="wizard-fields two-cols">
        <Field
          label="Simulation name"
          type="text"
          value={simulationName}
          onChange={setSimulationName}
          placeholder={"e.g. Barcelona community"}
        />
      </div>
    </SectionCard>

    <SectionCard
      title="Data"
      action={
        <button
          className="text-action"
          onClick={() => navigate("/configure/data")}
        >
          <Pencil size={14} />
          Edit
        </button>
      }
    >
      <ReviewRows
        rows={[
          [
            "Source",
            data.source === "example"
              ? "Barcelona example · 1 year of hourly data"
              : "Custom files"
          ],
          [
            "Files",
            data.source === "example"
              ? "Solar and wind"
              : `${data.solarFile?.name || "Solar"} · ${data.windFile?.name || "Wind"}`
          ]
        ]}
      />
    </SectionCard>

    <SectionCard
      title="Community"
      action={
        <button
          className="text-action"
          onClick={() => navigate("/configure/community")}
        >
          <Pencil size={14} />
          Edit
        </button>
      }
    >
      <ReviewRows
        rows={[
          [
            "Community PV / wind / battery capacity",
            `${community.communityPv || "—"} kW · ${community.communityWind || "—"} kW · ${community.communityBattery || "—"} kWh`
          ],
          [
            "Solar PV / wind / battery cost",
            `${community.pvCost || "—"} · ${community.windCost || "—"} €/kW · ${community.batteryCost || "—"} €/kWh`
          ],
          [
            "Solar PV / wind / battery lifespan",
            `${community.pvLife || "—"} · ${community.windLife || "—"} · ${community.batteryLife || "—"} years`
          ],
          [
            "Default sharing rule",
            {
              market: "Market price",
              "one-price": "Single price",
              social: "Social priority",
              environmental: "Environmental priority"
            }[community.p2pRule]
          ],
          ["Battery charging threshold", `${community.batteryChargePrice || "—"} €/kWh`]
        ]}
      />
    </SectionCard>

    <SectionCard
      title={`Prosumers (${prosumers.length})`}
      action={
        <button
          className="text-action"
          onClick={() => navigate("/configure/prosumers")}
        >
          <Pencil size={14} />
          Edit
        </button>
      }
    >
      <div className="table-scroll">
        <table className="wizard-table review-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>SHARE (α)</th>
              <th>CONSUMPTION</th>
              <th>PV / WIND / BATTERY</th>
              <th>TARIFF</th>
            </tr>
          </thead>

          <tbody>
            {prosumers.map(p => (
              <tr key={p.id}>
                <td>
                  <strong>{p.id}</strong>
                </td>
                <td>{p.alpha}</td>
                <td>{formatConsumption(p.consumption)}</td>
                <td>{p.pv || "0"} kW / {p.wind || "0"} kW / {p.battery || "0"} kWh</td>
                <td>{formatTariff(p.tariff)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="table-note">
        Sum of α coefficients:{" "}
        {alpha.toFixed(2).replace(".", ",")}
      </p>
    </SectionCard>

    <SectionCard
      title="Alternatives"
      action={
        <button
          className="text-action"
          onClick={() => navigate("/configure/alternatives")}
        >
          <Pencil size={14} />
          Edit
        </button>
      }
    >
      <ReviewRows
        rows={[
          [
            "Months",
            alternatives.selectedMonths.length
              ? [...alternatives.selectedMonths]
                  .sort((a, b) => MONTH_ORDER.indexOf(a) - MONTH_ORDER.indexOf(b))
                  .map((month) => month.charAt(0).toUpperCase() + month.slice(1))
                  .join(", ")
              : "No months selected"
          ],
          [
            "P2P sharing rules",
            alternatives.selectedP2P.length
              ? alternatives.selectedP2P
                  .map((rule) => ({
                    market: "Market price",
                    "one-price": "Single price",
                    social: "Social priority",
                    environmental: "Environmental priority",
                  }[rule] || rule))
                  .join(", ")
              : "No rules selected"
          ],
        ]}
      />
    </SectionCard>

    <div className="review-total">
      <div>
        <span>Simulations</span>
        <strong>{simulations}</strong>
      </div>

      <div>
        <span>Configuration</span>
        <strong>
          {prosumers.length} prosumers ·{" "}
          {active.join(" · ") || "No additional factors"}
        </strong>
      </div>
    </div>

    {submitError && <p className="validation-summary" role="alert">{submitError}</p>}
    <DataFooter
      step={5}
      status="Ready to run the simulation"
      detail={`${simulations} scenarios · data reviewed`}
      nextLabel="Simulate community"
      previousTo="/configure/alternatives"
      onNext={simulate}
      disabled={submitting}
    />
  </main>
}

function ReviewRows({ rows }) {
  return (
    <dl className="review-rows">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
