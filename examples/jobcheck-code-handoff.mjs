// Hand a coding task to an agent when nobody knows the patch's fingerprint in advance.
//   node examples/jobcheck-code-handoff.mjs
// Both sides run here, with a real commit of this repository as the patch. Calls are labelled as tests.
// For real work: AFL_LIVE=1, and JOBCHECK_KEY=<64 hex characters, the same on every run> to keep your jobs together.
// Add a file name to keep everything needed to repeat the verdicts offline: node jobcheck-rules/replay.mjs <name>-work.json
import {createHash,generateKeyPairSync,sign,verify} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {connect} from "./client.mjs";
import {canonical} from "../jobcheck-rules/rules.mjs";
const call=connect("https://jobcheck.ansinger.workers.dev/mcp",process.env.JOBCHECK_KEY?{"X-Gate-Key":process.env.JOBCHECK_KEY}:{});
const sha256=data=>createHash("sha256").update(data).digest("hex");
const fingerprint=value=>sha256(canonical(value));
const agreed=value=>({type:"string",enum:[value]}); // a value that is known beforehand
const strict=properties=>({type:"object",additionalProperties:false,required:Object.keys(properties),properties});

// An agent with its own key. It confirms the terms it was given before it starts, and signs what it delivers.
// The first signature covers the job, the terms and the rules version. The second covers the job and the fingerprint of the result.
function agent(){
  const {publicKey,privateKey}=generateKeyPairSync("ed25519"),key=Buffer.from(publicKey.export({format:"jwk"}).x,"base64url").toString("hex");
  const text=(...lines)=>Buffer.from(lines.join("\n")),signed=message=>({key,signature:sign(null,message,privateKey).toString("hex")});
  // Verified with the key you know, never with the one in the record.
  const fits=(message,by)=>!!by?.signature&&verify(null,message,publicKey,Buffer.from(by.signature,"hex"));
  return {
    accept:({job,worker_token,expect,rules_version})=>call("jobcheck_accept",{job,token:worker_token,terms_sha256:fingerprint(expect),rules_version,
      ...signed(text("jobcheck-accept/v1",job,fingerprint(expect),rules_version))}),
    deliver:({job,worker_token},result)=>call("jobcheck_deliver",{job,token:worker_token,result,...signed(text("jobcheck-deliver/v1",job,fingerprint(result)))}),
    confirmed:r=>fits(text("jobcheck-accept/v1",r.job,r.terms_sha256,r.opened_rules_version),r.worker_accepted),
    delivered:r=>fits(text("jobcheck-deliver/v1",r.job,r.worker_reported?.sha256),r.worker_reported)};
}
const open=async expect=>({...await call("jobcheck_open",{expect}),expect});
const check=(job,result)=>call("jobcheck_check",{job:job.job,token:job.token,expect:job.expect,result});

// 1. Before the work: the source revision and the criteria are fixed, and so is the form of the evidence. The patch's fingerprint is only a named field.
//    description is not checked, but it is part of the terms and so of terms_sha256.
const source_revision="3b5f8c2c7ec346006c230a635a21f66a09a7b966";
const claim=description=>({...strict({claim:{type:"string",enum:["met","not_met"]},evidence:{type:"string"}}),description});
const workTerms={schema:strict({
  repository:agreed("https://github.com/Ansinger/agent-field-lab-examples"),
  source_revision:agreed(source_revision),
  patch_sha256:{type:"string",description:"SHA-256 of the exact bytes of the patch file, as lowercase hex."},
  criteria:strict({
    unclear_explained:claim("jobcheck.md says when an unrecognised deliverable is unclear, and from which version."),
    only_the_guide:claim("The patch changes jobcheck.md and no other file.")
  })
})};
const implementer=agent(),reviewer=agent();
const work=await open(workTerms);
await implementer.accept(work);

// 2. The implementer makes the patch. Only now does its fingerprint exist. The evidence package names it, and is registered before it is sent.
const patch=readFileSync(new URL("./data/code-handoff.patch",import.meta.url));
const lines=patch.toString().split("\n"),files=lines.filter(l=>l.startsWith("+++ ")).map(l=>l.slice(6));
const explained=lines.some(l=>l.startsWith("+")&&l.includes("0.4.2")&&l.includes("`unclear`")),alone=files.join()==="jobcheck.md";
const evidence={repository:"https://github.com/Ansinger/agent-field-lab-examples",source_revision,patch_sha256:sha256(patch),criteria:{
  unclear_explained:{claim:explained?"met":"not_met",evidence:"Searched the added lines for the version and the verdict."},
  only_the_guide:{claim:alone?"met":"not_met",evidence:"Files in the patch: "+files.join(", ")}
}};
await implementer.deliver(work,evidence);

// 3. The recipient puts in the fingerprint of the patch it received, not the one it was told. JobCheck never sees the patch.
//    If the patch is another one, the two packages differ and the verdict is unclear.
const receive=(evidence,patch)=>({...evidence,patch_sha256:sha256(patch)});
const received=receive(evidence,patch);
const workCheck=await check(work,received);
const w=workCheck.signed.record;
console.log("work:   "+workCheck.verdict+" ("+w.reasons.join(", ")+"), confirmed and signed by the implementer: "+(implementer.confirmed(w)&&implementer.delivered(w)));

// 4. Optional: a second job, if an independent reviewer has to show what it received. The record of the first job does not name who checked.
//    Its terms name the patch and the first job, and the reviewer confirms them with its own key once it has computed the same fingerprint.
const reviewTerms={schema:strict({reviewed_job:agreed(work.job),patch_sha256:agreed(received.patch_sha256),source_revision:agreed(source_revision),
  assessment:{type:"string",enum:["criteria_met","criteria_not_met","undecided"]},notes:{type:"string"}})};
const review=await open(reviewTerms);
if(sha256(patch)!==received.patch_sha256)throw Error("The reviewer received another patch. Do not confirm.");
await reviewer.accept(review);
const assessment={reviewed_job:work.job,patch_sha256:sha256(patch),source_revision,assessment:"criteria_met",notes:"Made-up assessment for this example."};
await reviewer.deliver(review,assessment);
const reviewCheck=await check(review,assessment);
const v=reviewCheck.signed.record;
console.log("review: "+reviewCheck.verdict+" ("+v.reasons.join(", ")+"), confirmed and signed by the reviewer: "+(reviewer.confirmed(v)&&reviewer.delivered(v)));

// 5. The same handoff, but another patch arrives than the one the implementer registered.
const other=await open(workTerms);
await implementer.deliver(other,evidence);
const otherCheck=await check(other,receive(evidence,Buffer.concat([patch,Buffer.from("\n")])));
console.log("another patch: "+otherCheck.verdict+" ("+otherCheck.signed.record.reasons.join(", ")+")");

if(process.argv[2])for(const [name,expect,result,{signed}] of [["work",workTerms,received,workCheck],["review",reviewTerms,assessment,reviewCheck]])
  writeFileSync(process.argv[2]+"-"+name+".json",JSON.stringify({expect,result,signed},null,1)+"\n");
if([workCheck,reviewCheck,otherCheck].map(x=>x.verdict).join()!=="pass,pass,unclear"||!implementer.confirmed(w)||!reviewer.confirmed(v)||!implementer.delivered(w)||!reviewer.delivered(v)||implementer.delivered(v))process.exitCode=1;
