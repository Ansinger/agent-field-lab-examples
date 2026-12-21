// Stop an agent that repeats itself indefinitely.
//   node examples/loopbreaker-stop-runaway.mjs
// The agent below never notices that its tool keeps failing. It sends one beat before each attempt, and LoopBreaker
// answers slow, then stop. The count lives outside the process, so sub-agents with the same key share it.
import {connect,key} from "./client.mjs";
const call=connect("https://loopbreaker.ansinger.workers.dev/mcp",{"X-Gate-Key":process.env.GATE_WORKSPACE??key()});
const action="fetch_invoice:id=1187";
const brokenTool=()=>{throw Error("invoice service unavailable")};

let attempts=0,outcome;
while(true){
  const beat=await call("loop_beat",{action,...(outcome?{outcome}:{})});
  console.log("Before attempt "+(attempts+1)+": "+beat.verdict+" ("+beat.reason+")");
  if(!beat.allow&&beat.verdict==="stop")break;
  // On slow, a real agent waits retry_after seconds. The example goes on, to reach the stop sooner.
  if(++attempts>=20)throw Error("LoopBreaker never stopped the loop");
  try{brokenTool();outcome="ok"}catch{outcome="error"}
}
console.log("Stopped after "+attempts+" attempts. Tell a person instead of trying again.");
