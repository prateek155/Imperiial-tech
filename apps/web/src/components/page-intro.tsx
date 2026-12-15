import type { ReactNode } from "react";

type PageIntroProps = {
  eyebrow: string;
  title: ReactNode;
  description: string;
  aside?: ReactNode;
};

export function PageIntro({ eyebrow, title, description, aside }: PageIntroProps) {
  return (
    <section className="page-intro">
      <div className="container page-intro-grid">
        <div className="page-intro-copy">
          <p className="eyebrow"><span className="eyebrow-mark" />{eyebrow}</p>
          <h1>{title}</h1>
          <p className="page-intro-description">{description}</p>
        </div>
        {aside ? <div className="page-intro-aside">{aside}</div> : null}
      </div>
    </section>
  );
}
