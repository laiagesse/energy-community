import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useState } from "react";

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

import { WizardProvider, useWizard } from "./context/WizardContext";
import SimulationsResultsPage from "./pages/SimulationsResultsPage";
import SimulationProgressPage from "./pages/SimulationProgressPage";
import LoginPage from "./pages/LoginPage";
import ContactPage from "./pages/ContactPage";
import HowItWorksPage from "./pages/HowItWorksPage";
import UserManualPage from "./pages/UserManualPage";

function RequireAuth({ user }) {
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <Outlet />;
}

function WizardGuard() {
  const { wizardInitialized } = useWizard();
  if (!wizardInitialized) {
    return <Navigate to="/configure/data" replace />;
  }
  return <Outlet />;
}

function Placeholder({ title }) {
  return <div className="page-width placeholder">
    <span className="eyebrow">COMMUNITY TWIN</span>
    <h1>{title}</h1><p>This page will be developed in the next phases.</p>
    </div>;
}

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("auth_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const handleLogout = () => {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
    setUser(null);
  };

  return (
    <WizardProvider>
      <Routes>
        <Route element={<SiteLayout user={user} onLogout={handleLogout} />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage onLoginSuccess={setUser} />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/manual" element={<UserManualPage />} />
          <Route path="/contact" element={<ContactPage />} />

          <Route element={<RequireAuth user={user} />}>
            <Route path="/configure/data" element={<DataStartPage />} />

            <Route element={<WizardGuard />}>
              <Route path="/configure/community" element={<CommunityPage />} />
              <Route path="/configure/prosumers" element={<ProsumersPage />} />
              <Route path="/configure/prosumers/new" element={<ProsumerFormPage />} />
              <Route path="/configure/prosumers/edit/:uid" element={<ProsumerFormPage />} />
              <Route path="/configure/alternatives" element={<AlternativesPage />} />
              <Route path="/configure/review" element={<ReviewPage />} />
            </Route>

            <Route path="/simulation/:simulationId" element={<SimulationProgressPage />} />
            <Route path="/results" element={<SimulationsResultsPage />} />
            <Route path="/results/compare-simulations" element={<CompareSimulationsPage />} />
            <Route path="/results/community" element={<CommunityResultsPage />} />
            <Route path="/results/prosumers" element={<ProsumerResultsPage />} />
            <Route path="/results/prosumer-detail" element={<ProsumerDetailResultsPage />} />
            <Route path="/results/compare" element={<CompareResultsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </WizardProvider>
  );
}