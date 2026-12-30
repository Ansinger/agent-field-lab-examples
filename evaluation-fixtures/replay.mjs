// Recomputes every observation from the fixture files. No network, no payment, nothing to install.
//   node replay.mjs           compares with observations.json, exit code 1 on any difference
//   node replay.mjs --write   rewrites observations.json
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
const file=p=>readFileSync(new URL(p,import.meta.url));
const digest=data=>"sha256:"+createHash("sha256").update(data).digest("hex");
// RFC 8785 for the plain JSON used here: sorted keys, no spaces, ECMAScript number and string output.
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":v!==null&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
const describe=path=>{const bytes=file(path),{id,version}=JSON.parse(bytes);return {id,version,digest:digest(bytes)}};

async function evaluate(committed,bytes,e){
  const comparator=await import(new URL(e.comparator,import.meta.url));
  const criteria=e.criteria&&describe(e.criteria);
  const result=!committed?{outcome:"not_evaluated",reasons:["no_criteria_agreed"]}
    :!criteria?{outcome:"undetermined",reasons:["criteria_unavailable"]}
    :criteria.digest!==committed?{outcome:"undetermined",reasons:["criteria_differ_from_commitment"]}
    :comparator.compare(JSON.parse(file(e.criteria)),JSON.parse(bytes));
  return {by:e.by,at:e.at,artifact_bytes_digest:digest(bytes),criteria_supplied:criteria,
    comparator:{id:comparator.id,version:comparator.version,digest:digest(file(e.comparator))},...result};
}

function semantic(path,value){
  const ref=JSON.parse(file(path)),rate=Number(value.rate);
  const comparable=value.pair===ref.pair&&value.observed_at===ref.observed_at&&Number.isFinite(rate);
  return {outcome:!comparable?"undetermined":Math.abs(rate-ref.rate)<=ref.tolerance?"correct":"incorrect",
    delivered_rate:value.rate??null,reference:{id:ref.id,digest:digest(file(path)),observed_at:ref.observed_at,rate:ref.rate,tolerance:ref.tolerance}};
}

async function observe(name){
  const dir="cases/"+name+"/",c=JSON.parse(file(dir+"case.json")),original=file(dir+"original.json"),recovered=file(dir+"recovered.json");
  if(digest(original)!==c.original_bytes_digest)throw Error(name+": original.json is not the file this case was made with");
  const o={bytes_digest:digest(original),canonical_digest:digest(canonical(JSON.parse(original)))};
  const r={bytes_digest:digest(recovered),canonical_digest:digest(canonical(JSON.parse(recovered)))};
  const evaluations=[];
  for(const e of c.evaluations)evaluations.push(await evaluate(c.commitment.criteria_digest,recovered,e));
  const last=evaluations.at(-1),a=c.adjudication;
  return {case:name,
    settlement:{outcome:"not_observed",reason:"synthetic_fixture"},
    delivery_integrity:{original:o,recovered:r,byte_identical:o.bytes_digest===r.bytes_digest,canonical_identical:o.canonical_digest===r.canonical_digest},
    agreement_compliance:{criteria_digest_committed:c.commitment.criteria_digest,committed_at:c.commitment.at,evaluations,
      evaluations_agree:new Set(evaluations.map(e=>e.outcome)).size===1,
      adjudication:a&&{...a,evaluation_digests:evaluations.map(e=>digest(canonical(e)))},
      effective:a?{outcome:a.outcome,decided_by:a.by}:{outcome:last.outcome,decided_by:last.by}},
    semantic_correctness:semantic(c.reference,JSON.parse(recovered))};
}

const cases=[];
for(const name of readdirSync(new URL("cases/",import.meta.url)).sort())cases.push(await observe(name));
const text=JSON.stringify({format:"evaluation-fixtures/1",canonicalization:"RFC 8785",cases},null,2)+"\n";
if(process.argv.includes("--write"))writeFileSync(new URL("observations.json",import.meta.url),text);
const same=file("observations.json").equals(Buffer.from(text));
for(const c of cases)console.log([c.case,"bytes "+(c.delivery_integrity.byte_identical?"same":"differ"),"canonical "+(c.delivery_integrity.canonical_identical?"same":"differ"),
  "agreement "+c.agreement_compliance.evaluations.map(e=>e.outcome).join(" then ")+(c.agreement_compliance.adjudication?", person: "+c.agreement_compliance.effective.outcome:""),"content "+c.semantic_correctness.outcome].join(" | "));
console.log(same?"All observations match observations.json":"DIFFERENT from observations.json",digest(file("observations.json")));
process.exitCode=same?0:1;
