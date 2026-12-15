"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BrandMark } from "@/components/brand-logo";
import { navigationItems, type NavigationItem } from "@/data/corporate-site";

export function SiteHeader({ items = navigationItems }: { items?: NavigationItem[] }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname.startsWith("/admin")) return null;

  return (
    <header className="site-header">
      <div className="container nav-inner">
        <Link
          className="brand"
          href="/"
          aria-label="Imperiial.tech homepage"
          onClick={() => setMenuOpen(false)}
        >
          <BrandMark />
          <span className="brand-name">imperiial<span>.tech</span></span>
        </Link>

        <nav className="desktop-nav" aria-label="Primary navigation">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
            const openInNewTab = item.external || (!pathname.startsWith("/startup") && item.href === "/startup-hub");

            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={active ? "nav-link is-active" : "nav-link"}
                href={item.href}
                key={item.href}
                rel={openInNewTab ? "noreferrer noopener" : undefined}
                target={openInNewTab ? "_blank" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="nav-actions">
          <Link className="nav-cta" href="/contact">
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

      <nav
        aria-label="Mobile navigation"
        className="mobile-nav"
        hidden={!menuOpen}
        id="mobile-navigation"
      >
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
          const openInNewTab = item.external || (!pathname.startsWith("/startup") && item.href === "/startup-hub");

          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={active ? "mobile-nav-link is-active" : "mobile-nav-link"}
              href={item.href}
              key={item.href}
              rel={openInNewTab ? "noreferrer noopener" : undefined}
              target={openInNewTab ? "_blank" : undefined}
              onClick={() => setMenuOpen(false)}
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
