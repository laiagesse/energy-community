import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/api";
import { DataHeader, SectionCard } from "../components/WizardUI";

export default function SimulationProgressPage() {
  const { simulationId } = useParams();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer;

    const refresh = async () => {
      try {
        const nextStatus = await api.getSimulationStatus(simulationId);
        if (!active) return;
        setStatus(nextStatus);
        setError("");
        if (nextStatus.status === "pending" || nextStatus.status === "running") {
          timer = window.setTimeout(refresh, 2000);
        }
      } catch (requestError) {
        if (!active) return;
        setError(requestError.message);
        timer = window.setTimeout(refresh, 5000);
      }
    };

    refresh();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [simulationId]);

  const progress = Math.max(0, Math.min(100, status?.progress_percentage || 0));
  const simTitle = status?.name || "Community simulation";
  const startedAt = status?.created_at
    ? new Date(status.created_at).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <main className="page-width">
      <DataHeader
        title={simTitle}
        description={
          startedAt
            ? `Started on ${startedAt} · The backend is running your community configuration.`
            : "The backend is running your community configuration."
        }
      />
      <SectionCard
        title={
          status?.status === "completed"
            ? "Simulation complete"
            : status?.status === "failed"
              ? "Simulation failed"
              : "Simulation progress"
        }
      >
        {error && <p className="field-error" role="alert">{error}</p>}
        {status?.status === "running" || status?.status === "pending" ? (
          <>
            <p>
              {status.status === "pending"
                ? "Waiting for the simulation worker…"
                : `Experiment ${status.current_experiment || 0} of ${status.total_experiments || "…"} completed.`}
            </p>
            <progress value={progress} max="100" aria-label="Simulation progress" />
            <p>{progress.toFixed(0)}%</p>
          </>
        ) : null}
        {status?.status === "failed" && (
          <p className="field-error" role="alert">
            {status.error || "The backend could not complete the simulation."}
          </p>
        )}
        {status?.status === "completed" && (
          <Link
            className="button-primary"
            to={`/results?simulation=${encodeURIComponent(simulationId)}`}
          >
            View simulation results
          </Link>
        )}
      </SectionCard>
    </main>
  );
}