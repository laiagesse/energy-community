import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

export default function ResultsTabs() {
  const { t } = useTranslation();
  const location = useLocation();
  const query = location.search;

  return (
    <nav className="results-tabs" aria-label={t("results.tabs.aria")}>
      <NavLink to={`/results/community${query}`}>{t("results.tabs.community")}</NavLink>
      <NavLink to={`/results/prosumers${query}`}>{t("results.tabs.prosumers")}</NavLink>
      <NavLink to={`/results/prosumer-detail${query}`}>{t("results.tabs.prosumerDetail")}</NavLink>
      <NavLink to={`/results/compare${query}`}>{t("results.tabs.compare")}</NavLink>
    </nav>
  );
}
