// Audit a website for AI agent accessibility.
//   node examples/agentready-site-audit.mjs yoursite.com 70      site, lowest score you accept
// Exit code 1 means the site scored below that, so this can run after each release.
import {connect} from "./client.mjs";
const call=connect("https://approvalgate.ansinger.workers.dev/mcp/agentready");
const site=process.argv[2]??"example.com",minimum=Number(process.argv[3]??0);

const report=await call("agentready_scan",{url:site});
console.log(report.origin+" scores "+report.score+" of 100, grade "+report.grade);
console.log(report.fixes.length?"Fix these first:":"Nothing to fix.");
for(const fix of report.fixes.slice(0,5))console.log(" - "+fix);
if(report.score<minimum)process.exitCode=1;
