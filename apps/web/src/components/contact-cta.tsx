import { ArrowUpRight, MessageCircle } from "lucide-react";
import Link from "next/link";

type ContactCtaProps = {
  eyebrow?: string;
  title?: string;
  description?: string;
  buttonText?: string;
  buttonHref?: string;
};

export function ContactCta({
  eyebrow = "Have a project in mind?",
  title = "Let’s make the next idea useful.",
  description = "Tell us what you are working on. We can start with the problem, the people it serves and what a good outcome should look like.",
  buttonText = "Start a conversation",
  buttonHref = "/contact",
}: ContactCtaProps) {
  return (
    <section className="contact-cta-section">
      <div className="container">
        <div className="contact-cta">
          <div className="cta-icon"><MessageCircle aria-hidden="true" size={22} /></div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <p className="cta-description">{description}</p>
          <Link className="action-link action-link-light" href={buttonHref}>
            {buttonText} <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
          <div className="cta-decoration" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
