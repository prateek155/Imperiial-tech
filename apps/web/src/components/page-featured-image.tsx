import Image from "next/image";

export function PageFeaturedImage({ src, alt }: { src: string | null | undefined; alt: string }) {
  if (!src) return null;
  return <section className="section-block cms-featured-page-section"><div className="container cms-featured-page-image"><Image src={src} alt={alt} fill sizes="100vw" unoptimized /></div></section>;
}
