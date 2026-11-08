"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function KejetiaBrandHeader() {
  const pathname = usePathname();

  // The storefront has its own full navigation header; every other route uses
  // this shared lockup so account, cart, order and legal views stay branded.
  if (!pathname || pathname === "/") return null;

  return (
    <div className="kejetia-global-brandbar">
      <div className="kejetia-global-brandbar-inner">
        <Link className="kejetia-brand-lockup" href="/" aria-label="Kejetia Market Online Shopping Mall home">
          <Image
            className="kejetia-official-logo"
            src="/kejetia-market-full-logo.png"
            alt="Kejetia Market Online Shopping Mall"
            width={600}
            height={300}
            priority
          />
        </Link>
      </div>
    </div>
  );
}
