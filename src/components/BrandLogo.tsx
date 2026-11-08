import Image from "next/image";
import Link from "next/link";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

export default function BrandLogo({ className = "", priority = false }: BrandLogoProps) {
  return (
    <Link
      className={`kejetia-brand-card ${className}`.trim()}
      href="/"
      aria-label="Kejetia Market Online Shopping Mall home"
    >
      <Image
        src="/kejetia-market-original-logo.PNG"
        alt="Kejetia Market Online Shopping Mall"
        width={1920}
        height={640}
        priority={priority}
        unoptimized
      />
    </Link>
  );
}
