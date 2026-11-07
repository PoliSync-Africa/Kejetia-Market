import { redirect } from "next/navigation";

export default function SellerRegisterPage() {
  redirect("/account?mode=signup&accountType=seller&continue=seller");
}
