// Detect a paid API that returns an empty or failed response.
//   node examples/deliverycheck-empty-response.mjs
// A local paid API answers three times with HTTP 200. Only one answer contains what was paid for.
import {createServer} from "node:http";
import {connect,key} from "./client.mjs";
const call=connect("https://deliverycheck.ansinger.workers.dev/mcp",{"X-Gate-Key":process.env.GATE_WORKSPACE??key()});
const sample={city:"Paris",temp_c:12.1}; // The example from the API's own listing.
const answers=["",'{"success":false,"error":"upstream timeout"}','{"city":"Paris","temp_c":9.4}'];
const api=createServer((req,res)=>res.end(answers[Number(req.url.slice(1))])).listen(0,"127.0.0.1");
await new Promise(r=>api.once("listening",r));

let accepted=0;
for(let i=0;i<answers.length;i++){
  const res=await fetch("http://127.0.0.1:"+api.address().port+"/"+i);
  const check=await call("deliverycheck_check",{ref:"payment-"+key(6),http_status:res.status,body:await res.text(),sample});
  console.log("HTTP "+res.status+" "+(answers[i]||"(empty)")+"\n  "+check.class+", "+(check.commit?"accept it":"do not mark this job as delivered"));
  if(check.commit)accepted++;
}
api.close();
console.log("Paid 3 times, received "+accepted+" usable answer.");
if(accepted!==1)process.exitCode=1;
