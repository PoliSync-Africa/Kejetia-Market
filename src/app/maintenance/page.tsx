import { Wrench } from "lucide-react";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  let message = "Kejetia Online Mall is undergoing maintenance. Please check back shortly.";
  try {
    const db = await getDatabase();
    const settings = await db.collection<{ _id: string; maintenanceMessage?: string }>("platform_settings").findOne({ _id: "marketplace" }, { projection: { maintenanceMessage: 1 } });
    if (typeof settings?.maintenanceMessage === "string" && settings.maintenanceMessage.trim()) message = settings.maintenanceMessage;
  } catch {
    // The public maintenance screen must remain available even if settings cannot be read.
  }
  return <main className="app-page" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
    <section className="dashboard-card" style={{ maxWidth: 640, width: "100%", textAlign: "center", padding: "clamp(28px, 6vw, 56px)" }}>
      <div style={{ display: "inline-grid", placeItems: "center", width: 64, height: 64, borderRadius: 18, background: "#fff0e6", color: "#f56600", marginBottom: 18 }}><Wrench size={30}/></div>
      <p className="section-kicker">KEJETIA ONLINE MALL</p><h1 style={{ marginBottom: 12 }}>We’ll be back soon</h1><p style={{ color: "var(--muted-foreground, #5b6470)", lineHeight: 1.7 }}>{message}</p>
      <p style={{ marginTop: 24, fontSize: 13, color: "var(--muted-foreground, #5b6470)" }}>Your shopping experience is important to us. Please return later.</p>
    </section>
  </main>;
}
