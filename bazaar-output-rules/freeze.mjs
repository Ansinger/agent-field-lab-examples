// Reads the public Bazaar list, prints the counts and writes subset.tsv: method, resource, fingerprint of its rules.
//   npm install && node freeze.mjs
import {writeFileSync} from "node:fs";
import {fingerprint,group,methodOf,ruleOf,sha256} from "./rules.mjs";
const LIST="https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources",SIZE=1000;
const listings=new Map(),started=new Date().toISOString();
for(let offset=0,total=1;offset<total;offset+=SIZE){
  const res=await fetch(`${LIST}?limit=${SIZE}&offset=${offset}`,{signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Error("The list answered "+res.status+" at offset "+offset);
  const page=await res.json();
  total=page.pagination.total;
  for(const l of page.items)listings.set(methodOf(l)+"\t"+l.resource,l);
}
const counts={none:0,loose:0,required:0},sites={none:new Set,loose:new Set,required:new Set},rows=[];
for(const [key,l] of listings){
  const g=group(l);
  counts[g]++;sites[g].add(new URL(l.resource).host);
  if(g==="required")rows.push(key+"\t"+fingerprint(ruleOf(l)));
}
const text=rows.sort().join("\n")+"\n";
writeFileSync(new URL("subset.tsv",import.meta.url),text);
console.log(JSON.stringify({started,listings:listings.size,counts,sites:Object.fromEntries(Object.entries(sites).map(([k,s])=>[k,s.size])),subset_sha256:sha256(text)},null,2));
