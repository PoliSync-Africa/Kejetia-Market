"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, PackagePlus, Store, UploadCloud } from "lucide-react";

type Product={_id:string;name:string;price:number;stock:number;status:string;category:string;images?:string[];sizes?:string[];colors?:string[]};
type Form={storeName:string;description:string;country:string;region:string};
type SellerOrder={_id:string;status:string;deliveryStatus?:string;payment?:{status?:string};items:Array<{name:string;quantity:number}>;tracking?:{senderName?:string;phoneNumber?:string;carNumber?:string;time?:string}};

export default function SellerPage(){
 const [products,setProducts]=useState<Product[]>([]);\n const [sellerOrders,setSellerOrders]=useState<SellerOrder[]>([]);\n const [tracking,setTracking]=useState<Record<string,{senderName:string;phoneNumber:string;carNumber:string;time:string}>>({});
 const [profile,setProfile]=useState<Form>({storeName:"",description:"",country:"Ghana",region:""});
 const [product,setProduct]=useState({name:"",description:"",category:"",price:"",stock:"",images:[""],sizes:"",colors:"",brand:"",sku:"",condition:"New",warranty:"",shippingInfo:""});
 const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false); const [uploadingPhoto,setUploadingPhoto]=useState<number|null>(null);

 async function load(){
  const r=await fetch("/api/seller/products",{cache:"no-store"});
  const d=await r.json().catch(()=>({}));
  if(r.ok)setProducts(d.items||[]); else setMessage(d.error||"Seller access required.");
 }
 useEffect(()=>{load()},[]);

 async function uploadPhoto(index:number,file?:File){
  if(!file)return;
  setUploadingPhoto(index);setMessage("");
  try{
   const body=new FormData();body.append("file",file);
   const r=await fetch("/api/uploads",{method:"POST",body});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){setMessage(d.error||"Image upload failed.");return;}
   setProduct(current=>({...current,images:current.images.map((url,i)=>i===index?String(d.url||url):url)}));
   setMessage("Image uploaded to Kejetia Market storage.");
  }catch{setMessage("Image upload service is unavailable. Please try again.");}
  finally{setUploadingPhoto(null);}
 }

 async function updateTracking(orderId:string){
  const value=tracking[orderId];
  if(!value?.senderName||!value.phoneNumber||!value.carNumber||!value.time){setMessage("Complete sender name, phone number, car number and time.");return;}
  setBusy(true);setMessage("");
  const r=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"update_tracking",orderId,...value})});
  const d=await r.json().catch(()=>({}));setBusy(false);
  if(!r.ok){setMessage(d.error||"Unable to update delivery tracking.");return;}
  setMessage("Delivery tracking updated. The buyer has been notified.");
  await load();
 }

 async function onboard(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const r=await fetch("/api/seller/onboard",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)});
  const d=await r.json().catch(()=>({}));setBusy(false);setMessage(d.message||d.error||"Application submitted.");
 }
 async function addProduct(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const r=await fetch("/api/seller/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...product,price:Number(product.price),stock:Number(product.stock),images:product.images.map(s=>s.trim()).filter(Boolean).slice(0,5),sizes:product.sizes.split(",").map(s=>s.trim()).filter(Boolean),colors:product.colors.split(",").map(s=>s.trim()).filter(Boolean),brand:product.brand,sku:product.sku,condition:product.condition,warranty:product.warranty,shippingInfo:product.shippingInfo})});
  const d=await r.json().catch(()=>({}));setBusy(false);if(!r.ok){setMessage(d.error||"Unable to add product.");return;}setProduct({name:"",description:"",category:"",price:"",stock:"",images:[""],sizes:"",colors:"",brand:"",sku:"",condition:"New",warranty:"",shippingInfo:""});setMessage("Product added.");load();
 }

 return <main className="app-page"><div className="app-shell"><Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market</Link>
  <div className="page-title"><div><span className="section-kicker">SELLER CENTRE</span><h1>Build your shop.</h1><p>Apply, manage inventory and prepare your catalogue for marketplace approval.</p></div><Link href="/account" className="button button-soft">Account</Link></div>
  <div className="seller-dashboard">
   <section className="dashboard-card"><div className="card-heading"><Store/><div><h2>Seller application</h2><p>Submit your store information for verification.</p></div></div><form className="form-stack" onSubmit={onboard}><input placeholder="Store name" value={profile.storeName} onChange={e=>setProfile({...profile,storeName:e.target.value})} required/><textarea placeholder="Store description" value={profile.description} onChange={e=>setProfile({...profile,description:e.target.value})} rows={4}/><div className="form-grid"><input placeholder="Country" value={profile.country} onChange={e=>setProfile({...profile,country:e.target.value})} required/><input placeholder="Region / state" value={profile.region} onChange={e=>setProfile({...profile,region:e.target.value})}/></div><button className="button button-primary" disabled={busy}>Submit seller application</button></form></section>
   <section className="dashboard-card"><div className="card-heading"><PackagePlus/><div><h2>Add a product</h2><p>Stock and pricing are stored on the server.</p></div></div><form className="form-stack" onSubmit={addProduct}><input placeholder="Product name" value={product.name} onChange={e=>setProduct({...product,name:e.target.value})} required/><textarea placeholder="Product description" value={product.description} onChange={e=>setProduct({...product,description:e.target.value})} rows={4} required/><div className="form-grid"><input placeholder="Category" value={product.category} onChange={e=>setProduct({...product,category:e.target.value})} required/><input placeholder="Price (GHS)" type="number" min="0.01" step="0.01" value={product.price} onChange={e=>setProduct({...product,price:e.target.value})} required/><input placeholder="Stock" type="number" min="0" step="1" value={product.stock} onChange={e=>setProduct({...product,stock:e.target.value})} required/></div><div className="detail-form-note"><b>Product gallery</b><small>Add up to 5 separate image URLs. The first photo is used as the main product image.</small></div><div className="photo-url-list">{product.images.map((image,index)=><div className="photo-url-row" key={index}><label>Photo {index+1} {index===0?"(main)":""}<input type="url" placeholder="Paste image URL or upload below" value={image} onChange={e=>setProduct({...product,images:product.images.map((v,i)=>i===index?e.target.value:v)})}/><input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" aria-label={`Upload product photo ${index+1}`} onChange={e=>void uploadPhoto(index,e.target.files?.[0])} disabled={uploadingPhoto!==null}/>{uploadingPhoto===index&&<small>Uploading to Cloudflare R2…</small>}</label>{product.images.length>1&&<button type="button" className="button button-soft photo-remove" onClick={()=>setProduct({...product,images:product.images.filter((_,i)=>i!==index)})}>Remove</button>}</div>)}</div>{product.images.length<5&&<button type="button" className="button button-soft" onClick={()=>setProduct({...product,images:[...product.images,""]})}>+ Add photo ({product.images.length}/5)</button>}<div className="form-grid"><label className="field-label">Available sizes<input placeholder="S, M, L, 40, 41" value={product.sizes} onChange={e=>setProduct({...product,sizes:e.target.value})}/></label><label className="field-label">Available colours<input placeholder="Black, White, Blue" value={product.colors} onChange={e=>setProduct({...product,colors:e.target.value})}/></label><label className="field-label">Brand<input placeholder="Brand name" value={product.brand} onChange={e=>setProduct({...product,brand:e.target.value})}/></label><label className="field-label">SKU / product code<input placeholder="Optional SKU" value={product.sku} onChange={e=>setProduct({...product,sku:e.target.value})}/></label><label className="field-label">Condition<select value={product.condition} onChange={e=>setProduct({...product,condition:e.target.value})}><option>New</option><option>Used - like new</option><option>Used - good</option><option>Refurbished</option></select></label><label className="field-label">Warranty<input placeholder="e.g. 12-month warranty" value={product.warranty} onChange={e=>setProduct({...product,warranty:e.target.value})}/></label><label className="field-label">Delivery information<input placeholder="e.g. 2-4 working days" value={product.shippingInfo} onChange={e=>setProduct({...product,shippingInfo:e.target.value})}/></label></div><button className="button button-primary" disabled={busy}>Save product</button></form></section>
  </div>
  <section className="dashboard-card inventory-card"><div className="card-heading"><PackagePlus/><div><h2>Delivery tracking</h2><p>After payment, update the delivery details so the buyer receives the sender information.</p></div></div>{sellerOrders.length===0?<div className="loading-card">No customer orders available.</div>:<div className="inventory-table">{sellerOrders.map(order=><div className="inventory-row" key={order._id}><span><b>Order {order._id.slice(-8).toUpperCase()}</b><small>{order.items.reduce((n,i)=>n+i.quantity,0)} item(s) · {order.payment?.status||order.status}</small></span>{order.deliveryStatus==="delivered"?<span><b>Delivered</b><small>{order.tracking?.senderName} · {order.tracking?.carNumber}</small></span>:<div className="form-stack"><input placeholder="Senders name" value={tracking[order._id]?.senderName||""} onChange={e=>setTracking({...tracking,[order._id]:{...(tracking[order._id]||{phoneNumber:"",carNumber:"",time:""}),senderName:e.target.value}}}/><input placeholder="Phone number" type="tel" value={tracking[order._id]?.phoneNumber||""} onChange={e=>setTracking({...tracking,[order._id]:{...(tracking[order._id]||{senderName:"",carNumber:"",time:""}),phoneNumber:e.target.value}}}/><input placeholder="Car number" value={tracking[order._id]?.carNumber||""} onChange={e=>setTracking({...tracking,[order._id]:{...(tracking[order._id]||{senderName:"",phoneNumber:"",time:""}),carNumber:e.target.value}}}/><input placeholder="Time" value={tracking[order._id]?.time||""} onChange={e=>setTracking({...tracking,[order._id]:{...(tracking[order._id]||{senderName:"",phoneNumber:"",carNumber:""}),time:e.target.value}}}/><button type="button" className="button button-primary" disabled={busy||order.payment?.status!=="paid"} onClick={()=>void updateTracking(order._id)}>Mark delivered & notify buyer</button>{order.payment?.status!=="paid"&&<small>Tracking becomes available after successful payment.</small>}</div>}</div>)}</div>}</section>
  <section className="dashboard-card inventory-card"><div className="card-heading"><Store/><div><h2>Your inventory</h2><p>Live products associated with your authenticated seller account.</p></div></div>{products.length===0?<div className="loading-card">No inventory yet, or seller approval is still pending.</div>:<div className="inventory-table">{products.map(p=><div className="inventory-row" key={p._id}><span><b>{p.name}</b><small>{p.category} · {p.status}</small></span><b>GHS {p.price.toFixed(2)}</b><span>{p.stock} in stock</span></div>)}</div>}</section>
  {message&&<div className="form-message">{message}</div>}
 </div></main>;
}
