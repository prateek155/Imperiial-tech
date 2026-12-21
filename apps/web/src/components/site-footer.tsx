import { ArrowUpRight, Mail } from "lucide-react";
import Link from "next/link";
import { BrandLockup } from "@/components/brand-logo";
import { LiveFooterClock } from "@/components/live-footer-clock";
import { siteConfig } from "@/config/site";
import { navigationItems, products, services, type NavigationItem } from "@/data/corporate-site";

type FooterLink = { id: string; name: string; slug?: string; title?: string; websiteUrl?: string | null };
type FooterColumn = { title: string; itemIds: string[] };

export function SiteFooter({
  navigation = navigationItems,
  footerColumns = [],
  serviceLinks = services.map((service) => ({ id: service.id, name: service.title, slug: service.id })),
  productLinks = products.map((product) => ({ id: product.id, name: product.name, slug: product.id })),
  footerDescription = siteConfig.footerDescription,
  socialLinks = siteConfig.socialLinks,
}: {
  navigation?: NavigationItem[];
  footerColumns?: FooterColumn[];
  serviceLinks?: FooterLink[];
  productLinks?: FooterLink[];
  footerDescription?: string;
  socialLinks?: Array<{ label: string; href: string }>;
}) {
  const exploreLinks = navigation.filter(
    (item) => !["Home", "Startup Hub", "Contact"].includes(item.label),
  );
  const footerServices = serviceLinks.slice(0, 4);
  const navigationById = new Map(navigation.flatMap((item) => item.id ? [[item.id, item] as const] : []));
  const configuredColumns = footerColumns.map((column) => ({
    title: column.title,
    items: column.itemIds.map((id) => navigationById.get(id)).filter((item): item is NavigationItem => Boolean(item)),
  })).filter((column) => column.items.length > 0);

  return (
    <footer className="site-footer ws-footer">
      <div className="container">
        <div className={`footer-main ${configuredColumns.length ? "has-managed-footer" : ""}`}>
          <div className="footer-brand-block">
            <Link className="brand footer-brand" href="/" aria-label="Imperiial.tech home">
              <BrandLockup width={136} />
            </Link>
            <p>{footerDescription}</p>
            <div className="ws-footer-cta-row">
              <Link className="ws-footer-cta-btn" href="/contact">
                Start a conversation <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <a className="footer-email" href={`mailto:${siteConfig.email}`}>
                <Mail aria-hidden="true" size={16} />
                {siteConfig.email}
              </a>
            </div>
          </div>

          {configuredColumns.length > 0 ? <div className="footer-managed-columns">
            {configuredColumns.map((column) => <div className="footer-column" key={column.title}>
              <h2>{column.title}</h2>
              {column.items.map((item) => item.external
                ? <a href={item.href} key={item.href} rel="noreferrer" target="_blank">{item.label}</a>
                : <Link href={item.href} key={item.href}>{item.label}</Link>)}
            </div>)}
            <div className="footer-column footer-connect">
              <h2>Connect</h2>
              <Link href="/contact">Contact us</Link>
              <div className="footer-social"><span>Social</span>{socialLinks.length > 0 ? socialLinks.map((social) => <a href={social.href} key={social.href} rel="noreferrer" target="_blank">{social.label}<ArrowUpRight aria-hidden="true" size={13} /></a>) : <p>Official profiles will be listed here once configured.</p>}</div>
            </div>
          </div> : <>
          <div className="footer-column">
            <h2>Explore</h2>
            {exploreLinks.map((item) => item.external
              ? <a href={item.href} key={item.href} rel="noreferrer" target="_blank">{item.label}</a>
              : <Link href={item.href} key={item.href}>{item.label}</Link>)}
            {!navigation.some((item) => item.label === "Startup Hub") && <Link href="/startup-hub" target="_blank" rel="noreferrer noopener">Startup Hub</Link>}
          </div>

          <div className="footer-column">
            <h2>Services</h2>
            {footerServices.map((service) => (
              <Link href={`/services/${service.slug ?? service.id}`} key={service.id}>
                {service.title ?? service.name}
              </Link>
            ))}
            <Link href="/services">All services</Link>
          </div>

          <div className="footer-column footer-connect">
            <h2>Products &amp; connect</h2>
            {productLinks.map((product) =>
              product.websiteUrl && product.websiteUrl.startsWith("https://") ? (
                <a href={product.websiteUrl} key={product.id} rel="noreferrer noopener" target="_blank">
                  {product.name} <ArrowUpRight aria-hidden="true" size={12} />
                </a>
              ) : (
                <Link href={`/products#${product.slug ?? product.id}`} key={product.id}>
                  {product.name}
                </Link>
              ),
            )}
            <Link href="/contact">Contact us</Link>
            <div className="footer-social">
              <span>Social</span>
              {socialLinks.length > 0 ? (
                socialLinks.map((social) => (
                  <a href={social.href} key={social.href} rel="noreferrer" target="_blank">
                    {social.label}<ArrowUpRight aria-hidden="true" size={13} />
                  </a>
                ))
              ) : (
                <p>Official profiles will be listed here once configured.</p>
              )}
            </div>
          </div>
          </>}
        </div>

        <div className="ws-footer-watermark" aria-hidden="true">
          imperiial<span> msme registered</span>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} Imperiial · MSME Registered</p>
          <LiveFooterClock />
          <div className="footer-legal">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
