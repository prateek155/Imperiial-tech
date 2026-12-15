import type { Metadata } from "next";
import { MediaManager } from "./media-manager";
export const metadata: Metadata = { title: "Media Library", robots: { index: false, follow: false } };
export default function MediaLibraryPage() { return <MediaManager />; }
