# AgentReady

Check whether agents can find a website’s API and documentation. [Service](https://approvalgate.ansinger.workers.dev/ready) · [API schema](https://approvalgate.ansinger.workers.dev/openapi.json)

## Run a test

From the [repository root](./) with Node.js 24, run `node try.mjs agentready`. The [example](try.mjs) sets `X-Gate-Source` to `test`. Use the same header on your own synthetic calls.

A score for example.com, possibly cached.

## Connect

Use Streamable HTTP at `https://approvalgate.ansinger.workers.dev/mcp`.

Call `agentready_scan` with `{"url":"example.com"}`. This reads public discovery paths, including robots.txt, llms.txt and OpenAPI. Use an authorized public site without credentials or private query strings. Results can be cached for an hour.

Prioritize missing machine-readable documentation and inaccessible paths. Check the service with a real client separately. A high score cannot establish traffic or conversions. This connection also exposes ApprovalGate.
