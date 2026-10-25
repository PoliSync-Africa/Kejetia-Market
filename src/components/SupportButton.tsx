import { Headset, MessageCircle } from "lucide-react";

const SUPPORT_NUMBER = "233540992581";

export default function SupportButton() {
  return (
    <a
      className="support-float"
      href={`https://wa.me/${SUPPORT_NUMBER}?text=${encodeURIComponent("Hello Kejetia Market Support, I need assistance.")}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact Kejetia Market support on WhatsApp at 0540992581"
      title="Contact Kejetia Market support"
    >
      <span className="support-float-icon" aria-hidden="true">
        <MessageCircle size={23} strokeWidth={2.3} />
        <Headset className="support-headset" size={12} strokeWidth={2.5} />
      </span>
      <span className="support-float-label">Contact Us</span>
    </a>
  );
}
