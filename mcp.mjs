// Local stdio adapter for MCP 2025-11-25 clients. Keep the key and winning receipt outside model context.
import {createInterface} from "node:readline";
import {client} from "./sdk.mjs";
const {RETRYLATCH_URL:base,RETRYLATCH_KEY:key,RETRYLATCH_AGENT:agent}=process.env;
const origin=base, transport=fetch;
const api=client({base:origin,key,agent,transport,source:process.env.RETRYLATCH_TEST==="1"?"test":"mcp"});
const receipts=new Map();
const fields={intent:{type:"string",pattern:"^[0-9]{10}[.][0-9a-f]{32}$"},fingerprint:{type:"string",pattern:"^[0-9a-f]{64}$"},outcome:{type:"string",enum:["done","uncertain"]}};
const specs=[
 ["claim","Use the exact pre-issued intent and fingerprint from the orchestrator. Never mint a replacement. Only allow=true permits one attempt before expiry.",["intent","fingerprint"]],
 ["status","Read a saved intent. Never authorizes an action.",["intent"]],
 ["finish","Finalize this process's winning claim with done or uncertain. Repeating the same outcome is safe.",["intent","outcome"]]
].map(([op,description,required])=>({name:"retrylatch_"+op,description,inputSchema:{type:"object",additionalProperties:false,required,properties:Object.fromEntries(required.map(x=>[x,fields[x]]))}}));
const content=(b,isError=false)=>({content:[{type:"text",text:JSON.stringify(b)}],isError});
async function dispatch({method,params}){
 if(method==="initialize")return {protocolVersion:"2025-11-25",capabilities:{tools:{}},serverInfo:{name:"retrylatch",version:"0.1.0"}};
 if(method==="tools/list")return {tools:specs};
 if(method==="ping")return {};
 if(method!=="tools/call")throw -32601;
 const t=specs.find(x=>x.name===params?.name),b=params?.arguments;
 if(!t||!b||Object.keys(b).length!==t.inputSchema.required.length||!t.inputSchema.required.every(k=>typeof b[k]==="string"))throw -32602;
 const op=t.name.slice("retrylatch_".length);
 for(const [k,v] of receipts)if(v.expires_at*1000<=Date.now())receipts.delete(k);
 if(op==="finish"&&!receipts.has(b.intent))return content({allow:false,error:"No local receipt. Reconcile."},true);
 if(op==="claim"&&receipts.size>=1000)return content({allow:false,error:"Session full. Stop."},true);
 try{
  const result=await api.call(op,op==="finish"?{...b,receipt:receipts.get(b.intent).receipt}:b);
  if(result.allow)receipts.set(b.intent,result);
  const {receipt,...safe}=result;return content(safe);
 }catch{return content({allow:false,error:"Stop and reconcile. No permission."},true)}
}
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 let id=null;
 try{
  if(line.length>8192)throw -32600;
  const data=JSON.parse(line);
  if(!data||data.jsonrpc!=="2.0"||typeof data.method!=="string")throw -32600;
  if(!Object.hasOwn(data,"id"))continue;
  id=data.id;
  const result=await dispatch(data);
  console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
 }catch(e){console.log(JSON.stringify({jsonrpc:"2.0",id,error:{code:typeof e==="number"?e:-32700,message:"Invalid or unsupported request"}}))}
}
