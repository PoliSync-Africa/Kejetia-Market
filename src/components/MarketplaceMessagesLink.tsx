import type { ReactNode } from "react";
import Link from "next/link";

type MarketplaceMessagesLinkProps = {
  authenticated: boolean;
  className: string;
  ariaLabel: string;
  title?: string;
  children: ReactNode;
};

/**
 * Shared messages entry point for Mall and Jobs.
 * Both experiences use the same authenticated destination and signed-out return path;
 * page-specific icons, unread counts, labels, and styling remain caller-owned.
 */
export default function MarketplaceMessagesLink({
  authenticated,
  className,
  ariaLabel,
  title = "Messages",
  children,
}: MarketplaceMessagesLinkProps) {
  return (
    <Link
      href={authenticated ? "/messages" : "/account?returnTo=%2Fmessages"}
      className={className}
      aria-label={ariaLabel}
      title={title}
    >
      {children}
    </Link>
  );
}
