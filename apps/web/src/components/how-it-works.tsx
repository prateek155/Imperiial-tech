"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useRef } from "react";

const STEPS = [
  {
    tab: "📝 Tell us about your business",
    label: "STEP 01 / 03",
    text: "What you do, who your customers are, and what the site or platform has to achieve. A few lines is enough to start.",
    rows: [
      ["1", "A quick brief via form or email — whichever works best"],
      ["2", "What your business builds and who you serve"],
      ["3", "Optional service selection & phone number for quick sync"],
      ["4", "A direct engineering reply within a few hours"],
    ],
  },
  {
    tab: "🎨 We design your homepage — free",
    label: "STEP 02 / 03",
    text: "A real homepage, built from your logo, your colours and your business — so you see exactly how your site will look.",
    rows: [
      ["HOURS 0–2", "We study your logo, your business and your audience"],
      ["HOURS 2–6", "We plan layout architecture around what visitors need first"],
      ["HOURS 6–18", "We design it with your real business details — zero dummy text"],
      ["HOURS 18–24", "Checked on phone & desktop and delivered with design notes"],
    ],
  },
  {
    tab: "🚀 Like it? We build the rest",
    label: "STEP 03 / 03",
    text: "If the preview fits your vision, we scope and build the complete platform. If it doesn’t, you owe nothing.",
    rows: [
      ["1", "The full technical scope and milestone plan, in writing"],
      ["2", "Design and full-stack build, verified across real devices"],
      ["3", "Domain, edge hosting, CMS, security & SEO configured"],
      ["4", "A dedicated engineering team that supports you after launch"],
    ],
  },
] as const;

export function HowItWorks() {
  const folderRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    // Folder screen se lamba ho to sabko upar shift karo, taaki neeche se na kate
    function fit() {
      const cards = folderRefs.current.filter((card): card is HTMLElement => Boolean(card));
      if (!cards.length) return;
      const over = Math.max(
        0,
        ...cards.map((card, i) => 24 + i * 54 + card.offsetHeight + 12 - window.innerHeight),
      );
      cards.forEach((card, i) => {
        card.style.top = `${24 + i * 54 - over}px`;
      });
    }

    fit();
    const observer = new ResizeObserver(fit);
    folderRefs.current.forEach((card) => card && observer.observe(card));
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  return (
    <section id="how-it-works" className="hiw">
      <div className="container">
        <h2>
          How a website project <span>works.</span>
        </h2>
        <p className="hiw-sub">Three steps, and the first two cost you nothing.</p>

        <div className="hiw-why">
          <Lightbulb size={18} aria-hidden="true" />
          <div>
            <strong>Why is the homepage free?</strong> Because seeing a custom concept built for your own brand lets you evaluate quality before committing.
          </div>
        </div>

        <div className="hiw-stack">
          {STEPS.map((step, i) => (
            <article className="hiw-folder" key={step.tab} ref={(el) => { folderRefs.current[i] = el; }}>
              <div className="hiw-tab">{step.tab}</div>
              <div className="hiw-body">
                <div className="hiw-left">
                  <span className="hiw-label">{step.label}</span>
                  <p>{step.text}</p>
                </div>
                <ul className="hiw-rows">
                  {step.rows.map(([badge, text]) => (
                    <li key={badge}>
                      <span className="hiw-badge">{badge}</span>
                      <span>{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
