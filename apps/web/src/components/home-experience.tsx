"use client";

import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Lightbulb, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { dispatchOpenPreviewModal } from "@/components/free-homepage-popup";
import { siteConfig } from "@/config/site";
import { principles } from "@/data/corporate-site";
import { pageCopy } from "@/data/page-copy";

export type HomeServiceItem = {
  id: string;
  title: string;
  summary: string;
  detail: string;
  href: string;
  technologies: string[];
  filterGroup: "build" | "ai" | "design";
};

export type HomeProductItem = {
  id: string;
  name: string;
  category: string;
  summary: string;
  detail?: string | undefined;
  href: string;
  external: boolean;
  ctaText: string;
  features: string[];
};

export type HomeSectionOverride = {
  heading?: string | undefined;
  description?: string | undefined;
  primaryCtaText?: string | undefined;
  primaryCtaLink?: string | undefined;
  secondaryCtaText?: string | undefined;
  secondaryCtaLink?: string | undefined;
  enabled: boolean;
};

type Props = {
  hero?: HomeSectionOverride | undefined;
  about?: HomeSectionOverride | undefined;
  servicesSection?: HomeSectionOverride | undefined;
  productsSection?: HomeSectionOverride | undefined;
  startupSection?: HomeSectionOverride | undefined;
  contactCtaSection?: HomeSectionOverride | undefined;
  heroHeadingTitle: string;
  heroHeadingAccent: string;
  heroDescription: string;
  aboutTitle: string;
  aboutBody: string;
  services: HomeServiceItem[];
  products: HomeProductItem[];
  hubTitle: string;
  hubDescription: string;
};

const HERO_SLIDES = [
  {
    url: "imperiial.tech/startup-hub/explore",
    tag: "3D VIRTUAL METROPOLIS",
    title: "Imperiial Startup Hub City",
    desc: "Six industry districts, central glowing roundabout fountain, named avenues, plot requests & custom GLB headquarters.",
    phone: "Startup Hub & 3D City",
    btn: "Startup Hub",
    href: "/startup-hub/explore",
  },
  {
    url: "imperiial.tech/products",
    tag: "IN-HOUSE PRODUCT",
    title: "MIGME Product Platform",
    desc: "Imperiial.tech digital product ecosystem managed dynamically through our Control Center CMS.",
    phone: "MIGME Overview",
    btn: "Products",
    href: "/products",
  },
  {
    url: "imperiial.tech/admin",
    tag: "RBAC + CMS CONTROL CENTER",
    title: "Unified Control Center",
    desc: "Role-based dashboard controlling Corporate CMS, Media Library, Email Templates & 3D City Plot Allocations.",
    phone: "Admin Control Center",
    btn: "Blueprints",
    href: "#blueprints",
  },
  {
    url: "imperiial.tech/services",
    tag: "FULL-STACK ENGINEERING",
    title: "Custom SaaS & AI Workflows",
    desc: "Type-safe Next.js frontends backed by Hono Workers, Neon PostgreSQL, and automated notifications.",
    phone: "SaaS & AI Systems",
    btn: "Services",
    href: "/services",
  },
] as const;

const ARCH_BLUEPRINTS = {
  city: {
    goalTitle: "A Virtual Business Metropolis",
    goalText: "Give approved startups a discoverable home across six industry districts — uniting directory search with live 3D exploration.",
    tags: [
      { color: "#00d4ff", label: "#00D4FF Cyan" },
      { color: "#397bff", label: "#397BFF Cobalt" },
      { color: "#18f0b4", label: "#18F0B4 Mint" },
    ],
    planTitle: "Database-Driven City Infrastructure",
    steps: [
      "Dynamic Districts & Named Roads controlled by City Manager in Admin",
      "Startup Owners request AVAILABLE plots alongside Admin-listed GLB buildings",
      "Interactive Three.js City with Gate, Fountain Plaza & automatic 2D fallback",
    ],
    outTitle: "Zero Private Leak Discovery",
    outText: "Only approved and published startups surface in public search and 3D plots while drafts stay private to owners.",
    flow: "Owner Portal -> Zod Validation -> Hono City API -> Neon DB -> Live 3D Scene",
    noteTitle: "Performance + Modularity First",
    noteText: "Reusable GLB models, instanced streetlights/trees, and adaptive mobile quality keep 3D scenes smooth everywhere.",
  },
  cms: {
    goalTitle: "Edit Everything Without Redeploying",
    goalText: "Manage services, products, pages, SEO metadata, R2 media, and contact inquiries from one RBAC-guarded dashboard.",
    tags: [
      { color: "#397bff", label: "RBAC Guarded" },
      { color: "#18f0b4", label: "Audit Logged" },
      { color: "#00d4ff", label: "Zod Validated" },
    ],
    planTitle: "Unified Admin Architecture",
    steps: [
      "Firebase-verified admin sessions mapped to granular PostgreSQL permissions",
      "Cloudflare R2 presigned uploads validating MIME type, size, and extensions",
      "Public corporate pages consume live CMS data with resilient fallback copy",
    ],
    outTitle: "One Dashboard, Two Experiences",
    outText: "Switch seamlessly between Corporate Website CMS and Startup Hub administration without separate logins.",
    flow: "Admin UI -> Firebase Token -> RBAC Guard -> PostgreSQL + R2 -> Public Site",
    noteTitle: "Strict Security Boundaries",
    noteText: "Server-side authorization and safe URL validation ensure draft content and private inquiries stay protected.",
  },
  migme: {
    goalTitle: "Modular Digital Product Architecture",
    goalText: "MIGME sits within Imperiial.tech’s product suite, designed for iterative growth and CMS-backed public documentation.",
    tags: [
      { color: "#00d4ff", label: "Product Suite" },
      { color: "#397bff", label: "Scalable Core" },
      { color: "#f5b041", label: "Roadmap Ready" },
    ],
    planTitle: "Product-First Foundation",
    steps: [
      "Dedicated product pages dynamically fed by CMS product records",
      "Structured feature breakdowns, technology badges, and external launch links",
      "Direct inquiry routing for partners exploring product collaboration",
    ],
    outTitle: "Consistent Brand & UX",
    outText: "Built on the shared Imperiial design system so product overviews stay cohesive with core engineering services.",
    flow: "CMS Product Entry -> Validation -> Public Route -> Contact Inquiry",
    noteTitle: "Honest Positioning",
    noteText: "Overview details publish dynamically as verified releases roll out — avoiding invented metrics.",
  },
} as const;

const BUILD_STAGES = [
  {
    badge: "01 · INTERACTIVE DESIGN FRAME",
    title: "Collaborative Wireframe & Visual System",
    desc: "Every screen crafted around your brand identity, content hierarchy, and responsive usability.",
    tags: ["Interactive Concept", "Responsive Grid", "Real Brand Copy"],
  },
  {
    badge: "02 · FULL-STACK ENGINEERING",
    title: "Type-Safe Next.js + Hono + Neon DB",
    desc: "Hand-crafted TypeScript modules with Zod validation, RBAC guards, and automated tests.",
    tags: ["Next.js App Router", "Drizzle ORM", "Unit & Auth Tests"],
  },
  {
    badge: "03 · PRODUCTION LAUNCH",
    title: "Edge Deployment, SSL & SEO Verified",
    desc: "Cloudflare Workers + Node portability with dynamic sitemap, Open Graph metadata & strict CSP headers.",
    tags: ["Cloudflare Edge", "SEO & Sitemap", "CSP Headers"],
  },
  {
    badge: "04 · CONTINUOUS EVOLUTION",
    title: "Unified Admin Control Center",
    desc: "Update pages, services, products, 3D city plots, and email notifications without editing source code.",
    tags: ["Zero Redeploy Edits", "RBAC Guarded", "Audit Logs"],
  },
] as const;

const DISTRICT_DETAILS = {
  technology: {
    title: "Technology District",
    desc: "Software, developer platforms, AI systems & digital tools — anchored on Technology Way with custom GLB towers.",
    accent: "#3ca8e6",
    label: "Technology",
  },
  finance: {
    title: "Finance District",
    desc: "Fintech platforms, payment infrastructure & analytics startups — set beside Imperiial HQ & Finance Boulevard.",
    accent: "#f5b041",
    label: "Finance",
  },
  commerce: {
    title: "Commerce District",
    desc: "Digital marketplaces, logistics & retail platforms — located along Commerce Street with open plots.",
    accent: "#2ecc71",
    label: "Commerce",
  },
  health: {
    title: "Health District",
    desc: "Healthtech software, clinical workflows & wellness platforms — connected via Health Avenue inside the 3D city.",
    accent: "#eb5e7d",
    label: "Health",
  },
  education: {
    title: "Education District",
    desc: "Edtech platforms, learning hubs & training ecosystems — flanking Innovation Avenue inside the city gate.",
    accent: "#9b6bff",
    label: "Education",
  },
  innovation: {
    title: "Innovation District",
    desc: "R&D labs, hardware-software hybrids & emerging ventures — featuring innovation campuses along Innovation Parkway.",
    accent: "#00d4ff",
    label: "Innovation",
  },
} as const;

const FAQ_ITEMS = [
  {
    q: "Why does Imperiial.tech offer an initial homepage preview?",
    a: "Seeing a custom first-screen concept shaped around your brand and requirements lets you judge real visual and architectural quality before signing a full build.",
  },
  {
    q: "What technologies power Imperiial.tech platforms?",
    a: "Next.js App Router, TypeScript, Tailwind CSS, Hono on Cloudflare Workers / Node, Neon PostgreSQL with Drizzle ORM, Firebase Auth, Cloudflare R2, and Three.js / React Three Fiber.",
  },
  {
    q: "How does a startup join Imperiial Startup Hub?",
    a: "Founders verify their email in the Startup Owner Portal, complete their company dossier, select an available district plot and listed 3D building model, and publish once approved.",
  },
  {
    q: "Do clients receive clean, maintainable code without template lock-in?",
    a: "Yes. Every engagement follows clean modular TypeScript conventions, documented database schemas, and standard cloud deployments.",
  },
] as const;

function HeroSlideVisual({ slideIndex }: { slideIndex: number }) {
  if (slideIndex === 0) {
    return (
      <svg viewBox="0 0 420 185" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <radialGradient id="heroCityGlow" cx="50%" cy="55%" r="45%">
            <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#070D1B" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="420" height="185" fill="#070D1B" />
        <ellipse cx="210" cy="128" rx="170" ry="60" fill="url(#heroCityGlow)" />
        <path d="M40 135 L210 75 L380 135 L210 175 Z" fill="#0E1B33" stroke="#24406E" />
        <ellipse cx="210" cy="126" rx="34" ry="13" fill="#0A2847" stroke="#00D4FF" strokeWidth="1.5" />
        <circle cx="210" cy="124" r="6" fill="#78F0FF" />
        <rect x="78" y="64" width="28" height="62" rx="3" fill="#173463" stroke="#397BFF" />
        <rect x="122" y="48" width="32" height="74" rx="3" fill="#1D4078" stroke="#00D4FF" />
        <rect x="192" y="24" width="36" height="76" rx="4" fill="#214E8E" stroke="#7AE8FF" />
        <rect x="266" y="54" width="30" height="68" rx="3" fill="#17386B" stroke="#397BFF" />
        <rect x="314" y="72" width="26" height="54" rx="3" fill="#132A52" stroke="#22D3EE" />
        <rect x="172" y="148" width="76" height="18" rx="4" fill="#0F1F3B" stroke="#00D4FF" />
        <text x="210" y="160" textAnchor="middle" fill="#DDF8FF" fontFamily="monospace" fontSize="7.5">STARTUP HUB GATE</text>
      </svg>
    );
  }
  if (slideIndex === 1) {
    return (
      <svg viewBox="0 0 420 185" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="420" height="185" fill="#070D1B" />
        <rect x="20" y="18" width="110" height="148" rx="10" fill="#0E1B33" stroke="#274375" />
        <rect x="34" y="34" width="52" height="10" rx="4" fill="#00D4FF" />
        <rect x="34" y="56" width="80" height="8" rx="4" fill="#213862" />
        <rect x="144" y="18" width="256" height="70" rx="10" fill="#102140" stroke="#397BFF" />
        <text x="162" y="46" fill="#FFF" fontFamily="sans-serif" fontWeight="700" fontSize="14">MIGME Platform Workspace</text>
        <text x="162" y="66" fill="#89B4E8" fontFamily="monospace" fontSize="9">Modular Product Core · Live CMS Metadata</text>
        <rect x="144" y="98" width="122" height="68" rx="10" fill="#0D1930" stroke="#254272" />
        <rect x="278" y="98" width="122" height="68" rx="10" fill="#0D1930" stroke="#18F0B4" />
        <circle cx="164" cy="122" r="8" fill="#397BFF" />
        <circle cx="298" cy="122" r="8" fill="#18F0B4" />
        <text x="180" y="126" fill="#DCEBFF" fontFamily="monospace" fontSize="9">Release Ready</text>
        <text x="314" y="126" fill="#B5FDE3" fontFamily="monospace" fontSize="9">API Synced</text>
      </svg>
    );
  }
  if (slideIndex === 2) {
    return (
      <svg viewBox="0 0 420 185" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="420" height="185" fill="#070D1B" />
        <rect x="18" y="16" width="94" height="152" rx="10" fill="#0D182E" stroke="#263D68" />
        <text x="30" y="38" fill="#00D4FF" fontFamily="monospace" fontSize="8">ADMIN RBAC</text>
        <rect x="28" y="50" width="74" height="18" rx="5" fill="#1D3D75" />
        <rect x="28" y="76" width="74" height="14" rx="4" fill="#13223F" />
        <rect x="124" y="16" width="278" height="64" rx="10" fill="#0E1B34" stroke="#00D4FF" />
        <text x="142" y="44" fill="#FFF" fontFamily="sans-serif" fontWeight="600" fontSize="11">CMS Pages · Services · 3D City Plots · Email</text>
        <rect x="124" y="92" width="278" height="76" rx="10" fill="#0D182F" stroke="#233A63" />
        <rect x="140" y="120" width="160" height="8" rx="4" fill="#397BFF" />
        <rect x="140" y="138" width="210" height="6" rx="3" fill="#20365D" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 420 185" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="420" height="185" fill="#070D1B" />
      <path d="M98 92 H155 M235 92 H292" stroke="#00D4FF" strokeWidth="2" strokeDasharray="4 3" />
      <rect x="24" y="60" width="76" height="64" rx="12" fill="#0F1F3C" stroke="#397BFF" />
      <rect x="156" y="54" width="80" height="76" rx="12" fill="#132952" stroke="#00D4FF" />
      <rect x="294" y="60" width="102" height="64" rx="12" fill="#0F1F3C" stroke="#18F0B4" />
      <text x="62" y="98" textAnchor="middle" fill="#FFF" fontFamily="sans-serif" fontWeight="700" fontSize="10">Zod Gate</text>
      <text x="196" y="98" textAnchor="middle" fill="#FFF" fontFamily="sans-serif" fontWeight="700" fontSize="10">Hono + AI</text>
      <text x="345" y="98" textAnchor="middle" fill="#FFF" fontFamily="sans-serif" fontWeight="700" fontSize="10">Neon + Resend</text>
    </svg>
  );
}

export function HomeExperience({
  hero,
  about,
  servicesSection,
  productsSection,
  startupSection,
  contactCtaSection,
  heroHeadingTitle,
  heroHeadingAccent,
  heroDescription,
  aboutTitle,
  aboutBody,
  services,
  products,
  hubTitle,
  hubDescription,
}: Props) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);
  const [activeArch, setActiveArch] = useState<keyof typeof ARCH_BLUEPRINTS>("city");
  const [srvFilter, setSrvFilter] = useState<"all" | "build" | "ai" | "design">("all");
  const [activeProc, setActiveProc] = useState(0);
  const [procPaused, setProcPaused] = useState(false);
  const [activeDistrict, setActiveDistrict] = useState<keyof typeof DISTRICT_DETAILS>("technology");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [carouselProgress, setCarouselProgress] = useState(32);

  const carouselRef = useRef<HTMLDivElement>(null);
  const serviceScrollRef = useRef<HTMLDivElement>(null);
  const folderRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    if (slidePaused) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [slidePaused]);

  useEffect(() => {
    if (procPaused) return;
    const timer = setInterval(() => {
      setActiveProc((prev) => (prev + 1) % BUILD_STAGES.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [procPaused]);

  useEffect(() => {
    function fitFolderTops() {
      const cards = folderRefs.current.filter((card): card is HTMLElement => Boolean(card));
      if (!cards.length) return;
      const rawOver = Math.max(
        0,
        ...cards.map((card, index) => 24 + index * 54 + card.offsetHeight + 12 - window.innerHeight),
      );
      const over = Math.min(16, rawOver);
      cards.forEach((card, index) => {
        card.style.top = `${24 + index * 54 - over}px`;
      });
    }

    function updateFolderDepthScale() {
      const cards = folderRefs.current.filter((card): card is HTMLElement => Boolean(card));
      cards.forEach((card, index) => {
        const nextCard = cards[index + 1];
        if (!nextCard) {
          card.style.transform = "scale(1)";
          return;
        }
        const cardTop = card.getBoundingClientRect().top;
        const nextTop = nextCard.getBoundingClientRect().top;
        const overlapGap = nextTop - cardTop;
        const overlapProgress = Math.max(0, Math.min(1, 1 - (overlapGap - 54) / 280));
        const scale = 1 - overlapProgress * 0.04;
        card.style.transform = `scale(${scale.toFixed(4)})`;
      });
    }

    fitFolderTops();
    updateFolderDepthScale();
    window.addEventListener("resize", fitFolderTops);
    window.addEventListener("resize", updateFolderDepthScale);
    window.addEventListener("scroll", updateFolderDepthScale, { passive: true });
    return () => {
      window.removeEventListener("resize", fitFolderTops);
      window.removeEventListener("resize", updateFolderDepthScale);
      window.removeEventListener("scroll", updateFolderDepthScale);
    };
  }, []);

  const filteredServices = useMemo(
    () => (srvFilter === "all" ? services : services.filter((service) => service.filterGroup === srvFilter)),
    [services, srvFilter],
  );

  const slide = HERO_SLIDES[activeSlide] ?? HERO_SLIDES[0];
  const arch = ARCH_BLUEPRINTS[activeArch];
  const stage = BUILD_STAGES[activeProc] ?? BUILD_STAGES[0];
  const district = DISTRICT_DETAILS[activeDistrict];

  function updateCarouselProgress() {
    const el = carouselRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCarouselProgress(max > 0 ? 20 + (el.scrollLeft / max) * 80 : 100);
  }

  return (
    <div className="ws-home-root">
      {/* 1. HERO SECTION */}
      {(!hero || hero.enabled) && (
        <section className="ws-hero-section">
          <div className="container">
            <div className="ws-grid-canvas">
              <div className="ws-hero-grid">
                <div>
                  <div className="ws-hero-top-meta">
                    <span className="ws-tilted-badge">
                      <Sparkles size={13} aria-hidden="true" /> Free homepage preview
                    </span>
                    <span className="ws-mono-kicker">IMPERIIAL.TECH — BUILT FOR SCALE</span>
                  </div>

                  <h1 className="ws-hero-h1">
                    {hero?.heading ? (
                      hero.heading
                    ) : (
                      <>
                        {heroHeadingTitle}{" "}
                        <span className="ws-highlight-pill">{heroHeadingAccent}</span>
                      </>
                    )}
                  </h1>

                  <p className="ws-hero-sub">{hero?.description || heroDescription}</p>

                  <div className="ws-hero-cta-row">
                    {hero?.primaryCtaLink ? (
                      <Link className="ws-btn-dark-pill" href={hero.primaryCtaLink}>
                        <span>{hero.primaryCtaText || "Get a free preview"}</span>
                        <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="ws-btn-dark-pill"
                        onClick={() => dispatchOpenPreviewModal()}
                      >
                        <span>{hero?.primaryCtaText || "Get a free preview"}</span>
                        <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
                      </button>
                    )}
                    <Link className="ws-btn-light-outline" href={hero?.secondaryCtaLink || "#platforms"}>
                      {hero?.secondaryCtaText || "Explore platforms"} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>

                  <p className="ws-hero-micro">
                    Your homepage concept is tailored to your brand —{" "}
                    <a href="#how-it-works">zero risk before committing</a>.
                  </p>

                  <div className="ws-oval-proof">
                    <svg className="ws-oval-svg" viewBox="0 0 360 66" preserveAspectRatio="none" aria-hidden="true">
                      <ellipse className="ws-oval-path" cx="180" cy="33" rx="174" ry="27" />
                    </svg>
                    <div className="ws-stack-dots" aria-hidden="true">
                      <span style={{ background: "#0a1020" }}>NX</span>
                      <span style={{ background: "#2563eb" }}>TS</span>
                      <span style={{ background: "#0099c4" }}>HN</span>
                      <span style={{ background: "#0f766e" }}>PG</span>
                    </div>
                    <span className="ws-oval-label">Next.js · Hono Workers · Neon DB · Three.js</span>
                  </div>
                </div>

                {/* Live Interactive Platform Browser + Phone Mockup */}
                <div className="ws-showcase-stage">
                  <div className="ws-browser-mockup">
                    <div className="ws-browser-bar">
                      <div className="ws-win-dots" aria-hidden="true"><i /><i /><i /></div>
                      <div className="ws-browser-url">{slide.url}</div>
                      <span className="ws-live-badge">● LIVE</span>
                    </div>
                    <div className="ws-browser-viewport">
                      <div>
                        <div className="ws-viewport-top">
                          <span className="ws-viewport-tag">{slide.tag}</span>
                          <span className="ws-mono-muted">0{activeSlide + 1} / 04</span>
                        </div>
                        <h2 className="ws-viewport-title">{slide.title}</h2>
                        <p className="ws-viewport-desc">{slide.desc}</p>
                      </div>
                      <div className="ws-hero-visual-canvas">
                        <HeroSlideVisual slideIndex={activeSlide} />
                      </div>
                    </div>
                  </div>

                  <div className="ws-phone-overlay" aria-hidden="true">
                    <div className="ws-phone-notch" />
                    <div className="ws-phone-screen">
                      <span>MOBILE VIEW</span>
                      <strong>{slide.phone}</strong>
                      <small>Adaptive responsive UI</small>
                    </div>
                  </div>

                  <div className="ws-showcase-controls">
                    <Link className="ws-live-btn" href={slide.href}>
                      <span className="ws-gdot" aria-hidden="true" />
                      <span>Explore {slide.btn}</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                    <div className="ws-showcase-dots" role="tablist" aria-label="Platform highlights">
                      {HERO_SLIDES.map((item, idx) => (
                        <button
                          key={item.title}
                          type="button"
                          aria-label={`Show ${item.title}`}
                          className={activeSlide === idx ? "is-active" : ""}
                          onClick={() => {
                            setSlidePaused(true);
                            setActiveSlide(idx);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="ws-hero-bottom-bar">
                <div className="ws-hero-stat"><strong>{services.length} Core</strong><span>Engineering &amp; Design Services</span></div>
                <div className="ws-hero-stat"><strong>{products[0]?.name || "MIGME"}</strong><span>In-house Product Platform</span></div>
                <div className="ws-hero-stat"><strong>6 Districts</strong><span>3D Virtual Startup City</span></div>
                <div className="ws-hero-stat"><strong>100%</strong><span>Custom TypeScript Code</span></div>
                <span className="ws-mono-blue">BUILT TO SCALE ↗</span>
              </div>

              <div className="ws-switcher-strip">
                {HERO_SLIDES.map((item, idx) => (
                  <button
                    key={item.url}
                    type="button"
                    className={`ws-switcher-card ${activeSlide === idx ? "is-active" : ""}`}
                    onClick={() => {
                      setSlidePaused(true);
                      setActiveSlide(idx);
                    }}
                  >
                    <div>
                      <small>0{idx + 1} · {item.tag.split(" ")[0]}</small>
                      <strong>{item.title}</strong>
                    </div>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. ABOUT & TECHNOLOGY FOUNDATION CARD */}
      {(!about || about.enabled) && (
        <section id="about" className="ws-dark-section-card">
          <div className="ws-section-header">
            <span className="ws-eyebrow-dark"><span className="ws-pulse" /> Technology &amp; Foundation</span>
            <h2>
              {about?.heading || aboutTitle}
            </h2>
            <p>{about?.description || aboutBody}</p>
          </div>
          <div className="ws-cards-four">
            <article className="ws-bento-card is-dark">
              <span className="ws-bento-num">01 / INTERFACES</span>
              <h3>Next.js &amp; React</h3>
              <p>Fast SSR/SSG experiences, responsive design systems, and interactive R3F / Three.js 3D viewports.</p>
            </article>
            <article className="ws-bento-card is-dark">
              <span className="ws-bento-num">02 / EDGE APIS</span>
              <h3>Hono + Workers</h3>
              <p>Typed API endpoints, rate limits, Zod validation, and Cloudflare Workers / Node runtime portability.</p>
            </article>
            <article className="ws-bento-card is-dark">
              <span className="ws-bento-num">03 / DATA LAYER</span>
              <h3>Neon PostgreSQL</h3>
              <p>Drizzle ORM schemas with RBAC permission guards, audit trails, and dynamic CMS publishing controls.</p>
            </article>
            <article className="ws-bento-card is-dark">
              <span className="ws-bento-num">04 / AUTH &amp; MEDIA</span>
              <h3>Firebase + R2 + Resend</h3>
              <p>Verified accounts, presigned `.glb` &amp; image uploads, and transactional email delivery tracking.</p>
            </article>
          </div>
        </section>
      )}

      {/* 3. HORIZONTAL PLATFORMS CAROUSEL */}
      <section id="platforms" className="ws-carousel-section">
        <div className="container">
          <div className="ws-carousel-top">
            <div>
              <span className="ws-eyebrow-light">● Platform Capabilities</span>
              <h2 className="ws-light-h2">
                Platforms &amp; systems <span>we engineer.</span>
              </h2>
            </div>
            <p className="ws-muted-copy">
              Modular web software, virtual 3D environments, and centralized control centers built in TypeScript.
            </p>
          </div>

          <div className="ws-carousel-track" ref={carouselRef} onScroll={updateCarouselProgress}>
            <article className="ws-carousel-card">
              <div>
                <div className="ws-carousel-meta"><div className="ws-carousel-pills"><span>3D City</span><span>Three.js</span></div><span>01</span></div>
                <h3>Startup Hub Metropolis</h3>
                <p>Six industry districts, central fountain plaza, named roads, and interactive GLB headquarters.</p>
              </div>
              <div className="ws-carousel-shot"><span className="ws-shot-path">/startup-hub/explore</span><Link href="/startup-hub/explore" className="ws-shot-pill">Explore 3D City <ArrowUpRight size={13} /></Link></div>
            </article>

            <article className="ws-carousel-card">
              <div>
                <div className="ws-carousel-meta"><div className="ws-carousel-pills"><span>Product</span><span>CMS</span></div><span>02</span></div>
                <h3>{products[0]?.name || "MIGME Platform"}</h3>
                <p>{products[0]?.summary || "In-house digital product suite dynamically managed from Control Center."}</p>
              </div>
              <div className="ws-carousel-shot is-blue"><span className="ws-shot-path">/products</span><Link href={products[0]?.href || "/products"} target={products[0]?.external ? "_blank" : undefined} rel={products[0]?.external ? "noreferrer noopener" : undefined} className="ws-shot-pill">View {products[0]?.name || "MIGME"} <ArrowUpRight size={13} /></Link></div>
            </article>

            <article className="ws-carousel-card">
              <div>
                <div className="ws-carousel-meta"><div className="ws-carousel-pills"><span>Admin</span><span>RBAC</span></div><span>03</span></div>
                <h3>Unified Control Center</h3>
                <p>Role-guarded dashboard managing pages, services, email templates, R2 media, and city plots.</p>
              </div>
              <div className="ws-carousel-shot"><span className="ws-shot-path">6 ADMIN ROLES</span><a href="#blueprints" className="ws-shot-pill">Inspect RBAC <ArrowUpRight size={13} /></a></div>
            </article>

            <article className="ws-carousel-card">
              <div>
                <div className="ws-carousel-meta"><div className="ws-carousel-pills"><span>Founders</span><span>Portal</span></div><span>04</span></div>
                <h3>Startup Owner Onboarding</h3>
                <p>Founder verification, plot reservation requests, listed 3D building selector &amp; live preview.</p>
              </div>
              <div className="ws-carousel-shot is-blue"><span className="ws-shot-path">/startup-hub/portal</span><Link href="/startup-hub/portal" className="ws-shot-pill">Open Portal <ArrowUpRight size={13} /></Link></div>
            </article>

            <article className="ws-carousel-card">
              <div>
                <div className="ws-carousel-meta"><div className="ws-carousel-pills"><span>Automation</span><span>AI + API</span></div><span>05</span></div>
                <h3>AI &amp; Cloud Workflows</h3>
                <p>Edge APIs, rate-limited endpoints, and automated Resend email orchestration built on Hono.</p>
              </div>
              <div className="ws-carousel-shot"><span className="ws-shot-path">CLOUDFLARE + NODE</span><Link href="/services" className="ws-shot-pill">View Services <ArrowUpRight size={13} /></Link></div>
            </article>
          </div>

          <div className="ws-carousel-bottom">
            <div className="ws-progress-rail"><div className="ws-progress-fill" style={{ width: `${carouselProgress}%` }} /></div>
            <div className="ws-carousel-controls">
              <button
                type="button"
                className="ws-round-arrow"
                aria-label="Scroll platforms left"
                onClick={() => carouselRef.current?.scrollBy({ left: -405, behavior: "smooth" })}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="ws-round-arrow"
                aria-label="Scroll platforms right"
                onClick={() => carouselRef.current?.scrollBy({ left: 405, behavior: "smooth" })}
              >
                <ChevronRight size={16} />
              </button>
              <Link className="ws-btn-dark-pill" href="/services">
                <span>See all capabilities</span>
                <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4. SYSTEM ARCHITECTURE BENTO TABS */}
      <section id="blueprints" className="ws-light-band">
        <div className="container">
          <div className="ws-section-header is-light">
            <span className="ws-eyebrow-light">● System Architecture Breakdown</span>
            <h2>From product goal to <span className="ws-accent-blue">production architecture.</span></h2>
            <p>Explore how our platforms connect database schemas, RBAC security, and interfaces cleanly.</p>
          </div>

          <div className="ws-arch-tabs" role="tablist">
            {(["city", "cms", "migme"] as const).map((key) => (
              <button
                key={key}
                type="button"
                className={`ws-arch-tab-btn ${activeArch === key ? "is-active" : ""}`}
                onClick={() => setActiveArch(key)}
              >
                {key === "city" ? "Startup Hub 3D City" : key === "cms" ? "Unified CMS & RBAC" : "MIGME Platform"}
              </button>
            ))}
          </div>

          <div className="ws-bento-blueprint">
            <div className="ws-bento-card ws-col-5">
              <span className="ws-bento-num">01 · THE PURPOSE</span>
              <h3>{arch.goalTitle}</h3>
              <p>{arch.goalText}</p>
              <div className="ws-swatch-row">
                {arch.tags.map((tag) => (
                  <span className="ws-swatch" key={tag.label}>
                    <i style={{ background: tag.color }} /> {tag.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="ws-bento-card ws-col-7">
              <span className="ws-bento-num">02 · SYSTEM PLAN</span>
              <h3>{arch.planTitle}</h3>
              <div className="ws-wireframe-box">
                {arch.steps.map((step, idx) => (
                  <div className="ws-wf-line" key={step}>
                    <span className="ws-wf-badge">{idx + 1}</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="ws-bento-card ws-col-6">
              <span className="ws-bento-num">03 · REQUEST FLOW</span>
              <h3>{arch.outTitle}</h3>
              <p>{arch.outText}</p>
              <div className="ws-arch-flow">{arch.flow}</div>
            </div>

            <div className="ws-bento-card is-dark ws-col-6">
              <span className="ws-bento-num">ARCHITECT NOTE · WHY THIS DESIGN</span>
              <h3>{arch.noteTitle}</h3>
              <p>{arch.noteText}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. WAVE SECTION + INTERNAL-SCROLL SERVICES */}
      {(!servicesSection || servicesSection.enabled) && (
        <section id="services" className="ws-wave-dark">
          <svg className="ws-wave-divider" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true">
            <path className="ws-wave-fill-ice" d="M0,0 L1440,0 L1440,18 C1160,48 920,4 640,28 C360,52 160,12 0,24 Z" />
          </svg>

          <div className="container">
            <div className="ws-services-split">
              <div className="ws-services-left">
                <span className="ws-eyebrow-dark"><span className="ws-pulse" /> Our Services</span>
                <h2>
                  {servicesSection?.heading || (
                    <>Web, SaaS, AI &amp; cloud <span>engineering.</span></>
                  )}
                </h2>
                <p>{servicesSection?.description || pageCopy.home.servicesDescription}</p>

                <div className="ws-srv-filter-bar">
                  {(
                    [
                      ["all", `All (${services.length})`],
                      ["build", "Apps & SaaS"],
                      ["ai", "AI & Cloud"],
                      ["design", "Design & Advisory"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`ws-srv-filter-btn ${srvFilter === key ? "is-active" : ""}`}
                      onClick={() => {
                        setSrvFilter(key);
                        if (serviceScrollRef.current) serviceScrollRef.current.scrollTop = 0;
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="ws-pill-white-cta"
                  onClick={() => dispatchOpenPreviewModal()}
                >
                  <span>{servicesSection?.primaryCtaText || "Get a free preview"}</span>
                  <span className="ws-arrow-dark" aria-hidden="true"><ArrowUpRight size={14} /></span>
                </button>
                <span className="ws-srv-scroll-hint">↕ Scroll service cards inside panel</span>
              </div>

              <div className="ws-service-scroll-grid" ref={serviceScrollRef} tabIndex={0}>
                {filteredServices.map((service, idx) => (
                  <Link className="ws-srv-card" href={service.href} key={service.id}>
                    <div>
                      <div className="ws-srv-banner">
                        <strong>{service.title.split(" ").slice(0, 2).join(" ")}</strong>
                        <span>0{idx + 1}</span>
                      </div>
                      <h3>{service.title}</h3>
                      <p>{service.summary}</p>
                    </div>
                    <div className="ws-srv-tags">
                      {(service.technologies.length ? service.technologies : ["Custom Build", "TypeScript"]).slice(0, 3).map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  </Link>
                ))}

                <div className="ws-srv-cta-card">
                  <div>
                    <strong>Not sure yet? Start with a free homepage preview.</strong>
                    <span>Share your goals — we craft your first screen before you commit.</span>
                  </div>
                  <button type="button" className="ws-pill-dark-cta" onClick={() => dispatchOpenPreviewModal()}>
                    <span>Get a free preview</span>
                    <span className="ws-arrow-light" aria-hidden="true"><ArrowUpRight size={14} /></span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <svg className="ws-wave-divider" viewBox="0 0 1440 48" preserveAspectRatio="none" aria-hidden="true">
            <path className="ws-wave-fill-ice" d="M0,26 C280,2 560,46 880,18 C1140,-4 1320,34 1440,18 L1440,48 L0,48 Z" />
          </svg>
        </section>
      )}

      {/* 6. AUTO-CYCLING HOW WE BUILD STAGE */}
      <section className="ws-light-band">
        <div className="container">
          <div className="ws-section-header is-light is-centered">
            <span className="ws-eyebrow-light">● How we build</span>
            <h2>We design, build, launch &amp; <span className="ws-accent-blue">support your platform.</span></h2>
            <p>Click any stage or let it cycle through design collaboration, engineering, launch checks, and CMS control.</p>
          </div>

          <div className="ws-process-box">
            <div className="ws-process-steps">
              {BUILD_STAGES.map((item, idx) => (
                <button
                  key={item.badge}
                  type="button"
                  className={`ws-proc-btn ${activeProc === idx ? "is-active" : ""}`}
                  onClick={() => {
                    setProcPaused(true);
                    setActiveProc(idx);
                  }}
                >
                  <span className="ws-step-kicker">{item.badge}</span>
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </button>
              ))}
            </div>

            <div className="ws-process-stage">
              <div>
                <span className="ws-eyebrow-dark">{stage.badge}</span>
                <h3>{stage.title}</h3>
                <p>{stage.desc}</p>
              </div>
              <div className="ws-stage-visual-frame">
                {activeProc === 0 && (
                  <>
                    <div className="ws-stage-bar"><span>Hero Frame · 1440 × 720</span><span>Figma / Code Sync</span></div>
                    <div className="ws-stage-canvas">
                      <strong>Hero + Interactive Conversion Flow</strong>
                      <small>Real brand copy · Responsive layout</small>
                    </div>
                    <span className="ws-live-cursor is-you">You</span>
                    <span className="ws-live-cursor is-imp">Imperiial</span>
                  </>
                )}
                {activeProc === 1 && (
                  <pre className="ws-stage-pre">{`export default async function HomePage() {\n  const cms = await getPublicSiteBundle();\n  return <HomeExperience data={cms} />;\n}\n✔ TypeScript verified · ✔ Automated API tests`}</pre>
                )}
                {activeProc === 2 && (
                  <div className="ws-stage-launch">
                    <div className="ws-stage-bar"><span>● https://imperiial.tech</span><span>200 OK</span></div>
                    <div className="ws-launch-chips">
                      <span>✓ SSL &amp; Domain</span>
                      <span>✓ Sitemap &amp; Metadata</span>
                      <span>✓ CSP Security Headers</span>
                    </div>
                  </div>
                )}
                {activeProc === 3 && (
                  <div className="ws-stage-evolve">
                    <div>● Control Center CMS: Instant Publish</div>
                    <div>● Startup Hub City: Plot &amp; GLB Review Queue</div>
                    <div>● Resend Alerts: Delivery Status Tracking</div>
                  </div>
                )}
              </div>
              <div className="ws-stage-deliverables">
                {stage.tags.map((tag) => <span key={tag}>{tag}</span>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. SIX ENGINEERING STANDARDS */}
      <section className="ws-dark-section-card">
        <div className="ws-section-header is-centered">
          <span className="ws-eyebrow-dark"><span className="ws-pulse" /> Engineering Standards</span>
          <h2>Six principles built into <span>every platform.</span></h2>
          <p>{pageCopy.home.principlesDescription}</p>
        </div>
        <div className="ws-standards-grid">
          {principles.map(({ title, description, icon: Icon }) => (
            <div className="ws-std-item" key={title}>
              <div className="ws-std-circle"><Icon size={20} aria-hidden="true" /></div>
              <strong>{title}</strong>
              <span>{description}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 8. STARTUP HUB INTERACTIVE 6-DISTRICT SPOTLIGHT */}
      {(!startupSection || startupSection.enabled) && (
        <section id="startup-hub" className="ws-dark-section-card is-hub-glow">
          <div className="ws-hub-spotlight">
            <div>
              <span className="ws-eyebrow-dark"><span className="ws-pulse" /> {pageCopy.home.hubEyebrow}</span>
              <h2>{startupSection?.heading || hubTitle}</h2>
              <p>{startupSection?.description || hubDescription}</p>
              <div className="ws-hub-actions">
                <Link className="ws-pill-cobalt" href={startupSection?.primaryCtaLink || "/startup-hub/explore"}>
                  <span>{startupSection?.primaryCtaText || "Explore 3D City"}</span>
                  <span className="ws-arrow-circle" aria-hidden="true"><ArrowUpRight size={14} /></span>
                </Link>
                <Link className="ws-pill-outline-cyan" href="/startup-hub/portal">
                  Startup Owner Portal <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="ws-city-visual-frame">
              <div className="ws-city-frame-top">
                <span>CLICK A DISTRICT TO INSPECT</span>
                <span className="ws-viewport-tag">THREE.JS + R3F</span>
              </div>
              <div className="ws-district-chips">
                {(Object.keys(DISTRICT_DETAILS) as Array<keyof typeof DISTRICT_DETAILS>).map((slug) => {
                  const item = DISTRICT_DETAILS[slug];
                  return (
                    <button
                      key={slug}
                      type="button"
                      className={`ws-d-chip ${activeDistrict === slug ? "is-active" : ""}`}
                      onClick={() => setActiveDistrict(slug)}
                    >
                      <i style={{ background: item.accent }} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="ws-district-detail">
                <strong>{district.title}</strong>
                <p>{district.desc}</p>
                <Link href={`/startup-hub/district/${activeDistrict}`}>
                  Open {district.label} District <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 9. STICKY DEPTH-SCALED STACKING FOLDER CARDS */}
      <section id="how-it-works" className="ws-light-band ws-folder-section">
        <div className="container">
          <div className="ws-folder-header-row">
            <div>
              <span className="ws-eyebrow-light">● How it works</span>
              <h2 className="ws-light-h2">
                How a website project <span>works.</span>
              </h2>
            </div>
            <div className="ws-folder-sub">
              <p>Three steps, and the first two cost you nothing.</p>
              <span className="ws-eyebrow-light">Keep scrolling down to stack folders ↓</span>
            </div>
          </div>

          <div className="ws-folder-why-bar">
            <Lightbulb size={18} aria-hidden="true" />
            <div>
              <strong>Why is the homepage free?</strong> Because seeing a custom concept built for your own brand lets you evaluate quality before committing.
            </div>
          </div>

          <div className="ws-folder-stack">
            <article className="ws-folder-card is-step1" ref={(el) => { folderRefs.current[0] = el; }}>
              <div className="ws-folder-tab-row">
                <div className="ws-folder-tab">📝 Tell us about your business</div>
                <svg className="ws-folder-ear" viewBox="0 0 28 28" aria-hidden="true"><path d="M0 0 C0 16, 12 28, 28 28 L0 28 Z" fill="currentColor" /></svg>
              </div>
              <div className="ws-folder-body">
                <div className="ws-folder-left">
                  <span className="ws-step-label">STEP 01 / 03</span>
                  <p>What you do, who your customers are, and what the site or platform has to achieve. A few lines is enough to start.</p>
                </div>
                <div className="ws-folder-right">
                  <div className="ws-folder-row"><span className="ws-folder-num">1</span><span>A quick brief via form or email — whichever works best</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">2</span><span>What your business builds and who you serve</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">3</span><span>Optional service selection &amp; phone number for quick sync</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">4</span><span>A direct engineering reply within a few hours</span></div>
                </div>
              </div>
            </article>

            <article className="ws-folder-card is-step2" ref={(el) => { folderRefs.current[1] = el; }}>
              <div className="ws-folder-tab-row">
                <div className="ws-folder-tab">🎨 We design your homepage — free</div>
                <svg className="ws-folder-ear" viewBox="0 0 28 28" aria-hidden="true"><path d="M0 0 C0 16, 12 28, 28 28 L0 28 Z" fill="currentColor" /></svg>
              </div>
              <div className="ws-folder-body">
                <div className="ws-folder-left">
                  <span className="ws-step-label is-cyan">STEP 02 / 03</span>
                  <p>A real homepage, built from your logo, your colours and your business — so you see exactly how your site will look.</p>
                </div>
                <div className="ws-folder-right">
                  <div className="ws-folder-row"><span className="ws-folder-hour">HOURS 0–2</span><span>We study your logo, your business and your audience</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-hour">HOURS 2–6</span><span>We plan layout architecture around what visitors need first</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-hour">HOURS 6–18</span><span>We design it with your real business details — zero dummy text</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-hour">HOURS 18–24</span><span>Checked on phone &amp; desktop and delivered with design notes</span></div>
                </div>
              </div>
            </article>

            <article className="ws-folder-card is-step3" ref={(el) => { folderRefs.current[2] = el; }}>
              <div className="ws-folder-tab-row">
                <div className="ws-folder-tab">🚀 Like it? We build the rest</div>
                <svg className="ws-folder-ear" viewBox="0 0 28 28" aria-hidden="true"><path d="M0 0 C0 16, 12 28, 28 28 L0 28 Z" fill="currentColor" /></svg>
              </div>
              <div className="ws-folder-body">
                <div className="ws-folder-left">
                  <span className="ws-step-label">STEP 03 / 03</span>
                  <p>If the preview fits your vision, we scope and build the complete platform. If it doesn’t, you owe nothing.</p>
                </div>
                <div className="ws-folder-right">
                  <div className="ws-folder-row"><span className="ws-folder-num">1</span><span>The full technical scope and milestone plan, in writing</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">2</span><span>Design and full-stack build, verified across real devices</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">3</span><span>Domain, edge hosting, CMS, security &amp; SEO configured</span></div>
                  <div className="ws-folder-row"><span className="ws-folder-num">4</span><span>A dedicated engineering team that supports you after launch</span></div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 10. PRODUCTS (MIGME) & ENGAGEMENT TRACKS */}
      {(!productsSection || productsSection.enabled) && (
        <section id="products" className="ws-light-band ws-products-band">
          <div className="container">
            <div className="ws-dual-track-grid">
              <div className="ws-product-feature-card">
                <div>
                  <span className="ws-eyebrow-light">Imperiial.tech Product</span>
                  <h3>{products[0]?.name || "MIGME"}</h3>
                  <p>{products[0]?.summary || pageCopy.products.featuredDescription}</p>
                </div>
                <div className="ws-product-actions">
                  {products[0]?.external ? (
                    <a className="ws-btn-dark-pill" href={products[0].href} target="_blank" rel="noreferrer noopener">
                      <span>{products[0].ctaText || "Open MIGME"}</span>
                      <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
                    </a>
                  ) : (
                    <Link className="ws-btn-dark-pill" href={products[0]?.href || "/products"}>
                      <span>{products[0]?.ctaText || "Explore Products"}</span>
                      <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
                    </Link>
                  )}
                  <Link className="ws-mono-link" href="/products">VIEW ALL PRODUCTS →</Link>
                </div>
              </div>

              <div className="ws-scope-panel">
                <div>
                  <span className="ws-eyebrow-light">Engagement Tracks</span>
                  <h3>Choose how we work together</h3>
                </div>
                <div>
                  <div className="ws-scope-row">
                    <div><strong>Product MVP &amp; Launch</strong><small>Defined scope, UI system &amp; edge deployment</small></div>
                    <span className="ws-scope-badge">FIXED SCOPE</span>
                  </div>
                  <div className="ws-scope-row">
                    <div><strong>Custom SaaS / AI System</strong><small>Multi-role portals, APIs, DB &amp; automation</small></div>
                    <span className="ws-scope-badge">MILESTONE BUILD</span>
                  </div>
                  <div className="ws-scope-row">
                    <div><strong>Technical Advisory</strong><small>Architecture review &amp; stack guidance</small></div>
                    <span className="ws-scope-badge">ADVISORY</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 11. FAQ ACCORDION */}
      <section id="faq" className="ws-light-band ws-faq-band">
        <div className="container">
          <div className="ws-faq-grid">
            <div>
              <span className="ws-eyebrow-light">● Questions</span>
              <h2 className="ws-faq-h2">FAQ.</h2>
              <p className="ws-muted-copy">Straight answers about our services, free homepage preview, and Startup Hub.</p>
              <Link className="ws-btn-light-outline" href="/contact" style={{ marginTop: "1.1rem" }}>
                Ask a direct question <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="ws-faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div className={`ws-faq-item ${isOpen ? "is-open" : ""}`} key={item.q}>
                    <button
                      type="button"
                      className="ws-faq-q"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq((current) => (current === idx ? null : idx))}
                    >
                      <span>{item.q}</span>
                      <span className="ws-faq-toggle" aria-hidden="true">{isOpen ? "×" : "+"}</span>
                    </button>
                    {isOpen && <div className="ws-faq-a">{item.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 12. FINAL CTA BANNER */}
      {(!contactCtaSection || contactCtaSection.enabled) && (
        <section id="contact-cta" className="ws-light-band ws-final-band">
          <div className="container">
            <div className="ws-grid-canvas ws-final-cta-card">
              <div className="ws-floating-chips">
                <span className="ws-fchip is-white">Free homepage preview</span>
                <span className="ws-fchip is-dark">TypeScript End-to-End</span>
                <span className="ws-fchip is-cyan">Replies within hours</span>
              </div>
              <h2>
                {contactCtaSection?.heading || (
                  <>Let’s build your <span>platform.</span></>
                )}
              </h2>
              <p>{contactCtaSection?.description || "Tell us about your business — request a free homepage concept or send a detailed inquiry."}</p>
              <div className="ws-final-cta-actions">
                <button type="button" className="ws-btn-dark-pill" onClick={() => dispatchOpenPreviewModal()}>
                  <span>{contactCtaSection?.primaryCtaText || "Get a free preview"}</span>
                  <span className="ws-ac" aria-hidden="true"><ArrowUpRight size={14} /></span>
                </button>
                <Link className="ws-btn-light-outline" href={contactCtaSection?.primaryCtaLink || "/contact"}>
                  Open full contact page <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <a className="ws-btn-light-outline" href={`mailto:${siteConfig.email}`}>
                  {siteConfig.email}
                </a>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
