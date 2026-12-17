import Link from "next/link";
import { ChevronRight, Handshake, ShieldCheck, Store } from "lucide-react";
export default function MobileServicesFooter() {
  const services = [
    { href: "/direct-deals", label: "Direct deals", copy: "Arrange payment and delivery directly with the seller.", icon: Handshake },
    { href: "/seller/onboarding", label: "Sell on Kejetia", copy: "Register as a vendor and list your products.", icon: Store },
    { href: "/buyer-safety", label: "Buyer safety and support", copy: "Read safety guidance before agreeing a purchase.", icon: ShieldCheck },
  ];
  return <footer className="kj-mobile-services" aria-labelledby="kj-mobile-services-title"><h2 id="kj-mobile-services-title">Marketplace services</h2><ul>{services.map(({ icon: Icon, ...service }) => <li key={service.href}><Link href={service.href}><Icon size={20} aria-hidden="true"/><span><strong>{service.label}</strong><small>{service.copy}</small></span><ChevronRight size={16} aria-hidden="true"/></Link></li>)}</ul><div className="kj-mobile-legal"><Link href="/help">Help</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/">Desktop storefront</Link></div></footer>;
}
