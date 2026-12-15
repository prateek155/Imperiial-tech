import type { Metadata } from "next";
import { NavigationManager } from "./navigation-manager";
export const metadata: Metadata = { title: "Navigation Manager", robots: { index: false, follow: false } };
export default function NavigationManagerPage() { return <NavigationManager />; }
