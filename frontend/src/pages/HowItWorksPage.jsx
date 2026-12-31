import { Link } from "react-router-dom";
import {
  BatteryCharging,
  Coins,
  Leaf,
  PlugZap,
  Scale,
  Sun,
  Users,
  Zap,
} from "lucide-react";

import { useState } from "react";

const simulationSteps = [
  {
    title: "Own consumption",
    description:
      "Each member first uses their own allocated solar and wind generation to cover immediate electricity demand before interacting with anyone else.",
    icon: Sun,
  },
  {
    title: "Battery storage",
    description:
      "If there is extra energy left over, it is saved in the battery for later use. When generation is not enough to cover demand, the battery discharges that stored energy to fill the gap.",
    icon: BatteryCharging,
  },
  {
    title: "Internal exchange",
    description:
      "Any remaining surplus or deficit is pooled inside the community and shared between neighbors according to the chosen sharing rule.",
    icon: Users,
  },
  {
    title: "External grid",
    description:
      "Only the remaining energy is exchanged with the external grid. Leftover surpluses are exported and unmet demand is imported at each member's retail tariff.",
    icon: PlugZap,
  },
];

const sharingRules = [
  {
    name: "Market",
    how: "Producers sell their surplus only when the local price matches or exceeds their grid export tariff, and buyers participate only when the offer is lower than their import tariff. Both sellers and buyers are matched starting from the lowest prices, and members in the same price group share the available energy equally.",
    result:
      "Every participant only trades when it is profitable, keeping internal prices competitive relative to the external grid.",
  },
  {
    name: "One price",
    how: "Producers participate only when their local selling price matches or exceeds their export tariff. All trades use a single dynamic hourly price that moves between the average selling and buying grid tariffs based on the community balance, rising when demand is high and dropping when surplus is abundant. Buyers participate whenever this price does not exceed their import tariff, with priority given to those facing the highest tariff rates.",
    result:
      "Billing remains simple and transparent with a single hourly price while keeping energy exchanges inside the community.",
  },
  {
    name: "Social",
    how: "Producers participate when their local price matches or exceeds their export tariff, offering from lowest to highest price. Buyers are prioritized by the lowest cumulative bill reduction so far, breaking ties by lower import tariff, and trades close when the offer does not exceed their grid rate.",
    result:
      "Financial savings are distributed more evenly across members, improving overall fairness within the community.",
  },
  {
    name: "Environmental",
    how: "Every producer offers surplus energy to the community first, with no profit check against their export tariff. The cheapest offers are matched first with buyers facing the highest import tariffs, closing each trade whenever the price does not exceed their grid rate.",
    result:
      "Local self sufficiency increases and greenhouse gas emissions are reduced by keeping clean energy inside the neighborhood.",
  },
];

const DIMENSIONS = [
  {
    key: "energy",
    icon: Zap,
    title: "Energy",
    text: "Shows how demand and surplus are balanced across own generation, sharing, and the grid.",
  },
  {
    key: "economics",
    icon: Coins,
    title: "Economics",
    text: "Looks at savings compared to using only the grid and the long-term return on investment.",
  },
  {
    key: "social",
    icon: Scale,
    title: "Social",
    text: "Checks how fairly savings, participation, and energy independence are shared by members.",
  },
  {
    key: "environmental",
    icon: Leaf,
    title: "Environmental",
    text: "Measures emissions saved with local renewables against the impact of installing equipment.",
  },
];

function StochasticIllustration() {
  return (
    <svg
      viewBox="0 0 400 228"
      className="how-svg"
      role="img"
      aria-label="Community dataset branching into multiple sets of synthetic days and averaging into one reliable simulation result"
    >
      {/* Branching curves */}
      <path d="M118 98 C 154 98, 152 46, 188 46" fill="none" stroke="var(--color-primary)" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.65" />
      <path d="M118 114 L 188 114" fill="none" stroke="var(--color-primary)" strokeWidth="1.9" />
      <path d="M118 130 C 154 130, 152 182, 188 182" fill="none" stroke="var(--color-primary)" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.65" />

      {/* Input box */}
      <rect
        x="14"
        y="64"
        width="104"
        height="100"
        rx="10"
        fill="var(--color-white)"
        stroke="var(--color-border-strong)"
        strokeWidth="1.25"
      />
      <rect x="26" y="76" width="80" height="4" rx="2" fill="var(--color-primary)" opacity="0.18" />
      <text
        x="66"
        y="102"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="700"
        fill="var(--color-text)"
      >
        Community
      </text>
      <text
        x="66"
        y="117"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight="700"
        fill="var(--color-text)"
      >
        dataset
      </text>
      <line x1="34" y1="133" x2="98" y2="133" stroke="var(--color-border)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="34" y1="143" x2="82" y2="143" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="34" y1="153" x2="90" y2="153" stroke="var(--color-border)" strokeWidth="2.5" strokeLinecap="round" />

      <circle cx="118" cy="98" r="3" fill="var(--color-primary)" />
      <circle cx="118" cy="114" r="3.5" fill="var(--color-primary)" />
      <circle cx="118" cy="130" r="3" fill="var(--color-primary)" />

      {/* Synthetic day sets */}
      {[24, 92, 160].map((y, i) => (
        <g key={y}>
          <rect
            x="188"
            y={y}
            width="112"
            height="44"
            rx="9"
            fill={i === 1 ? "var(--color-surface-green)" : "var(--color-white)"}
            stroke="var(--color-primary)"
            strokeWidth={i === 1 ? "1.4" : "1"}
            strokeOpacity={i === 1 ? 0.95 : 0.45}
          />
          <text
            x="244"
            y={y + 16}
            textAnchor="middle"
            fontSize="9"
            fontWeight="600"
            fill="var(--color-primary-dark)"
          >
            Synthetic set {i + 1}
          </text>
          <path
            d={`M202 ${y + 33} Q 220 ${y + 20 + i * 2}, 242 ${y + 30} T 286 ${y + 25 + (i === 2 ? 5 : 0)}`}
            fill="none"
            stroke="var(--color-primary-dark)"
            strokeWidth="1.9"
            strokeLinecap="round"
            opacity={i === 1 ? 1 : 0.7}
          />
        </g>
      ))}

      {/* Convergence to average */}
      <path d="M300 46 C 322 46, 320 104, 336 108" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <path d="M300 114 L 336 114" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <path d="M300 182 C 322 182, 320 124, 336 120" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />

      <circle cx="358" cy="114" r="26" fill="var(--color-primary)" opacity="0.12" />
      <circle cx="358" cy="114" r="20.5" fill="var(--color-primary)" />
      <text
        x="358"
        y="118"
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="700"
        fill="var(--color-white)"
      >
        Avg
      </text>
    </svg>
  );
}

export default function HowItWorks() {
  const [activeRule, setActiveRule] = useState(sharingRules[0].name);
  const currentRule = sharingRules.find((r) => r.name === activeRule) || sharingRules[0];

  return (
    <main className="page-width how-page">
      <header className="page-intro how-hero">
        <h1>How the simulator works</h1>
        <p>
          From raw hourly inputs to realistic peer-to-peer energy sharing, see how every scenario,
          battery cycle, and trade is modeled before you compare results.
        </p>
      </header>

      {/* 01 · From Data to Scenarios */}
      <section className="how-section" aria-labelledby="how-data-title">
        <div className="how-data-row">
          <div className="how-prose">
            <span className="how-chapter">01 · From Data to Scenarios</span>
            <h2 id="how-data-title">Turning your inputs into reliable simulations</h2>
            <p>
              Real weather, demand, and electricity prices change from one year to
              the next. Using the hourly data you configure, the simulator learns
              how solar generation, wind, consumption, and prices move together and
              generates multiple sets of realistic <strong>synthetic days</strong>.
            </p>
            <p>
              Instead of relying on a single static run, the engine repeats the simulation multiple times using a different set of synthetic days in each iteration and averages the results to capture real world variability. When multiple scenarios are selected, all of them run on the exact same set of synthetic days so comparisons remain reliable.
            </p>
            <p className="how-inline-note">
              <strong>Data tip:</strong> Upload hourly data from the same location
              and calendar year so these real-world relationships stay intact.
            </p>
          </div>

          <div className="how-art">
            <StochasticIllustration />
          </div>
        </div>
      </section>

{/* 02 · Hour by Hour */}
      <section className="how-section" aria-labelledby="how-hierarchy-title">
        <div className="how-section-head">
          <span className="how-chapter">02 · Hour by Hour</span>
          <h2 id="how-hierarchy-title">What happens inside every simulated hour</h2>
        </div>

        <div className="how-timeline">
          {simulationSteps.map((item, idx) => {
            const Icon = item.icon;
            return (
              <article key={item.title} className="how-timeline-item">
                <div className="how-timeline-head">
                  <div className="how-timeline-node">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                </div>
                <h3>
                  <span className="how-timeline-step">0{idx + 1}</span>
                  {item.title}
                </h3>
                <p>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* 03 · Sharing Rules (interactive tabs) */}
      <section className="how-section" aria-labelledby="how-rules-title">
        <div className="how-section-head">
          <span className="how-chapter">03 · Sharing Rules</span>
          <h2 id="how-rules-title">Four ways neighbors can share surplus energy</h2>
          <p>
            Choose how spare energy is handed out between neighbors, and see how that single choice changes bills, fairness, and local energy use.
          </p>
        </div>

        <div className="how-rules-interactive">
          <div className="how-rules-tabs" role="tablist" aria-label="Energy sharing rules">
            {sharingRules.map((rule) => {
              const isActive = rule.name === activeRule;
              return (
                <button
                  key={rule.name}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`how-rule-tab ${isActive ? "is-active" : ""}`}
                  onClick={() => setActiveRule(rule.name)}
                >
                  {rule.name}
                </button>
              );
            })}
          </div>

          <div className="how-rule-panel" role="tabpanel">
            <div className="how-rule-panel-body">
              <h3>{currentRule.name}</h3>
              <p>{currentRule.how}</p>
            </div>
            <div className="how-rule-panel-result">
              <p>
                <span className="how-method-result-label">RESULT: </span>
                {currentRule.result}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 04 · Four analytical dimensions */}
      <section className="how-section" aria-labelledby="how-dimensions-title">
        <div className="how-section-head">
          <span className="how-chapter">04 · Outcomes</span>
          <h2 id="how-dimensions-title">Four analytical dimensions</h2>
          <p>
            Every simulation calculates clear indicators for both the full community and each
            member across four analytical dimensions.
          </p>
        </div>

        <div className="how-dimensions-open">
          {DIMENSIONS.map(({ key, icon: Icon, title, text }) => (
            <div key={key} className={`how-dimension-open is-${key}`}>
              <div className="how-card-title-row">
                <span className="how-dimension-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <h3>{title}</h3>
              </div>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="how-cta-band">
        <div className="how-cta-copy">
          <h2>Ready to test your community?</h2>
          <p>Configure your assets and tariffs or inspect previously run scenarios.</p>
        </div>
        <div className="how-cta-buttons">
          <Link to="/results" className="button-secondary how-cta-link">
            View simulations
          </Link>
          <Link to="/configure/data" className="button-primary how-cta-link">
            Configure simulation
          </Link>
        </div>
      </section>
    </main>
  );
}