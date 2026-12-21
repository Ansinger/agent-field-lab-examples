// Check an x402 endpoint before your agent pays it.
//   node examples/payguard-before-paying.mjs https://api.example.com/paid 50000      address, most you will pay in millionths of a dollar
// PayGuard sends one unpaid request and compares the answer with your limits. This example never pays.
import {connect} from "./client.mjs";
const call=connect("https://payguard.ansinger.workers.dev/mcp");
const url=process.argv[2]??"https://example.com/",max_price_micros=Number(process.argv[3]??50000);

const check=await call("payguard_check",{url,max_price_micros});
console.log(url+": "+check.verdict);
for(const r of check.reasons)console.log(" - "+r.level+": "+r.detail);
if(check.verdict==="go"&&check.expected_payment){
  const p=check.expected_payment;
  console.log("Safe to sign for "+p.price_micros+" millionths of a dollar on "+p.network+" to "+p.pay_to+".");
  // Pay with your x402 client here, then report what happened with payguard_report.
}else console.log("Do not pay yet. "+(check.verdict==="caution"?"Read the reasons first.":"This endpoint failed the check."));
