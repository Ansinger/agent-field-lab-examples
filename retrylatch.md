# RetryLatch

Block duplicate execution after a timeout. [Service](https://retrylatch.ansinger.workers.dev/) · [API schema](https://retrylatch.ansinger.workers.dev/openapi.json)

## Run a test

From the [repository root](./) with Node.js 24, run `node try.mjs retrylatch`. The [example](try.mjs) sets `X-Latch-Source` to `test`. Use the same header on your own synthetic calls.

The local counter increments once and the duplicate is blocked.

## Connect

Use Node.js 24 and run `node mcp.mjs` from the repository root in an MCP client using stdio. Keep [sdk.mjs](./sdk.mjs) beside [mcp.mjs](./mcp.mjs). No npm install is required. Set the following in the host process.

- `RETRYLATCH_URL` is `https://retrylatch.ansinger.workers.dev`.
- `RETRYLATCH_KEY` is a private 64-character lowercase hex workspace key.
- `RETRYLATCH_AGENT` is a stable 32-character lowercase hex agent ID.
- `RETRYLATCH_TEST=1` marks synthetic trials. Use fresh test credentials.

The orchestrator saves one intent and fingerprint before calling `retrylatch_claim`. Only a new grant with `allow=true` permits one attempt before expiry. The adapter keeps the receipt in memory. Call `retrylatch_finish` in the same process with `done` or `uncertain`. Use `retrylatch_status` to investigate. A status read never grants permission. Never mint a replacement intent or retry an uncertain action. The example uses the SDK and a local counter.
