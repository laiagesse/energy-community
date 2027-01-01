import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../api/api";
import { DataHeader, SectionCard } from "../components/WizardUI";
import { getIntlLocale } from "../i18n";

export default function SimulationProgressPage() {
  const { t, i18n } = useTranslation();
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
  const simTitle = status?.name || t("wizard.progress.defaultTitle");
  const startedAt = status?.created_at
    ? new Date(status.created_at).toLocaleString(getIntlLocale(i18n.language), {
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
            ? t("wizard.progress.startedOn", { date: startedAt })
            : t("wizard.progress.runningDesc")
        }
      />
      <SectionCard
        title={
          status?.status === "completed"
            ? t("wizard.progress.complete")
            : status?.status === "failed"
              ? t("wizard.progress.failed")
              : t("wizard.progress.inProgress")
        }
      >
        {error && <p className="field-error" role="alert">{error}</p>}
        {status?.status === "running" || status?.status === "pending" ? (
          <>
            <p>
              {status.status === "pending"
                ? t("wizard.progress.waiting")
                : t("wizard.progress.completedCount", {
                    current: status.current_experiment || 0,
                    total: status.total_experiments || "…",
                  })}
            </p>
            <progress value={progress} max="100" aria-label={t("wizard.progress.inProgress")} />
            <p>{progress.toFixed(0)}%</p>
          </>
        ) : null}
        {status?.status === "failed" && (
          <p className="field-error" role="alert">
            {status.error || t("wizard.progress.failedDefault")}
          </p>
        )}
        {status?.status === "completed" && (
          <Link
            className="button-primary"
            to={`/results?simulation=${encodeURIComponent(simulationId)}`}
          >
            {t("wizard.progress.viewResults")}
          </Link>
        )}
      </SectionCard>
    </main>
  );
}
