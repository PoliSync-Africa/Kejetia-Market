import { Headset } from "lucide-react";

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
        <svg className="whatsapp-logo" viewBox="0 0 32 32" width="25" height="25" fill="currentColor" aria-hidden="true"><path d="M16.03 3.2A12.55 12.55 0 0 0 5.22 22.13L3.5 28.4l6.43-1.68a12.6 12.6 0 1 0 6.1-23.52Zm0 22.86c-1.82 0-3.6-.49-5.15-1.42l-.37-.22-3.82 1 .99-3.72-.24-.38A10.28 10.28 0 1 1 16.03 26.06Zm5.64-7.7c-.31-.16-1.85-.91-2.14-1.02-.29-.1-.5-.16-.71.16-.21.31-.81 1.02-.99 1.23-.18.21-.36.24-.67.08-.31-.16-1.31-.48-2.5-1.53-.93-.83-1.56-1.85-1.74-2.16-.18-.31-.02-.48.14-.64.14-.14.31-.36.47-.54.16-.18.21-.31.31-.52.1-.21.05-.39-.03-.55-.08-.16-.71-1.7-.97-2.33-.26-.61-.52-.53-.71-.54l-.6-.01c-.21 0-.55.08-.84.39-.29.31-1.1 1.07-1.1 2.61s1.13 3.03 1.29 3.24c.16.21 2.22 3.39 5.38 4.75.75.32 1.34.51 1.8.65.76.24 1.45.21 1.99.13.61-.09 1.85-.76 2.11-1.49.26-.73.26-1.36.18-1.49-.08-.13-.29-.21-.6-.37Z"/></svg>
        <Headset className="support-headset" size={12} strokeWidth={2.5} />
      </span>
      <span className="support-float-label">Contact Us</span>
    </a>
  );
}
