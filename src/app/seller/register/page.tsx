import { redirect } from \"next/navigation\";

export default function SellerRegisterPage() {
  redirect(\"/account?mode=signin&continue=seller\");
}
