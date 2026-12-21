// A small MCP client for the examples. No packages, no retries. Calls are labelled test unless AFL_LIVE=1.
import {randomBytes} from "node:crypto";
export const key=(bytes=32)=>randomBytes(bytes).toString("hex");
const source=process.env.AFL_LIVE==="1"?"mcp":"test";
export function connect(url,privateHeaders={}){
  let id=0;
  return async function call(name,args){
    const res=await fetch(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(25000),
      headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream",
        ...(source==="test"?{"X-Lab-Source":"test","X-Gate-Source":"test","X-Latch-Source":"test"}:{}),...privateHeaders},
      body:JSON.stringify({jsonrpc:"2.0",id:++id,method:"tools/call",params:{name,arguments:args}})});
    const body=await res.json().catch(()=>null);
    if(!body?.result)throw Error(name+" failed: "+(body?.error?.message??"HTTP "+res.status));
    const out=body.result.structuredContent;
    if(body.result.isError)throw Error(name+" refused: "+out.error+(out.hint?". "+out.hint:""));
    return out;
  };
}
