import { connection } from "next/server";
import HomePageClient from "./HomePageClient";

// Nonce-based CSP requires request-time rendering so Next.js can attach the
// middleware-generated nonce to its bootstrap scripts in the HTML response.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  await connection();
  return <HomePageClient />;
}
