// Prevent a duplicate order after an API timeout.
//   node examples/retrylatch-order-timeout.mjs
// A local shop accepts the order but answers too late, so the agent sees a timeout. A plain retry would order twice.
// RetryLatch gives the planned order one ID. The first claim goes ahead and every retry is told to stop.
import {createServer} from "node:http";
import {client,intent,token} from "../sdk.mjs";
let orders=0;
const shop=createServer((req,res)=>{orders++;setTimeout(()=>res.end("ok"),1500)}).listen(0,"127.0.0.1");
await new Promise(r=>shop.once("listening",r));
const placeOrder=()=>fetch("http://127.0.0.1:"+shop.address().port,{method:"POST",signal:AbortSignal.timeout(300)});

const latch=client({base:"https://retrylatch.ansinger.workers.dev",key:process.env.LATCH_WORKSPACE??token(),agent:process.env.LATCH_AGENT??token(16),source:process.env.AFL_LIVE==="1"?"sdk":"test"});
const id=intent(); // Save this with the order before the first attempt, and reuse it on every retry.
const order="order:mug-blue:qty=1:customer=42";

for(let attempt=1;attempt<=3;attempt++){
  try{
    const r=await latch.run(id,order,placeOrder);
    if(r.executed){console.log("Attempt "+attempt+": order placed.");break}
    console.log("Attempt "+attempt+": blocked, the earlier attempt is "+r.state+". Ask the shop before ordering again.");
  }catch(e){console.log("Attempt "+attempt+": "+(e.name==="TimeoutError"?"timed out, outcome unknown.":e.message))}
}
console.log("Orders the shop received: "+orders);
shop.closeAllConnections();shop.close();
if(orders!==1)process.exitCode=1;
