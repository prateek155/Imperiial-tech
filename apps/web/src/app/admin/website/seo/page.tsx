import type { Metadata } from "next";
import { SeoManager } from "./seo-manager";
export const metadata: Metadata = { title: "SEO Manager", robots: { index: false, follow: false } };
export default function SeoManagerPage() { return <SeoManager />; }
