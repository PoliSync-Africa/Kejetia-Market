import type { Metadata } from "next";
import MessagesClient from "@/components/MessagesClient";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mobile messages", description: "Your existing private Kejetia seller conversations." };
export default function MobileMessagesPage() { return <MessagesClient />; }
