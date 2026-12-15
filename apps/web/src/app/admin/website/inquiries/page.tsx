import type { Metadata } from "next";
import { InquiriesManager } from "./inquiries-manager";
export const metadata: Metadata = { title: "Contact Inquiries", robots: { index: false, follow: false } };
export default function InquiriesPage() { return <InquiriesManager />; }
