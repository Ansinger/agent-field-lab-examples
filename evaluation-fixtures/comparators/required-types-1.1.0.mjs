// Checks that every agreed field is present with the agreed type.
// This version is strict: a numeric string is not a number.
export const id="required-types",version="1.1.0";
export function compare(criteria,value){
  const reasons=[];
  for(const [field,type] of Object.entries(criteria.required)){
    const v=value?.[field];
    if(v===undefined)reasons.push("missing:"+field);
    else if(typeof v!==type)reasons.push("wrong_type:"+field);
  }
  return {outcome:reasons.length?"fail":"pass",reasons};
}
