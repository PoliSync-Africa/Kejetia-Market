"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, PackagePlus, Store, UploadCloud } from "lucide-react";

type Product={_id:string;name:string;price:number;stock:number;status:string;category:string};
type Form={storeName:string;description:string;country:string;region:string};

export default function SellerPage(){
 const [products,setProducts]=useState<Product[]>([]);
 const [profile,setProfile]=useState<Form>({storeName:"",description:"",country:"Ghana",region:""});
 const [product,setProduct]=useState({name:"",description:"",category:"",price:"",stock:"",images:""});
 const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);

 async function load(){
  const r=await fetch("/api/seller/products",{cache:"no-store"});
  const d=await r.json().catch(()=>({}));
  if(r.ok)setProducts(d.items||[]); else setMessage(d.error||"Seller access required.");
 }
 useEffect(()=>{load()},[]);

 async function onboard(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const r=await fetch("/api/seller/onboard",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)});
  const d=await r.json().catch(()=>({}));setBusy(false);setMessage(d.message||d.error||"Application submitted.");
 }
 async function addProduct(e:FormEvent){
  e.preventDefault();setBusy(true);setMessage("");
  const r=await fetch("/api/seller/products",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...product,price:Number(product.price),stock:Number(product.stock),images:product.images.split(",").map(s=>s.trim()).filter(Boolean)})});
  const d=await r.json().catch(()=>({}));setBusy(false);if(!r.ok){setMessage(d.error||"Unable to add product.");return;}setProduct({name:"",description:"",category:"",price:"",stock:"",images:""});setMessage("Product added.");load();
 }

 return <main className="app-page"><div className="app-shell"><Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market</Link>
  <div className="page-title"><div><span className="section-kicker">SELLER CENTRE</span><h1>Build your shop.</h1><p>Apply, manage inventory and prepare your catalogue for marketplace approval.</p></div><Link href="/account" className="button button-soft">Account</Link></div>
  <div className="seller-dashboard">
   <section className="dashboard-card"><div className="card-heading"><Store/><div><h2>Seller application</h2><p>Submit your store information for verification.</p></div></div><form className="form-stack" onSubmit={onboard}><input placeholder="Store name" value={profile.storeName} onChange={e=>setProfile({...profile,storeName:e.target.value})} required/><textarea placeholder="Store description" value={profile.description} onChange={e=>setProfile({...profile,description:e.target.value})} rows={4}/><div className="form-grid"><input placeholder="Country" value={profile.country} onChange={e=>setProfile({...profile,country:e.target.value})} required/><input placeholder="Region / state" value={profile.region} onChange={e=>setProfile({...profile,region:e.target.value})}/></div><button className="button button-primary" disabled={busy}>Submit seller application</button></form></section>
   <section className="dashboard-card"><div className="card-heading"><PackagePlus/><div><h2>Add a product</h2><p>Stock and pricing are stored on the server.</p></div></div><form className="form-stack" onSubmit={addProduct}><input placeholder="Product name" value={product.name} onChange={e=>setProduct({...product,name:e.target.value})} required/><textarea placeholder="Product description" value={product.description} onChange={e=>setProduct({...product,description:e.target.value})} rows={4} required/><div className="form-grid"><input placeholder="Category" value={product.category} onChange={e=>setProduct({...product,category:e.target.value})} required/><input placeholder="Price (GHS)" type="number" min="0.01" step="0.01" value={product.price} onChange={e=>setProduct({...product,price:e.target.value})} required/><input placeholder="Stock" type="number" min="0" step="1" value={product.stock} onChange={e=>setProduct({...product,stock:e.target.value})} required/></div><label className="upload-line"><UploadCloud size={18}/> Image URLs separated by commas<input placeholder="https://..." value={product.images} onChange={e=>setProduct({...product,images:e.target.value})}/></label><button className="button button-primary" disabled={busy}>Save product</button></form></section>
  </div>
  <section className="dashboard-card inventory-card"><div className="card-heading"><Store/><div><h2>Your inventory</h2><p>Live products associated with your authenticated seller account.</p></div></div>{products.length===0?<div className="loading-card">No inventory yet, or seller approval is still pending.</div>:<div className="inventory-table">{products.map(p=><div className="inventory-row" key={p._id}><span><b>{p.name}</b><small>{p.category} · {p.status}</small></span><b>GHS {p.price.toFixed(2)}</b><span>{p.stock} in stock</span></div>)}</div>}</section>
  {message&&<div className="form-message">{message}</div>}
 </div></main>;
}
