"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

export default function CheckoutCallbackPage(){
 const params=useSearchParams();
 const [state,setState]=useState("Verifying your payment…");
 useEffect(()=>{
  const orderId=params.get("orderId")||"";
  const reference=params.get("reference")||params.get("trxref")||params.get("tx_ref")||"";
  const provider=reference.startsWith("KMFLW")?"flutterwave":"paystack";
  if(!reference){setState("No payment reference was received.");return;}
  fetch(`/api/payments/${provider}/verify`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,reference})})
   .then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Payment could not be verified.");setState("Payment verified. Your order is now paid and ready for fulfilment.");})
   .catch(e=>setState(e.message));
 },[params]);
 const success=state.startsWith("Payment verified");
 return <main className="app-page"><div className="app-shell"><div className="callback-card">{success?<CheckCircle2 size={52}/>:<XCircle size={52}/>}<h1>{success?"Payment confirmed":"Payment verification"}</h1><p>{state}</p><div className="account-actions"><Link href="/orders" className="button button-primary">View my orders</Link><Link href="/" className="button button-soft">Continue shopping</Link></div></div></div></main>;
}
