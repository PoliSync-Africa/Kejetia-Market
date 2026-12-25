import Link from "next/link";
import { PaymentBrandLogo, SocialBrandIcon } from "@/components/BrandIcons";

export type MarketplaceFooterProps = {
  socialMediaLabel?: string;
  allRightsReservedLabel?: string;
};

/**
 * Shared approved footer rendered on both the Shopping Mall storefront and Jobs.
 * Uses only in-page brand/payment icons and stays visible in normal document flow.
 */
export default function MarketplaceFooter({
  socialMediaLabel = "Social media",
  allRightsReservedLabel = "All rights reserved.",
}: MarketplaceFooterProps) {
  return (
    <footer id="help" className="footer footer-premium kejetia-approved-footer">
      <div className="container kejetia-footer-main">
        <section className="kejetia-footer-brand" aria-label="Kejetia Online Mall">
          <div className="footer-brand-name" role="img" aria-label="Kejetia Online Mall"><span className="footer-brand-kejetia">KEJETIA</span> <span className="footer-brand-market">ONLINE</span><span className="footer-brand-tagline">MALL</span></div>
          <p>Discover quality finds from Ghanaian businesses and connect directly with vendors.</p>
          <div className="kejetia-footer-social">
            <h2>{socialMediaLabel}</h2>
            <div className="kejetia-footer-social-icons" role="group" aria-label={socialMediaLabel}>
              <a href="https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp support" title="WhatsApp"><SocialBrandIcon brand="whatsapp" size={20} /><span className="kejetia-visually-hidden">WhatsApp support</span></a>
              <span role="img" aria-label="Facebook" title="Facebook"><SocialBrandIcon brand="facebook" size={20} /></span>
              <span role="img" aria-label="X" title="X"><SocialBrandIcon brand="x" size={18} /></span>
              <a href="https://www.tiktok.com/@kejetia.online.ma?is_from_webapp=1&sender_device=pc" target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok"><SocialBrandIcon brand="tiktok" size={20} /><span className="kejetia-visually-hidden">Kejetia Online Mall on TikTok</span></a>
              <span role="img" aria-label="Instagram" title="Instagram"><SocialBrandIcon brand="instagram" size={20} /></span>
              <span role="img" aria-label="LinkedIn" title="LinkedIn"><SocialBrandIcon brand="linkedin" size={20} /></span>
            </div>
          </div>
        </section>
        <section className="kejetia-footer-column" aria-labelledby="kejetia-footer-customer">
          <h2 id="kejetia-footer-customer">Customer support</h2>
          <Link href="/help">Help centre</Link>
          <Link href="/legal/support-policy">Customer support</Link>
          <Link href="/orders">Track an order</Link>
          <Link href="/legal/returns">Returns &amp; refunds</Link>
          <Link href="mailto:support@kejetiaonlinemall.com">Contact us</Link>
        </section>
        <section className="kejetia-footer-column" aria-labelledby="kejetia-footer-vendors">
          <h2 id="kejetia-footer-vendors">Vendor resources</h2>
          <Link href="/seller/register">Become a vendor</Link>
          <Link href="/seller-guide">Vendor guide</Link>
          <Link href="/seller-policies">Vendor policies</Link>
          <Link href="/advertise">Promotion services</Link>
          <Link href="/seller">Vendor workspace</Link>
        </section>
        <section className="kejetia-footer-column kejetia-footer-payment-column" aria-labelledby="kejetia-footer-payment">
          <h2 id="kejetia-footer-payment">We accept</h2>
          <p className="kejetia-footer-payment-copy">Mobile money and card payment options</p>
          <div className="kejetia-footer-payments" aria-label="Payment methods">
            <span className="kejetia-payment-logo kejetia-payment-mtn" role="img" aria-label="MTN Mobile Money"><PaymentBrandLogo brand="mtn" /><small>MoMo</small></span>
            <span className="kejetia-payment-logo kejetia-payment-telecel" role="img" aria-label="Telecel Cash"><PaymentBrandLogo brand="telecel" /></span>
            <span className="kejetia-payment-logo kejetia-payment-at" role="img" aria-label="AT Money"><PaymentBrandLogo brand="at" /></span>
            <span className="kejetia-payment-logo kejetia-payment-visa" role="img" aria-label="Visa"><PaymentBrandLogo brand="visa" /></span>
            <span className="kejetia-payment-logo kejetia-payment-mastercard" role="img" aria-label="Mastercard"><PaymentBrandLogo brand="mastercard" /></span>
          </div>
          <Link href="/policies">Payment and platform policies</Link>
        </section>
        <section className="kejetia-footer-newsletter" aria-labelledby="kejetia-footer-newsletter-title">
          <h2 id="kejetia-footer-newsletter-title">Stay in the loop</h2>
          <p>Get marketplace news, new features and promotional updates.</p>
          <p className="kejetia-newsletter-contact">Newsletter sign-up is not available yet. Contact support for marketplace updates.</p>
          <a className="kejetia-newsletter-email-link" href="mailto:support@kejetiaonlinemall.com?subject=Newsletter%20updates">Contact support about updates</a>
          <small>No subscription is created by clicking this link.</small>
        </section>
      </div>
      <div className="container kejetia-footer-bottom">
        <span>© {new Date().getFullYear()} Kejetia Online Mall. {allRightsReservedLabel}</span>
        <nav aria-label="Legal links"><Link href="/policies">Terms</Link><Link href="/privacy">Privacy</Link><Link href="/cookies">Cookie preferences</Link></nav>
      </div>
    </footer>
  );
}
