import {NextResponse} from "next/server";
import {body,fail} from "@/lib/api";
import {serviceDb} from "@/lib/supabase/admin";
import {z} from "zod";
const schema=z.object({code:z.string().trim().toUpperCase(),playerId:z.string().uuid()});
export async function POST(req:Request){try{const {code,playerId}=await body(req,schema);const db=serviceDb();const {data:r,error}=await db.from("rooms").select("*").eq("code",code).single();if(error)throw error;if(r.host_id!==playerId&&r.guest_id!==playerId)throw Error("You are not a player in this room.");const {error:u}=await db.from("rooms").update({status:"abandoned",expires_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",r.id).neq("status","finished");if(u)throw u;await db.from("matchmaking_queue").delete().eq("player_id",playerId);return NextResponse.json({ok:true})}catch(e){return fail(e)}}
