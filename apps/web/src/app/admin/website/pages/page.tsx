import type { Metadata } from "next";
import { ContentManager } from "../content-manager";
export const metadata: Metadata = { title: "Website Pages", robots: { index: false, follow: false } };
export default function PagesManagerPage() { return <ContentManager module="pages" />; }
