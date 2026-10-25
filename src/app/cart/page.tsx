"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

type CartItem={productId:string;name:string;image:string;sellerName:string;price:number;quantity:number;lineTotal:number};

export default function CartPage(){
 const [items,setItems]=useState<CartItem[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const [shipping,setShipping]=useState({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});
 const [placing,setPlacing]=useState(false);

 async function load(){
  setLoading(true);
  const r=await fetch("/api/cart",{cache:"no-store"});
  const d=await r.json().catch(()=>({}));
  setLoading(false);
  if(!r.ok){setMessage(d.error||"Please sign in to use your persistent cart.");return;}
  setItems(d.items||[]);setTotal(d.total||0);
 }
 useEffect(()=>{load()},[]);

 async function change(item:CartItem,quantity:number){
  if(quantity<1){await fetch(`/api/cart?productId=${item.productId}`,{method:"DELETE"});}
  else {await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:item.productId,quantity})});}
  await load();
 }
 async function placeOrder(){
  setPlacing(true);setMessage("");
  const r=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({shipping})});
  const d=await r.json().catch(()=>({}));
  setPlacing(false);
  if(!r.ok){setMessage(d.error||"Unable to create order.");return;}
  window.location.href=`/checkout?orderId=${d.order?._id || ""}`;
 }
 const money=new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(total);

 return <main className="app-page"><div className="app-shell">
  <Link className="back-link" href="/"><ArrowLeft size={16}/> Continue shopping</Link>
  <div className="page-title"><div><span className="section-kicker">YOUR SHOPPING CART</span><h1>Your cart, ready when you are.</h1><p>Persistent cart, authoritative pricing and stock checks at checkout.</p></div><Link href="/orders" className="button button-soft">View orders</Link></div>
  {loading?<div className="loading-card">Loading your cart…</div>:items.length===0?<div className="empty-large"><ShoppingCart size={42}/><h2>Your cart is empty</h2><p>Add products from the marketplace to start checkout.</p><Link className="button button-primary" href="/">Explore products <ArrowRight size={16}/></Link></div>:
  <div className="cart-layout"><section className="cart-items">{items.map(item=><article className="cart-item" key={item.productId}>
    <img src={item.image||"/icons/icon-192.svg"} alt="" /><div className="cart-item-main"><span className="product-category">{item.sellerName}</span><h3>{item.name}</h3><b>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.price)}</b>
      <div className="qty"><button onClick={()=>change(item,item.quantity-1)}><Minus size={14}/></button><span>{item.quantity}</span><button onClick={()=>change(item,item.quantity+1)}><Plus size={14}/></button><button className="delete-link" onClick={()=>change(item,0)}><Trash2 size={14}/> Remove</button></div>
    </div><strong>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.lineTotal)}</strong>
  </article>)}</section>
  <aside className="checkout-card"><span className="section-kicker">CHECKOUT</span><h2>Delivery details</h2>
   <div className="form-stack"><input placeholder="Full name" value={shipping.fullName} onChange={e=>setShipping({...shipping,fullName:e.target.value})}/><input placeholder="Phone" value={shipping.phone} onChange={e=>setShipping({...shipping,phone:e.target.value})}/><input placeholder="Address line 1" value={shipping.addressLine1} onChange={e=>setShipping({...shipping,addressLine1:e.target.value})}/><input placeholder="Address line 2 (optional)" value={shipping.addressLine2} onChange={e=>setShipping({...shipping,addressLine2:e.target.value})}/><div className="form-grid"><input placeholder="City" value={shipping.city} onChange={e=>setShipping({...shipping,city:e.target.value})}/><input placeholder="Region" value={shipping.region} onChange={e=>setShipping({...shipping,region:e.target.value})}/></div><input placeholder="Country" value={shipping.country} onChange={e=>setShipping({...shipping,country:e.target.value})}/></div>
   <div className="total-line"><span>Subtotal</span><strong>{money}</strong></div><button className="button button-primary full" onClick={placeOrder} disabled={placing}>{placing?"Creating order…":"Continue to secure payment"} <ArrowRight size={16}/></button>
   {message&&<div className="form-message">{message}</div>}<small className="checkout-note">Your final payment is verified server-side. Kejetia Market does not treat a browser callback as proof of payment.</small>
  </aside></div>}
 </div></main>
}
