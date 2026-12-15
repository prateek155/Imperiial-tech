import type { Metadata } from "next";
import { ContentManager } from "../content-manager";
export const metadata: Metadata = { title: "Portfolio Manager", robots: { index: false, follow: false } };
export default function PortfolioManagerPage() { return <ContentManager module="portfolio" />; }
