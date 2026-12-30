// Checks that every agreed field is present with the agreed type.
// This version accepts a numeric string, such as "1.25", as a number.
export const id="required-types",version="1.0.0";
export function compare(criteria,value){
  const reasons=[];
  for(const [field,type] of Object.entries(criteria.required)){
    const v=value?.[field];
    if(v===undefined)reasons.push("missing:"+field);
    else if(typeof v!==type&&!(type==="number"&&typeof v==="string"&&/^-?\d+(\.\d+)?$/.test(v)))reasons.push("wrong_type:"+field);
  }
  return {outcome:reasons.length?"fail":"pass",reasons};
}
