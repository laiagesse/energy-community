
import { useNavigate } from "react-router-dom";
import { Pencil } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import {
  SectionCard,
  DataFooter,
  DataHeader
} from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

export default function ReviewPage() {
  const navigate = useNavigate();

  const {
    data,
    community,
    prosumers,
    alternatives
  } = useWizard();

  const active = [
    alternatives.seasons &&
      `${alternatives.selectedSeasons.length} seasons`,
    alternatives.p2p &&
      `${alternatives.selectedP2P.length} rules`,
    alternatives.pv && "3 solar PV alternatives",
    alternatives.battery && "4 battery alternatives"
  ].filter(Boolean);

  const alpha = prosumers.reduce(
    (sum, p) =>
      sum + (Number(String(p.alpha).replace(",", ".")) || 0),
    0
  );

  const simulations =
    (alternatives.seasons
      ? alternatives.selectedSeasons.length
      : 1) *
    (alternatives.p2p
      ? alternatives.selectedP2P.length
      : 1) *
    (alternatives.pv ? 3 : 1) *
    (alternatives.battery ? 4 : 1);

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
          ]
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
              <th>CONSUMPTION</th>
              <th>TARIFF</th>
            </tr>
          </thead>

          <tbody>
            {prosumers.map(p => (
              <tr key={p.id}>
                <td>
                  <strong>{p.id}</strong>
                </td>
                <td>{p.consumption || "Pending"}</td>
                <td>{p.tariff}</td>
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
            "Season",
            alternatives.seasons
              ? `${alternatives.selectedSeasons.length} seasons`
              : "Unchanged"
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
            "Battery",
            alternatives.battery
              ? "4 alternatives"
              : "Unchanged"
          ]
        ]}
      />
    </SectionCard>

    <SectionCard title="Reliability">
      <ReviewRows
        rows={[
          ["Method", "With uncertainty margin"],
          ["Simulations per scenario", "200"],
          ["Days per season", "31"]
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

    <DataFooter
      step={5}
      status="Ready to run the simulation"
      detail={`${simulations} scenarios · data reviewed`}
      nextLabel="Simulate community"
      previousTo="/configure/alternatives"
      onNext={() =>
        window.alert(
          "Your configuration is ready. Connecting it to the backend simulation process is the next integration step."
        )
      }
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
