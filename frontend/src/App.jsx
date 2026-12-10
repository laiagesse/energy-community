import { Navigate, Route, Routes } from "react-router-dom";
import SiteLayout from "./components/SiteLayout";
import DataStartPage from "./pages/DataStartPage";
import CommunityPage from "./pages/CommunityPage";
import CommunityResultsPage from "./pages/CommunityResultsPage";
import CompareResultsPage from "./pages/CompareResultsPage";
import ProsumerResultsPage from "./pages/ProsumerResultsPage";
import ProsumerDetailResultsPage from "./pages/ProsumerDetailResultsPage";
import ProsumersPage, { ProsumerFormPage } from "./pages/ProsumersPage";
import AlternativesPage from "./pages/AlternativesPage";
import ReviewPage from "./pages/ReviewPage";
import CompareSimulationsPage from "./pages/CompareSimulationsPage";
import HomePage from "./pages/HomePage";

import { WizardProvider } from "./context/WizardContext";
import SimulationsResultsPage from "./pages/SimulationsResultsPage";
import SimulationProgressPage from "./pages/SimulationProgressPage";

function Placeholder({ title }) {
  return <div className="page-width placeholder">
    <span className="eyebrow">COMMUNITY TWIN</span>
    <h1>{title}</h1><p>This page will be developed in the next phases.</p>
    </div>;
}

export default function App() {
  return <WizardProvider><Routes><Route element={<SiteLayout />}>
    <Route path="/" element={<HomePage />} />
    <Route path="/configure/data" element={<DataStartPage />} />
    <Route path="/configure/community" element={<CommunityPage/>} />
    <Route path="/configure/prosumers" element={<ProsumersPage/>}/>
    <Route path="/configure/prosumers/new" element={<ProsumerFormPage/>}/>
    <Route path="/configure/prosumers/:id" element={<ProsumerFormPage/>}/>
    <Route path="/configure/alternatives" element={<AlternativesPage/>} />
    <Route path="/configure/review" element={<ReviewPage/>} />
    <Route path="/simulation/:simulationId" element={<SimulationProgressPage />} />
    <Route path="/results" element={<SimulationsResultsPage/>} />
    <Route path="/results/compare-simulations" element={<CompareSimulationsPage />} />
    <Route path="/results/community" element={<CommunityResultsPage />} />
    <Route path="/results/prosumers" element={<ProsumerResultsPage />} />
    <Route path="/results/prosumer-detail" element={<ProsumerDetailResultsPage />} />
    <Route path="/results/compare" element={<CompareResultsPage />} />
    <Route path="/how-it-works" element={<Placeholder title="How It Works" />} />
    <Route path="/examples" element={<Placeholder title="Examples" />} />
    <Route path="/contact" element={<Placeholder title="Contact" />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Route></Routes></WizardProvider>;
}
