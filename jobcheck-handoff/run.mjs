// Runs the whole handoff on one computer: three programs that only share an inbox per role. No person in between.
//   node run.mjs             a good patch, and a review that says so
//   node run.mjs negative    the reviewer finds a problem and signs that
//   node run.mjs other-key   the review is signed with another key than the one that confirmed it
//   node run.mjs changed     the patch changes on its way
//   node run.mjs <case> <run>   go on with a run that was interrupted
// Calls are labelled as tests. For real work: AFL_LIVE=1, and JOBCHECK_KEY=<64 hex characters, the same on every run>.
// License: MIT
import {execFileSync,spawn} from "node:child_process";
import {existsSync,mkdirSync,realpathSync,writeFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
const CASES=["good","negative","other-key","changed"],which=process.argv[2]??"good";
if(!CASES.includes(which))throw Error("Use: node run.mjs ["+CASES.join("|")+"]");
const here=dirname(realpathSync(fileURLToPath(import.meta.url))),data=join(here,"data"),roles=["requester","implementer","reviewer"];
if(!existsSync(join(here,"node_modules")))throw Error("Run npm install in "+here+" first.");
const {JOBCHECK_KEY,...shared}=process.env;
const env=role=>({...shared,HANDOFF_DATA:data,HANDOFF_CASE:which,...(role==="requester"&&JOBCHECK_KEY?{JOBCHECK_KEY}:{})});
for(const role of roles)for(const dir of [join(data,role),join(data,"inbox",role)])mkdirSync(dir,{recursive:true,mode:0o700});

// Node lets each role read only its own folder, its own inbox and the public keys. So no role can read another's private key or token.
// This guards against mistakes, not against a hostile program. On separate machines, or under separate accounts, you don't need it.
const allowed=role=>["--permission",
  ...["role.mjs","agents.mjs","package.json","node_modules/*","../examples/data/*"].map(f=>"--allow-fs-read="+join(here,f)),
  ...[join(data,role,"*"),join(data,"inbox",role,"*"),join(data,"known-keys.json")].map(f=>"--allow-fs-read="+f),
  ...[join(data,role,"*"),join(data,"inbox","*")].map(f=>"--allow-fs-write="+f),
  ...(process.allowedNodeEnvironmentFlags.has("--allow-net")?["--allow-net"]:[]),join(here,"role.mjs"),role];

// Once, by a person: collect the public keys. For real agents, get each key from its owner in a way you trust.
const keys=Object.fromEntries(roles.map(role=>[role,execFileSync(process.execPath,[...allowed(role),"key"],{env:env(role),encoding:"utf8"}).trim()]));
writeFileSync(join(data,"known-keys.json"),JSON.stringify(keys,null,1)+"\n");

const run=process.argv[3]??new Date().toISOString().replace(/\D/g,"").slice(0,14)+"-"+which;
console.log("run "+run+"\n");
const running=roles.map(role=>spawn(process.execPath,[...allowed(role),run],{env:env(role),stdio:"inherit"}));
// 3 means that a role stopped on purpose and told the others. After any other error, nobody should go on waiting.
const ended=code=>code===0||code===3;
const codes=await Promise.all(running.map(p=>new Promise(done=>p.on("exit",code=>{if(!ended(code))running.forEach(q=>q.kill());done(code)}))));
console.log("\nRecords, patch and events: "+join("data","requester",run));
if(!codes.every(ended))process.exitCode=1;
