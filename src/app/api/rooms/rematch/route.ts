import {NextResponse} from "next/server";
import {body,fail} from "@/lib/api";
import {serviceDb} from "@/lib/supabase/admin";
import {z} from "zod";
const schema=z.object({code:z.string().trim().toUpperCase(),playerId:z.string().uuid()});
export async function POST(req:Request){try{const {code,playerId}=await body(req,schema);const db=serviceDb();const {data:r,error}=await db.from("rooms").select("*").eq("code",code).single();if(error)throw error;if(r.status!=="finished")throw Error("Finish the game before asking for a rematch.");if(r.host_id!==playerId&&r.guest_id!==playerId)throw Error("You are not in this room.");const {data,error:u}=await db.from("rooms").update({status:"waiting",game_state:{...r.game_state,status:"waiting",winner:null},guest_id:null,guest_name:null,version:r.version+1,expires_at:new Date(Date.now()+86400000).toISOString()}).eq("id",r.id).select("*").single();if(u)throw u;return NextResponse.json({room:data})}catch(e){return fail(e)}}
