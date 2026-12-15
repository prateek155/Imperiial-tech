"use client";

import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { STARTUP_DISTRICTS, type StartupDistrict } from "@imperiial/types";

type Props = {
  districts?: StartupDistrict[];
  selectedSlug?: string | null;
  onSelect?: (slug: string) => void;
  compact?: boolean;
};

export function StartupCityMap({ districts, selectedSlug, onSelect, compact = false }: Props) {
  const availableDistricts = districts ?? STARTUP_DISTRICTS.map((district) => ({ ...district, startupCount: 0 }));

  return (
    <div className={`startup-city-map${compact ? " is-compact" : ""}`} aria-label="Concept map showing six Startup Hub districts">
      <svg className="startup-city-streets" viewBox="0 0 1000 620" role="img" aria-label="Illustrated city blocks and connecting streets">
        <defs>
          <linearGradient id="city-glow" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#53d8ff" stopOpacity=".45" />
            <stop offset="1" stopColor="#397bff" stopOpacity=".04" />
          </linearGradient>
          <pattern id="city-grid" width="38" height="38" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
            <path d="M 38 0 L 0 0 0 38" fill="none" stroke="#71a7de" strokeOpacity=".13" strokeWidth="1" />
          </pattern>
        </defs>
        <path d="M-20 162 C 190 105, 286 230, 490 168 S 822 122, 1040 212" fill="none" stroke="#2b5a8b" strokeOpacity=".34" strokeWidth="46" />
        <path d="M-20 162 C 190 105, 286 230, 490 168 S 822 122, 1040 212" fill="none" stroke="#79c8f2" strokeOpacity=".32" strokeDasharray="4 15" strokeWidth="2" />
        <path d="M150 650 C 228 467, 367 404, 475 286 S 741 214, 900 -30" fill="none" stroke="#2b5a8b" strokeOpacity=".27" strokeWidth="34" />
        <path d="M150 650 C 228 467, 367 404, 475 286 S 741 214, 900 -30" fill="none" stroke="#79c8f2" strokeOpacity=".28" strokeDasharray="3 13" strokeWidth="2" />
        <path d="M0 0H1000V620H0Z" fill="url(#city-grid)" />
        <circle cx="500" cy="292" r="214" fill="url(#city-glow)" />
        <circle cx="500" cy="292" r="225" fill="none" stroke="#68c7f5" strokeOpacity=".2" strokeDasharray="2 10" />
        <circle cx="500" cy="292" r="174" fill="none" stroke="#68c7f5" strokeOpacity=".12" strokeDasharray="1 8" />
      </svg>
      <div className="startup-map-orbit-label"><span /> IMPERIIAL · CITY CONCEPT</div>
      {availableDistricts.map((district, index) => {
        const position = `district-position-${index + 1}`;
        const selected = selectedSlug === district.slug;
        const className = `startup-map-district ${position} accent-${district.accent}${selected ? " is-selected" : ""}`;
        const content = (
          <>
            <span className="startup-map-number">{district.symbol}</span>
            <span className="startup-map-label"><strong>{district.name.replace(" District", "")}</strong><small>{district.startupCount} public startups</small></span>
            <MapPin aria-hidden="true" className="startup-map-pin" size={16} />
            {!onSelect && <ArrowUpRight aria-hidden="true" className="startup-map-link-icon" size={14} />}
          </>
        );
        return onSelect ? (
          <button aria-pressed={selected} className={className} key={district.slug} onClick={() => onSelect(district.slug)} type="button">{content}</button>
        ) : (
          <Link className={className} href={`/startup-hub/district/${district.slug}`} key={district.slug}>{content}</Link>
        );
      })}
      <div className="startup-map-center" aria-hidden="true"><span>IH</span><small>STARTUP HUB</small></div>
      <p className="startup-map-caption">Conceptual district map · interactive 3D city is not available yet</p>
    </div>
  );
}
