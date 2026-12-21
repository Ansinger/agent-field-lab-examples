// Pick the cheapest web search API that fits your limit, automatically.
//   node examples/toolcompare-cheapest-search.mjs 5000 0.005      searches, most you will pay per search in USD
// Prices are published list prices with a date. Free credits and volume discounts are not included.
import {connect} from "./client.mjs";
const call=connect("https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github");
const requests=Number(process.argv[2]??1000),max_usd=process.argv[3]??"0.005";

// Connect your own search clients here. The keys are ToolCompare's plan names.
const providers={
  "exa-lite":q=>"would search Exa for "+q,
  "exa-auto":q=>"would search Exa for "+q,
  "brave-search":q=>"would search Brave for "+q,
  "tavily-basic":q=>"would search Tavily for "+q};

const quote=await call("toolcompare_price_web_search",{requests,max_usd,allow:Object.keys(providers)});
for(const o of quote.offers)console.log(o.plan.padEnd(14),"$"+o.total_usd,o.eligible?"":"over the limit");
if(quote.stale)throw Error("The price list is out of date. Check each provider's price page first.");
if(!quote.lowest){console.log("No plan fits the limit. Raise it or run fewer searches.");process.exit(1)}
console.log("Prices as of "+quote.as_of+". Using "+quote.lowest+": "+providers[quote.lowest]("mcp servers"));
