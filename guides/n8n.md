# n8n: ask a person before a workflow acts

n8n's AI Agent node connects to a remote server through an **MCP Client Tool** node.

## Connect a tool that needs no key

1. Add an **AI Agent** node, then attach an **MCP Client Tool** node to its Tool input.
2. Set the endpoint to `https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github`, with HTTP Streamable as the transport.
3. Leave **Authentication** on None.
4. Under **Tools to Include**, choose Selected and pick `toolcompare_price_web_search`.
5. Ask the agent to price 1,000 web searches.

For BudgetLock, use `/api/mcp/budgetlock`, set **Authentication** to Header Auth and store `X-Lab-Key` in the credential. RetryLatch needs two headers, so use Multiple Headers Auth with `X-Latch-Key` and `X-Latch-Agent`.

## Put approval in the workflow, not in the prompt

For a refund, an email or a deployment, use two HTTP Request nodes and an IF node. The model then cannot skip the check.

1. **HTTP Request**: `POST https://approvalgate.ansinger.workers.dev/v1/requests` with the JSON body `{"summary":"Refund $42.00 to order 88213","action":"payment.refund"}`. Send `approve_url` to the person who decides.
2. **HTTP Request**: `POST https://approvalgate.ansinger.workers.dev/v1/status` with `{"id":"{{ $json.id }}","poll_token":"{{ $json.poll_token }}","wait":20}`. Loop back while `state` is `pending`.
3. **IF**: continue only when `allow` is true. Pending, denied and expired all mean do not act.

Add the header `X-Gate-Source: test` while you build. The approval link lets whoever holds it decide, so send it to one person only.

These steps follow the n8n documentation and the live API contract. They were not run inside an n8n instance.

[All examples](../README.md) · [n8n: MCP Client Tool](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolmcp/)
