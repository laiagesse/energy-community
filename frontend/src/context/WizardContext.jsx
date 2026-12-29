import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const WizardContext = createContext(null);

const DEFAULT_DATA = { source: "example", solarFile: null, windFile: null };

const DEFAULT_COMMUNITY = {
  pvCost: "", windCost: "", batteryCost: "",
  pvLife: "", windLife: "", batteryLife: "",
  communityPv: "", communityWind: "", communityBattery: "",
  batteryChargePrice: "", p2pRule: "market",
};

const DEFAULT_ALTERNATIVES = {
  selectedMonths: [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
  ],
  selectedP2P: [],
};

export function WizardProvider({ children }) {
  const [simulationName, setSimulationName] = useState("");
  const [data, setData] = useState(DEFAULT_DATA);
  const [community, setCommunity] = useState(DEFAULT_COMMUNITY);
  const [bulkProsumerFile, setBulkProsumerFile] = useState(null);
  const [prosumers, setProsumers] = useState([]);
  const [prosumerExamplesLoaded, setProsumerExamplesLoaded] = useState(false);
  const [alternatives, setAlternatives] = useState(DEFAULT_ALTERNATIVES);
  const [wizardInitialized, setWizardInitialized] = useState(false);

  const resetWizard = useCallback(() => {
    setSimulationName("");
    setData(DEFAULT_DATA);
    setCommunity(DEFAULT_COMMUNITY);
    setBulkProsumerFile(null);
    setProsumers([]);
    setProsumerExamplesLoaded(false);
    setAlternatives(DEFAULT_ALTERNATIVES);
    setWizardInitialized(false);
  }, []);

  useEffect(() => {
    if (!wizardInitialized) return;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [wizardInitialized]);

  const normalizedAlternatives = useMemo(() => {
    const currentP2P = alternatives.selectedP2P ?? [];
    const rule = community.p2pRule;
    const selectedP2P =
      rule && !currentP2P.includes(rule)
        ? [...currentP2P, rule]
        : currentP2P;

    return {
      ...alternatives,
      selectedP2P,
    };
  }, [alternatives, community.p2pRule]);

  const value = useMemo(() => ({
    simulationName, setSimulationName,
    data, setData, community, setCommunity, prosumers, setProsumers,
    bulkProsumerFile, setBulkProsumerFile,
    alternatives: normalizedAlternatives,
    setAlternatives,
    prosumerExamplesLoaded, setProsumerExamplesLoaded,
    wizardInitialized, setWizardInitialized,
    resetWizard,
  }), [
    simulationName, data, community, prosumers, bulkProsumerFile,
    normalizedAlternatives, prosumerExamplesLoaded,
    wizardInitialized, resetWizard,
  ]);

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}

export function useWizard() {
  const context = useContext(WizardContext);
  if (!context) throw new Error("useWizard must be used inside WizardProvider");
  return context;
}