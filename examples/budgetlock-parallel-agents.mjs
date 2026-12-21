// Stop parallel agents from exceeding a shared budget.
//   node examples/budgetlock-parallel-agents.mjs
// Five agents start at the same moment. Each wants 30 units from a shared 100. Each one holds its units before it
// works, so only three run. Units are counters: no money moves.
import {connect,key} from "./client.mjs";
// Give every agent the same private key. Keep it in the client's headers, never in a prompt.
const call=connect("https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github",{"X-Lab-Key":process.env.LAB_WORKSPACE??key()});
const budget="nightly-"+key(4);
let spent=0;

async function agent(name){
  const id={budget,request:name};
  const hold=await call("budgetlock_reserve_units",{...id,capacity:100,amount:30});
  if(hold.state!=="held")return name+": "+hold.state+", so it does nothing";
  try{
    await new Promise(r=>setTimeout(r,50)); // The paid work goes here.
    spent+=30;
  }catch(e){
    await call("budgetlock_release_reservation",id); // The work failed, so the units go back.
    throw e;
  }
  const done=await call("budgetlock_commit_reservation",id);
  return name+": worked, "+done.remaining+" units left";
}
const lines=await Promise.all([1,2,3,4,5].map(n=>agent("agent-"+n)));
console.log(lines.join("\n"));
console.log("Spent "+spent+" of 100.");
if(spent>100)process.exitCode=1;
