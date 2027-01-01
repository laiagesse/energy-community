import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, BarChart3, Leaf, SlidersHorizontal, Wallet } from "lucide-react";
import { formatCurrency, formatEmissions } from "../utils/formatKpi";

const MONTH_KEYS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

const MONTHLY_COVERAGE = [
  { key: "january", own: 42, p2p: 16, grid: 42 },
  { key: "february", own: 48, p2p: 18, grid: 34 },
  { key: "march", own: 55, p2p: 20, grid: 25 },
  { key: "april", own: 60, p2p: 22, grid: 18 },
  { key: "may", own: 64, p2p: 23, grid: 13 },
  { key: "june", own: 67, p2p: 23, grid: 10 },
  { key: "july", own: 68, p2p: 22, grid: 10 },
  { key: "august", own: 65, p2p: 22, grid: 13 },
  { key: "september", own: 58, p2p: 21, grid: 21 },
  { key: "october", own: 52, p2p: 19, grid: 29 },
  { key: "november", own: 46, p2p: 17, grid: 37 },
  { key: "december", own: 43, p2p: 16, grid: 41 },
];

export default function HomePage() {
  const { t, i18n } = useTranslation();

  return (
    <main className="page-width home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow">{t("common.eyebrowPlatform")}</p>
          <h1 className="home-hero-title">{t("home.title")}</h1>
          <p className="home-hero-lead">{t("home.lead")}</p>

          <div className="home-hero-actions">
            <Link to="/configure/data" className="button-primary home-cta">
              <SlidersHorizontal size={15} />
              {t("home.configureCta")}
              <ArrowRight size={15} />
            </Link>
            <Link to="/results" className="button-secondary home-cta">
              <BarChart3 size={15} />
              {t("home.analyzeCta")}
            </Link>
          </div>
        </div>

        <div
          className="home-snapshot"
          role="img"
          aria-label={t("home.snapshotAria")}
        >
          <div className="home-snapshot-grid">
            <div className="home-snap-card">
              <div className="home-snap-kpi-top">
                <h2>{t("kpis.totalSaved.label")}</h2>
                <span className="home-snap-icon" aria-hidden="true">
                  <Wallet size={15} />
                </span>
              </div>

              <strong className="home-snap-value">
                {formatCurrency(3774, i18n.language)}
              </strong>
            </div>

            <div className="home-snap-card">
              <div className="home-snap-kpi-top">
                <h2>{t("kpis.avoidedEmissions.label")}</h2>
                <span className="home-snap-icon" aria-hidden="true">
                  <Leaf size={15} />
                </span>
              </div>

              <strong className="home-snap-value">
                {formatEmissions(6420, i18n.language)}
              </strong>
            </div>

            <div className="home-snap-card home-snap-wide">
              <div className="home-snap-monthly-head">
                <h2>{t("home.monthlyCoverage")}</h2>

                <div className="home-snap-inline-legend">
                  <span>
                    <i className="is-own" />
                    {t("common.ownResources")}
                  </span>
                  <span>
                    <i className="is-p2p" />
                    {t("common.p2pExchange")}
                  </span>
                  <span>
                    <i className="is-grid" />
                    {t("common.grid")}
                  </span>
                </div>
              </div>

              <div className="home-monthly-chart">
                {MONTHLY_COVERAGE.map((m, i) => (
                  <div key={m.key} className="home-monthly-col">
                    <div className="home-monthly-stack">
                      <span className="is-grid" style={{ height: `${m.grid}%` }} />
                      <span className="is-p2p" style={{ height: `${m.p2p}%` }} />
                      <span className="is-own" style={{ height: `${m.own}%` }} />
                    </div>
                    <span className="home-monthly-label">
                      {t(`months.short.${MONTH_KEYS[i]}`)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
