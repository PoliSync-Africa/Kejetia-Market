import Image from "next/image";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AdminWorkspaceBrand() {
  return (
    <header className="admin-workspace-brandbar" aria-label="Kejetia Market administration">
      <Link href="/super-admin" className="admin-workspace-brand-lockup" aria-label="Kejetia Market Super Admin dashboard">
        <Image src="/kejetia-logo-square-112.webp" alt="" width={48} height={48} unoptimized priority />
        <span className="admin-workspace-brand-copy">
          <strong>KEJETIA <span>MARKET</span></strong>
          <small>ONLINE SHOPPING MALL</small>
        </span>
      </Link>
      <span className="admin-workspace-secure"><ShieldCheck size={15} aria-hidden="true" /> PRIVILEGED WORKSPACE</span>
    </header>
  );
}
