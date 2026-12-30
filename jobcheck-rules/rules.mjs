// The checking rules of JobCheck, rules_version 1, as used by service version 0.2.0.
// decide() gives the verdict and reasons. Nothing here calls a service.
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

// Part of every signed record. Raise it whenever the same terms and result could get another verdict.
export const RULES_VERSION=1;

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

// What the hiring agent expects: at most one of fields, schema or sha256, plus an optional deadline.
export function validExpect(e){
  bad(isObj(e),"expect","State what you expect: fields, schema or sha256, and optionally a deadline.");
  for(const k of Object.keys(e))bad(["fields","schema","sha256","deadline"].includes(k),"expect."+k,"Allowed fields: fields, schema, sha256, deadline.");
  const content=["fields","schema","sha256"].filter(k=>e[k]!==undefined);
  bad(content.length<=1,"expect","Send only one of fields, schema or sha256.");
  bad(content.length||e.deadline!==undefined,"expect","State at least one of fields, schema, sha256 or deadline.");
  if(e.fields!==undefined)bad(strings(e.fields,50),"expect.fields","1 to 50 field names. Use a dot for a nested field, such as address.city.");
  if(e.sha256!==undefined)bad(typeof e.sha256==="string"&&/^[a-f0-9]{64}$/.test(e.sha256),"expect.sha256","The SHA-256 of the exact file bytes as 64 lowercase hex characters.");
  if(e.schema!==undefined)validSchema(e.schema);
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
