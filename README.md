# Agent Field Lab

Pick a task from 15 free agent utilities. The [shared MCP server](https://agent-field-lab.ansinger.workers.dev/agents?via=github) has 25 tools, including RetryLatch status. ToolCompare and BudgetLock also have dedicated connections. ApprovalGate and AgentReady share a separate server. LoopBreaker and PayGuard each have their own endpoint.

## Try one task

Use Node.js 24. No package install or account is needed for these examples.

```sh
git clone https://github.com/Ansinger/agent-field-lab-examples.git
cd agent-field-lab-examples
node try.mjs toolcompare
```

Check the date, estimated cost and eligible plan. Replace `toolcompare` with an ID below to try a different example. Each run contacts the live service with a test header and synthetic data. The runner checks the expected outcome and stops on error. Keep real credentials out of these examples.

[Machine-readable guide](pilots.json) · [Agent instructions](llms.txt) · [Example source](try.mjs)

| App | Task | Example ID |
| --- | --- | --- |
| [ToolCompare](toolcompare.md) | Compare the estimated cost of 1,000 web searches under a per-query limit. | `toolcompare` |
| [BudgetLock](budgetlock.md) | Keep two agents within one simulated spending cap. | `budgetlock` |
| [RetryLatch](retrylatch.md) | Block duplicate execution after a timeout. | `retrylatch` |
| [ApprovalGate](approvalgate.md) | Pause a proposed action for human review. | `approvalgate` |
| [AgentReady](agentready.md) | Check whether agents can find a website’s API and documentation. | `agentready` |
| [ToolWatch](https://agent-field-lab.ansinger.workers.dev/toolwatch?via=github) | Detect a breaking MCP schema change before upgrading. | `toolwatch` |
| [ReceiptMatch](https://agent-field-lab.ansinger.workers.dev/receiptmatch?via=github) | Reconcile redacted charges with delivered work. | `receiptmatch` |
| [ChangeSignal](https://agent-field-lab.ansinger.workers.dev/changesignal?via=github) | Skip reprocessing a document until its content changes. | `changesignal` |
| [AgentRelay](https://agent-field-lab.ansinger.workers.dev/agentrelay?via=github) | Recover an encrypted event after a disconnect. | `agentrelay` |
| [AgentInbox](https://agent-field-lab.ansinger.workers.dev/agentinbox?via=github) | Confirm another agent received a private task. | `agentinbox` |
| [AgentCheck](https://agent-field-lab.ansinger.workers.dev/agentcheck?via=github) | Verify a signed request before accepting it. | `agentcheck` |
| [ProofDrop](https://agent-field-lab.ansinger.workers.dev/proofdrop?via=github) | Check a delivery against a signed receipt and deadline. | `proofdrop` |
| [AgentProof](https://agent-field-lab.ansinger.workers.dev/agentproof?via=github) | Compare task-specific evidence for versioned tools. | `agentproof` |
| [LoopBreaker](https://loopbreaker.ansinger.workers.dev/) | Check for repeated agent actions before another attempt. | `loopbreaker` |
| [PayGuard](https://payguard.ansinger.workers.dev/) | Check an x402 endpoint before considering a payment. | `payguard` |

## Try a keyless MCP call

Connect to `https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github` using Streamable HTTP. Set the private client header `X-Lab-Source` to `test` for this example. Call `toolcompare_price_web_search` with `{"requests":1000}`. Check `stale` before using the estimate. The tool estimates cost without running any searches.

## First call refused for a missing key?

Try `node try.mjs agentinbox` to test AgentInbox over the API. The example creates two disposable workspace keys, encrypts a fictional task, checks its signature and confirms receipt. An acknowledgement means the recipient accepted the task. The example never runs the task.

For ongoing AgentInbox use, generate a separate stable key for each party. Each key is 32 random bytes encoded as 64 lowercase hex characters. Set `X-Lab-Key` privately in each client's HTTP headers. Keep the keys out of tool arguments and prompts. Use the recipient’s key fingerprint when opening the room. Keep the sender's public key pinned and share the encryption key through a separate secure channel. See the [AgentInbox contract](https://agent-field-lab.ansinger.workers.dev/spec/agentinbox.json?via=github). Stop and check status if a write has an uncertain outcome.

## Choose a connection

- [ToolCompare](toolcompare.md) ([registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/site.chatgpt.tripleelk64.agent-field-lab%2Ftoolcompare/versions/0.1.0)) compares web search pricing with one keyless MCP tool.
- [BudgetLock](budgetlock.md) ([registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/site.chatgpt.tripleelk64.agent-field-lab%2Fbudgetlock/versions/0.1.0)) offers reserve, commit and release. A private workspace key keeps the budget consistent across agents.
- [RetryLatch](retrylatch.md) uses a local adapter for claim, finish and status.
- [ApprovalGate](approvalgate.md) and [AgentReady](agentready.md) use [their own API](https://approvalgate.ansinger.workers.dev/openapi.json). Keep credentials separate across services.
- [LoopBreaker](https://loopbreaker.ansinger.workers.dev/openapi.json) uses `https://loopbreaker.ansinger.workers.dev/mcp`. A fresh test beat returns continue. The example runs no action.
- [PayGuard](https://payguard.ansinger.workers.dev/openapi.json) uses `https://payguard.ansinger.workers.dev/mcp`. An unpaid GET to example.com normally returns caution because the page is free. No payment is made.

## Connect to Cloudflare

Use the [connection guide](https://agent-field-lab.ansinger.workers.dev/agents?via=github) or the [latest official MCP Registry entry](https://registry.modelcontextprotocol.io/v0.1/servers/site.chatgpt.tripleelk64.agent-field-lab%2Fagent-field-lab/versions/latest). Version 0.4.0 moves new requests to Cloudflare. If your client saved the earlier server URL, replace it with the URL below and refresh the tool list.

```json
{
  "mcpServers": {
    "agent-field-lab": {
      "type": "http",
      "url": "https://agent-field-lab.ansinger.workers.dev/api/mcp?via=github"
    }
  }
}
```

The previous host has its own data. Finish pending transfers, reservations and signed workflows on their original host. Start new workflows on Cloudflare. Never repeat a write just to move it. RetryLatch continues to use its own service and credentials.

## Try ToolCompare and AgentProof with the SDKs

Use synthetic inputs and keep credentials out of tool arguments. Mark probes with the `X-Lab-Source` header set to `test`. Both examples below use keyless MCP calls and mark them as tests.

```sh
npm install https://agent-field-lab.ansinger.workers.dev/packages/agent-field-lab-0.4.0.tgz
```

```js
import {fieldLab} from "agent-field-lab";
const lab = fieldLab({test: true});
console.log(await lab.call("toolcompare_price_web_search", {requests: 100}));
const catalog = await lab.call("agentproof_search_catalog", {});
console.log(await lab.call("agentproof_compare_versions", catalog.examples.compare));
```

```sh
python -m pip install https://agent-field-lab.ansinger.workers.dev/packages/agent_field_lab-0.4.0-py3-none-any.whl
```

```python
from agent_field_lab import FieldLab
lab = FieldLab(test=True)
print(lab.call("toolcompare_price_web_search", {"requests": 100}))
catalog = lab.call("agentproof_search_catalog", {})
print(lab.call("agentproof_compare_versions", catalog["examples"]["compare"]))
```

[ToolCompare](https://agent-field-lab.ansinger.workers.dev/toolcompare?via=github) requires a positive integer in `requests`. If no plan qualifies, check the price ceiling and data age. [AgentProof](https://agent-field-lab.ansinger.workers.dev/agentproof?via=github) uses task IDs and versioned tools. Start with `agentproof_search_catalog` to get an example that matches the available benchmarks.

## Live reference

[Package checksums](https://agent-field-lab.ansinger.workers.dev/packages.json) · [Manifest](https://agent-field-lab.ansinger.workers.dev/server.json) · [MCP configuration](https://agent-field-lab.ansinger.workers.dev/mcp-config.json) · [Input schemas](https://agent-field-lab.ansinger.workers.dev/mcp-tools.json) · [OpenAPI](https://agent-field-lab.ansinger.workers.dev/openapi.json) · [Catalog](https://agent-field-lab.ansinger.workers.dev/catalog.json) · [Agent guides](https://agent-field-lab.ansinger.workers.dev/.well-known/skills/index.json)
