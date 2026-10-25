"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { products as previewProducts } from "@/data/products";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

type CartItem={productId:string;name:string;image:string;sellerName:string;price:number;quantity:number;lineTotal:number};

export default function CartPage(){
 const [items,setItems]=useState<CartItem[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const [shipping,setShipping]=useState({firstName:"",lastName:"",phone:"",addressLine1:"",addressLine2:"",town:"",region:"",country:"Ghana"});
 const [placing,setPlacing]=useState(false);

 async function load(){
  setLoading(true); setMessage("");
  let localCart:Record<string,number>={};
  try {
    const raw=window.localStorage.getItem("kejetia-market-cart");
    const parsed:unknown=raw?JSON.parse(raw):{};
    if(parsed && typeof parsed==="object" && !Array.isArray(parsed)) localCart=Object.fromEntries(Object.entries(parsed).filter(([,q])=>Number.isInteger(q)&&Number(q)>0)) as Record<string,number>;
  } catch { localCart={}; }
  let remoteItems:CartItem[]=[];
  try {
    const r=await fetch("/api/cart",{cache:"no-store"});
    const d=await r.json().catch(()=>({}));
    if(r.ok && Array.isArray(d.items)) remoteItems=d.items;
  } catch { /* Continue with the locally saved cart. */ }
  let products:Array<{_id:string;name:string;price:number;image?:string;images?:string[];sellerName?:string;seller?:string;status?:string}>=[];
  if(Object.keys(localCart).length) {
    try { const r=await fetch("/api/products?limit=100",{cache:"no-store"}); const d=await r.json().catch(()=>({})); if(r.ok&&Array.isArray(d.items)) products=d.items; } catch { /* Keep remote cart items visible. */ }
  }
  const byId=new Map<string,{_id:string;name:string;price:number;image?:string;images?:string[];sellerName?:string;seller?:string}>(products.map(product=>[product._id,product]));
  // Preview catalogue products use IDs such as p1/p2 and are not returned by the database API.
  for (const product of previewProducts) {
    if (!byId.has(product.id)) byId.set(product.id,{_id:product.id,name:product.name,price:product.price,image:product.image,seller:product.seller});
  }
  const combined=new Map<string,CartItem>();
  for(const item of remoteItems) combined.set(item.productId,item);
  for(const [productId,quantity] of Object.entries(localCart)) {
    const product=byId.get(productId);
    if(product && !combined.has(productId)) combined.set(productId,{productId,name:product.name,image:product.image||product.images?.[0]||"",sellerName:product.sellerName||product.seller||"Marketplace seller",price:Number(product.price)||0,quantity,lineTotal:Math.round((Number(product.price)||0)*quantity*100)/100});
    else if(combined.has(productId)) {
      const item=combined.get(productId)!;
      const mergedQuantity=Math.max(item.quantity,quantity);
      combined.set(productId,{...item,quantity:mergedQuantity,lineTotal:Math.round(item.price*mergedQuantity*100)/100});
    }
  }
  const nextItems=Array.from(combined.values());
  setItems(nextItems);setTotal(Math.round(nextItems.reduce((sum,item)=>sum+item.lineTotal,0)*100)/100);
  setLoading(false);
 }
 useEffect(()=>{void load()},[]);

 async function change(item:CartItem,quantity:number){
  const localOnly=!/^[a-f\\d]{24}$/i.test(item.productId);
  if(localOnly) {
    try {
      const raw=window.localStorage.getItem("kejetia-market-cart");
      const parsed=raw?JSON.parse(raw):{};
      const next={...(parsed&&typeof parsed==="object"?parsed:{} )} as Record<string,number>;
      if(quantity<1) delete next[item.productId]; else next[item.productId]=quantity;
      window.localStorage.setItem("kejetia-market-cart",JSON.stringify(next));
    } catch { setMessage("Could not update the cart on this device."); }
    await load(); return;
  }
  if(quantity<1){await fetch(`/api/cart?productId=${item.productId}`,{method:"DELETE"});}
  else {await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:item.productId,quantity})});}
  try {
    const raw=window.localStorage.getItem("kejetia-market-cart"); const parsed=raw?JSON.parse(raw):{};
    if(parsed&&typeof parsed==="object"&&parsed[item.productId]!==undefined){if(quantity<1)delete parsed[item.productId];else parsed[item.productId]=quantity;window.localStorage.setItem("kejetia-market-cart",JSON.stringify(parsed));}
  } catch { /* Server cart remains authoritative for database products. */ }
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
   <div className="form-stack"><div className="form-grid"><input autoComplete="given-name" name="firstName" required placeholder="First name" value={shipping.firstName} onChange={e=>setShipping({...shipping,firstName:e.target.value})}/><input autoComplete="family-name" name="lastName" required placeholder="Surname" value={shipping.lastName} onChange={e=>setShipping({...shipping,lastName:e.target.value})}/></div><input autoComplete="tel" name="phone" required type="tel" placeholder="Phone number" value={shipping.phone} onChange={e=>setShipping({...shipping,phone:e.target.value})}/><input autoComplete="street-address" name="addressLine1" required placeholder="House number and street" value={shipping.addressLine1} onChange={e=>setShipping({...shipping,addressLine1:e.target.value})}/><input placeholder="Address line 2 (optional)" value={shipping.addressLine2} onChange={e=>setShipping({...shipping,addressLine2:e.target.value})}/><label className="delivery-field-label" htmlFor="delivery-region">Region</label><select id="delivery-region" name="region" required value={shipping.region} onChange={e=>setShipping({...shipping,region:e.target.value})}><option value="">Choose a region</option>{["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"].map(region=><option key={region} value={region}>{region}</option>)}</select><label className="delivery-field-label" htmlFor="delivery-town">Town / City</label><input id="delivery-town" autoComplete="address-level2" name="town" required placeholder="Enter your town or city" value={shipping.town} onChange={e=>setShipping({...shipping,town:e.target.value})}/><input autoComplete="country-name" name="country" required placeholder="Country" value={shipping.country} onChange={e=>setShipping({...shipping,country:e.target.value})}/></div>
   <div className="total-line"><span>Subtotal</span><strong>{money}</strong></div><button className="button button-primary full" onClick={placeOrder} disabled={placing}>{placing?"Creating order…":"Continue to secure payment"} <ArrowRight size={16}/></button>
   {message&&<div className="form-message">{message}</div>}<small className="checkout-note">Your final payment is verified server-side. Kejetia Market does not treat a browser callback as proof of payment.</small>
  </aside></div>}
 </div></main>
}
