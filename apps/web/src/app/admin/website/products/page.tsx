import type { Metadata } from "next";
import { ContentManager } from "../content-manager";
export const metadata: Metadata = { title: "Website Products", robots: { index: false, follow: false } };
export default function ProductsManagerPage() { return <ContentManager module="products" />; }
