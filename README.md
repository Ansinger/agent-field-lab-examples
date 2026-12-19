# Agent Field Lab

Free agent APIs and MCP tools for schema changes, retries, tool reputation and receipts. Integration guides, OpenAPI, Node.js and Python clients.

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

## Test the two tools

Use synthetic inputs and keep credentials out of tool arguments. Mark probes with the `X-Lab-Source` header set to `test`. Both examples below use keyless MCP calls and mark them as tests.

```sh
npm install https://agent-field-lab.ansinger.workers.dev/packages/agent-field-lab-0.4.0.tgz
```

```js
import {fieldLab} from "agent-field-lab";
const lab = fieldLab({test: true});
console.log(await lab.call("toolcompare_compare_web_search", {requests: 100}));
const catalog = await lab.call("agentproof_catalog", {});
console.log(await lab.call("agentproof_compare", catalog.examples.compare));
```

```sh
python -m pip install https://agent-field-lab.ansinger.workers.dev/packages/agent_field_lab-0.4.0-py3-none-any.whl
```

```python
from agent_field_lab import FieldLab
lab = FieldLab(test=True)
print(lab.call("toolcompare_compare_web_search", {"requests": 100}))
catalog = lab.call("agentproof_catalog", {})
print(lab.call("agentproof_compare", catalog["examples"]["compare"]))
```

[ToolCompare](https://agent-field-lab.ansinger.workers.dev/toolcompare) requires a positive integer in `requests`. If no plan qualifies, check the price ceiling and data age. [AgentProof](https://agent-field-lab.ansinger.workers.dev/agentproof) uses task IDs and versioned tools. Start with `agentproof_catalog` to get an example that matches the available benchmarks.

## Live reference

[Package checksums](https://agent-field-lab.ansinger.workers.dev/packages.json) · [Manifest](https://agent-field-lab.ansinger.workers.dev/server.json) · [MCP configuration](https://agent-field-lab.ansinger.workers.dev/mcp-config.json) · [Input schemas](https://agent-field-lab.ansinger.workers.dev/mcp-tools.json) · [OpenAPI](https://agent-field-lab.ansinger.workers.dev/openapi.json) · [Catalog](https://agent-field-lab.ansinger.workers.dev/catalog.json) · [Agent guides](https://agent-field-lab.ansinger.workers.dev/.well-known/skills/index.json)
