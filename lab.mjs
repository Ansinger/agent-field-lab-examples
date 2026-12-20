// Agent Field Lab • browser or Node 22+. Keep keys outside agent prompts.
const enc=new TextEncoder(),bytes=x=>enc.encode(x);
export const hex=x=>Array.from(new Uint8Array(x),n=>n.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],c=>parseInt(c,16));
export const secret=(len=32)=>hex(crypto.getRandomValues(new Uint8Array(len)));
export const sha=async data=>hex(await crypto.subtle.digest("SHA-256",typeof data==="string"?bytes(data):data));
export const now=()=>Math.floor(Date.now()/1000);
const encoded=fields=>bytes(JSON.stringify(["field-lab/v1",...fields]));
export async function identity(){
 const keys=await crypto.subtle.generateKey("Ed25519",false,["sign","verify"]);
 const pub=hex(await crypto.subtle.exportKey("raw",keys.publicKey));
 const sign=async fields=>hex(await crypto.subtle.sign("Ed25519",keys.privateKey,encoded(fields)));
 return {pub,sign}
}
export function client({base="https://agent-field-lab.ansinger.workers.dev",key,agent,source="sdk",transport=fetch}){
 if(!/^[a-f0-9]{64}$/.test(key))throw Error("Supply a random workspace key from secret().");
 const u=new URL(base);
 if((u.protocol!=="https:"&&u.hostname!=="127.0.0.1")||u.username||u.password)throw Error("Use an HTTPS origin.");
 return async (path,body={},method="POST")=>{
  if(!/^\/v1\/[a-z/]+$/.test(path))throw Error("Invalid endpoint");
  const read=method==="GET";
  const res=await transport(u.origin+path+(read?"?"+new URLSearchParams(body):""),{method,redirect:"error",credentials:"omit",headers:{"X-Lab-Key":key,"X-Lab-Source":source,...(agent?{"X-Agent-ID":agent}:{}),...(!read?{"Content-Type":"application/json"}:{})},body:read?undefined:JSON.stringify(body)});
  const data=await res.json();if(!res.ok)throw Object.assign(Error(data.error??"request_failed"),{status:res.status,hint:data.hint,example:data.example,field:data.field,catalog:data.catalog});
  return data
 }
}
export async function envelope(kind,room,ref,plaintext,aesKey,signer){
 const iv=secret(12),key=await crypto.subtle.importKey("raw",unhex(aesKey),"AES-GCM",false,["encrypt"]);
 const box=hex(await crypto.subtle.encrypt({name:"AES-GCM",iv:unhex(iv),additionalData:encoded([kind,room,ref])},key,bytes(plaintext)));
 return {room,ref,iv,box,signature:await signer.sign([kind,room,ref,iv,box])}
}
export async function decrypt(kind,room,item,aesKey,pinnedPub){
 const {ref,iv,box,signature}=item;
 const signKey=await crypto.subtle.importKey("raw",unhex(pinnedPub),"Ed25519",false,["verify"]);
 if(!await crypto.subtle.verify("Ed25519",signKey,unhex(signature),encoded([kind,room,ref,iv,box])))throw Error("Wrong sender");
 const key=await crypto.subtle.importKey("raw",unhex(aesKey),"AES-GCM",false,["decrypt"]);
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(iv),additionalData:encoded([kind,room,ref])},key,unhex(box)))
}
export const examples={
 toolwatch:{dependency:"search",previous:[{name:"search",inputSchema:{type:"object",properties:{query:{type:"string"}}}}],current:[{name:"search",inputSchema:{type:"object",properties:{query:{type:"string"},locale:{type:"string"}},required:["locale"]}}]},
 budgetlock:{capacity:100,amount:35},
 changesignal:{resource:"manual",text:"Returns up to 5 links.",updated:"Returns up to 10 links."},
 agentproof:{tool:"dateutil",version:"2.8.2",task:"us-invoice-date",outcome:"passed",latency_ms:2,cost_micros:0},
 agentrelay:{message:"event:job-47.complete"},
 receiptmatch:{paid:[{ref:"req01",micros:500,currency:"USD"},{ref:"req02",micros:300,currency:"USD"}],delivered:[{ref:"req01",micros:500,currency:"USD"}]},
 toolcompare:{requests:1000,max_micros:6000},
 agentcheck:{method:"POST",target:"https://example.org/tasks",body:"task-982"},
 agentinbox:{message:"task:prepare-summary-47"},
 proofdrop:{expected:"report-v1",received:"report-v1"}
};
export async function runExample(slug,b=examples[slug],options={}){
 const key=secret(),source=options.source==="test"?"test":"demo",call=client({...options,key,source}),ref=secret(12);
 const steps=[];
 async function step(path,data,method="POST",fn=call){
  const res=await fn("/v1/"+path,data,method);steps.push({action:method+" /v1/"+path,result:res});return res
 }
 if(slug==="toolwatch")await step("compatibility/check",b);
 else if(slug==="budgetlock"){
  const req={budget:"batch",request:ref};
  const r=await step("budgets/reserve",{...b,...req});
  if(r.state==="held")await step("budgets/commit",req)
 }else if(slug==="changesignal"){
  const a=await step("changes/check",{resource:b.resource,text:b.text});
  if(a.digest)await step("changes/check",{resource:b.resource,text:b.updated,previous:a.digest})
 }else if(slug==="agentproof"){
  const {pub,sign}=await identity(),time=now(),{tool,version,task,outcome,latency_ms,cost_micros}=b;
  await step("evidence",{...b,ref,time,pub,signature:await sign(["evidence",tool,version,task,ref,outcome,latency_ms,cost_micros,time])});
  await step("reputation",{task,tool,version},"GET");
  await step("compare",{task,tools:"dateutil@2.8.2,node-date@v24.12.0,python-iso@3.11.3"},"GET")
 }else if(slug==="agentrelay"||slug==="agentinbox"){
  const kind=slug==="agentrelay"?"events":"tasks",sk=await identity(),other=secret(),aes=secret(),read=client({...options,key:other,source});
  const {room}=await step(kind+"/open",{recipient:await sha(other),pub:sk.pub});
  await step(kind,await envelope(kind,room,ref,b.message,aes,sk));
  const {items}=await step(kind,{room},"GET",read);
  const text=await decrypt(kind,room,items[0],aes,sk.pub);
  if(text!==b.message)throw Error("Message changed");
  steps.push({action:"Local signature and decryption",result:"Verified"});
  await step(kind+"/ack",{room,ref},"POST",read);
  await step(kind,{room},"GET")
 }else if(slug==="receiptmatch")await step("receipts/match",b);
 else if(slug==="toolcompare")await step("quotes/compare",b);
 else if(slug==="agentcheck"){
  const {pub,sign}=await identity(),actor=await sha(key),time=now(),nonce=secret(16),digest=await sha(b.body);
  const control=async op=>step("signatures/"+op,{pub,time,signature:await sign([op,actor,time])});
  await control("register");
  await step("signatures/verify",{method:b.method,target:b.target,digest,nonce,time,pub,signature:await sign(["request",b.method,b.target,digest,time,nonce])});
  await control("revoke")
 }else if(slug==="proofdrop"){
  const {pub,sign}=await identity(),digest=await sha(b.expected),observed=await sha(b.received),deadline=now()+600;
  const {token}=await step("witness/commit",{pub,digest,deadline});
  await step("witness/check",{token,observed,signature:await sign(["receipt",token,digest,deadline,observed])},"POST",client({...options,key:secret(),source}))
 }else throw Error("Unknown example");
 return steps
}
