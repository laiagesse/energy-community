import { useState } from "react";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader, UploadRow, RadioCard } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

export default function DataStartPage() {
  const { data, setData } = useWizard();
  const source = data.source || "example";
  const solarFile = data.solarFile || null;
  const windFile = data.windFile || null;
  const updateData = (updates) => setData((previous) => ({ ...previous, ...updates }));

  const [showErrors, setShowErrors] = useState(false);
  const [fileErrors, setFileErrors] = useState({});
  
  ////////////////////////////////////////////////////arreglar
  const chooseFile = (kind, file) => {
    if (!file) return;
    let error = "";
    if (file.size > 20 * 1024 * 1024) error = "The file exceeds the 20 MB limit.";
    else if (!file.name.toLowerCase().endsWith(".csv")) error = "Please select a .csv file.";
    setFileErrors(prev => ({ ...prev, [kind]: error }));
    if (error) { kind === "solar" ? setSolarFile(null) : setWindFile(null); return; }
    kind === "solar" ? setSolarFile(file) : setWindFile(file);
  };
  
  const count = Number(!!solarFile) + Number(!!windFile);
  const canContinue = source === "example" || count === 2;
  const next = () => {
    setShowErrors(true);
    if (source === "custom" && (!solarFile || !windFile || fileErrors.solar || fileErrors.wind)) return false;
    return true;
  };
  
  return <main className="page-width">
    <DataHeader step={1} title="Energy Generation Data" description="Choose which solar and wind generation data you want to use for the simulation."/>
    <StepProgress current={1} />

    <div className="source-options">
      <RadioCard
        name="dataSource"
        value="example"
        selected={source === "example"}
        onChange={(value) => updateData({ source: value })}
        title="Try with example data"
        description="Explore the simulation using predefined solar and wind production profiles."
        note="Barcelona · 1 year of hourly data."
      >
      </RadioCard>

      <RadioCard
        name="dataSource"
        value="custom"
        selected={source === "custom"}
        onChange={(value) => updateData({ source: value })}
        title="Upload your own data"
        description="Upload the solar and wind production data for your location in CSV format."
        note="CSV only · hourly generation data"
      >
      </RadioCard>
    </div>

    {source === "custom" && <SectionCard title="Generation data files" description={`${count} of 2 files uploaded`} className="upload-panel-react">
      <UploadRow title="Solar photovoltaic production" file={solarFile} onFile={file => chooseFile("solar", file)} templateUrl="/templates/generation.csv" error={fileErrors.solar || (showErrors && !solarFile ? "Upload the solar production CSV file." : "")} />
      <UploadRow title="Wind power production" file={windFile} onFile={file => chooseFile("wind", file)} templateUrl="/templates/generation.csv" error={fileErrors.wind || (showErrors && !windFile ? "Upload the wind production CSV file." : "")} />
      <div className="format-info">
        <h3>File format</h3>
        <p>Exactly two columns, separated by a semicolon.</p>
        <p>The CSV must contain exactly 8,760 unique, ascending hourly records. Values must be finite, non-negative numbers using a decimal point.</p>
        <div className="format-grid">
          <div><strong>Columns</strong><span>1) Datetime · format YYYY-MM-DD HH:MM:SS<br/>2) Value · energy in kWh per installed kW</span></div><code>Datetime;Value<br/>2025-01-01 00:00:00;0.142</code></div>
        </div>
    </SectionCard>}

    <DataFooter 
      step={1} 
      status={source === "example" ? "Example data selected" : `${count} of 2 files uploaded`} 
      detail={source === "example" ? "Next step: Community" : canContinue ? "Files ready to continue" : "Upload both files to continue"} 
      nextTo="/configure/community" 
      onNext={next} />
  </main>
}
