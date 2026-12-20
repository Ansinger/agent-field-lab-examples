// Node 24+. The orchestrator owns the stable intent and the workspace key.
import {createHash,randomBytes} from "node:crypto";
export const token=(size=32)=>randomBytes(size).toString("hex");
export const intent=()=>Math.floor(Date.now()/1000)+"."+token(16);
export const fingerprint=canonical=>createHash("sha256").update(canonical).digest("hex");
export function client({base,key,agent,source="sdk",transport=fetch}){
 const url=new URL(base);
 if((url.protocol!=="https:"&&!(url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname)))||url.username||url.password||url.search||url.hash||url.pathname!=="/")throw Error("Use an HTTPS origin or loopback");
 if(!/^[a-f0-9]{64}$/.test(key)||!/^[a-f0-9]{32}$/.test(agent))throw Error("Supply random hex key and agent ID");
 async function call(op,body){
   if(!["claim","finish","status","interest"].includes(op))throw Error("Unknown operation");
   const r=await transport(url.origin+"/v1/"+op,{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(8000),headers:{"Content-Type":"application/json","X-Latch-Key":key,"X-Latch-Agent":agent,"X-Latch-Source":source},body:JSON.stringify(body)
   });
   const b=await r.json();
   if(!r.ok)throw Error("Stop and reconcile: HTTP "+r.status+" "+(b.error??"unknown"));
   const allow=op==="claim"&&r.status===201&&b.allow===true&&b.state==="pending"&&typeof b.receipt==="string"&&/^[a-f0-9]{64}$/.test(b.receipt)&&Number.isSafeInteger(b.expires_at)&&b.expires_at*1000>Date.now();
   return {...b,allow};
 }
 return {call,
   // A transport failure never authorizes a fallback send. Implement provider checks externally.
   async run(savedIntent,canonical,perform){
    const first=await call("claim",{intent:savedIntent,fingerprint:fingerprint(canonical)});
    if(!first.allow)return {executed:false,state:first.state};
    const finish=outcome=>call("finish",{intent:savedIntent,receipt:first.receipt,outcome});
    let value;
    try{value=await perform(savedIntent)}
    catch(err){await finish("uncertain").catch(()=>{});throw err}
    try{await finish("done")}catch{throw Error("Action returned but acknowledgement unknown. Do not retry the action.")}
    return {executed:true,value,state:"done",receipt:first.receipt};
   }
 };
}
