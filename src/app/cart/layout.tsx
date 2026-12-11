import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Saved Shopping Items",
  robots: { index: false, follow: false },
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
  return children;
}
