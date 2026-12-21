/** Run one fixed test with Node 24. No external actions, saved credentials or retries. */
import assert from "node:assert/strict";
import {runExample,secret} from "./lab.mjs";
import {client,intent,token} from "./sdk.mjs";
import {connect} from "./examples/client.mjs";
const lab = "https://agent-field-lab.ansinger.workers.dev";
const gate = "https://approvalgate.ansinger.workers.dev";
const slug = process.argv[2];
const protocolVersion = "2025-11-25";
async function request(url,headers,data) {
  const res=await fetch(url,{headers:{"Content-Type":"application/json",...headers},
    method:data?"POST":"GET",body:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(25000)});
  assert.ok(res.ok,"HTTP "+res.status+" — stop and check the service");
  if(res.status!==202) return res.json();
}
async function scoped(name,tools) {
  const headers={"X-Lab-Source":"test",Accept:"application/json, text/event-stream"};
  if(name==="budgetlock") headers["X-Lab-Key"]=secret();
  let seq=0;
  async function rpc(method,params={}) {
    const id=method==="notifications/initialized"?undefined:++seq;
    const reply=await request(lab+"/api/mcp/"+name+"?via=github",headers,{jsonrpc:"2.0",id,method,params});
    if(!id) return;
    assert.equal(reply.id,id);
    assert.ok(reply.result && !reply.result.isError,"Check the MCP response for "+method);
    return reply.result;
  }
  const init=await rpc("initialize",{protocolVersion,capabilities:{},clientInfo:{name:"field-lab-example",version:"1.0.0"}});
  assert.equal(init.serverInfo.name,name);
  assert.equal(init.protocolVersion,protocolVersion);
  headers["MCP-Protocol-Version"]=protocolVersion;
  await rpc("notifications/initialized");
  assert.deepEqual((await rpc("tools/list")).tools.map(t=>t.name).sort(),[...tools].sort());
  return async (name,args)=>(await rpc("tools/call",{name,arguments:args})).structuredContent;
}
async function example(){
  if(slug==="loopbreaker" || slug==="payguard"){
    const loop=slug==="loopbreaker";
    const origin=loop?"https://loopbreaker.ansinger.workers.dev":"https://payguard.ansinger.workers.dev";
    const name=loop?"loop_beat":"payguard_check";
    const args=loop?{action:"test:preview:"+secret(8)}:{url:"https://example.com/",method:"GET",max_price_micros:0};
    const h={"X-Gate-Source":"test",Accept:"application/json, text/event-stream"};
    if(loop) h["X-Gate-Key"]=secret();
    const rpc=(id,method,params)=>request(origin+"/mcp",h,{jsonrpc:"2.0",id,method,params});
    const init=await rpc(1,"initialize",{protocolVersion,capabilities:{},clientInfo:{name:"field-lab-example",version:"1.0.0"}});
    assert.equal(init.result?.protocolVersion,protocolVersion);
    h["MCP-Protocol-Version"]=protocolVersion;
    await rpc(undefined,"notifications/initialized",{});
    const reply=await rpc(2,"tools/call",{name,arguments:args});
    assert.ok(reply.result && !reply.result.isError,"Check "+name+" and its input schema.");
    const x=reply.result.structuredContent;
    if(loop){
      assert.ok(x.verdict==="continue" && x.allow===true);
      return "Fresh test beat accepted. No action taken.";
    }
    assert.ok(["go","caution","block"].includes(x.verdict) && x.charge_microusd===0);
    return {verdict:x.verdict,reasons:x.reasons.map(r=>r.code),cached:x.cached};
  }
  if(slug==="deliverycheck" || slug==="surfacesplit"){
    const call=connect("https://"+slug+".ansinger.workers.dev/mcp",{"X-Gate-Key":secret()});
    if(slug==="deliverycheck"){
      const x=await call("deliverycheck_check",{ref:"test-"+secret(8),http_status:200,body:{success:false,error:"upstream timeout"},sample:{city:"Paris"}});
      assert.ok(x.class==="error_in_success" && x.commit===false);
      return "A 200 answer reporting a failure was not accepted.";
    }
    const page="https://raw.githubusercontent.com/Ansinger/agent-field-lab-examples/main/examples/data/blue-mug.html";
    const x=await call("surfacesplit_check",{url:page,feed:{id:"MUG-BLUE",price:"24.00 USD",availability:"in_stock"}});
    assert.ok(x.verdict==="split" && x.suppress===true);
    return "The page and feed prices differ, so the SKU is held back.";
  }
  if(slug==="toolcompare"){
    const call=await scoped(slug,["toolcompare_price_web_search"]);
    const quote=await call("toolcompare_price_web_search",{requests:1000,max_usd:"0.005"});
    assert.equal(quote.stale,false,"Stale pricing. Check original price sources before choosing.");
    assert.ok(quote.offers.length);
    const plan=quote.offers.find(x=>x.eligible);
    assert.equal(quote.lowest,plan?.plan??null);
    return {asOf:quote.as_of,lowest:quote.lowest,estimatedUSD:plan?.total_usd??null,notice:quote.notice};
  }
  if(slug==="budgetlock"){
    const call=await scoped(slug,["budgetlock_reserve_units","budgetlock_commit_reservation","budgetlock_release_reservation"]);
    const budget="test-"+secret(8), first={budget,request:"first"};
    const reserve=req=>call("budgetlock_reserve_units",{...req,capacity:100,amount:60});
    const held=await reserve(first);
    assert.equal(held.state,"held");
    const next=await reserve({budget,request:"second"});
    assert.equal(next.state,"declined");
    const done=await call("budgetlock_commit_reservation",first);
    assert.ok(done.simulated && done.state==="committed" && done.remaining===40 && !done.replayed);
    return [held.state,next.state,done.state,done.remaining+" units left"];
  }
  if(slug==="retrylatch"){
    const latch=client({base:"https://retrylatch.ansinger.workers.dev",key:token(),agent:token(16),source:"test"});
    const id=intent();
    let count=0;
    const job=()=>latch.run(id,"increment test counter",async()=>++count);
    assert.equal((await job()).executed,true);
    assert.deepEqual(await job(),{executed:false,state:"done"});
    assert.equal(count,1);
    return "One local increment. Duplicate blocked.";
  }
  const headers={"X-Gate-Source":"test"};
  if(slug==="approvalgate"){
    const a=await request(gate+"/v1/requests",headers,{summary:"Test only. Preview a fictional report."});
    assert.ok(a.state==="pending" && !a.allow && a.poll_token);
    const result=await request(gate+"/v1/cancel",headers,{id:a.id,poll_token:a.poll_token});
    assert.equal(result.state,"cancelled");
    return "Pending request cancelled. No decision or action.";
  }
  if(slug==="agentready"){
    const r=await request(gate+"/v1/ready?url=example.com",headers);
    assert.ok(Number.isFinite(r.score) && r.score>=0 && r.score<=100,"Example site unavailable");
    return {score:r.score,grade:r.grade,cached:!!r.cached};
  }
  const tests={
    toolwatch:r=>r[0].verdict==="breaking",
    receiptmatch:r=>r[0].totals.matched===1 && r[0].totals.missing_delivery===1,
    changesignal:r=>r[1].verdict==="changed",
    agentrelay:r=>!!r.at(-1).items[0].ack,
    agentinbox:r=>!!r.at(-1).items[0].ack,
    agentcheck:r=>r[1].valid && r[2].status==="revoked",
    proofdrop:r=>r[1].status==="match",
    agentproof:r=>r[2].tools.some(t=>t.lab || t.reports.keys)
  };
  if(!Object.hasOwn(tests,slug)) throw Error("Choose one app ID from pilots.json");
  const transport=(url,options)=>{
    const u=new URL(url);
    assert.equal(u.origin,lab);
    u.searchParams.set("via","github");
    return fetch(u,{...options,signal:AbortSignal.timeout(20000)});
  };
  const steps=await runExample(slug,undefined,{source:"test",base:lab,transport});
  assert.ok(tests[slug](steps.map(x=>x.result)),"Unexpected result. Inspect the example contract.");
  return steps.map(x=>x.action);
}
console.log(slug,await example());
