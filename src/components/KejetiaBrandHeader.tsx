"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function KejetiaBrandHeader() {
  const pathname = usePathname();

  // Keep the homepage's dedicated navigation header unchanged.
  if (!pathname || pathname === "/") return null;

  return (
    <header className="kejetia-global-brandbar" aria-label="Kejetia Market branding">
      <div className="kejetia-global-brandbar-inner">
        <Link
          className="kejetia-global-brand-link"
          href="/"
          aria-label="Kejetia Market Online Shopping Mall home"
        >
          <Image
            className="kejetia-favicon-mark"
            src="/kejetia-logo-square-512.png"
            alt=""
            aria-hidden="true"
            width={112}
            height={112}
            priority
          />
          <span className="kejetia-global-brand-copy">
            <span className="kejetia-global-wordmark">
              <span className="kejetia-global-wordmark-kejetia">KEJETIA</span>{" "}
              <span className="kejetia-global-wordmark-market">MARKET</span>
            </span>
            <span className="kejetia-global-tagline">ONLINE SHOPPING MALL</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
