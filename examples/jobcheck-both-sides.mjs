// Buyer and seller both report the same part of a paid response, and the terms are fixed in the payment itself.
//   node examples/jobcheck-both-sides.mjs
// Both sides run here with made-up data. Nothing is signed or paid.
import {createHash} from "node:crypto";
import {connect} from "./client.mjs";
const call=connect("https://jobcheck.ansinger.workers.dev/mcp");
const sha256=text=>createHash("sha256").update(text).digest("hex");

// Buyer, before paying: say what the "result" part must hold.
const expect={fields:["city","temp_c"]};
const {job,token,worker_token,terms_sha256}=await call("jobcheck_open",{expect});
// If your payment code lets you choose the 32-byte nonce, derive it from the job and its terms.
// The payment then shows on the blockchain that these terms came first. Most x402 clients pick a random nonce.
const nonce="0x"+sha256(job+":"+terms_sha256);
console.log("nonce for this payment: "+nonce);

// Seller: got job and worker_token with the request. Register the part before sending the response.
const response={success:true,result:{city:"Utrecht",temp_c:4.5},receipt:"covers result only"};
await call("jobcheck_deliver",{job,token:worker_token,result:response.result});

// Buyer, after paying: check that same part, not the whole response.
const {verdict,signed}=await call("jobcheck_check",{job,token,expect,result:response.result});
const {worker_reported,hirer_reported}=signed.record;
const same=worker_reported.sha256===hirer_reported.sha256;
console.log(verdict+": both sides reported "+(same?"the same result":"different results"));
// Anyone with the record can repeat the nonce and compare it with the payment.
const bound=nonce==="0x"+sha256(signed.record.job+":"+signed.record.terms_sha256);
if(verdict!=="pass"||!same||!bound)process.exitCode=1;
