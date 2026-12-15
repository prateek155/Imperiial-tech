"use client";

import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";

export function HeroArtwork({ imageUrl }: { imageUrl?: string | null | undefined }) {
  const reducedMotion = useReducedMotion();

  return (
    <div className="hero-artwork" aria-hidden="true">
      {imageUrl && <Image className="hero-artwork-image" src={imageUrl} alt="" fill sizes="(max-width: 820px) 92vw, 40vw" priority unoptimized />}
      <div className="hero-art-glow" />
      <div className="hero-art-grid" />
      <motion.div
        animate={reducedMotion ? false : { rotate: 360 }}
        className="hero-orbit hero-orbit-outer"
        transition={{ duration: 90, ease: "linear", repeat: Infinity }}
      />
      <motion.div
        animate={reducedMotion ? false : { rotate: -360 }}
        className="hero-orbit hero-orbit-inner"
        transition={{ duration: 64, ease: "linear", repeat: Infinity }}
      />
      <div className="hero-orbit hero-orbit-core" />
      <div className="hero-core"><span>I</span></div>
      <div className="hero-signal signal-one" />
      <div className="hero-signal signal-two" />
      <div className="hero-signal signal-three" />
      <div className="hero-art-caption">
        <span className="caption-index">01</span>
        <span>Ideas into systems</span>
      </div>
    </div>
  );
}
