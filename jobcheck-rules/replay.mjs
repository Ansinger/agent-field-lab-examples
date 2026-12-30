// Repeat a JobCheck verdict from its signed record and the inputs you kept.
//   node jobcheck-rules/replay.mjs                  the samples in this folder
//   node jobcheck-rules/replay.mjs my-job.json      your own: {"expect":{...},"result":...,"signed":{...}}
// "result" is exactly what you sent to check. For a file agreed by sha256, or a job without a result, leave it out.
// Nothing is sent. Exit code 1 if anything differs.
// License: MIT
import {createHash,createPublicKey,verify} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {canonical,hostOf,rulesFor,RULE_SETS} from "./rules.mjs";

// From https://jobcheck.ansinger.workers.dev/.well-known/jobcheck-key.json on 30 December 2026.
const KEY="3dee8b353ca95863da3465d1207d7f08e7b7222631692d26a81f3e1f57b9ecf1";
const publicKey=createPublicKey({key:{kty:"OKP",crv:"Ed25519",x:Buffer.from(KEY,"hex").toString("base64url")},format:"jwk"});
const fingerprint=v=>createHash("sha256").update(typeof v==="string"?v:canonical(v)).digest("hex");

export function replay({expect,result,signed}){
  const r=signed.record,worker=r.worker_reported,reported=r.hirer_reported,lines=[];
  const line=(name,ok,note="")=>lines.push({name,ok,note});
  line("signature",verify(null,Buffer.from("jobcheck/v1\n"+canonical(r)),publicKey,Buffer.from(signed.signature,"hex")));
  line("terms",fingerprint(expect)===r.terms_sha256);
  // Since 0.3.0 the record names what the fingerprint covers. Only what JobCheck observed can be compared with the kept input.
  const form=typeof result==="string"?"utf8_text":"rfc8785_json";
  if(result!==undefined)line("result",fingerprint(result)===reported.sha256&&(reported.representation_source!=="observed"||reported.representation===form),
    reported.representation?reported.representation+", "+reported.representation_source:"");
  else line("result",reported.outcome!=="result"||expect.sha256!==undefined,"nothing to compare: only a fingerprint or no result was reported");
  const version=rulesFor(expect),read=r.source;
  // The source itself is not read again. The replay takes what the record says about it, and checks that it is the agreed one.
  if(read)line("source",read.host===hostOf(expect.source.url)&&canonical(read.within??null)===canonical(expect.source.within??null),read.host+" said "+JSON.stringify(read.value)+", as recorded");
  if(r.rules_version!==version)line("verdict",false,"the record names rules_version "+(r.rules_version??"none")+", these terms need version "+version);
  else{
    const seen=read&&(read.value===null?{problem:r.reasons.at(-1)}:{value:read.value});
    const again=RULE_SETS[version]({delivered_sha256:worker?.sha256??null,delivered_at:worker?.at??null},expect,
      {outcome:reported.outcome,body:result,sha256:reported.sha256,received_sha256:reported.sha256},r.first_check?.decided_at??r.decided_at,seen);
    // first_check holds what came before a person's decision, or before an unavailable source was tried again.
    const person=r.decided_by==="person",stated=person?r.first_check?.verdict??r.verdict:r.verdict;
    if(again.lookup)line("verdict",false,"the record does not say what the source said");
    else line("verdict",again.verdict===stated&&(!read||canonical(read.delivered)===canonical(again.delivered??null))&&canonical(again.reasons)===canonical(r.reasons),
      again.verdict+" ("+again.reasons.join(", ")+")"+(again.details.length?": "+again.details.join("; "):"")+(person?". A person then decided "+r.verdict:r.first_check?". The first try was "+r.first_check.verdict:""));
  }
  return lines;
}

const folder=new URL("./samples/",import.meta.url);
const files=process.argv.length>2?process.argv.slice(2):readdirSync(folder).sort().map(f=>new URL(f,folder));
for(const f of files){
  console.log(String(f).split("/").pop());
  for(const {name,ok,note} of replay(JSON.parse(readFileSync(f,"utf8")))){
    console.log("  "+(ok?"same     ":"DIFFERENT")+" "+name+(note?"  "+note:""));
    if(!ok)process.exitCode=1;
  }
}
