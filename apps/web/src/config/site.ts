export const siteConfig = {
  name: "Imperiial.tech",
  shortName: "Imperiial",
  url: process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://imperiial.tech",
  email: "support@imperiialco.tech",
  description:
    "Imperiial.tech builds digital products, intelligent platforms and technology solutions for businesses and startups.",
  footerDescription:
    "Digital products and thoughtful technology, built to move ideas forward.",
  socialLinks: [] as { label: string; href: string }[],
} as const;
