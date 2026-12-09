import { createContext, useContext, useMemo, useState } from "react";

const WizardContext = createContext(null);

export function WizardProvider({ children }) {
  const [simulationName, setSimulationName] = useState("");
  const [data, setData] = useState({ source: "example", solarFile: null, windFile: null });
  const [community, setCommunity] = useState({
    pvCost: "", windCost: "", batteryCost: "",
    pvLife: "", windLife: "", batteryLife: "",
    communityPv: "", communityWind: "", communityBattery: "",
    batteryChargePrice: "", p2pRule: "market",
  });
  const [bulkProsumerFile, setBulkProsumerFile] = useState(null);
  const [prosumers, setProsumers] = useState([]);
  const [prosumerExamplesLoaded, setProsumerExamplesLoaded] = useState(false);
  const [alternatives, setAlternatives] = useState({
    selectedMonths: [
      "january", "february", "march", "april", "may", "june",
      "july", "august", "september", "october", "november", "december",
    ],
    selectedP2P: [],
  });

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
  }), [
    simulationName, data, community, prosumers, bulkProsumerFile,
    normalizedAlternatives, prosumerExamplesLoaded,
  ]);

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}

export function useWizard() {
  const context = useContext(WizardContext);
  if (!context) throw new Error("useWizard must be used inside WizardProvider");
  return context;
}