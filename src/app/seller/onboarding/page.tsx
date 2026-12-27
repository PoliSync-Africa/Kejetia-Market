import { redirect } from "next/navigation";

// The multi-step vendor application is retired for new selling entry points.
// All members use the same Kejetia identity and the one-screen Sell flow.
export default function SellerOnboardingRedirect() {
  redirect("/sell");
}
