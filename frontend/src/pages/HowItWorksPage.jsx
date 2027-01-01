import { useState } from "react";
import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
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

const RULE_IDS = ["market", "one-price", "social", "environmental"];

const STEP_META = [
  { key: "own", icon: Sun },
  { key: "battery", icon: BatteryCharging },
  { key: "p2p", icon: Users },
  { key: "grid", icon: PlugZap },
];

const DIMENSION_META = [
  { key: "energy", icon: Zap },
  { key: "economics", icon: Coins },
  { key: "social", icon: Scale },
  { key: "environmental", icon: Leaf },
];

function StochasticIllustration() {
  const { t } = useTranslation();

  return (
    <svg
      viewBox="0 0 400 228"
      className="how-svg"
      role="img"
      aria-label={t("howItWorks.svgAria")}
    >
      <path d="M118 98 C 154 98, 152 46, 188 46" fill="none" stroke="var(--color-primary)" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.65" />
      <path d="M118 114 L 188 114" fill="none" stroke="var(--color-primary)" strokeWidth="1.9" />
      <path d="M118 130 C 154 130, 152 182, 188 182" fill="none" stroke="var(--color-primary)" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.65" />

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
      <text x="66" y="102" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--color-text)">
        {t("howItWorks.svgDataset1")}
      </text>
      <text x="66" y="117" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--color-text)">
        {t("howItWorks.svgDataset2")}
      </text>
      <line x1="34" y1="133" x2="98" y2="133" stroke="var(--color-border)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="34" y1="143" x2="82" y2="143" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="34" y1="153" x2="90" y2="153" stroke="var(--color-border)" strokeWidth="2.5" strokeLinecap="round" />

      <circle cx="118" cy="98" r="3" fill="var(--color-primary)" />
      <circle cx="118" cy="114" r="3.5" fill="var(--color-primary)" />
      <circle cx="118" cy="130" r="3" fill="var(--color-primary)" />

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
          <text x="244" y={y + 16} textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--color-primary-dark)">
            {t("howItWorks.svgSet", { n: i + 1 })}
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

      <path d="M300 46 C 322 46, 320 104, 336 108" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <path d="M300 114 L 336 114" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <path d="M300 182 C 322 182, 320 124, 336 120" fill="none" stroke="var(--color-border-strong)" strokeWidth="1.5" />

      <circle cx="358" cy="114" r="26" fill="var(--color-primary)" opacity="0.12" />
      <circle cx="358" cy="114" r="20.5" fill="var(--color-primary)" />
      <text x="358" y="118" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--color-white)">
        {t("howItWorks.svgAvg")}
      </text>
    </svg>
  );
}

export default function HowItWorksPage() {
  const { t } = useTranslation();
  const [activeRuleId, setActiveRuleId] = useState(RULE_IDS[0]);

  return (
    <main className="page-width how-page">
      <header className="page-intro how-hero">
        <h1>{t("howItWorks.title")}</h1>
        <p>{t("howItWorks.lead")}</p>
      </header>

      <section className="how-section" aria-labelledby="how-data-title">
        <div className="how-data-row">
          <div className="how-prose">
            <span className="how-chapter">{t("howItWorks.ch1")}</span>
            <h2 id="how-data-title">{t("howItWorks.ch1Title")}</h2>
            <p>
              <Trans i18nKey="howItWorks.ch1P1" components={{ strong: <strong /> }} />
            </p>
            <p>{t("howItWorks.ch1P2")}</p>
            <p className="how-inline-note">
              <Trans i18nKey="howItWorks.ch1Tip" components={{ strong: <strong /> }} />
            </p>
          </div>

          <div className="how-art">
            <StochasticIllustration />
          </div>
        </div>
      </section>

      <section className="how-section" aria-labelledby="how-hierarchy-title">
        <div className="how-section-head">
          <span className="how-chapter">{t("howItWorks.ch2")}</span>
          <h2 id="how-hierarchy-title">{t("howItWorks.ch2Title")}</h2>
        </div>

        <div className="how-timeline">
          {STEP_META.map(({ key, icon: Icon }, idx) => (
            <article key={key} className="how-timeline-item">
              <div className="how-timeline-head">
                <div className="how-timeline-node">
                  <Icon size={18} aria-hidden="true" />
                </div>
              </div>
              <h3>
                <span className="how-timeline-step">0{idx + 1}</span>
                {t(`howItWorks.steps.${key}.title`)}
              </h3>
              <p>{t(`howItWorks.steps.${key}.description`)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="how-section" aria-labelledby="how-rules-title">
        <div className="how-section-head">
          <span className="how-chapter">{t("howItWorks.ch3")}</span>
          <h2 id="how-rules-title">{t("howItWorks.ch3Title")}</h2>
          <p>{t("howItWorks.ch3Lead")}</p>
        </div>

        <div className="how-rules-interactive">
          <div className="how-rules-tabs" role="tablist" aria-label={t("common.sharingRules")}>
            {RULE_IDS.map((ruleId) => {
              const isActive = ruleId === activeRuleId;
              return (
                <button
                  key={ruleId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`how-rule-tab ${isActive ? "is-active" : ""}`}
                  onClick={() => setActiveRuleId(ruleId)}
                >
                  {t(`rules.${ruleId}.label`)}
                </button>
              );
            })}
          </div>

          <div className="how-rule-panel" role="tabpanel">
            <div className="how-rule-panel-body">
              <h3>{t(`rules.${activeRuleId}.label`)}</h3>
              <p>{t(`rules.${activeRuleId}.how`)}</p>
            </div>
            <div className="how-rule-panel-result">
              <p>
                <span className="how-method-result-label">
                  {t("howItWorks.resultLabel")}{" "}
                </span>
                {t(`rules.${activeRuleId}.result`)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="how-section" aria-labelledby="how-dimensions-title">
        <div className="how-section-head">
          <span className="how-chapter">{t("howItWorks.ch4")}</span>
          <h2 id="how-dimensions-title">{t("howItWorks.ch4Title")}</h2>
          <p>{t("howItWorks.ch4Lead")}</p>
        </div>

        <div className="how-dimensions-open">
          {DIMENSION_META.map(({ key, icon: Icon }) => (
            <div key={key} className={`how-dimension-open is-${key}`}>
              <div className="how-card-title-row">
                <span className="how-dimension-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <h3>{t(`sections.${key}.title`)}</h3>
              </div>
              <p>{t(`howItWorks.dimensions.${key}`)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="how-cta-band">
        <div className="how-cta-copy">
          <h2>{t("howItWorks.ctaTitle")}</h2>
          <p>{t("howItWorks.ctaLead")}</p>
        </div>
        <div className="how-cta-buttons">
          <Link to="/results" className="button-secondary how-cta-link">
            {t("howItWorks.ctaView")}
          </Link>
          <Link to="/configure/data" className="button-primary how-cta-link">
            {t("howItWorks.ctaConfigure")}
          </Link>
        </div>
      </section>
    </main>
  );
}
