"use client";

import { ArrowRight, ArrowUpRight, ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-logo";
import { navigationItems, type NavigationItem } from "@/data/corporate-site";

export type HeaderServiceItem = {
  id: string;
  name: string;
  summary: string;
  href: string;
};

export type HeaderProductItem = {
  id: string;
  name: string;
  summary: string;
  category?: string;
  href: string;
  external: boolean;
  ctaText?: string;
};

type DropdownKind = "services" | "products";

function dropdownKindFor(item: NavigationItem): DropdownKind | null {
  const path = item.href.replace(/\/$/, "");
  if (path === "/services") return "services";
  if (path === "/products") return "products";
  return null;
}

export function SiteHeader({
  items = navigationItems,
  services = [],
  products = [],
}: {
  items?: NavigationItem[];
  services?: HeaderServiceItem[];
  products?: HeaderProductItem[];
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownKind | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<DropdownKind | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMenuOpen(false);
      }
    }
    function handlePointerDown(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && !window.location.hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [pathname]);

  if (pathname.startsWith("/admin")) return null;

  function cancelScheduledClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function scheduleClose() {
    cancelScheduledClose();
    closeTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 130);
  }

  function openMenu(kind: DropdownKind) {
    cancelScheduledClose();
    setOpenDropdown(kind);
  }

  function closeAll() {
    cancelScheduledClose();
    setOpenDropdown(null);
    setMenuOpen(false);
    setMobileAccordion(null);
  }

  const serviceMidpoint = Math.ceil(services.length / 2);
  const primaryServices = services.slice(0, serviceMidpoint);
  const secondaryServices = services.slice(serviceMidpoint);
  const spotlightProduct = products[0];

  function handleTopLinkClick(href: string, event: React.MouseEvent<HTMLAnchorElement>) {
    closeAll();
    if (href === "/" && pathname === "/") {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <header
      className="site-header"
      ref={headerRef}
      onMouseLeave={scheduleClose}
    >
      <div className="container nav-inner">
        <Link
          className="brand"
          href="/"
          aria-label="Imperiial.tech homepage"
          onClick={(event) => handleTopLinkClick("/", event)}
        >
          <BrandMark />
          <span className="brand-name">imperiial<span>.tech</span></span>
        </Link>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            const kind = dropdownKindFor(item);
            const hasDropdown =
              (kind === "services" && services.length > 0) ||
              (kind === "products" && products.length > 0);
            const openInNewTab = item.external || (!pathname.startsWith("/startup") && item.href === "/startup-hub");

            if (hasDropdown && kind) {
              const isOpen = openDropdown === kind;
              return (
                <div
                  className="nav-dropdown-trigger-wrap"
                  key={item.href}
                  onMouseEnter={() => openMenu(kind)}
                >
                  <button
                    aria-expanded={isOpen}
                    aria-haspopup="true"
                    className={active || isOpen ? "nav-link nav-dropdown-trigger is-active" : "nav-link nav-dropdown-trigger"}
                    onClick={() => setOpenDropdown((current) => (current === kind ? null : kind))}
                    type="button"
                  >
                    <span>{item.label}</span>
                    <ChevronDown aria-hidden="true" className={isOpen ? "nav-chevron is-open" : "nav-chevron"} size={14} />
                  </button>
                </div>
              );
            }

            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={active ? "nav-link is-active" : "nav-link"}
                href={item.href}
                key={item.href}
                rel={openInNewTab ? "noreferrer noopener" : undefined}
                target={openInNewTab ? "_blank" : undefined}
                onMouseEnter={() => setOpenDropdown(null)}
                onClick={(event) => handleTopLinkClick(item.href, event)}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="nav-actions">
          <Link className="nav-cta" href="/contact" onClick={closeAll}>
            Get in touch <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
          <button
            aria-controls="mobile-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
          </button>
        </div>
      </div>

      {openDropdown === "services" && services.length > 0 && (
        <div
          className="nav-mega-panel"
          role="region"
          aria-label="Services menu"
          onMouseEnter={cancelScheduledClose}
          onMouseLeave={scheduleClose}
        >
          <div className="container nav-mega-grid">
            <div className="nav-mega-col">
              <p className="nav-mega-heading">CORE SERVICES</p>
              <div className="nav-mega-list">
                {primaryServices.map((service) => (
                  <Link className="nav-mega-item" href={service.href} key={service.id} onClick={closeAll}>
                    <strong>{service.name}</strong>
                    <span>{service.summary}</span>
                  </Link>
                ))}
              </div>
              <Link className="nav-mega-footer-link" href="/services" onClick={closeAll}>
                EXPLORE ALL SERVICES <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>

            <div className="nav-mega-col">
              <p className="nav-mega-heading">SPECIALIZED SOLUTIONS</p>
              <div className="nav-mega-list">
                {secondaryServices.map((service) => (
                  <Link className="nav-mega-item" href={service.href} key={service.id} onClick={closeAll}>
                    <strong>{service.name}</strong>
                    <span>{service.summary}</span>
                  </Link>
                ))}
              </div>
              <Link className="nav-mega-footer-link" href="/contact" onClick={closeAll}>
                START A PROJECT <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>

            <div className="nav-mega-col nav-mega-spotlight">
              <p className="nav-mega-heading">SPOTLIGHT</p>
              <div className="nav-mega-spotlight-list">
                <div className="nav-mega-spotlight-card">
                  <strong>Need custom software or AI integration?</strong>
                  <p>Share your requirements and our engineering team will help define the right architecture.</p>
                  <Link className="nav-mega-spotlight-link" href="/contact" onClick={closeAll}>
                    Discuss your project <ArrowRight aria-hidden="true" size={14} />
                  </Link>
                </div>
                <div className="nav-mega-spotlight-card">
                  <strong>Imperiial Startup Hub</strong>
                  <p>Explore our interactive 3D virtual city built for emerging technology companies.</p>
                  <Link
                    className="nav-mega-spotlight-link"
                    href="/startup-hub"
                    target="_blank"
                    rel="noreferrer noopener"
                    onClick={closeAll}
                  >
                    Open Startup Hub <ArrowUpRight aria-hidden="true" size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {openDropdown === "products" && products.length > 0 && (
        <div
          className="nav-mega-panel"
          role="region"
          aria-label="Products menu"
          onMouseEnter={cancelScheduledClose}
          onMouseLeave={scheduleClose}
        >
          <div className="container nav-mega-grid">
            <div className="nav-mega-col">
              <p className="nav-mega-heading">PRODUCTS &amp; PLATFORMS</p>
              <div className="nav-mega-list">
                {products.map((product) =>
                  product.external ? (
                    <a
                      className="nav-mega-item"
                      href={product.href}
                      key={product.id}
                      rel="noreferrer noopener"
                      target="_blank"
                      onClick={closeAll}
                    >
                      <strong className="nav-mega-item-title">
                        {product.name}
                        <ArrowUpRight aria-hidden="true" size={14} />
                      </strong>
                      <span>{product.summary}</span>
                    </a>
                  ) : (
                    <Link className="nav-mega-item" href={product.href} key={product.id} onClick={closeAll}>
                      <strong className="nav-mega-item-title">{product.name}</strong>
                      <span>{product.summary}</span>
                    </Link>
                  ),
                )}
              </div>
              <Link className="nav-mega-footer-link" href="/products" onClick={closeAll}>
                SEE ALL PRODUCTS <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>

            <div className="nav-mega-col">
              <p className="nav-mega-heading">ECOSYSTEM</p>
              <div className="nav-mega-list">
                <Link
                  className="nav-mega-item"
                  href="/startup-hub"
                  rel="noreferrer noopener"
                  target="_blank"
                  onClick={closeAll}
                >
                  <strong className="nav-mega-item-title">
                    Startup Hub City
                    <ArrowUpRight aria-hidden="true" size={14} />
                  </strong>
                  <span>Discover approved startups inside a 3D virtual business metropolis.</span>
                </Link>
                <Link className="nav-mega-item" href="/startup-hub/portal" onClick={closeAll}>
                  <strong>Startup Owner Portal</strong>
                  <span>Register your startup, request a city plot, and customize your 3D building.</span>
                </Link>
              </div>
              <Link className="nav-mega-footer-link" href="/startup-hub/explore" onClick={closeAll}>
                EXPLORE 3D CITY <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>

            <div className="nav-mega-col nav-mega-spotlight">
              <p className="nav-mega-heading">SPOTLIGHT</p>
              <div className="nav-mega-spotlight-list">
                {spotlightProduct && (
                  <div className="nav-mega-spotlight-card">
                    <strong>{spotlightProduct.name}</strong>
                    <p>{spotlightProduct.summary}</p>
                    {spotlightProduct.external ? (
                      <a
                        className="nav-mega-spotlight-link"
                        href={spotlightProduct.href}
                        rel="noreferrer noopener"
                        target="_blank"
                        onClick={closeAll}
                      >
                        {spotlightProduct.ctaText || "Launch product"} <ArrowUpRight aria-hidden="true" size={14} />
                      </a>
                    ) : (
                      <Link className="nav-mega-spotlight-link" href={spotlightProduct.href} onClick={closeAll}>
                        Explore {spotlightProduct.name} <ArrowRight aria-hidden="true" size={14} />
                      </Link>
                    )}
                  </div>
                )}
                <div className="nav-mega-spotlight-card">
                  <strong>Product Collaboration</strong>
                  <p>Want to partner, integrate, or learn more about our platforms?</p>
                  <Link className="nav-mega-spotlight-link" href="/contact" onClick={closeAll}>
                    Talk to our team <ArrowRight aria-hidden="true" size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Mobile navigation"
        className="mobile-nav"
        hidden={!menuOpen}
        id="mobile-navigation"
      >
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
          const kind = dropdownKindFor(item);
          const hasDropdown =
            (kind === "services" && services.length > 0) ||
            (kind === "products" && products.length > 0);
          const openInNewTab = item.external || (!pathname.startsWith("/startup") && item.href === "/startup-hub");

          if (hasDropdown && kind) {
            const expanded = mobileAccordion === kind;
            return (
              <div className="mobile-nav-group" key={item.href}>
                <button
                  aria-expanded={expanded}
                  className={active || expanded ? "mobile-nav-link mobile-nav-toggle is-active" : "mobile-nav-link mobile-nav-toggle"}
                  onClick={() => setMobileAccordion((current) => (current === kind ? null : kind))}
                  type="button"
                >
                  <span>{item.label}</span>
                  <ChevronDown aria-hidden="true" className={expanded ? "nav-chevron is-open" : "nav-chevron"} size={16} />
                </button>
                {expanded && (
                  <div className="mobile-subnav">
                    {kind === "services"
                      ? services.map((service) => (
                          <Link className="mobile-subnav-link" href={service.href} key={service.id} onClick={closeAll}>
                            <strong>{service.name}</strong>
                            <span>{service.summary}</span>
                          </Link>
                        ))
                      : products.map((product) =>
                          product.external ? (
                            <a
                              className="mobile-subnav-link"
                              href={product.href}
                              key={product.id}
                              rel="noreferrer noopener"
                              target="_blank"
                              onClick={closeAll}
                            >
                              <strong>{product.name} ↗</strong>
                              <span>{product.summary}</span>
                            </a>
                          ) : (
                            <Link className="mobile-subnav-link" href={product.href} key={product.id} onClick={closeAll}>
                              <strong>{product.name}</strong>
                              <span>{product.summary}</span>
                            </Link>
                          ),
                        )}
                    <Link className="mobile-subnav-all" href={item.href} onClick={closeAll}>
                      View all {item.label} <ArrowRight aria-hidden="true" size={14} />
                    </Link>
                  </div>
                )}
              </div>
            );
          }

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={active ? "mobile-nav-link is-active" : "mobile-nav-link"}
              href={item.href}
              key={item.href}
              rel={openInNewTab ? "noreferrer noopener" : undefined}
              target={openInNewTab ? "_blank" : undefined}
              onClick={(event) => handleTopLinkClick(item.href, event)}
            >
              {item.label}
              <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
