// Check that a paid call returned what you agreed, not just HTTP 200.
//   node examples/jobcheck-paid-call.mjs
// The seller is made up and no money moves. Only the buyer calls JobCheck, so this works with any seller.
import {connect} from "./client.mjs";
const call=connect("https://jobcheck.ansinger.workers.dev/mcp");
const expect={fields:["city","temp_c"]};

// Each answer is what a seller could send back with HTTP 200 after it was paid.
const answers=[
  ["as agreed",{city:"Utrecht",temp_c:4.5}],
  ["a field is missing",{city:"Utrecht"}],
  ["an error with status 200",{error:"upstream timeout"}]
];

const verdicts=[];
for(const [what,result] of answers){
  // Before paying: fix what must come back.
  const {job,token}=await call("jobcheck_open",{expect});
  // After paying: compare what came back. Only pass is a pass.
  const {verdict,signed}=await call("jobcheck_check",{job,token,expect,result});
  console.log(what+": "+verdict+" ("+signed.record.reasons.join(", ")+")");
  verdicts.push(verdict);
}
if(verdicts.join()!=="pass,fail,fail")process.exitCode=1;
