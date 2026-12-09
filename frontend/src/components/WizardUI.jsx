import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Download, FileUp, Upload } from "lucide-react";

export function RadioCard({
  name, value, selected, onChange, title, description, note, children,
  className = "", invalid = false, error,
}) {
  return (
    <div className={`radio-card ${selected ? "selected" : ""} ${invalid || error ? "is-invalid" : ""} ${className}`}>
      <label className="radio-card-header">
        <input
          type="radio"
          name={name}
          value={value}
          checked={!!selected}
          onChange={() => onChange?.(value)}
          aria-invalid={invalid || !!error}
          aria-describedby={error ? `${name}-${String(value)}-error` : undefined}
        />
        <span className="radio-card-content">
          <strong>{title}</strong>
          {description && <span>{description}</span>}
          {note && <em>{note}</em>}
        </span>
      </label>
      {children && <div className="radio-card-body">{children}</div>}
      {error && <p className="field-error" id={`${name}-${String(value)}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function UploadRow({ title, file, onFile, error, accept = ".csv,text/csv", disabled = false, templateUrl = "/templates/generation.csv"}) {
  const uniqueId = useId();
  const inputId = `${uniqueId}-${String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const [fileUrl, setFileUrl] = useState(null);

  useEffect(() => {
    if (!file) {
      setFileUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setFileUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return (
    <div className={`upload-row ${file ? "has-file" : ""} ${error ? "is-invalid" : ""}`}>
      <div className="upload-main">
        <div className="upload-symbol" aria-hidden="true">
          <FileUp size={18} />
        </div>

        <div className="upload-file-label">
          <strong>{title}</strong>

          {file && fileUrl && (
            <a
              className="upload-file-chip"
              href={fileUrl}
              download={file.name}
              title={`Download ${file.name}`}
            >
              <CheckCircle2 size={14} />
              <span>{file.name}</span>
              <Download size={13} className="upload-chip-download" />
            </a>
          )}

          {error ? (
            <span className="upload-inline-error" role="alert">
              <AlertCircle size={13} />
              <span>{error}</span>
            </span>
          ) : (
            !file && <span className="upload-placeholder">No file uploaded · pending</span>
          )}
        </div>
      </div>

      <div className="upload-actions">
        <label
          className={`button-secondary upload-button ${disabled ? "is-disabled" : ""}`}
          htmlFor={inputId}
        >
          <Upload size={14} />
          <span>{file ? "Replace" : "Upload file"}</span>
          <input
            id={inputId}
            type="file"
            accept={accept}
            disabled={disabled}
            onChange={(event) => {
              const selectedFile = event.target.files?.[0];
              if (selectedFile) onFile?.(selectedFile);
              event.target.value = "";
            }}
          />
        </label>

        <a className="button-template" href={templateUrl} download>
          <Download size={14} />
          <span>Template</span>
        </a>
      </div>
    </div>
  );
}


export function DataHeader({ step, eyebrow = "CONFIGURE SIMULATION", title, description }) {
  return (
    <header className="page-intro">
      <span className="eyebrow">{eyebrow}{step != null ? ` · STEP ${step} OF 5` : ""}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
  );
}

export function SectionCard({ title, description, action, children, className = "" }) {
  return (
    <section className={`wizard-card ${className}`}>
      {(title || action) && (
        <div className="wizard-card-heading">
          {title && <div><h2>{title}</h2>{description && <p>{description}</p>}</div>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({
  label, value, onChange, unit, placeholder, type = "number", min, max,
  step = "any", help, required = false, invalid = false, error, id, name,
  onBlur, disabled = false,
}) {
  const hasError = invalid || !!error;
  const inputId = id || name || `field-${String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;
  return (
    <label className={`wizard-field ${hasError ? "is-invalid" : ""}`} htmlFor={inputId}>
      <span>{label}{required && <i> *</i>}</span>
      <div className="wizard-input-wrap">
        <input
          id={inputId}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={event => onChange?.(event.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          min={min}
          max={max}
          step={step}
          required={required}
          disabled={disabled}
          aria-invalid={hasError}
          aria-describedby={[help ? helpId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined}
        />
        {unit && <small>{unit}</small>}
      </div>
      {help && <small className="field-help" id={helpId}>{help}</small>}
      {error && <small className="field-error" id={errorId} role="alert">{error}</small>}
    </label>
  );
}

export function DataFooter({
  step, status, detail, nextLabel = "Next", nextTo, onNext,
  disabled = false, previousTo,
}) {
  const navigate = useNavigate();
  return (
    <footer className="wizard-footer">
      <button
        type="button"
        className="button-secondary"
        disabled={step <= 1}
        onClick={() => previousTo && navigate(previousTo)}
      >
        Previous
      </button>
      <div className="wizard-status" aria-live="polite">
        <strong>{status}</strong>
        <span>{detail}</span>
      </div>
      <button
        type="button"
        className="button-primary"
        disabled={disabled}
        onClick={async () => {
          const result = await onNext?.();
          if (result !== false && nextTo) navigate(nextTo);
          else if (!onNext && nextTo) navigate(nextTo);
        }}
      >
        {nextLabel} <span aria-hidden="true">→</span>
      </button>
    </footer>
  );
}
