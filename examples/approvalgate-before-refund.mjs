// Require a person's approval before an automated action.
//   node examples/approvalgate-before-refund.mjs                  shows the request, then cancels it
//   AFL_WAIT=1 node examples/approvalgate-before-refund.mjs       waits up to two minutes for you to open the link
// Nothing is refunded. Replace refund() with your own action.
import {connect} from "./client.mjs";
const call=connect("https://approvalgate.ansinger.workers.dev/mcp/approvalgate");
const refund=()=>console.log("Refund sent (simulated).");

const ask=await call("approval_request",{summary:"Refund $42.00 to order 88213",action:"payment.refund",amount_micros:42000000});
console.log("Approve or deny here: "+ask.approve_url);
const mine={id:ask.id,poll_token:ask.poll_token}; // The poll token is private to this agent.

let now=ask;
if(process.env.AFL_WAIT==="1")for(let i=0;i<6&&now.state==="pending";i++)now=await call("approval_status",{...mine,wait:20});

if(now.allow===true){
  refund();
  await call("approval_complete",{...mine,outcome:"done"});
}else{
  if(now.state==="pending")now=await call("approval_cancel",mine);
  console.log("Not refunded. The request is "+now.state+".");
}
