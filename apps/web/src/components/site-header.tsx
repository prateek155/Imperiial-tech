"use client";

import { ArrowRight, ArrowUpRight, ChevronDown, Code2, Cpu, Layers, Menu, Palette, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand-logo";
import { dispatchOpenPreviewModal } from "@/components/free-homepage-popup";
import { navigationItems, type NavigationItem } from "@/data/corporate-site";
import { programHref, type ProgramConfig } from "@/lib/programs";
import { useLivePrograms } from "@/components/use-live-programs";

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
  programs = [],
}: {
  items?: NavigationItem[];
  services?: HeaderServiceItem[];
  products?: HeaderProductItem[];
  programs?: ProgramConfig[];
}) {
  const pathname = usePathname();
  const livePrograms = useLivePrograms(programs);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<DropdownKind | null>(null);
  const [mobileAccordion, setMobileAccordion] = useState<DropdownKind | null>(null);
  const [headerScrolled, setHeaderScrolled] = useState(false);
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
    function handleScroll() {
      setHeaderScrolled(window.scrollY > 32);
    }

    handleScroll();
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll);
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
    }, 140);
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

  const col1Services = services.slice(0, 3);
  const col2Services = services.slice(3, 6);
  const col3Services = services.slice(6);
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
      className={`site-header ws-header ${headerScrolled ? "is-scrolled" : ""}`}
      ref={headerRef}
      onMouseLeave={scheduleClose}
    >
      <div className="ws-header-shell">
        <div className="nav-inner ws-header-inner">
          <div className="ws-brand-cluster">
            <Link
              className="brand"
              href="/"
              aria-label="Imperiial.tech homepage"
              onClick={(event) => handleTopLinkClick("/", event)}
            >
              <BrandMark />
              <span className="brand-name">imperiial<span>.tech</span></span>
            </Link>
          </div>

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
          {livePrograms
            .filter((program) => program.enabled)
            .map((program) => {
              const href = programHref(program.slug);
              const active = pathname === href;
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={active ? "nav-link nav-program-link is-active" : "nav-link nav-program-link"}
                  href={href}
                  key={program.slug}
                  onMouseEnter={() => setOpenDropdown(null)}
                  onClick={(event) => handleTopLinkClick(href, event)}
                >
                  {program.ctaLabel}
                </Link>
              );
            })}
        </nav>

        <div className="nav-actions">
          <Link
            className="ws-header-hub-pill"
            href="/startup-hub"
            target="_blank"
            rel="noreferrer noopener"
            onClick={closeAll}
          >
            <span className="ws-cyan-dot" aria-hidden="true" />
            <span>Startup Hub</span>
          </Link>
          <button
            className="ws-header-primary-cta"
            type="button"
            onClick={() => {
              closeAll();
              dispatchOpenPreviewModal();
            }}
          >
            <span>Get a free preview</span>
            <span className="ws-header-cta-arrow" aria-hidden="true">
              <ArrowUpRight size={14} />
            </span>
          </button>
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
      </div>

      {openDropdown === "services" && services.length > 0 && (
        <div
          className="ws-mega-panel"
          role="region"
          aria-label="Services menu"
          onMouseEnter={cancelScheduledClose}
          onMouseLeave={scheduleClose}
        >
          <div className="container">
            <div className="ws-mega-grid-4">
              <div className="ws-mega-col">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Code2 size={17} /></span>
                  <div>
                    <strong>Web &amp; Mobile Apps</strong>
                    <span>Business sites, apps &amp; portals</span>
                  </div>
                </div>
                <div className="ws-mega-links">
                  {col1Services.map((service) => (
                    <Link className="ws-mega-link-row" href={service.href} key={service.id} onClick={closeAll}>
                      <span>{service.name}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>

              <div className="ws-mega-col">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Cpu size={17} /></span>
                  <div>
                    <strong>SaaS &amp; AI Systems</strong>
                    <span>Platforms, automation &amp; APIs</span>
                  </div>
                </div>
                <div className="ws-mega-links">
                  {col2Services.map((service) => (
                    <Link className="ws-mega-link-row" href={service.href} key={service.id} onClick={closeAll}>
                      <span>{service.name}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>

              <div className="ws-mega-col">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Palette size={17} /></span>
                  <div>
                    <strong>Cloud, UI &amp; Advisory</strong>
                    <span>Design systems &amp; architecture</span>
                  </div>
                </div>
                <div className="ws-mega-links">
                  {col3Services.map((service) => (
                    <Link className="ws-mega-link-row" href={service.href} key={service.id} onClick={closeAll}>
                      <span>{service.name}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>

              <div className="ws-mega-col is-last">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Layers size={17} /></span>
                  <div>
                    <strong>Quick Launch</strong>
                    <span>Start with zero commitment</span>
                  </div>
                </div>
                <div className="ws-mega-promo-box">
                  <strong>Not sure what you need?</strong>
                  <p>We design your homepage preview free around your brand, then scope the rest.</p>
                  <button
                    type="button"
                    className="ws-mega-promo-btn"
                    onClick={() => {
                      closeAll();
                      dispatchOpenPreviewModal();
                    }}
                  >
                    <span>Get a free preview</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="ws-mega-bottom">
              <Link href="/services" onClick={closeAll}>
                All services <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/contact" onClick={closeAll}>
                Contact engineering team <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {openDropdown === "products" && products.length > 0 && (
        <div
          className="ws-mega-panel"
          role="region"
          aria-label="Products menu"
          onMouseEnter={cancelScheduledClose}
          onMouseLeave={scheduleClose}
        >
          <div className="container">
            <div className="ws-mega-grid-3">
              <div className="ws-mega-col">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Sparkles size={17} /></span>
                  <div>
                    <strong>Products &amp; Platforms</strong>
                    <span>CMS-managed digital products</span>
                  </div>
                </div>
                <div className="ws-mega-links">
                  {products.map((product) =>
                    product.external ? (
                      <a
                        className="ws-mega-link-row"
                        href={product.href}
                        key={product.id}
                        rel="noreferrer noopener"
                        target="_blank"
                        onClick={closeAll}
                      >
                        <span>{product.name}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    ) : (
                      <Link className="ws-mega-link-row" href={product.href} key={product.id} onClick={closeAll}>
                        <span>{product.name}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    ),
                  )}
                </div>
              </div>

              <div className="ws-mega-col">
                <div className="ws-mega-col-head">
                  <span className="ws-mega-icon"><Layers size={17} /></span>
                  <div>
                    <strong>Startup Hub Ecosystem</strong>
                    <span>3D business metropolis &amp; portal</span>
                  </div>
                </div>
                <div className="ws-mega-links">
                  <Link className="ws-mega-link-row" href="/startup-hub" target="_blank" rel="noreferrer noopener" onClick={closeAll}>
                    <span>Startup Hub Overview</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                  <Link className="ws-mega-link-row" href="/startup-hub/explore" onClick={closeAll}>
                    <span>Explore Interactive 3D City</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                  <Link className="ws-mega-link-row" href="/startup-hub/portal" onClick={closeAll}>
                    <span>Startup Owner Portal</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="ws-mega-col is-last">
                <div className="ws-mega-promo-box">
                  <strong>{spotlightProduct ? spotlightProduct.name : "Custom Platform Build"}</strong>
                  <p>{spotlightProduct ? spotlightProduct.summary : "Partner with Imperiial.tech to shape scalable products and internal platforms."}</p>
                  <button
                    type="button"
                    className="ws-mega-promo-btn"
                    onClick={() => {
                      closeAll();
                      dispatchOpenPreviewModal();
                    }}
                  >
                    <span>Get a free preview</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            <div className="ws-mega-bottom">
              <Link href="/products" onClick={closeAll}>
                See all products <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/startup-hub/explore" onClick={closeAll}>
                Open 3D City <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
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
        {livePrograms
          .filter((program) => program.enabled)
          .map((program) => {
            const href = programHref(program.slug);
            const active = pathname === href;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={active ? "mobile-nav-link is-active" : "mobile-nav-link"}
                href={href}
                key={program.slug}
                onClick={(event) => handleTopLinkClick(href, event)}
              >
                {program.ctaLabel}
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            );
          })}
        <button
          type="button"
          className="ws-pill-primary is-full"
          style={{ marginTop: "0.75rem" }}
          onClick={() => {
            closeAll();
            dispatchOpenPreviewModal();
          }}
        >
          <span>Get a free preview</span>
          <span className="ws-arrow-circle" aria-hidden="true"><ArrowUpRight size={14} /></span>
        </button>
      </nav>
    </header>
  );
}
