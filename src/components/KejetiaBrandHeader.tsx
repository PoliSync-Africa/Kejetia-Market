"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export default function KejetiaBrandHeader() {
  const pathname = usePathname();
  const router = useRouter();

  // The homepage retains its existing navigation and branding.
  if (!pathname || pathname === "/") return null;

  return (
    <header className="kejetia-global-brandbar" aria-label="Kejetia Market branding">
      <div className="kejetia-global-brandbar-inner">
        <div className="kejetia-global-brand-stack">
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
              width={44}
              height={44}
              unoptimized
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
          <button
            className="kejetia-global-back-link"
            type="button"
            onClick={() => {
              if (window.history.length > 1) router.back();
              else router.push("/");
            }}
            aria-label="Go back to the previous page"
          >
            <span aria-hidden="true">←</span>
            <span>Back</span>
          </button>
        </div>
      </div>
    </header>
  );
}
