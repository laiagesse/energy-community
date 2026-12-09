import { NavLink } from "react-router-dom";
import logoIocUpc from "../assets/logo_1_ioc_upc.webp";
import logoMinisteri from "../assets/logo_4_ministeri.webp";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand-block">
          <NavLink to="/" className="footer-brand" end>
            <span className="brand-icon">E</span>
            <span>Community Twin</span>
          </NavLink>
        </div>

        <div className="footer-logos">
          <a
            href="https://ioc.upc.edu"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-logo-link"
            title="Institut d'Organització i Control de Sistemes Industrials (UPC)"
          >
            <img
              src={logoIocUpc}
              alt="Universitat Politècnica de Catalunya · BarcelonaTech — Institut d'Organització i Control de Sistemes Industrials (IOC)"
              className="footer-logo footer-logo-ioc"
              loading="lazy"
            />
          </a>

          <span className="footer-logo-divider" aria-hidden="true" />

          <a
            href="https://www.aei.gob.es"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-logo-link"
            title="Ministerio de Ciencia e Innovación"
          >
            <img
              src={logoMinisteri}
              alt="Gobierno de España · Ministerio de Ciencia e Innovación"
              className="footer-logo footer-logo-ministry"
              loading="lazy"
            />
          </a>
        </div>
      </div>
    </footer>
  );
}