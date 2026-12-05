import { createContext, useContext, useMemo, useState } from "react";

const WizardContext = createContext(null);

export function WizardProvider({ children }) {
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
    months: true,
    p2p: true,
    pv: true,
    wind: false,
    battery: true,
    tariff: false,
    consumption: false,
    selectedMonths: [
      "january", "february", "march", "april", "may", "june",
      "july", "august", "september", "october", "november", "december",
    ],
    selectedP2P: ["market", "environmental"],
    pvAlternatives: null,
    windAlternatives: null,
    batteryAlternatives: null,
    tariffVariation: { direction: "increase", pct: "15" },
    consumptionVariation: { direction: "increase", pct: "15" },
  });
  const value = useMemo(() => ({
    data, setData, community, setCommunity, prosumers, setProsumers,
    bulkProsumerFile, setBulkProsumerFile, alternatives, setAlternatives,
    prosumerExamplesLoaded, setProsumerExamplesLoaded,
  }), [data, community, prosumers, bulkProsumerFile, alternatives, prosumerExamplesLoaded]);
  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}
export function useWizard() {
  const context = useContext(WizardContext);
  if (!context) throw new Error("useWizard must be used inside WizardProvider");
  return context;
}
