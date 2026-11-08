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
          <span className="kejetia-brand-frame">
            <Image
              className="kejetia-brand-icon"
              src="/kejetia-logo-square-512.png"
              alt=""
              width={512}
              height={512}
              priority
            />
          </span>
          <span className="kejetia-brand-copy">
            <span className="kejetia-brand-wordmark"><span>Kejetia</span> Market</span>
            <span className="kejetia-brand-tagline">Online Shopping Mall</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
