# Cursor: add checks to the agent

Create `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for every project:

```json
{
  "mcpServers": {
    "toolcompare": {
      "url": "https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github"
    },
    "agentready": {
      "url": "https://approvalgate.ansinger.workers.dev/mcp/agentready"
    },
    "budgetlock": {
      "url": "https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github",
      "headers": {"X-Lab-Key": "${env:LAB_WORKSPACE}"}
    }
  }
}
```

ToolCompare and AgentReady need no key. For BudgetLock, run `export LAB_WORKSPACE=$(openssl rand -hex 32)` once, save the value privately and start Cursor from a shell that has it. Commit the file with the variable name, never the value. Avoid names that end in `_KEY`, `_TOKEN` or `_SECRET`: Cursor [does not pass those to MCP headers](https://forum.cursor.com/t/env-name-in-mcp-json-is-not-resolved-when-name-ends-in-token-or-key/179948), so the server would refuse the call.

Then ask the agent: "Use agentready_scan on example.com and list the first three fixes."

## Tell the agent when to use a tool

Save this as `.cursor/rules/agent-checks.mdc`:

```md
---
description: Checks before risky or repeated actions
alwaysApply: true
---
- Before a batch of paid searches, price it with toolcompare_price_web_search.
- Before parallel paid work, reserve units with budgetlock_reserve_units. Work only on held.
```

[All examples](../README.md) · [Cursor: MCP](https://cursor.com/docs/mcp)
