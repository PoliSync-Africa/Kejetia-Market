import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await getCurrentUser();
 if(!user) return NextResponse.json({error:"Authentication required."},{status:401});
 if(user.role!=="seller"||user.sellerStatus!=="approved") return NextResponse.json({error:"Approved seller access required."},{status:403});
 const {id}=await params;
 if(!ObjectId.isValid(id)) return NextResponse.json({error:"Invalid order."},{status:400});
 const body=await request.json().catch(()=>null);
 const status=typeof body?.status==="string"?body.status:"";
 const allowed=["processing","shipped","delivered"];
 if(!allowed.includes(status)) return NextResponse.json({error:"Choose processing, shipped, or delivered."},{status:400});
 const senderName=typeof body?.senderName==="string"?body.senderName.trim().slice(0,120):"";
 const senderPhone=typeof body?.senderPhone==="string"?body.senderPhone.trim().slice(0,40):"";
 const vehicle=typeof body?.vehicle==="string"?body.vehicle.trim().slice(0,40):"";
 const deliveryTime=typeof body?.deliveryTime==="string"?body.deliveryTime.trim().slice(0,80):"";
 if(status!=="processing"&&(!senderName||!senderPhone||!vehicle||!deliveryTime)) return NextResponse.json({error:"Sender name, phone, vehicle number and delivery time are required for dispatch updates."},{status:400});
 const db=await getDatabase();
 const order=await db.collection("orders").findOne({_id:new ObjectId(id)});
 if(!order) return NextResponse.json({error:"Order not found."},{status:404});
 const sellerId=user._id.toString();
 if(!(order.items||[]).some((item:any)=>item.sellerId===sellerId)) return NextResponse.json({error:"This order does not contain your products."},{status:403});
 const trackingUpdate={status,senderName,senderPhone,vehicle,deliveryTime,note:typeof body?.note==="string"?body.note.trim().slice(0,300):"",updatedAt:new Date(),updatedBy:sellerId};
 await db.collection("orders").updateOne({_id:new ObjectId(id)},{$set:{deliveryTracking:trackingUpdate,updatedAt:new Date(),status:status==="delivered"?"delivered":status==="shipped"?"shipped":order.status}});
 return NextResponse.json({ok:true,tracking:trackingUpdate});
}
