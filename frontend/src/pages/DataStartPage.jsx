import { useState } from "react";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader, UploadRow, RadioCard } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { FileFormatGuide } from "../components/FileFormatGuide";

export default function DataStartPage() {
  const { data, setData, setWizardInitialized } = useWizard();
  const source = data.source || "example";
  const solarFile = data.solarFile || null;
  const windFile = data.windFile || null;
  const updateData = (updates) => setData((previous) => ({ ...previous, ...updates }));

  const [showErrors, setShowErrors] = useState(false);
  const [fileErrors, setFileErrors] = useState({});

  const chooseFile = (kind, file) => {
    if (!file) return;
    let error = "";

    if (!file.name.toLowerCase().endsWith(".csv")) {
      error = "Please select a .csv file.";
    } else if (file.size === 0) {
      error = "The selected CSV file is empty.";
    }

    setFileErrors((prev) => ({ ...prev, [kind]: error }));

    if (error) {
      updateData({
        [kind === "solar" ? "solarFile" : "windFile"]: null,
      });
      return;
    }
    updateData({
      [kind === "solar" ? "solarFile" : "windFile"]: file,
    });
  };

  const count = Number(!!solarFile) + Number(!!windFile);
  const canContinue = source === "example" || (count === 2 && !fileErrors.solar && !fileErrors.wind);

  const next = () => {
    setShowErrors(true);
    if (canContinue) {
      setWizardInitialized(true);
    }
    return canContinue;
  };

  return (
    <main className="page-width">
      <DataHeader
        step={1}
        title="Energy Generation Data"
        description="Choose which solar and wind generation data you want to use for the simulation."
      />
      <StepProgress current={1} />

      <div className="source-options">
        <RadioCard
          name="dataSource"
          value="example"
          selected={source === "example"}
          onChange={(value) => {
            updateData({ source: value });
            setShowErrors(false);
          }}
          title="Try with default data"
          description="Explore the simulation using predefined solar and wind production profiles."
          note="Barcelona · 1 year of hourly data."
        />

        <RadioCard
          name="dataSource"
          value="custom"
          selected={source === "custom"}
          onChange={(value) => {
            updateData({ source: value });
            setShowErrors(false);
          }}
          title="Upload your own data"
          description="Upload the solar and wind production data for your location in CSV format."
          note="CSV only · hourly generation data"
        />
      </div>

      {source === "custom" && (
        <SectionCard
          title="Generation data files"
          description={`${count} of 2 files uploaded`}
          className="upload-panel-react"
        >
          <UploadRow
            title="Solar photovoltaic production"
            file={solarFile}
            onFile={(file) => chooseFile("solar", file)}
            templateUrl="/templates/solar.csv"
            error={fileErrors.solar || (showErrors && !solarFile ? "Upload the solar production CSV file." : "")}
          />
          <UploadRow
            title="Wind power production"
            file={windFile}
            onFile={(file) => chooseFile("wind", file)}
            templateUrl="/templates/wind.csv"
            error={fileErrors.wind || (showErrors && !windFile ? "Upload the wind production CSV file." : "")}
          />
          <FileFormatGuide preset="generation" />
        </SectionCard>
      )}

      <DataFooter
        step={1}
        status={source === "example" ? "Default data selected" : `${count} of 2 files uploaded`}
        detail={
          source === "example"
            ? "Next step: Community"
            : canContinue
              ? "Files ready to continue"
              : "Upload both files to continue"
        }
        nextTo="/configure/community"
        onNext={next}
      />
    </main>
  );
}