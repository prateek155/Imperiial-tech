import {
  Blocks,
  Bot,
  Braces,
  Cloud,
  Code2,
  Compass,
  Database,
  Lightbulb,
  Layers,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavigationItem = {
  id?: string;
  label: string;
  href: string;
  external?: boolean;
};

export type Service = {
  id: string;
  cmsId?: string | undefined;
  title: string;
  summary: string;
  detail: string;
  icon: LucideIcon;
  featuredMediaUrl?: string | null | undefined;
  technologies?: string[] | undefined;
};

export type Product = {
  id: string;
  cmsId?: string | undefined;
  name: string;
  category: string;
  summary: string;
  detail?: string | undefined;
  logoUrl?: string | null | undefined;
  coverUrl?: string | null | undefined;
  websiteUrl?: string | null | undefined;
  ctaText?: string | undefined;
  features?: string[] | undefined;
  technologies?: string[] | undefined;
};

export type PortfolioProject = {
  id: string;
  cmsId?: string | undefined;
  title: string;
  category: string;
  description: string;
  technologies: string[];
  visualLabel: string;
  thumbnailUrl?: string | null | undefined;
  galleryUrls?: string[] | undefined;
  externalUrl?: string | null | undefined;
};

export type TechnologyGroup = {
  label: string;
  description: string;
  icon: LucideIcon;
  technologies: string[];
};

export const navigationItems: NavigationItem[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Products", href: "/products" },
  { label: "Startup Hub", href: "/startup-hub" },
  { label: "Contact", href: "/contact" },
];

export const services: Service[] = [
  {
    id: "web-application-development",
    title: "Web Application Development",
    summary: "Responsive web experiences shaped around real workflows.",
    detail:
      "Plan and build accessible web applications, from the first interface through the supporting services and data layer.",
    icon: Code2,
  },
  {
    id: "mobile-application-development",
    title: "Mobile Application Development",
    summary: "Mobile product experiences designed for people on the move.",
    detail:
      "Explore mobile product requirements, interaction patterns and implementation options for iOS and Android experiences.",
    icon: Smartphone,
  },
  {
    id: "saas-product-development",
    title: "SaaS Product Development",
    summary: "A practical foundation for subscription software products.",
    detail:
      "Shape product concepts into modular SaaS applications with clear interfaces, maintainable services and room to evolve.",
    icon: Layers,
  },
  {
    id: "custom-software-development",
    title: "Custom Software Development",
    summary: "Purpose-built software for needs off-the-shelf tools do not fit.",
    detail:
      "Translate specific business requirements into software with a defined scope, thoughtful architecture and usable workflows.",
    icon: Blocks,
  },
  {
    id: "ai-integration-and-automation",
    title: "AI Integration and Automation",
    summary: "Automation concepts connected to clear, useful tasks.",
    detail:
      "Identify appropriate opportunities for AI-assisted workflows and automation, with attention to human review and system boundaries.",
    icon: Bot,
  },
  {
    id: "cloud-and-backend-solutions",
    title: "Cloud and Backend Solutions",
    summary: "APIs, data services and cloud infrastructure for digital products.",
    detail:
      "Design backend services and cloud components that fit the product requirements and deployment environment.",
    icon: Cloud,
  },
  {
    id: "ui-ux-design",
    title: "UI/UX Design",
    summary: "Clear interfaces grounded in user needs and product context.",
    detail:
      "Work through information structure, interaction flows and visual systems to make digital products easier to understand and use.",
    icon: Palette,
  },
  {
    id: "technology-consulting",
    title: "Technology Consulting",
    summary: "Technical guidance for decisions at each stage of a product.",
    detail:
      "Review requirements, architecture choices and delivery approaches to help teams make informed technology decisions.",
    icon: Compass,
  },
];

export const products: Product[] = [
  {
    id: "migme",
    name: "MIGME",
    category: "SaaS · Railway Catering Automation",
    summary:
      "Every railway catering order in one place before the train arrives — reads vendor emails and WhatsApp orders, prints GST bills, and runs bulk WhatsApp campaigns.",
    detail:
      "MIGME connects to vendor email inboxes and WhatsApp Business numbers, converts incoming orders into clean structured bills, handles instant GST printing, tracks station deliveries, and sends bulk WhatsApp campaigns from your own number.",
    websiteUrl: "https://migme.in",
    ctaText: "Visit migme.in",
    features: [
      "Email & WhatsApp Order Parsing",
      "Instant GST Bill Printing",
      "Station Delivery Tracking",
      "Bulk WhatsApp Campaigns",
    ],
    technologies: ["Next.js", "WhatsApp Business", "Email Parser", "GST Billing"],
  },
  {
    id: "retro-foods",
    name: "Retro Foods",
    category: "Client Platform · E-Catering Operations",
    summary:
      "Every train food order across delivery platforms organized on one live board — automatically parses incoming order emails, flags duplicates or missing fields, and exports clean reports.",
    detail:
      "Built by Imperiial for Retro Foods, this e-catering hub captures confirmation emails, tables, and PDFs across platforms like Yatri Restro, puts train/seat/item details on a searchable live board, flags anomalies automatically, and exports account CSVs.",
    websiteUrl: "https://retrofoods.in",
    ctaText: "Visit retrofoods.in",
    features: [
      "Multi-Platform Email Ingestion",
      "Live Train Order Board",
      "Duplicate & Anomaly Flags",
      "Fast Search & CSV Export",
    ],
    technologies: ["TypeScript", "Email Parser", "Live Order Board", "CSV Export"],
  },
];

export const principles = [
  {
    title: "Innovation first",
    description:
      "Start with the problem, then explore technology that can make a useful difference.",
    icon: Lightbulb,
  },
  {
    title: "Scalable architecture",
    description:
      "Plan systems and interfaces so they can adapt as requirements change.",
    icon: Layers,
  },
  {
    title: "Modern technology",
    description:
      "Choose current, maintainable tools that fit the needs of the product.",
    icon: Braces,
  },
  {
    title: "User-centric design",
    description:
      "Keep people, accessibility and clear interactions in view throughout product decisions.",
    icon: UsersRound,
  },
  {
    title: "Reliable development",
    description:
      "Give scope, engineering quality and deliberate validation the attention they need.",
    icon: ShieldCheck,
  },
  {
    title: "Continuous improvement",
    description:
      "Make room for learning and refinement as a product takes shape.",
    icon: RefreshCw,
  },
];

export const technologyGroups: TechnologyGroup[] = [
  {
    label: "Interfaces",
    description: "Responsive web applications and component systems.",
    icon: Code2,
    technologies: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
  },
  {
    label: "APIs and services",
    description: "Typed API routes and application services.",
    icon: Braces,
    technologies: ["Hono", "Cloudflare Workers"],
  },
  {
    label: "Data",
    description: "Relational data and serverless database connections.",
    icon: Database,
    technologies: ["Neon PostgreSQL", "Drizzle ORM"],
  },
  {
    label: "Cloud platform",
    description: "Edge runtime and deployment tooling for web applications.",
    icon: Cloud,
    technologies: ["Cloudflare", "Wrangler"],
  },
];

export const developmentProcess = [
  {
    number: "01",
    title: "Discover",
    description:
      "Understand the people, goals and constraints around the product idea.",
  },
  {
    number: "02",
    title: "Define",
    description:
      "Turn the problem into a clear scope, experience and technical direction.",
  },
  {
    number: "03",
    title: "Build",
    description:
      "Develop the product in focused steps, keeping usability and maintainability in view.",
  },
  {
    number: "04",
    title: "Refine",
    description:
      "Validate the result and use feedback to guide the next improvements.",
  },
];

export const portfolioProjects: PortfolioProject[] = [
  {
    id: "imperiial-platform-foundation",
    title: "Imperiial.tech Platform Foundation",
    category: "Internal platform",
    description:
      "An evolving technical foundation for the Imperiial.tech corporate website and future digital experiences.",
    technologies: [
      "Next.js",
      "TypeScript",
      "Tailwind CSS",
      "Hono",
      "Cloudflare Workers",
    ],
    visualLabel: "A foundation for what comes next",
  },
];

export const corporateRoutes = [
  { path: "/", priority: 1, changeFrequency: "monthly" as const },
  { path: "/about", priority: 0.7, changeFrequency: "yearly" as const },
  { path: "/services", priority: 0.8, changeFrequency: "monthly" as const },
  { path: "/products", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/contact", priority: 0.7, changeFrequency: "yearly" as const },
  { path: "/startup-hub", priority: 0.5, changeFrequency: "monthly" as const },
];
