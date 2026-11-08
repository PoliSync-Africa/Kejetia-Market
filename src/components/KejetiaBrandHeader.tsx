"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function KejetiaBrandHeader() {
  const pathname = usePathname();

  // The homepage already has its own full navigation header and official logo.
  // On every other route, provide a consistent, accessible brand lockup.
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
            className="kejetia-official-logo"
            src="/kejetia-market-full-logo.png"
            alt="Kejetia Market Online Shopping Mall"
            width={600}
            height={300}
            priority
          />
        </Link>
      </div>
    </header>
  );
}
