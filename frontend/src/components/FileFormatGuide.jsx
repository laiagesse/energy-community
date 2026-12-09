import { useState } from "react";
import { FileSpreadsheet, ChevronDown, ChevronUp, Copy, Check } from "lucide-react";

const FORMAT_PRESETS = {
  generation: {
    title: "CSV format instructions · Generation",
    rules: [
      {
        label: "File & separator",
        text: "Standard .csv file with columns separated by a semicolon (;) or comma (,), using a dot (.) as decimal separator.",
      },
      {
        label: "Time coverage",
        text: "Exactly 1 full calendar year of consecutive hourly timestamps covering all 12 months (8,760 rows, or 8,784 in a leap year), with no gaps, duplicates, or missing values.",
      },
      {
        label: "Year consistency",
        text: "Any calendar year is accepted, as long as all custom CSV files uploaded in the simulation belong to the same year.",
      },
    ],
    columns: [
      {
        name: "Datetime",
        detail: "Hourly timestamp in YYYY-MM-DD HH:MM:SS format (e.g. 2024-01-01 00:00:00).",
      },
      {
        name: "Value",
        detail: "Finite, non-negative generation in kWh/kW (energy produced per installed kW).",
      },
    ],
    sampleName: "generation.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.000
2024-01-01 01:00:00;0.000
2024-01-01 12:00:00;0.542`,
  },
  consumption: {
    title: "CSV format instructions · Consumption",
    rules: [
      {
        label: "File & separator",
        text: "Standard .csv file with columns separated by a semicolon (;) or comma (,), using a dot (.) as decimal separator.",
      },
      {
        label: "Time coverage",
        text: "Exactly 1 full calendar year of consecutive hourly timestamps covering all 12 months (8,760 rows, or 8,784 in a leap year), with no gaps, duplicates, or missing values.",
      },
      {
        label: "Year consistency",
        text: "Must belong to the same calendar year as any other custom CSV files uploaded in the simulation.",
      },
    ],
    columns: [
      {
        name: "Datetime",
        detail: "Hourly timestamp in YYYY-MM-DD HH:MM:SS format (e.g. 2024-01-01 00:00:00).",
      },
      {
        name: "Value",
        detail: "Finite, non-negative hourly electricity consumption in kWh.",
      },
    ],
    sampleName: "consumption.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.415
2024-01-01 01:00:00;0.380
2024-01-01 02:00:00;0.342`,
  },
  price: {
    title: "CSV format instructions · Hourly tariff prices",
    rules: [
      {
        label: "File & separator",
        text: "Standard .csv file with columns separated by a semicolon (;) or comma (,), using a dot (.) as decimal separator.",
      },
      {
        label: "Time coverage",
        text: "Exactly 1 full calendar year of consecutive hourly timestamps covering all 12 months (8,760 rows, or 8,784 in a leap year), with no gaps, duplicates, or missing values.",
      },
      {
        label: "Year consistency",
        text: "Must belong to the same calendar year as any other custom CSV files uploaded in the simulation.",
      },
    ],
    columns: [
      {
        name: "Datetime",
        detail: "Hourly timestamp in YYYY-MM-DD HH:MM:SS format (e.g. 2024-01-01 00:00:00).",
      },
      {
        name: "Value",
        detail: "Finite hourly electricity price in €/kWh. Negative market prices are supported.",
      },
    ],
    sampleName: "prices.csv",
    sample: `Datetime;Value
2024-01-01 00:00:00;0.1045
2024-01-01 01:00:00;0.0982
2024-01-01 02:00:00;-0.0050`,
  },
  prosumers: {
    title: "CSV format instructions · Bulk prosumer import",
    rules: [
      {
        label: "File & separator",
        text: "Standard .csv file with columns separated by a comma (,), using a dot (.) as decimal separator.",
      },
      {
        label: "Row limits",
        text: "Between 1 and 1,000 prosumer rows (excluding the header), with all 9 columns present on every row.",
      },
    ],
    columns: [
      {
        name: "Prosumer ID",
        detail: "Unique, non-empty identifier for each community member (e.g. P-01).",
      },
      {
        name: "alpha",
        detail: "Community share between 0 and 1. The sum of alpha across all rows must equal 1.00.",
      },
      {
        name: "MPW_PV, MPW_WT, ME_B",
        detail: "Maximum installable PV (kW), Wind (kW), and Battery capacity (kWh), all ≥ 0.",
      },
      {
        name: "pw_pv, pw_wt, ic_B",
        detail: "Currently installed PV (kW), Wind (kW), and Battery capacity (kWh), all ≥ 0.",
      },
      {
        name: "tariff",
        detail: "Tariff type code: 1 = Fixed, 2 = Time-of-use, 3 = Dynamic.",
      },
    ],
    sampleName: "prosumer_configuration.csv",
    sample: `Prosumer ID,alpha,MPW_PV,MPW_WT,ME_B,pw_pv,pw_wt,ic_B,tariff
P-01,0.500,15,15,10,0.3971,0.0948,0,1
P-02,0.500,15,15,10,0.0000,1.8300,0,2`,
  },
};

export function FileFormatGuide({ preset, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const spec = FORMAT_PRESETS[preset];

  if (!spec) return null;

  const copySample = async () => {
    try {
      await navigator.clipboard.writeText(spec.sample);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignora si el navegador bloqueja el porta-retalls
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
          <span>{spec.title}</span>
        </span>

        <span className="file-guide-toggle">
          <span>{open ? "Hide" : "View requirements & example"}</span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {open && (
        <div className="file-guide-body">
          <div className="file-guide-details">
            <h4 className="file-guide-subtitle">General requirements</h4>
            <ul className="file-guide-rules">
              {spec.rules.map((rule) => (
                <li key={rule.label}>
                  <strong>{rule.label}:</strong> {rule.text}
                </li>
              ))}
            </ul>

            <h4 className="file-guide-subtitle">Required columns (exact header names)</h4>
            <ul className="file-guide-rules">
              {spec.columns.map((col) => (
                <li key={col.name}>
                  <code>{col.name}</code> — {col.detail}
                </li>
              ))}
            </ul>
          </div>

          <div className="file-guide-sample">
            <div className="file-guide-sample-head">
              <span>Example · {spec.sampleName}</span>
              <button
                type="button"
                className="file-guide-copy"
                onClick={copySample}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="file-guide-pre">
              <code>{spec.sample}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}