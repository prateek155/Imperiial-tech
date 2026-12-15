import { ArrowUpRight, Building2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

export function StartupCityPreview({ imageUrl }: { imageUrl?: string | null | undefined }) {
  return (
    <div className="city-preview">
      <div className="city-preview-heading">
        <span className="city-live-dot" />
        <span>Startup Hub · district concept</span>
      </div>
      <div className="city-scene" aria-hidden="true">
        {imageUrl && <Image className="city-scene-image" src={imageUrl} alt="" fill sizes="(max-width: 820px) 100vw, 50vw" unoptimized />}
        <div className="city-horizon" />
        <div className="city-tower tower-one"><span /></div>
        <div className="city-tower tower-two"><span /></div>
        <div className="city-tower tower-three"><span /></div>
        <div className="city-tower tower-four"><span /></div>
        <div className="city-tower tower-five"><span /></div>
        <div className="city-plaza" />
        <div className="city-road" />
        <div className="city-pin"><Building2 aria-hidden="true" size={15} /> Technology district</div>
      </div>
      <div className="city-preview-footer">
        <p>A digital place for startups to be discovered.</p>
        <Link aria-label="Explore Startup Hub districts" href="/startup-hub/explore">
          <ArrowUpRight aria-hidden="true" size={18} />
        </Link>
      </div>
    </div>
  );
}
