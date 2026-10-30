"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { products as previewProducts } from "@/data/products";
import MarketplaceImage from "@/components/MarketplaceImage";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

type CartItem={productId:string;name:string;image:string;sellerName:string;price:number;listPrice?:number;discountPercent?:number;quantity:number;lineTotal:number};

export default function CartPage(){
 const [items,setItems]=useState<CartItem[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const GHANA_REGIONS=["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"] as const;
 const [shipping,setShipping]=useState({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});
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
  let products:Array<{_id:string;name:string;price:number;image?:string;images?:string[];sellerName?:string;seller?:string;status?:string;discountPercent?:number}>=[];
  if(Object.keys(localCart).length || remoteItems.length) {
    try { const r=await fetch("/api/products?limit=100",{cache:"no-store"}); const d=await r.json().catch(()=>({})); if(r.ok&&Array.isArray(d.items)) products=d.items; } catch { /* Keep remote cart items visible. */ }
  }
  const byId=new Map<string,{_id:string;name:string;price:number;image?:string;images?:string[];sellerName?:string;seller?:string;discountPercent?:number}>(products.map(product=>[product._id,product]));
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
  const nextItems=Array.from(combined.values()).map((item) => {
    const product=byId.get(item.productId);
    const listPrice=Number(product?.price ?? item.listPrice ?? item.price) || 0;
    const discountPercent=Math.min(99,Math.max(0,Number(product?.discountPercent ?? item.discountPercent)||0));
    const price=Math.round(listPrice*(1-discountPercent/100)*100)/100;
    return {...item,listPrice,discountPercent,price,lineTotal:Math.round(price*item.quantity*100)/100};
  });
  setItems(nextItems);setTotal(Math.round(nextItems.reduce((sum,item)=>sum+item.lineTotal,0)*100)/100);
  setLoading(false);
 }
 useEffect(()=>{void load()},[]);

 async function change(item:CartItem,quantity:number){
  if(loading) return;
  setMessage("");
  const previousItems=items;
  const nextItems=quantity<1
    ? items.filter(current=>current.productId!==item.productId)
    : items.map(current=>current.productId===item.productId
      ? {...current,quantity,lineTotal:Math.round(current.price*quantity*100)/100}
      : current);
  // Update the interface immediately; don't reload the whole cart for each tap.
  setItems(nextItems);
  setTotal(Math.round(nextItems.reduce((sum,current)=>sum+current.lineTotal,0)*100)/100);
  const localOnly=!/^[a-f\\d]{24}$/i.test(item.productId);
  try {
    if(localOnly) {
      const raw=window.localStorage.getItem("kejetia-market-cart");
      const parsed=raw?JSON.parse(raw):{};
      const next={...(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:{})} as Record<string,number>;
      if(quantity<1) delete next[item.productId]; else next[item.productId]=quantity;
      window.localStorage.setItem("kejetia-market-cart",JSON.stringify(next));
      return;
    }
    const response=quantity<1
      ? await fetch(`/api/cart?productId=${encodeURIComponent(item.productId)}`,{method:"DELETE"})
      : await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:item.productId,quantity})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.error||"Could not update this item.");
    try {
      const raw=window.localStorage.getItem("kejetia-market-cart");
      const parsed=raw?JSON.parse(raw):{};
      if(parsed&&typeof parsed==="object"&&!Array.isArray(parsed)&&parsed[item.productId]!==undefined){
        if(quantity<1) delete parsed[item.productId]; else parsed[item.productId]=quantity;
        window.localStorage.setItem("kejetia-market-cart",JSON.stringify(parsed));
      }
    } catch { /* The server cart update has succeeded. */ }
  } catch(error) {
    setItems(previousItems);
    setTotal(Math.round(previousItems.reduce((sum,current)=>sum+current.lineTotal,0)*100)/100);
    setMessage(error instanceof Error?error.message:"Could not update your cart. Please try again.");
  }
 }
 async function placeOrder(){
  if(placing) return;
  setPlacing(true);setMessage("");
  try {
   // Use the cart currently shown to the shopper as the source of quantities.
   // This avoids losing products when the server cart and guest localStorage differ.
   const validItems=items.filter(item=>/^[a-f\\d]{24}$/i.test(item.productId)&&Number.isInteger(item.quantity)&&item.quantity>0);
   if(!validItems.length){
    setMessage("These preview items cannot be checked out yet. Please choose an available live seller listing.");
    setPlacing(false);
    return;
   }
   for(const item of validItems){
    const sync=await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:item.productId,quantity:item.quantity})});
    const syncData=await sync.json().catch(()=>({}));
    if(!sync.ok){
     setMessage(syncData.error||"We couldn't sync your cart. Your items are still saved; please try again.");
     setPlacing(false);
     return;
    }
   }
   const r=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({shipping,items:validItems.map(item=>({productId:item.productId,quantity:item.quantity}))})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){setMessage(d.error||"Unable to create order.");setPlacing(false);return;}
   const createdOrderId=d.order?._id;
   if(typeof createdOrderId!=="string"||!createdOrderId){
    setMessage("Your order reference was not returned. Your cart is still saved; please try again.");
    setPlacing(false);
    return;
   }
   window.location.href=`/checkout?orderId=${encodeURIComponent(createdOrderId)}`;
  } catch {
   setMessage("Unable to prepare your cart for checkout. Your saved items have not been removed; please try again.");
   setPlacing(false);
  }
 }
 const money=new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(total);
 const listTotal=Math.round(items.reduce((sum,item)=>sum+(item.listPrice ?? item.price)*item.quantity,0)*100)/100;
 const totalDiscount=Math.round((listTotal-total)*100)/100;
 const totalItems=items.reduce((sum,item)=>sum+item.quantity,0);
 const shippingFee=totalItems===0?0:totalItems<=3?20:totalItems<=5?30:50;
 const estimateMoney=(value:number)=>new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(value);

 return <main className="app-page"><div className="app-shell">
  <Link className="back-link" href="/"><ArrowLeft size={16}/> Continue shopping</Link>
  <div className="page-title"><div><span className="section-kicker">YOUR SHOPPING CART</span><h1>Your cart, ready when you are.</h1><p>Persistent cart, authoritative pricing and stock checks at checkout.</p></div><Link href="/orders" className="button button-soft">View orders</Link></div>
  {loading?<div className="loading-card">Loading your cart…</div>:items.length===0?<div className="empty-large"><ShoppingCart size={42}/><h2>Your cart is empty</h2><p>Add products from the marketplace to start checkout.</p><Link className="button button-primary" href="/">Explore products <ArrowRight size={16}/></Link></div>:
  <div className="cart-layout"><section className="cart-items">{items.map(item=><article className="cart-item" key={item.productId}>
    <MarketplaceImage src={item.image} alt="" /><div className="cart-item-main"><span className="product-category">{item.sellerName}</span><h3>{item.name}</h3><b>{item.discountPercent ? <><del>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.listPrice ?? item.price)}</del> {new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.price)} <small className="discount-badge">Save {item.discountPercent}%</small></> : new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.price)}</b>
      <div className="qty"><button onClick={()=>change(item,item.quantity-1)}><Minus size={14}/></button><span>{item.quantity}</span><button onClick={()=>change(item,item.quantity+1)}><Plus size={14}/></button><button className="delete-link" onClick={()=>change(item,0)}><Trash2 size={14}/> Remove</button></div>
    </div><strong>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.lineTotal)}</strong>
  </article>)}</section>
  <aside className="checkout-card"><span className="section-kicker">CHECKOUT</span><h2>Delivery details</h2>
   <div className="form-stack"><input placeholder="Full name" value={shipping.fullName} onChange={e=>setShipping({...shipping,fullName:e.target.value})}/><input placeholder="Phone" value={shipping.phone} onChange={e=>setShipping({...shipping,phone:e.target.value})}/><input placeholder="Address line 1" value={shipping.addressLine1} onChange={e=>setShipping({...shipping,addressLine1:e.target.value})}/><input placeholder="Address line 2 (optional)" value={shipping.addressLine2} onChange={e=>setShipping({...shipping,addressLine2:e.target.value})}/><div className="form-grid"><input placeholder="Town / City" aria-label="Town or city" required value={shipping.city} onChange={e=>setShipping({...shipping,city:e.target.value})}/><select aria-label="Region of Ghana" required value={shipping.region} onChange={e=>setShipping({...shipping,region:e.target.value})}><option value="">Select region</option>{GHANA_REGIONS.map(region=><option key={region} value={region}>{region} Region</option>)}</select></div><input placeholder="Country" value="Ghana" readOnly aria-label="Country"/></div>
   <div className="total-line"><span>Items total (before discounts)</span><strong>{estimateMoney(listTotal)}</strong></div><div className="total-line"><span>Seller discounts</span><strong>− {estimateMoney(totalDiscount)}</strong></div><div className="total-line"><span>Standard shipping ({totalItems} items)</span><strong>{estimateMoney(shippingFee)}</strong></div><div className="total-line"><span>Delivery fee (pay on delivery)</span><strong>{estimateMoney(0)}</strong></div><div className="total-line"><span>Taxes</span><strong>{estimateMoney(0)}</strong></div><div className="total-line"><span>Estimated total</span><strong>{estimateMoney(total+shippingFee)}</strong></div><button className="button button-primary full" onClick={placeOrder} disabled={placing}>{placing?"Creating order…":"Continue to secure payment"} <ArrowRight size={16}/></button>
   {message&&<div className="form-message">{message}</div>}<small className="checkout-note">Your final payment is verified server-side. Kejetia Market Online Shopping Mall does not treat a browser callback as proof of payment.</small>
  </aside></div>}
 </div></main>
}
