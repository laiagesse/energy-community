import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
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

export function UploadRow({ title, file, onFile, error, accept = ".csv,text/csv", disabled = false, templateUrl }) {
  const { t } = useTranslation();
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
    <div className={`upload-row ${file ? "has-file" : ""} ${error ? "is-invalid" : ""}`.trim()}>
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
              title={t("upload.downloadTitle", { name: file.name })}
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
            !file && <span className="upload-placeholder">{t("upload.noFile")}</span>
          )}
        </div>
      </div>

      <div className="upload-actions">
        <label className={`button-secondary upload-button ${disabled ? "is-disabled" : ""}`.trim()}>
          <Upload size={14} />
          <span>{file ? t("upload.replace") : t("upload.uploadFile")}</span>
          <input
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

        {templateUrl && (
          <a className="button-template" href={templateUrl} download>
            <Download size={14} />
            <span>{t("upload.template")}</span>
          </a>
        )}
      </div>
    </div>
  );
}

export function DataHeader({ step, totalSteps = 5, eyebrow, title, description, action }) {
  const { t } = useTranslation();
  const resolvedEyebrow = eyebrow === undefined ? t("steps.configureEyebrow") : eyebrow;
  const showEyebrow = Boolean(resolvedEyebrow) || step != null;

  return (
    <header className="page-intro">
      {showEyebrow && (
        <span className="eyebrow">
          {resolvedEyebrow}
          {step != null
            ? `${resolvedEyebrow ? " · " : ""}${t("steps.stepOf", { step, total: totalSteps })}`
            : ""}
        </span>
      )}
      <div className="page-intro-row">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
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
  const fallbackId = useId();
  const hasError = invalid || !!error;
  const inputId = id || name || fallbackId;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;

  return (
    <label className={`wizard-field ${hasError ? "is-invalid" : ""}`.trim()} htmlFor={inputId}>
      <span>{label}{required && <i> *</i>}</span>
      <div className="wizard-input-wrap">
        <input
          id={inputId}
          name={name}
          type={type}
          value={value ?? ""}
          onChange={(event) => onChange?.(event.target.value)}
          onBlur={onBlur}
          onWheel={type === "number" ? (event) => event.currentTarget.blur() : undefined}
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
  step, status, detail, nextLabel, nextTo, onNext,
  disabled = false, previousTo,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isPending, setIsPending] = useState(false);
  const isBlocked = disabled || isPending;

  return (
    <footer className="wizard-footer">
      <button
        type="button"
        className="button-secondary"
        disabled={step <= 1 || isPending}
        onClick={() => previousTo && navigate(previousTo)}
      >
        {t("common.previous")}
      </button>
      <div className="wizard-status" aria-live="polite">
        <strong>{status}</strong>
        <span>{detail}</span>
      </div>
      <button
        type="button"
        className="button-primary"
        disabled={isBlocked}
        onClick={async () => {
          if (isBlocked) return;
          setIsPending(true);
          try {
            const result = await onNext?.();
            if (result !== false && nextTo) navigate(nextTo);
          } finally {
            setIsPending(false);
          }
        }}
      >
        {nextLabel || t("common.next")} <span aria-hidden="true">→</span>
      </button>
    </footer>
  );
}
