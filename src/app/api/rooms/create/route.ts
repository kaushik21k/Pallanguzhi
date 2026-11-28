import {body,fail,json,playerSchema} from "@/lib/api";
import {serviceDb} from "@/lib/supabase/admin";
import {emptyGame} from "@/lib/game/engine";
import {z} from "zod";
const schema=z.object({player:playerSchema});
export async function POST(req:Request){try{const {player}=await body(req,schema);const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x%32]).join("");const {data,error}=await serviceDb().from("rooms").insert({code,visibility:"private",status:"waiting",game_state:emptyGame([player,null]),host_id:player.id,host_name:player.name,heartbeat_host:new Date().toISOString()}).select("*").single();if(error)throw error;return json({room:data},201)}catch(e){return fail(e)}}
