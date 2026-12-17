import type { ReactNode } from "react";

// Presentation wrapper only: shares the administration design layer with
// /super-admin. Access control stays in each page and API route.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="kj-admin-workspace">{children}</div>;
}
