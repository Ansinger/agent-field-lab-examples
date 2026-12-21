// Detect breaking MCP schema changes before you deploy.
//   node examples/field-lab-schema-check.mjs                        built-in sample
//   node examples/field-lab-schema-check.mjs old.json new.json      two saved tools/list results
// In CI, save tools/list from the approved server once, then compare it with the new one on every build.
// Exit code 1 means a tool your agent calls would stop working. Exit code 2 means a person should look.
import {readFileSync} from "node:fs";
import {connect} from "./client.mjs";
const call=connect("https://agent-field-lab.ansinger.workers.dev/api/mcp?via=github");
const tools=file=>{const x=JSON.parse(readFileSync(file,"utf8"));return x.result?.tools??x.tools??x};

const text={type:"string"};
const [before,after]=process.argv.length>3?process.argv.slice(2,4).map(tools):[
  [{name:"search",inputSchema:{type:"object",properties:{q:text}}}],
  [{name:"search",inputSchema:{type:"object",properties:{q:text,region:text},required:["region"]}}]];

const result=await call("toolwatch_compare_mcp_schemas",{dependency:"my-mcp-server",previous:before,current:after});
console.log("Verdict:",result.verdict);
for(const c of result.changes??[])console.log(" -",typeof c==="string"?c:JSON.stringify(c));
process.exitCode=result.verdict==="breaking"?1:result.verdict==="review"?2:0;
