import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Leaf, SlidersHorizontal, Wallet } from "lucide-react";

const MONTHLY_COVERAGE = [
  { month: "Jan", own: 42, p2p: 16, grid: 42 },
  { month: "Feb", own: 48, p2p: 18, grid: 34 },
  { month: "Mar", own: 55, p2p: 20, grid: 25 },
  { month: "Apr", own: 60, p2p: 22, grid: 18 },
  { month: "May", own: 64, p2p: 23, grid: 13 },
  { month: "Jun", own: 67, p2p: 23, grid: 10 },
  { month: "Jul", own: 68, p2p: 22, grid: 10 },
  { month: "Aug", own: 65, p2p: 22, grid: 13 },
  { month: "Sep", own: 58, p2p: 21, grid: 21 },
  { month: "Oct", own: 52, p2p: 19, grid: 29 },
  { month: "Nov", own: 46, p2p: 17, grid: 37 },
  { month: "Dec", own: 43, p2p: 16, grid: 41 },
];

export default function HomePage() {
  return (
    <main className="page-width home-page">
      <section className="home-hero">
        {/* LEFT COLUMN: Title, description & primary CTAs */}
        <div className="home-hero-copy">
          <p className="eyebrow">Energy Community Digital Twin</p>
          <h1 className="home-hero-title">
            Design, simulate, and compare energy communities
          </h1>
          <p className="home-hero-lead">
            Evaluate collective self-consumption, shared storage, and allocation rules before deploying capital. Model technical, economic, social, and environmental outcomes in one unified workspace.
          </p>

          <div className="home-hero-actions">
            <Link to="/configure/data" className="button-primary home-cta">
              <SlidersHorizontal size={15} />
              Configure simulation
              <ArrowRight size={15} />
            </Link>
            <Link to="/results" className="button-secondary home-cta">
              <BarChart3 size={15} />
              Analyze results
            </Link>
          </div>
        </div>

        {/* RIGHT COLUMN: Static visual snapshot of Community KPIs */}
        <div
          className="home-snapshot"
          role="img"
          aria-label="Preview of community results showing total saved, avoided CO2 emissions, and monthly consumption coverage"
        >
          <div className="home-snapshot-grid">
            {/* 1. Total saved */}
            <div className="home-snap-card">
              <div className="home-snap-kpi-top">
                <h2>Total saved</h2>
                <span className="home-snap-icon" aria-hidden="true">
                  <Wallet size={15} />
                </span>
              </div>

              <strong className="home-snap-value">3,774 €</strong>
            </div>

            {/* 2. Avoided CO2 emissions */}
            <div className="home-snap-card">
              <div className="home-snap-kpi-top">
                <h2>Avoided CO₂ emissions</h2>
                <span className="home-snap-icon" aria-hidden="true">
                  <Leaf size={15} />
                </span>
              </div>

              <strong className="home-snap-value">6,420 kg</strong>
            </div>

            {/* 3. Monthly consumption coverage */}
            <div className="home-snap-card home-snap-wide">
              <div className="home-snap-monthly-head">
                <h2>Monthly consumption coverage</h2>

                <div className="home-snap-inline-legend">
                  <span>
                    <i className="is-own" />
                    Own resources
                  </span>
                  <span>
                    <i className="is-p2p" />
                    P2P exchange
                  </span>
                  <span>
                    <i className="is-grid" />
                    Grid
                  </span>
                </div>
              </div>

              <div className="home-monthly-chart">
                {MONTHLY_COVERAGE.map((m) => (
                  <div key={m.month} className="home-monthly-col">
                    <div className="home-monthly-stack">
                      <span className="is-grid" style={{ height: `${m.grid}%` }} />
                      <span className="is-p2p" style={{ height: `${m.p2p}%` }} />
                      <span className="is-own" style={{ height: `${m.own}%` }} />
                    </div>
                    <span className="home-monthly-label">{m.month}</span>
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