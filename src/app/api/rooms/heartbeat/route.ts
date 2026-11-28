import {NextResponse} from "next/server";
import {body,fail} from "@/lib/api";
import {serviceDb} from "@/lib/supabase/admin";
import {z} from "zod";
const schema=z.object({code:z.string().trim().toUpperCase(),playerId:z.string().uuid()});
export async function POST(req:Request){try{const {code,playerId}=await body(req,schema);const db=serviceDb();const {data:r,error}=await db.from("rooms").select("*").eq("code",code).single();if(error)throw error;const patch=r.host_id===playerId?{heartbeat_host:new Date().toISOString()}:r.guest_id===playerId?{heartbeat_guest:new Date().toISOString()}:null;if(!patch)throw Error("You are not a player in this room.");const {error:u}=await db.from("rooms").update(patch).eq("id",r.id);if(u)throw u;return NextResponse.json({ok:true})}catch(e){return fail(e)}}
