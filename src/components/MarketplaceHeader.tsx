import type { ReactNode } from "react";

type MarketplaceHeaderProps = {
  children: ReactNode;
  className?: string;
};

/**
 * Shared semantic header root for the Mall and Jobs experiences.
 * Keep page-provided header children as direct descendants so existing sticky,
 * category-strip, announcement, and responsive selectors retain their behavior.
 */
export default function MarketplaceHeader({ children, className = "" }: MarketplaceHeaderProps) {
  return (
    <header className={"header " + className + " marketplace-header-frame"}>
      {children}
    </header>
  );
}
