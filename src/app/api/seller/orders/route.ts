import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
type SellerOrderItem = { sellerId?: string };
type SellerOrder = { items?: SellerOrderItem[]; [key: string]: unknown };
export const dynamic="force-dynamic";
export async function GET(){
 const user=await getCurrentUser();
 if(!user) return NextResponse.json({error:"Authentication required."},{status:401});
 if(user.role!=="seller"||user.sellerStatus!=="approved") return NextResponse.json({error:"Approved seller access required."},{status:403});
 const db=await getDatabase();
 const orders=await db.collection("orders").find({"items.sellerId":user._id.toString(),status:{$in:["processing","paid","shipped","partially_fulfilled","delivered"]}}).sort({updatedAt:-1}).limit(100).toArray() as SellerOrder[];
 const items=orders.map(o=>({...o,items:(o.items||[]).filter((i)=>i.sellerId===user._id.toString())}));
 return NextResponse.json({items},{headers:{"Cache-Control":"no-store"}});
}
