import type { ReactNode } from "react";

/** Shared responsive shell for the marketplace and Jobs pages. Page-specific search/filter controls occupy the same header slots. */
export default function MarketplaceHeaderFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <header className={"header marketplace-header-frame " + className}>{children}</header>;
}
