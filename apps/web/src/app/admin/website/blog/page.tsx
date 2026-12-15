import type { Metadata } from "next";
import { ContentManager } from "../content-manager";
export const metadata: Metadata = { title: "Blog Manager", robots: { index: false, follow: false } };
export default function BlogManagerPage() { return <ContentManager module="blog" />; }
