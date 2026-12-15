import { ArrowUpRight, Blocks } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/data/corporate-site";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="product-card" id={product.id}>
      <div className="product-card-visual" aria-hidden="true">
        {product.coverUrl && <Image className="product-card-cover" src={product.coverUrl} alt="" fill sizes="(max-width: 720px) 100vw, 50vw" unoptimized />}
        <div className="product-glow" />
        <div className="product-monogram">{product.logoUrl ? <Image src={product.logoUrl} alt="" width={40} height={40} unoptimized /> : <Blocks size={30} strokeWidth={1.4} />}</div>
        <span className="product-visual-label">A product in the making</span>
      </div>
      <div className="product-card-copy">
        <p className="eyebrow">{product.category}</p>
        <h3>{product.name}</h3>
        <p>{product.summary}</p>
        {product.features && product.features.length > 0 && <ul className="tag-list product-card-tags">{product.features.slice(0, 4).map((feature) => <li key={feature}>{feature}</li>)}</ul>}
        {product.technologies && product.technologies.length > 0 && <ul className="tag-list product-card-tags">{product.technologies.slice(0, 4).map((technology) => <li key={technology}>{technology}</li>)}</ul>}
        {product.websiteUrl
          ? <a className="card-link" href={product.websiteUrl} rel="noreferrer" target="_blank">{product.ctaText || "Visit product"} <ArrowUpRight aria-hidden="true" size={16} /></a>
          : <Link className="card-link" href={product.cmsId ? `/products/${product.id}` : "/contact"}>{product.ctaText || "Ask about this product"} <ArrowUpRight aria-hidden="true" size={16} /></Link>}
      </div>
    </article>
  );
}
