// The checking rules of JobCheck. Version 1 is used since service version 0.2.0. Version 2, since 0.5.0, is only for a job that names a source.
// decide() is version 1 and decideWithSource() version 2. Both give the verdict and reasons. Nothing here calls a service.
// License: MIT

const isObj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
// The service answers a refused request with HTTP 400. Here it is an error with the same details.
const need=(ok,code,status,extra)=>{if(!ok)throw Object.assign(new Error(code+": "+extra.field+". "+extra.hint),{code,status,...extra})};

// JSON with sorted keys and no spaces.
export function canonical(v){
  if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
  if(isObj(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
  return JSON.stringify(v);
}

// Parse a body given as a JSON value or as text. Text that parses as JSON is treated as JSON.
function parseBody(body){
  if(typeof body!=="string")return {json:true,value:body};
  const t=body.trim();
  if(!t)return {json:false,value:""};
  try{return {json:true,value:JSON.parse(t)}}catch{return {json:false,value:body}}
}

const filled=v=>v!==undefined&&v!==null&&v!==false&&v!==""&&!(Array.isArray(v)&&!v.length)&&!(kind(v)==="object"&&!Object.keys(v).length);

// An error wrapped in a success status: {"success":false}, {"ok":false}, {"status":"error"}, a non-empty error or errors.
function wrappedError(b){
  if(!b.json)return /^\s*(error|internal server error|exception|traceback|forbidden|unauthorized|bad request|service unavailable)\b/i.test(String(b.value))?"text body starts with an error":null;
  const v=b.value;
  if(kind(v)!=="object")return null;
  if(v.success===false)return "success is false";
  if(v.ok===false)return "ok is false";
  if(typeof v.status==="string"&&/^(error|failed|failure|fail)$/i.test(v.status))return "status is "+v.status;
  if(filled(v.error))return "error field is set";
  if(Array.isArray(v.errors)&&v.errors.length)return "errors is not empty";
  return null;
}

// ---- Version 2: which address may be a source, and how a value is found in an answer.
const MAX_TEXT=100;
// A public name: at least two labels and a last label that is not a number. That excludes every IPv4 and IPv6 form after URL parsing.
const HOST=/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/;
const PRIVATE=/(^|\.)(localhost|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/;

// Why this address may not be read, or null.
export function urlProblem(s){
  if(typeof s!=="string"||s.length>500||!/^https:\/\/[\x21-\x7e]+$/.test(s))return "A public https address of up to 500 characters, without spaces.";
  let u;try{u=new URL(s)}catch{return "Not a valid address."}
  if(u.username||u.password)return "No user name or password in the address. The other agent sees it.";
  if(u.port)return "Only the standard https port.";
  if(u.hash)return "No # part. A server never sees it.";
  if(!HOST.test(u.hostname)||PRIVATE.test(u.hostname))return "A public host name, not an IP address or an internal name.";
  return null;
}
export const hostOf=s=>new URL(s).hostname;

// Steps through own fields and list positions only: "rates.USD" or "data.0.value".
export const dig=(v,path)=>path.split(".").reduce((o,k)=>
  Array.isArray(o)?/^(0|[1-9]\d{0,5})$/.test(k)?o[Number(k)]:undefined:isObj(o)&&Object.hasOwn(o,k)?o[k]:undefined,v);
// The only values that are compared and recorded. A number that JSON cannot carry exactly is none of them.
export const plain=v=>typeof v==="boolean"||typeof v==="number"&&Math.abs(v)<=Number.MAX_SAFE_INTEGER||typeof v==="string"&&v.trim()!==""&&v.length<=MAX_TEXT;

// Part of every signed record. Raise it whenever the same terms and result could get another verdict.
export const RULES_VERSION=1;
// Only a job that names a source uses version 2.
export const rulesFor=expect=>expect.source===undefined?RULES_VERSION:2;

export const example={expect:{schema:{type:"object",required:["city","temp_c"],properties:{city:{type:"string"},temp_c:{type:"number"}}}}};
const TYPES=["object","array","string","number","integer","boolean","null"];
const RULES=["type","properties","required","items","enum","additionalProperties"];
const NOTES=["$schema","$id","title","description","examples","default"];
const MAX_NODES=200,MAX_DEPTH=8,MAX_FOUND=20;
const kind=v=>v===null?"null":Array.isArray(v)?"array":typeof v;
const strings=(v,max)=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.every(x=>typeof x==="string"&&x.length>0&&x.length<=200);
const bad=(ok,field,hint)=>need(ok,"invalid_field",400,{field,hint,example});

// A rule we cannot check is refused when the job is opened. Ignoring it would turn an unchecked rule into a pass.
function validSchema(schema){
  let nodes=0;
  const walk=(s,path,depth)=>{
    bad(isObj(s),path,"Must be a JSON Schema object.");
    bad(++nodes<=MAX_NODES&&depth<=MAX_DEPTH,path,"The schema is too large. Up to "+MAX_NODES+" nodes and "+MAX_DEPTH+" levels.");
    for(const k of Object.keys(s))bad(RULES.includes(k)||NOTES.includes(k),path+"."+k,"This rule is not checked, so it cannot be agreed. Supported: "+RULES.join(", ")+".");
    if(s.type!==undefined)bad([s.type].flat().length>0&&[s.type].flat().every(t=>TYPES.includes(t)),path+".type","One or more of "+TYPES.join(", ")+".");
    if(s.required!==undefined)bad(Array.isArray(s.required)&&s.required.every(k=>typeof k==="string"),path+".required","A list of property names.");
    if(s.enum!==undefined)bad(Array.isArray(s.enum)&&s.enum.length>0&&s.enum.every(v=>!isObj(v)&&!Array.isArray(v)),path+".enum","A list of plain values.");
    if(s.additionalProperties!==undefined)bad(typeof s.additionalProperties==="boolean",path+".additionalProperties","true or false.");
    if(s.properties!==undefined){
      bad(isObj(s.properties),path+".properties","An object of schemas.");
      for(const [k,p] of Object.entries(s.properties))walk(p,path+"."+k,depth+1);
    }
    if(s.items!==undefined)walk(s.items,path+".items",depth+1);
  };
  walk(schema,"expect.schema",0);
  bad(RULES.some(k=>schema[k]!==undefined),"expect.schema","The schema has no rule to check.");
}

const PATH=/^[^.\s]{1,100}(\.[^.\s]{1,100}){0,9}$/;
// The source: where to read, which value there, which value in the result, and how far apart they may be. Without within they must be equal.
function validSource(s){
  bad(isObj(s),"expect.source","An object with url, value and field, and optionally within.");
  for(const k of Object.keys(s))bad(["url","value","field","within"].includes(k),"expect.source."+k,"Allowed fields: url, value, field, within.");
  const wrong=urlProblem(s.url);
  bad(!wrong,"expect.source.url",wrong);
  for(const k of ["value","field"])bad(typeof s[k]==="string"&&PATH.test(s[k]),"expect.source."+k,"The place of one value, with dots, such as rates.USD or data.0.value. Up to 10 steps.");
  if(s.within===undefined)return;
  bad(isObj(s.within)&&Object.keys(s.within).length===1,"expect.source.within","Either percent or amount.");
  const [[k,n]]=Object.entries(s.within);
  bad(k==="percent"||k==="amount","expect.source.within."+k,"Either percent or amount.");
  bad(typeof n==="number"&&n>0&&n<=(k==="percent"?100:Number.MAX_SAFE_INTEGER),"expect.source.within."+k,k==="percent"?"Above 0 and at most 100, as a percentage of the source's value.":"A number above 0, in the unit of the source's value.");
}
// What the hiring agent expects: at most one of fields, schema or sha256, plus an optional source and deadline.
export function validExpect(e){
  bad(isObj(e),"expect","State what you expect: fields, schema or sha256, and optionally a source and a deadline.");
  for(const k of Object.keys(e))bad(["fields","schema","sha256","source","deadline"].includes(k),"expect."+k,"Allowed fields: fields, schema, sha256, source, deadline.");
  const content=["fields","schema","sha256"].filter(k=>e[k]!==undefined);
  bad(content.length<=1,"expect","Send only one of fields, schema or sha256.");
  bad(content.length||e.source!==undefined||e.deadline!==undefined,"expect","State at least one of fields, schema, sha256, source or deadline.");
  bad(e.source===undefined||e.sha256===undefined,"expect.source","Not together with sha256, because JobCheck never sees that file.");
  if(e.fields!==undefined)bad(strings(e.fields,50),"expect.fields","1 to 50 field names. Use a dot for a nested field, such as address.city.");
  if(e.sha256!==undefined)bad(typeof e.sha256==="string"&&/^[a-f0-9]{64}$/.test(e.sha256),"expect.sha256","The SHA-256 of the exact file bytes as 64 lowercase hex characters.");
  if(e.schema!==undefined)validSchema(e.schema);
  if(e.source!==undefined)validSource(e.source);
  if(e.deadline!==undefined)bad(Number.isSafeInteger(e.deadline)&&e.deadline>0,"expect.deadline","Unix time in seconds.");
  return e;
}

function schemaProblems(schema,value){
  const found=[];
  const walk=(s,v,path)=>{
    if(found.length>=MAX_FOUND)return;
    const types=s.type===undefined?null:[s.type].flat();
    if(types&&!types.some(t=>t==="integer"?Number.isInteger(v):t===(kind(v)))){found.push(path+": expected "+types.join(" or ")+", got "+kind(v));return}
    if(s.enum&&!s.enum.includes(v))found.push(path+": not one of the agreed values");
    if(kind(v)==="object"){
      for(const k of s.required??[])if(!Object.hasOwn(v,k))found.push(path+"."+k+": missing");
      for(const k of Object.keys(v)){
        if(s.properties&&Object.hasOwn(s.properties,k))walk(s.properties[k],v[k],path+"."+k);
        else if(s.additionalProperties===false)found.push(path+": has a field that was not agreed");
      }
    }
    if(Array.isArray(v)&&s.items)v.forEach((x,i)=>walk(s.items,x,path+"["+i+"]"));
  };
  walk(schema,value,"$");
  return found.slice(0,MAX_FOUND);
}
const at=(v,path)=>path.split(".").reduce((o,k)=>isObj(o)&&Object.hasOwn(o,k)?o[k]:undefined,v);

// Compare a result with what was agreed. Returns {verdict,code,details}. details can name fields and is never stored.
export function content(expect,sub){
  if(expect.sha256!==undefined)return sub.sha256===expect.sha256?{verdict:"pass",code:"file_matches"}:{verdict:"fail",code:"file_differs"};
  const wantsText=expect.schema?.type==="string"&&typeof sub.body==="string";
  const b=wantsText?{json:true,value:sub.body}:parseBody(sub.body),v=b.value;
  if(v===null||typeof v==="string"&&!v.trim()||isObj(v)&&!Object.keys(v).length)return {verdict:"fail",code:"empty"};
  // {"error":...} under a success is a failure, unless the two agents agreed on that very field.
  const agreed=[...(expect.fields??[]).map(f=>f.split(".")[0]),...(expect.schema?.required??[]),...Object.keys(expect.schema?.properties??{})];
  const rest=b.json&&isObj(v)?Object.fromEntries(Object.entries(v).filter(([k])=>!agreed.includes(k))):v;
  const wrapped=wantsText?null:wrappedError({json:b.json,value:rest});
  if(wrapped)return {verdict:"fail",code:"error_in_result",details:[wrapped]};
  if(expect.fields){
    const missing=expect.fields.filter(f=>[undefined,null,""].includes(at(v,f)));
    return missing.length?{verdict:"fail",code:"fields_missing",details:missing}:{verdict:"pass",code:"fields_present"};
  }
  if(expect.schema){
    const found=schemaProblems(expect.schema,v);
    if(found.length)return {verdict:"fail",code:"schema_mismatch",details:found};
    return Array.isArray(v)&&!v.length?{verdict:"unclear",code:"empty_list"}:{verdict:"pass",code:"schema_matches"};
  }
  return {verdict:"unclear",code:"nothing_to_compare"};
}

// The whole verdict. job holds what the working agent registered, sub what the hiring agent reports, t the time now.
// A contradiction between the two agents is always unclear: this service does not know which one is right.
export function decide(job,expect,sub,t){
  const past=expect.deadline!==undefined&&t>expect.deadline,claimed=job.delivered_sha256!==null;
  const only=(verdict,code)=>({verdict,reasons:[code],details:[]});
  if(sub.outcome==="missing")return claimed?only("unclear","worker_reports_delivery"):past?only("fail","missing"):only("unclear","missing_without_deadline");
  if(sub.outcome==="failed")return claimed?only("unclear","worker_reports_delivery"):only("fail","worker_failed");
  if(sub.outcome==="unreadable")return only("unclear","unreadable");
  if(claimed&&job.delivered_sha256!==sub.received_sha256)return only("unclear","fingerprints_differ");
  const c=content(expect,sub),out=[c];
  // The working agent's own registration proves when the result existed. Without it, a late check proves nothing.
  if(expect.deadline!==undefined&&(claimed?job.delivered_at:t)>expect.deadline)out.push(claimed?{verdict:"fail",code:"late"}:{verdict:"unclear",code:"arrival_time_unproven"});
  const verdict=["fail","unclear","pass"].find(v=>out.some(x=>x.verdict===v));
  return {verdict,reasons:out.map(x=>x.code),details:c.details??[]};
}

const DECIMAL=/^-?\d+(\.\d+)?$/;
const numeric=v=>typeof v==="number"?v:typeof v==="string"&&DECIMAL.test(v)?Number(v):NaN;
// Is the delivered value the source's value, or close enough? null: the source has no number to measure from.
export function agrees(delivered,said,within){
  const d=numeric(delivered),s=numeric(said),numbers=!Number.isNaN(d)&&!Number.isNaN(s);
  // "1.25" and 1.25 are the same value, because many sources send numbers as text. Two texts must be the same text.
  if(!within)return typeof delivered===typeof said?delivered===said:numbers&&d===s;
  if(Number.isNaN(s))return null;
  const room=within.amount??Math.abs(s)*within.percent/100;
  // The last term absorbs binary rounding, so 1.255 is within 0.005 of 1.25.
  return numbers&&Math.abs(d-s)<=room+Number.EPSILON*4*Math.max(Math.abs(d),Math.abs(s));
}
// Version 2: version 1 first, then the source. Without seen, a result that needs the source comes back with lookup:true.
// Only a result that has the agreed shape and is not late is compared, so a failed job never causes a call to the source.
// A source that is down or has no such value leaves the job unclear. It never makes it pass or fail.
export function decideWithSource(job,expect,sub,t,seen){
  const {source,...rest}=expect,own=rest.fields||rest.schema;
  // Without a schema or fields of its own, the result only has to be there and hold the value.
  const shape=own?rest:{...rest,schema:{properties:{[source.field.split(".")[0]]:{}}}};
  const r=decide(job,shape,sub,t);
  if(!["schema_matches","fields_present"].includes(r.reasons[0])||r.verdict==="fail")return r;
  const reasons=own?r.reasons:r.reasons.slice(1),body=expect.schema?.type==="string"?sub.body:parseBody(sub.body).value,delivered=dig(body,source.field);
  if([undefined,null,""].includes(delivered))return {verdict:"fail",reasons:[...reasons,"fields_missing"],details:[source.field]};
  if(!seen)return {lookup:true};
  const end=(verdict,code,details=[])=>({verdict:verdict==="pass"?r.verdict:verdict,reasons:[...reasons,code],details,delivered:plain(delivered)?delivered:null});
  if(seen.problem)return end("unclear",seen.problem);
  const same=agrees(delivered,seen.value,source.within);
  if(same===null)return end("unclear","source_value_missing",[source.value+": not a number"]);
  return same?end("pass","source_matches"):end("fail","source_differs",[source.field+": the source says "+JSON.stringify(seen.value)]);
}
export const RULE_SETS={1:decide,2:decideWithSource};
