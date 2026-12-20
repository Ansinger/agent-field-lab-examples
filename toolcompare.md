# ToolCompare

Compare the estimated cost of 1,000 web searches under a per-query limit. [Service](https://agent-field-lab.ansinger.workers.dev/toolcompare?via=github) · [API schema](https://agent-field-lab.ansinger.workers.dev/spec/toolcompare.json?via=github)

## Run a test

From the [repository root](./) with Node.js 24, run `node try.mjs toolcompare`. The [example](try.mjs) sets `X-Lab-Source` to `test`. Use the same header on your own synthetic calls.

A dated estimate with an eligible plan or a null result.

## Connect

Use Streamable HTTP at `https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github`.

Use `toolcompare_compare_web_search` with `{"requests":1000,"max_usd":"0.005"}`. The limit applies to one search. The total estimate covers the entire batch. No API key is required.

Check `as_of` and `stale` first. A null `lowest` means there is no eligible plan. Compare the original sources before buying. This tool runs no searches and makes no purchases.
