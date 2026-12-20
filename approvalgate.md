# ApprovalGate

Pause a proposed action for human review. [Service](https://approvalgate.ansinger.workers.dev/) · [API schema](https://approvalgate.ansinger.workers.dev/openapi.json)

## Run a test

From the [repository root](./) with Node.js 24, run `node try.mjs approvalgate`. The [example](try.mjs) sets `X-Gate-Source` to `test`. Use the same header on your own synthetic calls.

A fictional pending request is cancelled without sending a message.

## Connect

Use Streamable HTTP at `https://approvalgate.ansinger.workers.dev/mcp`.

Use `approval_request` to propose a specific action. Keep the poll token private. For a pending decision, relay the approval URL only to the intended reviewer. Use `approval_status` and act only with explicit permission for that action. Cancel abandoned requests with `approval_cancel`. Report a known result with `approval_complete`. A pending state, timeout or unknown outcome cannot authorize a retry.

The example creates and cancels its own request. It sends no email and records no human decision. This connection also exposes AgentReady.

## Ask a human

The `ask` tool and `POST /v1/ask` also support a question with a choice or value. HumanAssist is included here. Keep the question free of credentials. A reply to a question does not grant permission to act. Use an approval request for that purpose.
