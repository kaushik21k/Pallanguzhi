import {body,fail,json,playerSchema} from "@/lib/api";
import {serviceDb} from "@/lib/supabase/admin";
import {z} from "zod";
const schema=z.object({player:playerSchema});
export async function POST(req:Request){try{const {player}=await body(req,schema);const {data,error}=await serviceDb().rpc("matchmaking_pair",{p_player:player.id,p_name:player.name});if(error)throw error;return json(data)}catch(e){return fail(e)}}
