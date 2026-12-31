import { Link } from "react-router-dom";
import { ArrowRight, BookOpen, FileText, Mail } from "lucide-react";
import mailImg from "../assets/email.png";

const resources = [
  {
    to: "/how-it-works",
    icon: BookOpen,
    title: "How It Works",
    description: "How simulations are configured and evaluated.",
  },
  {
    to: "/examples",
    icon: FileText,
    title: "Manual",
    description: "Guidance on using the tool.",
  },
];

export default function ContactPage() {
  return (
    <main className="page-width contact-page">
      <header className="page-intro">
        <h1>Contact</h1>
      </header>

      <div className="contact-layout">
        <section aria-labelledby="contact-email-title">
          <h2 id="contact-email-title" className="contact-title">
            <Mail size={18} aria-hidden="true" />
            Email us
          </h2>
          <p className="contact-text">
            Send us an email for technical support, feedback, or questions about
            how simulations are configured and evaluated.
          </p>
          <img src={mailImg} alt="Contact email address" className="contact-email-img" />
        </section>

        <nav className="contact-resources" aria-labelledby="contact-resources-title">
          <h2 id="contact-resources-title" className="contact-title">Helpful resources</h2>
          <p className="contact-text">You may find your answer in the documentation.</p>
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
