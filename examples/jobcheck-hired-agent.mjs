// Check what another agent delivered before you use it or pay for it.
//   node examples/jobcheck-hired-agent.mjs
// One agent hires another for a weather report. Both sides run here, with made-up data.
import {connect} from "./client.mjs";
const call=connect("https://jobcheck.ansinger.workers.dev/mcp");
const expect={fields:["city","temp_c"]};

async function hire(result){
  // The hiring agent agrees what must arrive. It keeps token and sends job, expect and worker_token with the task.
  const {job,token,worker_token}=await call("jobcheck_open",{expect});
  // The hired agent registers its result just before it sends it.
  await call("jobcheck_deliver",{job,token:worker_token,result});
  // The hiring agent checks what arrived. Only pass is a pass. On unclear, send ask_url to your own person.
  const check=await call("jobcheck_check",{job,token,expect,result});
  console.log(JSON.stringify(result)+"\n  "+check.verdict+", "+(check.verdict==="pass"?"accept it":"do not use it"));
  return check.verdict;
}

const verdicts=[await hire({city:"Utrecht",temp_c:4.5}),await hire({city:"Utrecht"})];
if(verdicts.join()!=="pass,fail")process.exitCode=1;
