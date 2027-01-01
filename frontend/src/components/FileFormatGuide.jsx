import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileSpreadsheet, ChevronDown, ChevronUp, Copy, Check } from "lucide-react";

const SAMPLE_FILES = {
  generation: {
    sampleName: "generation.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.000
2024-01-01 01:00:00;0.000
2024-01-01 12:00:00;0.542`,
  },
  consumption: {
    sampleName: "consumption.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.415
2024-01-01 01:00:00;0.380
2024-01-01 02:00:00;0.342`,
  },
  price: {
    sampleName: "prices.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.1045
2024-01-01 01:00:00;0.0982
2024-01-01 02:00:00;-0.0050`,
  },
  prosumers: {
    sampleName: "prosumer_configuration.csv",
    sample: `Prosumer ID;alpha;pw_pv;pw_wt;ic_B;tariff
P-01;0.500;0.3971;0.0948;0;1
P-02;0.500;0.0000;1.8300;0;2`,
  },
};

export function FileFormatGuide({ preset, defaultOpen = false }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const sampleMeta = SAMPLE_FILES[preset];

  if (!sampleMeta) return null;

  const title = t(`fileGuide.presets.${preset}.title`);
  const rules = t(`fileGuide.presets.${preset}.rules`, { returnObjects: true }) || [];
  const columns = t(`fileGuide.presets.${preset}.columns`, { returnObjects: true }) || [];

  const copySample = async () => {
    try {
      await navigator.clipboard.writeText(sampleMeta.sample);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore if clipboard is blocked
    }
  };

  return (
    <div className={`file-guide ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="file-guide-bar"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="file-guide-title">
          <FileSpreadsheet size={15} />
          <span>{title}</span>
        </span>

        <span className="file-guide-toggle">
          <span>{open ? t("common.hide") : t("fileGuide.view")}</span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {open && (
        <div className="file-guide-body">
          <div className="file-guide-details">
            <h4 className="file-guide-subtitle">{t("fileGuide.generalRequirements")}</h4>
            <ul className="file-guide-rules">
              {rules.map((rule) => (
                <li key={rule.label}>
                  <strong>{rule.label}:</strong> {rule.text}
                </li>
              ))}
            </ul>

            <h4 className="file-guide-subtitle">{t("fileGuide.requiredColumns")}</h4>
            <ul className="file-guide-rules">
              {columns.map((col) => (
                <li key={col.name}>
                  <code>{col.name}</code> — {col.detail}
                </li>
              ))}
            </ul>
          </div>

          <div className="file-guide-sample">
            <div className="file-guide-sample-head">
              <span>{t("fileGuide.example", { name: sampleMeta.sampleName })}</span>
              <button
                type="button"
                className="file-guide-copy"
                onClick={copySample}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? t("common.copied") : t("common.copy")}</span>
              </button>
            </div>
            <pre className="file-guide-pre">
              <code>{sampleMeta.sample}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
