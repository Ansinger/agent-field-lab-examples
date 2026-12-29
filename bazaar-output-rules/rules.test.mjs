import test from "node:test";
import assert from "node:assert/strict";
import {compare,fingerprint,group} from "./rules.mjs";
const listing=example=>({extensions:{bazaar:{schema:{properties:{output:{properties:{example}}}}}}});
const rule={type:"object",required:["city"],properties:{city:{type:"string"}}},frozen=fingerprint(rule),bytes=s=>new TextEncoder().encode(s);

test("groups listings by how much their rules say",()=>{
  assert.equal(group({}),"none");
  assert.equal(group(listing({type:"object"})),"none");
  assert.equal(group(listing({type:"object",properties:{city:{type:"string"}}})),"loose");
  assert.equal(group(listing(rule)),"required");
});
test("compares the served bytes and keeps three outcomes",()=>{
  const v=(body,more)=>{const r=compare({rule,frozen,body:bytes(body),...more});return r.verdict+" "+r.reason};
  assert.equal(v('{"city":"Utrecht"}'),"pass follows_rules");
  assert.equal(v('{"error":"timeout"}'),"fail breaks_rules");
  assert.equal(v("<html>"),"fail not_json");
  assert.equal(v('{"city":"Utr',{complete:false}),"unclear response_not_read_completely");
  assert.equal(v('{"city":"Utrecht"}',{frozen:"0".repeat(64)}),"unclear rule_changed");
  const broken={type:"object",required:["a"],properties:{a:{$ref:"#/nowhere"}}};
  assert.equal(compare({rule:broken,frozen:fingerprint(broken),body:bytes("{}")}).verdict,"unclear");
});
test("a loose rule accepts an unrelated answer, which is why the subset needs a required field",()=>{
  const loose={type:"object",properties:{city:{type:"string"}}};
  assert.equal(compare({rule:loose,frozen:fingerprint(loose),body:bytes('{"unrelated":1}')}).verdict,"pass");
});
