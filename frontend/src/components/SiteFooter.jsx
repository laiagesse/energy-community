import logoIocUpc from "../assets/logo_1_ioc_upc.webp";
import logoDops from "../assets/logo_2_dops.webp";
import logoKuLeuven from "../assets/KU_Leuven_logo.svg.webp";
import logoMinisteri from "../assets/logo_4_ministeri.webp";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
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
              className="footer-logo"
              loading="lazy"
            />
          </a>

          <span className="footer-logo-divider" aria-hidden="true" />

          <a
            href="https://dops.upc.edu/en"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-logo-link"
            title="Design and Optimization of Processes and Services (DOPS · UPC)"
          >
            <img
              src={logoDops}
              alt="DOPS — Design and Optimization of Processes and Services"
              className="footer-logo"
              loading="lazy"
            />
          </a>

          <span className="footer-logo-divider" aria-hidden="true" />

          <a
            href="https://www.kuleuven.be"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-logo-link"
            title="KU Leuven"
          >
            <img
              src={logoKuLeuven}
              alt="KU Leuven"
              className="footer-logo"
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
              className="footer-logo"
              loading="lazy"
            />
          </a>
        </div>
      </div>
    </footer>
  );
}