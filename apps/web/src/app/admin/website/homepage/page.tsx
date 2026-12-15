import type { Metadata } from "next";
import { HomepageEditor } from "./homepage-editor";
export const metadata: Metadata = { title: "Homepage Manager", robots: { index: false, follow: false } };
export default function HomepageManagerPage() { return <HomepageEditor />; }
