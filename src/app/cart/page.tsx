"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MarketplaceImage from "@/components/MarketplaceImage";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

type DeliveryAddress={fullName:string;phone:string;addressLine1:string;addressLine2:string;city:string;region:string;country:string;};
type CartItem={productId:string;name:string;image:string;sellerName:string;price:number;listPrice:number;discountPercent:number;promotionLabel?:string|null;quantity:number;lineTotal:number;isPreview:boolean;};
type ProductDetails=CartItem&{description?:string;category?:string;brand?:string;sku?:string;condition?:string;warranty?:string;shippingInfo?:string;sizes?:string[];colors?:string[];images?:string[];};

export default function CartPage(){
 const [items,setItems]=useState<CartItem[]>([]);
 const [total,setTotal]=useState(0);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const [isGuest,setIsGuest]=useState(false);
 const [guestEmail,setGuestEmail]=useState("");
 const GHANA_REGIONS=["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"] as const;
 const [shipping,setShipping]=useState<DeliveryAddress>({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});
 const [savedDelivery,setSavedDelivery]=useState<DeliveryAddress|null>(null);
 const [deliveryMode,setDeliveryMode]=useState<"saved"|"new">("new");
 const [saveNewDelivery,setSaveNewDelivery]=useState(false);
 const [deliveryLoading,setDeliveryLoading]=useState(true);
 const [placing,setPlacing]=useState(false);
 const [selectedProduct,setSelectedProduct]=useState<ProductDetails|null>(null);
 const [detailLoading,setDetailLoading]=useState(false);

 async function openProductDetails(item:CartItem){
  setSelectedProduct({...item});
  setDetailLoading(true);
  setMessage("");
  if(!/^[a-f\d]{24}$/i.test(item.productId)){
   setDetailLoading(false);
   return;
  }
  try{
   const response=await fetch(`/api/products/${encodeURIComponent(item.productId)}`,{cache:"no-store"});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||!payload.item) throw new Error(payload.error||"Full product details are temporarily unavailable.");
   const product=payload.item as Record<string,unknown>;
   setSelectedProduct(current=>current?.productId===item.productId?{
    ...current,
    description:typeof product.description==="string"?product.description:"",
    category:typeof product.category==="string"?product.category:"",
    brand:typeof product.brand==="string"?product.brand:"",
    sku:typeof product.sku==="string"?product.sku:"",
    condition:typeof product.condition==="string"?product.condition:"",
    warranty:typeof product.warranty==="string"?product.warranty:"",
    shippingInfo:typeof product.shippingInfo==="string"?product.shippingInfo:"",
    sizes:Array.isArray(product.sizes)?product.sizes.filter((value):value is string=>typeof value==="string"):[],
    colors:Array.isArray(product.colors)?product.colors.filter((value):value is string=>typeof value==="string"):[],
    images:Array.isArray(product.images)?product.images.filter((value):value is string=>typeof value==="string"):[],
    image:typeof product.image==="string"&&product.image?product.image:(Array.isArray(product.images)&&typeof product.images[0]==="string"?product.images[0]:current.image),
    sellerName:typeof product.sellerName==="string"?product.sellerName:current.sellerName
   }:current);
  }catch(error){
   setMessage(error instanceof Error?error.message:"Unable to load product details.");
  }finally{
   setDetailLoading(false);
  }
 }

 async function load(){
  setLoading(true); setMessage("");
  let localCart:Record<string,number>={};
  try {
    const raw=window.localStorage.getItem("kejetia-market-cart");
    const parsed:unknown=raw?JSON.parse(raw):{};
    if(parsed && typeof parsed==="object" && !Array.isArray(parsed)) localCart=Object.fromEntries(Object.entries(parsed).filter(([id,q])=>/^[a-f\d]{24}$/i.test(id)&&Number.isInteger(q)&&Number(q)>0)) as Record<string,number>;
  } catch { localCart={}; }
  let remoteItems:CartItem[]=[];
  let authenticatedCartLoaded=false;
  try {
    const r=await fetch("/api/cart",{cache:"no-store"});
    const d=await r.json().catch(()=>({}));
    if(r.ok && Array.isArray(d.items)) {
      remoteItems=d.items;
      authenticatedCartLoaded=true;
      if(typeof d.warning==="string" && d.warning) setMessage(d.warning);
    }
  } catch { /* Continue with the locally saved cart when the server is unavailable. */ }

  // The server cart is authoritative after a successful authenticated read.
  // Drop legacy non-database IDs so old preview/sample items cannot reappear.
  if(authenticatedCartLoaded) {
    const serverProductIds=new Set(remoteItems.map(item=>item.productId));
    const reconciledLocalCart=Object.fromEntries(
      Object.entries(localCart).filter(([productId])=>
        serverProductIds.has(productId)
      )
    ) as Record<string,number>;
    localCart=reconciledLocalCart;
    try {
      window.localStorage.setItem("kejetia-market-cart",JSON.stringify(reconciledLocalCart));
    } catch { /* The authenticated server cart remains authoritative. */ }
  }

  let products:Array<{_id:string;name:string;price:number;previousPrice?:number;discountPercent?:number;image?:string;images?:string[];sellerName?:string;seller?:string;status?:string}>=[];
  if(Object.keys(localCart).length) {
    try { const ids=Object.keys(localCart); const r=await fetch("/api/products?ids="+encodeURIComponent(ids.join(",")),{cache:"no-store"}); const d=await r.json().catch(()=>({})); if(r.ok&&Array.isArray(d.items)) products=d.items; } catch { /* Keep remote cart items visible. */ }
  }
  const byId=new Map<string,{_id:string;name:string;price:number;previousPrice?:number;discountPercent?:number;image?:string;images?:string[];sellerName?:string;seller?:string}>(products.map(product=>[product._id,product]));
  const combined=new Map<string,CartItem>();
  for(const item of remoteItems) combined.set(item.productId,{...item,listPrice:Number(item.listPrice ?? item.price),discountPercent:Number(item.discountPercent)||0,isPreview:false});
  for(const [productId,quantity] of Object.entries(localCart)) {
    const product=byId.get(productId);
    if(product && !combined.has(productId)) { const listedPrice=Number(product.price)||0; const sellerDiscount=Math.max(0,Math.min(99.99,Number(product.discountPercent)||0)); const price=Math.round((listedPrice*(1-sellerDiscount/100))*100)/100; const effectiveListPrice=listedPrice; const effectiveDiscount=effectiveListPrice>price?Math.round((1-price/effectiveListPrice)*10000)/100:0; combined.set(productId,{productId,name:product.name,image:product.image||product.images?.[0]||"",sellerName:product.sellerName||product.seller||"Marketplace seller",price,listPrice:effectiveListPrice,discountPercent:effectiveDiscount,quantity,lineTotal:Math.round(price*quantity*100)/100,isPreview:false}); }
    else if(combined.has(productId)) {
      const item=combined.get(productId)!;
      const mergedQuantity=Math.max(item.quantity,quantity);
      combined.set(productId,{...item,quantity:mergedQuantity,lineTotal:Math.round(item.price*mergedQuantity*100)/100});
    }
  }
  const nextItems=Array.from(combined.values());
  setItems(nextItems);setTotal(Math.round(nextItems.filter(item=>!item.isPreview).reduce((sum,item)=>sum+item.lineTotal,0)*100)/100);
  setLoading(false);
 }
 async function loadSavedDelivery(){
  setDeliveryLoading(true);
  try{const response=await fetch("/api/account/delivery-address",{cache:"no-store"});const data=await response.json().catch(()=>({}));if(response.ok&&data.address){setSavedDelivery(data.address as DeliveryAddress);setShipping(data.address as DeliveryAddress);setDeliveryMode("saved");}}
  catch{/* A new address can still be entered if saved details cannot load. */}
  finally{setDeliveryLoading(false);}
 }
 useEffect(()=>{
  let active=true;
  async function initializeCart(){
   try{
    const response=await fetch("/api/auth/me",{cache:"no-store",credentials:"same-origin"});
    const data=await response.json().catch(()=>({}));
    if(response.status===401 || (response.ok&&data?.authenticated!==true)){
     const guestResponse=await fetch("/api/guest/session",{cache:"no-store",credentials:"same-origin"});
     if(!guestResponse.ok) throw new Error("Guest checkout could not be initialized. Please refresh and try again.");
     if(active){setIsGuest(true);setDeliveryLoading(false);void load();}
     return;
    }
    if(!response.ok) throw new Error(data?.error||"Could not check your account.");
    if(active){setIsGuest(false);void load();void loadSavedDelivery();}
   }catch(error){
    if(active) setMessage(error instanceof Error?error.message:"Could not initialize your cart. Please refresh and try again.");
   }
  }
  void initializeCart();
  return ()=>{active=false;};
 },[]);

 async function change(item:CartItem,quantity:number){
  if(loading) return;
  setMessage("");
  const previousItems=items;
  const nextItems=quantity<1
    ? items.filter(current=>current.productId!==item.productId)
    : items.map(current=>current.productId===item.productId
      ? {...current,quantity,lineTotal:Math.round(current.price*quantity*100)/100}
      : current);
  setItems(nextItems);
  setTotal(Math.round(nextItems.filter(current=>!current.isPreview).reduce((sum,current)=>sum+current.lineTotal,0)*100)/100);
  if(isGuest){
    try{
      const guestCart=Object.fromEntries(nextItems.filter(current=>!current.isPreview).map(current=>[current.productId,current.quantity]));
      window.localStorage.setItem("kejetia-market-cart",JSON.stringify(guestCart));
    }catch{
      setMessage("Your cart is available for this session, but this browser could not save it for later.");
    }
    return;
  }
  try {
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
    setTotal(Math.round(previousItems.filter(current=>!current.isPreview).reduce((sum,current)=>sum+current.lineTotal,0)*100)/100);
    setMessage(error instanceof Error?error.message:"Could not update your cart. Please try again.");
  }
 }
 async function placeOrder(){
  if(placing) return;
  setPlacing(true);setMessage("");
  try {
   const validItems=items.filter(item=>!item.isPreview&&/^[a-f\d]{24}$/i.test(item.productId)&&Number.isInteger(item.quantity)&&item.quantity>0);
   const selectedShipping=deliveryMode==="saved"&&savedDelivery?savedDelivery:shipping;
   if(!selectedShipping.fullName.trim()||!selectedShipping.phone.trim()||!selectedShipping.addressLine1.trim()||!selectedShipping.city.trim()||!selectedShipping.region.trim()){setMessage("Complete your delivery information before continuing.");setPlacing(false);return;}
   if(isGuest&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())){setMessage("Enter a valid email address to receive your receipt and secure order-access link.");setPlacing(false);return;}
   if(!isGuest&&saveNewDelivery&&deliveryMode==="new"){
    const saveResponse=await fetch("/api/account/delivery-address",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(selectedShipping)});
    const saveData=await saveResponse.json().catch(()=>({}));if(!saveResponse.ok)throw new Error(saveData.error||"Your delivery information could not be saved.");setSavedDelivery(saveData.address as DeliveryAddress);
   }
   if(!validItems.length){
    setMessage("Your cart has no available live products to check out. Please add a current seller listing.");
    setPlacing(false);
    return;
   }
   if(!isGuest){
    for(const item of validItems){
     const sync=await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:item.productId,quantity:item.quantity})});
     const syncData=await sync.json().catch(()=>({}));
     if(!sync.ok){
      setMessage(syncData.error||"We couldn't sync your cart. Your items are still saved; please try again.");
      setPlacing(false);
      return;
     }
    }
   }
   const r=await fetch(isGuest?"/api/guest/orders":"/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({shipping:selectedShipping,items:validItems.map(item=>({productId:item.productId,quantity:item.quantity})),...(isGuest?{email:guestEmail.trim().toLowerCase()}: {})})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok){setMessage(d.error||"Unable to create order.");setPlacing(false);return;}
   const createdOrderId=d.order?._id;
   if(typeof createdOrderId!=="string"||!createdOrderId){
    setMessage("Your order reference was not returned. Your cart is still saved; please try again.");
    setPlacing(false);
    return;
   }
   if(isGuest){try{window.localStorage.removeItem("kejetia-market-cart");}catch{/* The order has already been created. */}}
   window.location.href=isGuest
    ? `/checkout?orderId=${encodeURIComponent(createdOrderId)}&guest=1&receiptEmail=${d.guestAccessEmailSent?"sent":"failed"}`
    : `/checkout?orderId=${encodeURIComponent(createdOrderId)}`;
  } catch {
   setMessage("Unable to prepare your cart for checkout. Your saved items have not been removed; please try again.");
   setPlacing(false);
  }
 }
 const money=new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(total);
 const payableItems=items.filter(item=>!item.isPreview);
  const totalItems=payableItems.reduce((sum,item)=>sum+item.quantity,0);
 const savings=Math.round(payableItems.reduce((sum,item)=>sum+Math.max(0,item.listPrice-item.price)*item.quantity,0)*100)/100;
 const shippingFee=totalItems===0?0:totalItems<=3?20:totalItems<=5?30:totalItems<=14?50:totalItems<=29?100:200;
 const estimateMoney=(value:number)=>new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(value);

 return <main className="app-page"><div className="app-shell">
  <Link className="back-link" href="/"><ArrowLeft size={16}/> Continue shopping</Link>
  <div className="page-title"><div><span className="section-kicker">YOUR SHOPPING CART</span><h1>Your cart, ready when you are.</h1><p>Discounted prices are calculated automatically and verified again when your order is created.</p></div>{isGuest?<Link href="/account?returnTo=%2Fcart" className="button button-soft">Sign in or create account</Link>:<Link href="/orders" className="button button-soft">View orders</Link>}</div>
  {loading?<div className="loading-card">Loading your cart…</div>:items.length===0?<div className="empty-large"><ShoppingCart size={42}/><h2>Your cart is empty</h2><p>Add products from the marketplace to start checkout.</p><Link className="button button-primary" href="/">Explore products <ArrowRight size={16}/></Link></div>:
  <div className="cart-layout"><section className="cart-items">{items.map(item=><article className="cart-item" key={item.productId}>
    <button type="button" className="cart-product-image-link" aria-label={`View details for ${item.name}`} onClick={()=>void openProductDetails(item)}><MarketplaceImage src={item.image} alt={item.name} /></button><div className="cart-item-main"><span className="product-category">{item.sellerName}</span><h3><button type="button" className="cart-product-name-link" onClick={()=>void openProductDetails(item)}>{item.name}</button></h3><small className="checkout-note cart-product-detail-hint">Tap the product name or image to view full details</small>{item.promotionLabel&&<div className="product-category">{item.promotionLabel}</div>}{item.discountPercent>0&&<div className="cart-discount-pricing" style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"8px",margin:"6px 0"}}><span style={{display:"inline-flex",alignItems:"center",borderRadius:"6px",padding:"4px 8px",background:"#ffebee",color:"#b42318",fontSize:"11px",fontWeight:800,letterSpacing:".04em"}}>{item.discountPercent}% OFF</span><s style={{color:"#737373",fontSize:"13px"}}>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.listPrice)}</s><span style={{color:"#176b43",fontSize:"12px",fontWeight:700}}>Save {new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(Math.max(0,item.listPrice-item.price))} per item</span></div>}<b>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.price)}</b>
      <div className="qty"><button onClick={()=>change(item,item.quantity-1)}><Minus size={14}/></button><span>{item.quantity}</span><button onClick={()=>change(item,item.quantity+1)}><Plus size={14}/></button><button className="delete-link" onClick={()=>change(item,0)}><Trash2 size={14}/> Remove</button></div>
    </div><strong>{new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(item.lineTotal)}</strong>
  </article>)}</section>
  <aside className="checkout-card"><span className="section-kicker">CHECKOUT</span><h2>Delivery details</h2>
   {isGuest&&<div className="form-message" role="status"><strong>Guest checkout</strong><br/>No permanent account is required. Enter an email address so we can send a secure order-access link and receipt.</div>}
   {isGuest&&<div className="form-stack"><label className="field-label">Email address <strong>Required</strong><input type="email" autoComplete="email" required maxLength={254} value={guestEmail} onChange={event=>setGuestEmail(event.target.value)} placeholder="you@example.com"/></label></div>}
   {savedDelivery&&<div className="form-message" role="status">Your saved delivery information is available. Use it or enter a different address without changing the saved details.</div>}{savedDelivery&&<div className="form-stack"><label className="setting-row"><span><strong>Use my saved delivery information</strong><small>{savedDelivery.fullName} · {savedDelivery.city}, {savedDelivery.region}</small></span><input type="radio" name="deliveryMode" checked={deliveryMode==="saved"} onChange={()=>{setDeliveryMode("saved");setShipping(savedDelivery);setSaveNewDelivery(false);}}/></label><label className="setting-row"><span><strong>Use a different address</strong><small>Your saved address will remain unchanged.</small></span><input type="radio" name="deliveryMode" checked={deliveryMode==="new"} onChange={()=>{setDeliveryMode("new");setShipping({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});}}/></label></div>}{(deliveryMode==="new"||!savedDelivery)?<div className="form-stack"><input placeholder="Full name" value={shipping.fullName} onChange={e=>setShipping({...shipping,fullName:e.target.value})}/><input placeholder="Phone" value={shipping.phone} onChange={e=>setShipping({...shipping,phone:e.target.value})}/><input placeholder="Address line 1" value={shipping.addressLine1} onChange={e=>setShipping({...shipping,addressLine1:e.target.value})}/><input placeholder="Address line 2 (optional)" value={shipping.addressLine2} onChange={e=>setShipping({...shipping,addressLine2:e.target.value})}/><div className="form-grid"><input placeholder="Town / City" aria-label="Town or city" required value={shipping.city} onChange={e=>setShipping({...shipping,city:e.target.value})}/><select aria-label="Region of Ghana" required value={shipping.region} onChange={e=>setShipping({...shipping,region:e.target.value})}><option value="">Select region</option>{GHANA_REGIONS.map(region=><option key={region} value={region}>{region} Region</option>)}</select></div><input placeholder="Country" value="Ghana" readOnly aria-label="Country"/>{!isGuest&&<label className="setting-row"><span><strong>Save this address for future orders</strong><small>This updates your saved default delivery information.</small></span><input type="checkbox" checked={saveNewDelivery} onChange={e=>setSaveNewDelivery(e.target.checked)}/></label>}</div>:<div className="form-message"><strong>{savedDelivery.fullName}</strong><br/>{savedDelivery.phone}<br/>{savedDelivery.addressLine1}{savedDelivery.addressLine2?`, ${savedDelivery.addressLine2}`:""}<br/>{savedDelivery.city}, {savedDelivery.region}, {savedDelivery.country}</div>}{deliveryLoading&&<small className="checkout-note">Checking for saved delivery information…</small>}
   <div className="total-line"><span>Live product total</span><strong>{money}</strong></div>{savings>0&&<div className="total-line"><span>Product savings</span><strong>− {estimateMoney(savings)}</strong></div>}<div className="total-line"><span>Estimated Standard Shipping Fee ({totalItems} items)</span><strong>{estimateMoney(shippingFee)}</strong></div><div className="total-line"><span>Delivery Fee (Pay on Delivery)</span><strong>{estimateMoney(0)}</strong></div><div className="total-line"><span>Taxes</span><strong>{estimateMoney(0)}</strong></div><div className="total-line"><span>Estimated Total Due at Checkout</span><strong>{estimateMoney(total+shippingFee)}</strong></div><button className="button button-primary full" onClick={placeOrder} disabled={placing||payableItems.length===0}>{placing?"Creating order…":payableItems.length===0?"No live products to check out":"Continue to secure payment"} <ArrowRight size={16}/></button>
   {message&&<div className="form-message">{message}</div>}<small className="checkout-note">Product savings are already reflected in the product total. Final prices and stock are recalculated server-side when the order is created. Shipping fees are collected for Kejetia Market Online Shopping Mall.</small>
  </aside></div>}
  {selectedProduct&&<div className="product-modal-backdrop" role="presentation" onClick={()=>setSelectedProduct(null)}>
   <section className="product-modal cart-product-modal" role="dialog" aria-modal="true" aria-label={`Product details: ${selectedProduct.name}`} onClick={event=>event.stopPropagation()}>
    <button type="button" className="product-modal-close" onClick={()=>setSelectedProduct(null)} aria-label="Close product details">×</button>
    <div className="cart-product-detail-layout">
     <div className="cart-product-detail-image"><MarketplaceImage src={selectedProduct.image} alt={selectedProduct.name}/></div>
     <div className="detail-summary">
      <span className="product-category">{selectedProduct.category||"Product information"}</span>
      <h2>{selectedProduct.name}</h2>
      <p className="cart-product-seller">Sold by {selectedProduct.sellerName}</p>
      <div className="detail-price">{estimateMoney(selectedProduct.price)} {selectedProduct.discountPercent>0&&<del>{estimateMoney(selectedProduct.listPrice)}</del>}</div>
      {selectedProduct.discountPercent>0&&<p className="cart-product-discount" style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"8px"}}><span style={{display:"inline-flex",alignItems:"center",borderRadius:"6px",padding:"4px 8px",background:"#ffebee",color:"#b42318",fontSize:"11px",fontWeight:800,letterSpacing:".04em"}}>{selectedProduct.discountPercent}% OFF</span><span>You save {estimateMoney(Math.max(0,selectedProduct.listPrice-selectedProduct.price))} per item</span></p>}
      {detailLoading?<p role="status" className="checkout-note">Loading full product specifications…</p>:null}
      <p className="detail-description">{selectedProduct.description||"The seller has not provided a detailed description for this item."}</p>
      <dl className="checkout-product-specifications">
       {selectedProduct.brand&&<><dt>Brand</dt><dd>{selectedProduct.brand}</dd></>}
       {selectedProduct.sku&&<><dt>SKU</dt><dd>{selectedProduct.sku}</dd></>}
       {selectedProduct.condition&&<><dt>Condition</dt><dd>{selectedProduct.condition}</dd></>}
       {selectedProduct.sizes&&selectedProduct.sizes.length>0&&<><dt>Available sizes</dt><dd>{selectedProduct.sizes.join(", ")}</dd></>}
       {selectedProduct.colors&&selectedProduct.colors.length>0&&<><dt>Available colours</dt><dd>{selectedProduct.colors.join(", ")}</dd></>}
       {selectedProduct.warranty&&<><dt>Warranty</dt><dd>{selectedProduct.warranty}</dd></>}
       {selectedProduct.shippingInfo&&<><dt>Shipping information</dt><dd>{selectedProduct.shippingInfo}</dd></>}
       <dt>Quantity in cart</dt><dd>{selectedProduct.quantity}</dd>
       <dt>Item total</dt><dd>{estimateMoney(selectedProduct.price*selectedProduct.quantity)}</dd>
      </dl>
      <button type="button" className="button button-primary" onClick={()=>setSelectedProduct(null)}>Return to cart</button>
     </div>
    </div>
   </section>
  </div>}
 </div></main>
}
