"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function KejetiaBrandHeader() {
  const pathname = usePathname();

  // The homepage retains its existing navigation and branding.
  if (!pathname || pathname === "/") return null;

  return (
    <header className="kejetia-global-brandbar" aria-label="Kejetia Market branding">
      <div className="kejetia-global-brandbar-inner">
        <Link
          className="kejetia-global-brand-link kejetia-original-brand-card"
          href="/"
          aria-label="Kejetia Market Online Shopping Mall home"
        >
          <Image
            className="kejetia-official-logo"
            src="/public:kejetia-onlinemall-original-logo.PNG"
            alt="KEJETIA MARKET ONLINE SHOPPING MALL"
            width={380}
            height={127}
            sizes="(max-width: 600px) 300px, 380px"
            unoptimized
            priority
          />
        </Link>
      </div>
    </header>
  );
}
