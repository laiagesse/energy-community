
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import {
  SectionCard,
  DataFooter,
  DataHeader
} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { api } from "../api/api";

function formatTariff(prosumer) {
  const details = prosumer.tariffDetails || {};
  if (prosumer.tariff === "Fixed") {
    return `Fixed · buy ${details.buy || "—"} / sell ${details.sell || "—"} €/kWh`;
  }
  if (prosumer.tariff === "Time-of-use") {
    return `Time-of-use · peak buy ${details.Peak?.purchasePrice || "—"} / sell ${details.Peak?.sellingPrice || "—"} €/kWh`;
  }
  return details.dynamicSource === "upload"
    ? "Dynamic · custom hourly CSV"
    : "Dynamic · ESIOS example prices";
}

export default function ReviewPage() {
  const navigate = useNavigate();

  const {
    data,
    community,
    prosumers,
    alternatives
  } = useWizard();
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const simulate = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const { simulation_id: simulationId } = await api.startSimulation({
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
    alternatives.months &&
      `${alternatives.selectedMonths.length} months`,
    alternatives.p2p &&
      `${alternatives.selectedP2P.length} rules`,
    alternatives.pv && `${alternatives.pvRows?.length || 3} solar PV alternatives`,
    alternatives.wind && `${alternatives.windRows?.length || 2} wind alternatives`,
    alternatives.battery && `${alternatives.batteryRows?.length || 4} battery alternatives`,
    alternatives.price && "tariff variation",
    alternatives.consumption && "consumption variation",
  ].filter(Boolean);

  const alpha = prosumers.reduce(
    (sum, p) =>
      sum + (Number(String(p.alpha).replace(",", ".")) || 0),
    0
  );

  const simulations =
    (alternatives.months
      ? alternatives.selectedMonths.length
      : 12) *
    (alternatives.p2p
      ? alternatives.selectedP2P.length
      : 1) *
    (alternatives.pv ? alternatives.pvRows?.length || 3 : 1) *
    (alternatives.wind ? alternatives.windRows?.length || 2 : 1) *
    (alternatives.battery ? alternatives.batteryRows?.length || 4 : 1) *
    (alternatives.price ? 3 : 1) *
    (alternatives.consumption ? 3 : 1);

  return <main className="page-width">
    <DataHeader
      step={5}
      title="Review and run"
      description="Check the summary of everything you have configured before launching the simulation."
    />
    <StepProgress current={5} />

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
                <td>{p.consumption || "Pending"}</td>
                <td>{p.pv || "0"} kW / {p.wind || "0"} kW / {p.battery || "0"} kWh</td>
                <td>{formatTariff(p)}</td>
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
            alternatives.months
              ? alternatives.selectedMonths
                  .map((month) => month.charAt(0).toUpperCase() + month.slice(1))
                  .join(", ")
              : "All 12 months"
          ],
          [
            "P2P sharing rule",
            alternatives.p2p
              ? `${alternatives.selectedP2P.length} rules`
              : "Unchanged"
          ],
          [
            "Solar PV",
            alternatives.pv
              ? "3 alternatives"
              : "Unchanged"
          ],
          [
            "Wind",
            alternatives.wind
              ? `${alternatives.windRows?.length || 2} alternatives`
              : "Unchanged"
          ],
          [
            "Battery",
            alternatives.battery
              ? `${alternatives.batteryRows?.length || 4} alternatives`
              : "Unchanged"
          ],
          ["Tariff", alternatives.price ? `±${alternatives.priceVariance}%` : "Unchanged"],
          ["Consumption", alternatives.consumption ? `±${alternatives.consumptionVariance}%` : "Unchanged"]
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
