// One agent of the handoff. Start each role as its own program, with its own private folder and key.
//   node role.mjs <requester|implementer|reviewer> key     make the role's key if it has none, and print the public key
//   node role.mjs <requester|implementer|reviewer> <run>   do this role's part of one run
// If a role stops halfway, start it again with the same run. It continues after the last step it finished.
// License: MIT
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync,appendFileSync} from "node:fs";
import {join} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {JobCheck,fingerprint,verifyAcceptance,verifyDelivery} from "@agent-field-lab/jobcheck";
import {workTerms,reviewTerms,implement,review} from "./agents.mjs";

const [role,run]=process.argv.slice(2),ROLES=["requester","implementer","reviewer"];
if(!ROLES.includes(role)||!/^[\w-]{1,64}$/.test(run??""))throw Error("Use: node role.mjs <"+ROLES.join("|")+"> <key|run>");
const data=process.env.HANDOFF_DATA??"data",home=join(data,role),mine=join(home,run);
const WAIT=Number(process.env.HANDOFF_WAIT_MINUTES??120)*60_000,test=process.env.AFL_LIVE!=="1";
const read=file=>JSON.parse(readFileSync(file,"utf8"));
// Written in this role's own folder and then moved, so nobody ever reads half a file.
const write=(file,value)=>{const part=join(home,process.pid+".part");writeFileSync(part,JSON.stringify(value,null,1)+"\n",{mode:0o600});renameSync(part,file)};

// ---- This role's own key. The private half never leaves its folder.
async function ownKeys(){
  const file=join(home,"key.json");
  if(!existsSync(file)){
    mkdirSync(home,{recursive:true,mode:0o700});
    const k=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
    write(file,{public:await crypto.subtle.exportKey("jwk",k.publicKey),private:await crypto.subtle.exportKey("jwk",k.privateKey)});
  }
  const k=read(file);
  return {publicKey:await crypto.subtle.importKey("jwk",k.public,"Ed25519",true,["verify"]),privateKey:await crypto.subtle.importKey("jwk",k.private,"Ed25519",false,["sign"])};
}
const keys=await ownKeys();
if(run==="key"){console.log(Buffer.from(await crypto.subtle.exportKey("raw",keys.publicKey)).toString("hex"));process.exit()}
mkdirSync(mine,{recursive:true,mode:0o700});

// ---- Events that are kept. No tokens or keys go in, so you can share events.jsonl.
const note=(event,more={})=>{appendFileSync(join(mine,"events.jsonl"),JSON.stringify({at:new Date().toISOString(),role,event,...more})+"\n");console.log(role.padEnd(12)+event+(more.verdict?" "+more.verdict+" ("+more.reasons.join(", ")+")":more.reason?": "+more.reason:""))};
// A finished step is kept and never done twice. JobCheck accepts the same call again, so a retry after a lost answer is safe.
async function step(name,action,about=()=>({})){
  const file=join(mine,name+".json");
  if(existsSync(file))return read(file);
  for(let attempt=1;;attempt++)try{
    const value=await action()??null;
    write(file,value);note(name,about(value));
    return value;
  }catch(e){
    if(attempt===4||e.status&&e.status!==429&&e.status<500)throw e;
    await sleep(attempt*5000);
  }
}

// ---- The exchange: one inbox per role. Between machines, replace these two functions with your own queue, bucket or A2A.
//      Nobody has to trust the exchange: each role checks what it received. But an offer holds that role's token, so only that role may read its inbox.
const send=(to,name,message)=>step("send-"+name,()=>{const box=join(data,"inbox",to,run);mkdirSync(box,{recursive:true});write(join(box,name+".json"),message)});
async function receive(name){
  const file=join(data,"inbox",role,run,name+".json"),until=Date.now()+WAIT;
  while(!existsSync(file)){
    if(Date.now()>until)throw Error(role+": "+name+" did not arrive. Start this role again with the same run to go on waiting.");
    await sleep(500);
  }
  const message=read(file);
  if(message.stop){note("stopped",{reason:message.stop});process.exit(3)}
  return message;
}
// Tell the others why you stop, so that nobody waits for nothing.
const stop=async(reason,...others)=>{for(const [to,name] of others)await send(to,name,{stop:reason});note("stopped",{reason});process.exit(3)};
// The names of the checks that did not hold.
const failing=checks=>Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);

// Everyone's public key, put here by a person beforehand. Never taken from a record or a message.
const known=read(join(data,"known-keys.json"));
// JOBCHECK_KEY keeps your jobs together. Only the requester needs it.
const check=new JobCheck({url:"https://jobcheck.ansinger.workers.dev",test,...(process.env.JOBCHECK_KEY?{key:process.env.JOBCHECK_KEY}:{})});
const verdictOf=v=>({job:v.signed.record.job,verdict:v.verdict,reasons:v.signed.record.reasons,result_sha256:v.signed.record.worker_reported?.sha256});
// JobCheck's signature, and one key that you already know for both the confirmation and the delivery.
const authentic=async(signed,key)=>({
  service_signature:await check.verify(signed),
  terms_confirmed_with_known_key:await verifyAcceptance(signed.record,key),
  delivery_signed_with_known_key:await verifyDelivery(signed.record,key)
});

const parts={
  async requester(){
    // The work
    const work=await step("open-work",()=>check.open(workTerms),j=>({job:j.job}));
    await send("implementer","work-offer",{offer:work.offer});
    const got=await receive("work-result"),patch=Buffer.from(got.patch,"base64");
    // The fingerprint of the patch that arrived, not the one it was told.
    const received={...got.evidence,patch_sha256:await fingerprint(patch)};
    const w=await step("check-work",()=>check.check(work,{result:received}),verdictOf);
    write(join(mine,"work.json"),{expect:workTerms,result:received,signed:w.signed});writeFileSync(join(mine,"received.patch"),patch);
    const bad=failing({agreed_form:w.verdict==="pass",...await authentic(w.signed,known.implementer)});
    if(bad.length)await stop("The work was not accepted for review: "+bad.join(", "),["reviewer","review-offer"]);

    // The review, as a second job. Its terms name the first job, the patch and the revision.
    const subject={reviewed_job:work.job,patch_sha256:received.patch_sha256,source_revision:workTerms.schema.properties.source_revision.enum[0]};
    const expect=reviewTerms(subject),second=await step("open-review",()=>check.open(expect),j=>({job:j.job}));
    await send("reviewer","review-offer",{offer:second.offer,patch:got.patch,work:{expect:workTerms,result:received,signed:w.signed}});
    const {assessment}=await receive("review-result");
    const r=await step("check-review",()=>check.check(second,{result:assessment}),verdictOf);
    write(join(mine,"review.json"),{expect,result:assessment,signed:r.signed});

    // Four separate questions. A valid signature, the agreed form, the conclusion and the decision are not the same thing.
    const signatures={...await authentic(r.signed,known.reviewer),
      signed_result_is_this_assessment:await fingerprint(assessment)===r.signed.record.worker_reported?.sha256};
    const assignment=Object.fromEntries(Object.entries(subject).map(([k,v])=>[k,assessment[k]===v]));
    const broken=failing({...signatures,...assignment,agreed_form:r.verdict==="pass"});
    const decision=broken.length?"do not use this review: "+broken.join(", "):
      assessment.conclusion==="criteria_met"?"ready for the person who decides":"do not adopt the patch: "+assessment.conclusion;
    await step("outcome",()=>({signatures,assignment,form:r.verdict,conclusion:assessment.conclusion,decision}),o=>o);
    console.log("\nsignatures and assignment: "+(failing({...signatures,...assignment}).map(c=>"failed "+c).join(", ")||"all as expected")+"\nagreed form:               "+r.verdict+"\nreviewer's conclusion:     "+assessment.conclusion+"\nresult:                    "+decision);
  },

  async implementer(){
    const {offer}=await receive("work-offer");
    await step("confirm-terms",()=>check.accept(offer,keys),()=>({job:offer.job}));
    const made=await step("make-patch",async()=>{const {patch,evidence}=await implement(offer.expect);return {patch:patch.toString("base64"),evidence}},m=>({patch_sha256:m.evidence.patch_sha256}));
    await step("sign-delivery",()=>check.deliver(offer,made.evidence,keys),()=>({job:offer.job}));
    // For the run "changed": one extra line end arrives.
    if(process.env.HANDOFF_CASE==="changed")made.patch=Buffer.concat([Buffer.from(made.patch,"base64"),Buffer.from("\n")]).toString("base64");
    await send("requester","work-result",made);
  },

  async reviewer(){
    const {offer,patch:encoded,work}=await receive("review-offer"),patch=Buffer.from(encoded,"base64");
    // Before it confirms anything, the reviewer checks for itself that this patch belongs to the work it is asked to review.
    const record=work.signed.record,patch_sha256=await fingerprint(patch),{source_revision}=work.result;
    const bad=failing({...await authentic(work.signed,known.implementer),
      work_passed:record.verdict==="pass",
      terms_of_the_work:await fingerprint(work.expect)===record.terms_sha256,
      result_of_the_work:await fingerprint(work.result)===record.worker_reported?.sha256,
      patch_of_the_work:work.result.patch_sha256===patch_sha256,
      review_names_this_work:await fingerprint(offer.expect)===await fingerprint(reviewTerms({reviewed_job:record.job,patch_sha256,source_revision}))});
    if(bad.length)await stop("The reviewer did not take the assignment: "+bad.join(", "),["requester","review-result"]);
    await step("confirm-terms",()=>check.accept(offer,keys),()=>({job:offer.job}));
    const assessment=await step("review-patch",async()=>({reviewed_job:record.job,patch_sha256,source_revision,...await review(patch)}),a=>({patch_sha256,conclusion:a.conclusion}));
    // For the run "other-key": a valid signature, but not with the key that confirmed the terms.
    const signer=process.env.HANDOFF_CASE==="other-key"?await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]):keys;
    await step("sign-delivery",()=>check.deliver(offer,assessment,signer),()=>({job:offer.job}));
    await send("requester","review-result",{assessment});
  }
};
await parts[role]();
