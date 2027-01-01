import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, BookOpen, Info, Mail } from "lucide-react";
import mailImg from "../assets/email.png";

export default function ContactPage() {
  const { t } = useTranslation();

  const resources = [
    {
      to: "/how-it-works",
      icon: Info,
      title: t("nav.howItWorks"),
      description: t("contact.howItWorksDesc"),
    },
    {
      to: "/manual",
      icon: BookOpen,
      title: t("nav.manual"),
      description: t("contact.manualDesc"),
    },
  ];

  return (
    <main className="page-width contact-page">
      <header className="page-intro">
        <h1>{t("contact.title")}</h1>
      </header>

      <div className="contact-layout">
        <section aria-labelledby="contact-email-title">
          <h2 id="contact-email-title" className="contact-title">
            <Mail size={18} aria-hidden="true" />
            {t("contact.emailTitle")}
          </h2>
          <p className="contact-text">{t("contact.emailText")}</p>
          <img src={mailImg} alt={t("contact.emailAlt")} className="contact-email-img" />
        </section>

        <nav className="contact-resources" aria-labelledby="contact-resources-title">
          <h2 id="contact-resources-title" className="contact-title">
            {t("contact.resourcesTitle")}
          </h2>
          <p className="contact-text">{t("contact.resourcesText")}</p>
          <ul>
            {resources.map(({ to, icon: Icon, title, description }) => (
              <li key={to}>
                <Link to={to} className="contact-quick-link">
                  <Icon size={18} aria-hidden="true" />
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}
