import type { ReactNode } from "react";

type MarketplaceHeaderProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Single shared header root for the Mall and Jobs experiences.
 * The pages provide route-specific announcement/search/filter/action content,
 * while this component owns the semantic header boundary and responsive layout root.
 */
export default function MarketplaceHeader({ children, className = "" }: MarketplaceHeaderProps) {
  return (
    <header className={"header " + className}>
      <div className="marketplace-header-frame">{children}</div>
    </header>
  );
}
