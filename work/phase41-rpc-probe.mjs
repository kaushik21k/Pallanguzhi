import fs from "node:fs";
import crypto from "node:crypto";
const values = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter(Boolean).map(line => { const i=line.indexOf("="); return [line.slice(0,i), line.slice(i+1)]; }));
const url=values.NEXT_PUBLIC_SUPABASE_URL; const key=values.SUPABASE_SERVICE_ROLE_KEY; if(!url||!key){ console.log(JSON.stringify({configured:false})); process.exit(0); }
const headers={apikey:key,Authorization:`Bearer ${key}`};
const schema=await fetch(url+"/rest/v1/",{headers:{...headers,Accept:"application/openapi+json"}});
let spec={}; try{spec=await schema.json()}catch{}
const path=spec.paths?.["/rpc/request_pallanguzhi_rematch"];
const params=path?.post?.requestBody?.content?.["application/json"]?.schema?.properties;
const probe=await fetch(url+"/rest/v1/rpc/request_pallanguzhi_rematch",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({p_code:"NONEXISTENT-"+crypto.randomUUID(),p_player:crypto.randomUUID(),p_fresh_state:{}})});
let body={}; try{body=await probe.json()}catch{}
console.log(JSON.stringify({configured:true,openApiStatus:schema.status,listedInOpenApi:!!path,listedParameters:params?Object.keys(params).sort():[],rpcHttpStatus:probe.status,rpcErrorCode:body.code||null,rpcMessageCategory:typeof body.message==="string"?(body.message.toLowerCase().includes("not found")?"not-found":body.message.toLowerCase().includes("schema cache")?"schema-cache":body.message.toLowerCase().includes("permission")?"permission":"other"):null}));
