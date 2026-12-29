// Which Bazaar listings publish rules for their output, and does a served response follow them?
import {createHash} from "node:crypto";
import Ajv from "ajv/dist/2020.js";

const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const canonical=v=>Array.isArray(v)?"["+v.map(canonical).join(",")+"]":isObj(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}":JSON.stringify(v);
export const sha256=data=>createHash("sha256").update(data).digest("hex");
export const fingerprint=v=>sha256(canonical(v));

// The rules for the response body sit under "example", because the listing's schema describes its own info object.
export const ruleOf=listing=>listing.extensions?.bazaar?.schema?.properties?.output?.properties?.example;
export const methodOf=listing=>listing.extensions?.bazaar?.info?.input?.method??"";

// "none": no rules beyond a bare type. "loose": rules, but no required top-level field. "required": at least one.
export function group(listing){
  const r=ruleOf(listing);
  if(!isObj(r))return "none";
  if(Array.isArray(r.required)&&r.required.length)return "required";
  const some=isObj(r.properties)&&Object.keys(r.properties).length||r.items||r.required||r.anyOf||r.oneOf||r.allOf||r.const!==undefined||r.enum;
  return some?"loose":"none";
}

// body: the exact bytes that were served. frozen: the rule's fingerprint from before the purchase.
export function compare({rule,frozen,body,complete=true}){
  const out=(verdict,reason)=>({verdict,reason,body_sha256:sha256(body)});
  if(fingerprint(rule)!==frozen)return out("unclear","rule_changed");
  if(!complete)return out("unclear","response_not_read_completely");
  let check;
  // No format checks: listings use the word "format" loosely.
  try{check=new Ajv({strict:false,validateFormats:false,logger:false}).compile(rule)}catch{return out("unclear","rule_not_usable")}
  let value;
  try{value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body))}catch{return out("fail","not_json")}
  return check(value)?out("pass","follows_rules"):out("fail","breaks_rules");
}
