// Detect Google Shopping feed price mismatches before Merchant Center does.
//   node examples/surfacesplit-feed-mismatch.mjs                built-in feed with one wrong price
//   node examples/surfacesplit-feed-mismatch.mjs feed.tsv 10    your tab-separated feed, first 10 products
// Exit code 1 means at least one product should leave the feed until its price is fixed.
import {readFileSync} from "node:fs";
import {connect,key} from "./client.mjs";
const call=connect("https://surfacesplit.ansinger.workers.dev/mcp",{"X-Gate-Key":process.env.GATE_WORKSPACE??key()});
const file=process.argv[2]??new URL("./data/feed.tsv",import.meta.url),limit=Math.min(Number(process.argv[3]??10),20);

const [head,...rows]=readFileSync(file,"utf8").trim().split(/\r?\n/).map(l=>l.split("\t"));
const known=["id","price","sale_price","availability"];
let wrong=0;
for(const row of rows.slice(0,limit)){
  const item=Object.fromEntries(head.map((h,i)=>[h.trim(),row[i]?.trim()]));
  const feed=Object.fromEntries(known.filter(k=>item[k]).map(k=>[k,item[k]]));
  const check=await call("surfacesplit_check",{url:item.link,feed});
  console.log(item.id+": "+check.verdict);
  for(const f of check.fields.filter(f=>f.result!=="match"))console.log("  "+f.field+": page "+(f.page??"states none")+", feed "+(f.feed??"states none"));
  if(check.suppress)wrong++;
}
console.log(wrong+" of "+Math.min(rows.length,limit)+" checked products should leave the feed until fixed.");
if(wrong)process.exitCode=1;
