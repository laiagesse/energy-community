import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  PlayCircle,
  BarChart3,
  Database,
  Building2,
  Users,
  SlidersHorizontal,
  ClipboardCheck,
  FileSpreadsheet,
  AlertCircle,
  ChevronDown,
  ArrowRight,
  GitCompare,
  Activity,
} from "lucide-react";

const TOC_ITEMS = [
  { id: "quick-start", label: "Quick Start" },
  { id: "wizard-guide", label: "5-Step Configuration" },
  { id: "simulations-results", label: "Simulations & Results" },
  { id: "csv-requirements", label: "CSV Requirements" },
  { id: "troubleshooting", label: "FAQ & Troubleshooting" },
];

const WIZARD_STEPS = [
  {
    step: "Step 1",
    title: "Generation data",
    route: "/configure/data",
    icon: Database,
    summary:
      "Choose whether to use the built-in 1-year hourly dataset or upload your own CSV files for generation and demand.",
    details: [
      "Download the provided CSV templates before preparing custom files.",
      "Ensure all uploaded time series cover a single aligned year at hourly resolution.",
      "Run the built-in validation check before continuing to Step 2.",
    ],
  },
  {
    step: "Step 2",
    title: "Community assets & base rule",
    route: "/configure/community",
    icon: Building2,
    summary:
      "Define the shared infrastructure owned by the energy community and the default peer-to-peer (P2P) sharing rule.",
    details: [
      "Configure shared capacity for PV, wind, and community battery storage.",
      "Enter investment costs (CAPEX), asset lifetime, and the grid-charging price threshold.",
      "Select the base P2P rule used as the starting reference.",
    ],
  },
  {
    step: "Step 3",
    title: "Prosumers & tariffs",
    route: "/configure/prosumers",
    icon: Users,
    summary:
      "Add members manually one by one or bulk-import up to 1,000 prosumers via CSV.",
    details: [
      "Assign a standard consumption profile (e.g., Working couple, Family with 3 children, Retired couple) or upload a custom hourly CSV.",
      "Choose each member's tariff: Fixed (buy/sell €/kWh), Time-of-use (Peak/Off-peak prices), or Dynamic (ESIOS example prices or custom hourly CSV).",
      "Check the sharing coefficients (α): the sum across all prosumers must equal exactly 1.00.",
    ],
  },
  {
    step: "Step 4",
    title: "Scenarios & alternatives",
    route: "/configure/alternatives",
    icon: SlidersHorizontal,
    summary:
      "Select which months and P2P sharing rules you want to simulate and compare.",
    details: [
      "Total runs are calculated automatically as (selected months × selected P2P rules).",
      "Review the estimated execution time before proceeding if you select many combinations.",
    ],
  },
  {
    step: "Step 5",
    title: "Review and run",
    route: "/configure/review",
    icon: ClipboardCheck,
    summary:
      "Verify your entire configuration, name your simulation, and launch the run.",
    details: [
      "Use the edit buttons on each summary card to jump back and adjust any step.",
      "Give your simulation a clear, recognizable name to easily find it later in the Results hub.",
      "Click Simulate community to open the live progress view.",
    ],
  },
];

const CSV_SPECS = [
  {
    file: "Generation / Demand CSV",
    columns: "timestamp, value_kwh",
    format: "Hourly intervals, single aligned year (8,760 rows)",
    notes: "Use dot (.) as decimal separator; no missing timestamps.",
  },
  {
    file: "Prosumers bulk CSV",
    columns: "id, name, profile_or_file, alpha, tariff",
    format: "Up to 1,000 rows per community",
    notes: "The alpha column must sum to exactly 1.00 across all rows.",
  },
  {
    file: "Dynamic tariff CSV",
    columns: "timestamp, buy_price, sell_price",
    format: "Hourly €/kWh values aligned with the simulation year",
    notes: "Optional if using the built-in ESIOS example prices.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Why can't I continue past the Prosumers step?",
    answer:
      "Check the total sum of the sharing coefficients (α). Community Twin requires the sum across all prosumers to equal exactly 1.00 before allowing you to move forward. Adjust individual values or re-import your CSV.",
  },
  {
    question: "What format should hourly CSV files use?",
    answer:
      "All hourly datasets must be aligned to a single calendar year with consistent timestamps and numeric values. Always check the downloadable templates in Step 1 if validation flags a mismatch.",
  },
  {
    question: "Can I cancel a simulation while it is running?",
    answer:
      "Yes. After launching a run, you are taken to the live progress page (/simulation/:id) where you can monitor completion status and cancel long-running jobs if needed.",
  },
  {
    question: "Where can I compare two different simulations?",
    answer:
      "Open the Analyze Results hub (/results), select the simulations you want to evaluate, and switch to the Compare Simulations view or Chart view to plot two metrics against each other.",
  },
];

export default function UserManualPage() {
  const [openFaq, setOpenFaq] = useState(0);

  const toggleFaq = (index) => {
    setOpenFaq((prev) => (prev === index ? -1 : index));
  };

  return (
    <main className="page-width manual-page">
      <header className="page-intro">
        <span className="eyebrow">
          <BookOpen size={13} aria-hidden="true" />
          DOCUMENTATION
        </span>
        <h1>User Manual</h1>
        <p>
          A practical, step-by-step guide to configuring energy communities,
          preparing input data, running simulations, and interpreting results.
        </p>
      </header>

      <div className="manual-layout">
        {/* Sticky sidebar navigation */}
        <aside className="manual-toc" aria-label="Manual sections">
          <span className="manual-toc-title">On this page</span>
          <nav>
            {TOC_ITEMS.map((item) => (
              <a key={item.id} href={`#${item.id}`}>
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Main manual content */}
        <div className="manual-content">
          {/* 1. Quick Start */}
          <section id="quick-start" className="manual-section">
            <div className="manual-section-head">
              <h2>Quick Start</h2>
              <p>Go from raw data to actionable insights in three stages.</p>
            </div>

            <div className="manual-quick-grid">
              <article className="wizard-card manual-quick-card">
                <span className="manual-badge">1</span>
                <h3>Configure</h3>
                <p>
                  Complete the 5-step wizard to define generation data, shared
                  assets, prosumers, tariffs, and P2P scenarios.
                </p>
              </article>

              <article className="wizard-card manual-quick-card">
                <span className="manual-badge">2</span>
                <h3>Run &amp; Monitor</h3>
                <p>
                  Launch your simulation from the Review screen and track live
                  progress in real time.
                </p>
              </article>

              <article className="wizard-card manual-quick-card">
                <span className="manual-badge">3</span>
                <h3>Analyze Results</h3>
                <p>
                  Inspect community and prosumer KPIs across Energy, Economics,
                  Social, and Environmental tabs.
                </p>
              </article>
            </div>

            <div className="manual-actions">
              <Link to="/configure/data" className="btn btn-primary manual-btn">
                <PlayCircle size={16} aria-hidden="true" />
                Start a simulation
              </Link>
              <Link to="/results" className="btn btn-secondary manual-btn">
                <BarChart3 size={16} aria-hidden="true" />
                Go to results hub
              </Link>
            </div>
          </section>

          {/* 2. 5-Step Wizard */}
          <section id="wizard-guide" className="manual-section">
            <div className="manual-section-head">
              <h2>5-Step Configuration Wizard</h2>
              <p>
                Every simulation is built sequentially. You can navigate back to
                earlier steps at any time before launching.
              </p>
            </div>

            <div className="manual-steps-list">
              {WIZARD_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.step}
                    className="wizard-card manual-step-card"
                  >
                    <div className="manual-step-header">
                      <span className="manual-icon-badge" aria-hidden="true">
                        <Icon size={18} />
                      </span>
                      <div>
                        <span className="manual-step-label">{item.step}</span>
                        <h3>{item.title}</h3>
                      </div>
                    </div>

                    <p className="manual-step-summary">{item.summary}</p>

                    <ul className="manual-list">
                      {item.details.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>

                    {item.step === "Step 3" && (
                      <div className="manual-callout" role="note">
                        <AlertCircle size={16} aria-hidden="true" />
                        <span>
                          <strong>Required check:</strong> The sum of sharing
                          coefficients (α) across all prosumers must equal
                          exactly <strong>1.00</strong>.
                        </span>
                      </div>
                    )}

                    <Link to={item.route} className="manual-step-link">
                      Open {item.title}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>

          {/* 3. Simulations & Results */}
          <section id="simulations-results" className="manual-section">
            <div className="manual-section-head">
              <h2>Managing Simulations &amp; Results</h2>
              <p>
                How to monitor runs, compare scenarios, and read the KPI
                dashboards.
              </p>
            </div>

            <div className="manual-two-col">
              <article className="wizard-card manual-info-card">
                <div className="manual-card-title">
                  <Activity size={18} aria-hidden="true" />
                  <h3>Results Hub</h3>
                </div>
                <p>
                  The <strong>Analyze Results</strong> page lists all past and
                  running simulations. Search or sort by name/date, preview key
                  metrics without leaving the hub, or toggle{" "}
                  <strong>Chart view</strong> to cross-plot two metrics.
                </p>
              </article>

              <article className="wizard-card manual-info-card">
                <div className="manual-card-title">
                  <GitCompare size={18} aria-hidden="true" />
                  <h3>Detailed &amp; Comparison Views</h3>
                </div>
                <p>
                  Inside a simulation, use the top selectors to switch between{" "}
                  <strong>P2P rules</strong> and toggle{" "}
                  <strong>annual vs. monthly</strong> views. Drill down into{" "}
                  <em>Community</em>, <em>Prosumers</em>, or individual{" "}
                  <em>Prosumer Detail</em> dashboards.
                </p>
              </article>
            </div>

            <article className="wizard-card manual-pillars-card">
              <h3>The 4 Result Tabs</h3>
              <ul className="manual-list manual-list-grid">
                <li>
                  <strong>Energy:</strong> self-consumption, self-sufficiency,
                  P2P shared energy, and grid imports/exports.
                </li>
                <li>
                  <strong>Economics:</strong> bill savings, net present value,
                  payback, and community revenues.
                </li>
                <li>
                  <strong>Social:</strong> fairness indicators and distribution
                  of benefits across prosumers.
                </li>
                <li>
                  <strong>Environmental:</strong> avoided CO₂ emissions compared
                  to the baseline grid scenario.
                </li>
              </ul>
            </article>
          </section>

          {/* 4. CSV Requirements */}
          <section id="csv-requirements" className="manual-section">
            <div className="manual-section-head">
              <h2>CSV Format &amp; Data Requirements</h2>
              <p>
                Quick reference for users uploading custom generation, demand,
                prosumer, or dynamic tariff files.
              </p>
            </div>

            <div className="wizard-card manual-table-card">
              <div className="manual-table-wrap">
                <table className="manual-table">
                  <thead>
                    <tr>
                      <th>
                        <FileSpreadsheet size={14} aria-hidden="true" /> File
                        type
                      </th>
                      <th>Expected columns</th>
                      <th>Structure</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CSV_SPECS.map((row) => (
                      <tr key={row.file}>
                        <td>
                          <strong>{row.file}</strong>
                        </td>
                        <td>
                          <code>{row.columns}</code>
                        </td>
                        <td>{row.format}</td>
                        <td>{row.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* 5. Troubleshooting / FAQ */}
          <section id="troubleshooting" className="manual-section">
            <div className="manual-section-head">
              <h2>FAQ &amp; Troubleshooting</h2>
              <p>Quick answers to the most common configuration questions.</p>
            </div>

            <div className="manual-faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <article
                    key={item.question}
                    className={`wizard-card manual-faq-item ${
                      isOpen ? "is-open" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className="manual-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => toggleFaq(idx)}
                    >
                      <span>{item.question}</span>
                      <ChevronDown size={18} aria-hidden="true" />
                    </button>
                    {isOpen && (
                      <p className="manual-faq-answer">{item.answer}</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}