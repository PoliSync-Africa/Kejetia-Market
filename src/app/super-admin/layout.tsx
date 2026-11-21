import type { ReactNode } from "react";

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  return <div className="super-admin-premium-theme">{children}</div>;
}
