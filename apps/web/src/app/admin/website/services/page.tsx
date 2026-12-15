import type { Metadata } from "next";
import { ContentManager } from "../content-manager";
export const metadata: Metadata = { title: "Website Services", robots: { index: false, follow: false } };
export default function ServicesManagerPage() { return <ContentManager module="services" />; }
