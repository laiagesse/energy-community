import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader, UploadRow, RadioCard } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";
import { FileFormatGuide } from "../components/FileFormatGuide";

export default function DataStartPage() {
  const { t } = useTranslation();
  const { data, setData, setWizardInitialized } = useWizard();
  const source = data.source || "example";
  const solarFile = data.solarFile || null;
  const windFile = data.windFile || null;
  const updateData = (updates) => setData((previous) => ({ ...previous, ...updates }));

  const [showErrors, setShowErrors] = useState(false);
  const [fileErrorKeys, setFileErrorKeys] = useState({});

  const chooseFile = (kind, file) => {
    if (!file) return;
    let errorKey = "";

    if (!file.name.toLowerCase().endsWith(".csv")) {
      errorKey = "validation.csvOnly";
    } else if (file.size === 0) {
      errorKey = "validation.csvEmpty";
    }

    setFileErrorKeys((prev) => ({ ...prev, [kind]: errorKey }));

    if (errorKey) {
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
  const canContinue =
    source === "example" || (count === 2 && !fileErrorKeys.solar && !fileErrorKeys.wind);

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
        title={t("wizard.data.title")}
        description={t("wizard.data.description")}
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
          title={t("wizard.data.defaultTitle")}
          description={t("wizard.data.defaultDesc")}
          note={t("wizard.data.defaultNote")}
        />

        <RadioCard
          name="dataSource"
          value="custom"
          selected={source === "custom"}
          onChange={(value) => {
            updateData({ source: value });
            setShowErrors(false);
          }}
          title={t("wizard.data.customTitle")}
          description={t("wizard.data.customDesc")}
          note={t("wizard.data.customNote")}
        />
      </div>

      {source === "custom" && (
        <SectionCard
          title={t("wizard.data.filesTitle")}
          description={t("wizard.data.filesUploaded", { count })}
          className="upload-panel-react"
        >
          <UploadRow
            title={t("wizard.data.solarRow")}
            file={solarFile}
            onFile={(file) => chooseFile("solar", file)}
            templateUrl="/templates/solar.csv"
            error={
              fileErrorKeys.solar
                ? t(fileErrorKeys.solar)
                : showErrors && !solarFile
                  ? t("wizard.data.solarError")
                  : ""
            }
          />
          <UploadRow
            title={t("wizard.data.windRow")}
            file={windFile}
            onFile={(file) => chooseFile("wind", file)}
            templateUrl="/templates/wind.csv"
            error={
              fileErrorKeys.wind
                ? t(fileErrorKeys.wind)
                : showErrors && !windFile
                  ? t("wizard.data.windError")
                  : ""
            }
          />
          <FileFormatGuide preset="generation" />
        </SectionCard>
      )}

      <DataFooter
        step={1}
        status={
          source === "example"
            ? t("wizard.data.defaultSelected")
            : t("wizard.data.filesUploaded", { count })
        }
        detail={
          source === "example"
            ? t("wizard.data.nextStep")
            : canContinue
              ? t("wizard.data.filesReady")
              : t("wizard.data.uploadBoth")
        }
        nextTo="/configure/community"
        onNext={next}
      />
    </main>
  );
}
