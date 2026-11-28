import {NextResponse} from "next/server";
import {serviceDb} from "@/lib/supabase/admin";
import {body,fail,playerSchema} from "@/lib/api";
import {z} from "zod";
const schema=z.object({code:z.string().trim().toUpperCase(),player:playerSchema,pit:z.number().int().min(0).max(13),moveId:z.string().uuid()});
export async function POST(req:Request){try{const {code,player,pit,moveId}=await body(req,schema);const db=serviceDb();const {data:r,error}=await db.rpc("commit_pallanguzhi_move",{p_code:code,p_player:player.id,p_move:moveId,p_pit:pit});if(error)throw error;return NextResponse.json({ok:true,version:r.version,duplicate:r.duplicate})}catch(e){return fail(e)}}
