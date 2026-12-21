# Claude Code: add checks to a coding agent

## Add a server

These need no key:

```sh
claude mcp add --transport http toolcompare "https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github"
claude mcp add --transport http agentready "https://approvalgate.ansinger.workers.dev/mcp/agentready"
claude mcp add --transport http loopbreaker "https://loopbreaker.ansinger.workers.dev/mcp"
```

BudgetLock needs a private key in a header:

```sh
export LAB_WORKSPACE=$(openssl rand -hex 32)
claude mcp add --transport http budgetlock "https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github" --header "X-Lab-Key: $LAB_WORKSPACE"
```

Run `/mcp` inside Claude Code to check the connection.

## Share it with your team

Commit a `.mcp.json` with the variable name and keep the value on each machine:

```json
{
  "mcpServers": {
    "budgetlock": {
      "type": "http",
      "url": "https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github",
      "headers": {"X-Lab-Key": "${LAB_WORKSPACE}"}
    }
  }
}
```

## Tell Claude when to use it

Add one line per tool to `CLAUDE.md`:

```md
- Before upgrading an MCP server, compare its old and new tools with toolwatch_compare_mcp_schemas and stop on breaking.
- Before repeating a failed command a third time, call loop_beat. On stop, ask me.
```

## Check MCP schemas in CI

[field-lab-schema-check.mjs](../examples/field-lab-schema-check.mjs) compares two saved `tools/list` files and exits with 1 on a breaking change, so a build can fail on it without an agent.

[All examples](../README.md) · [Claude Code: MCP](https://code.claude.com/docs/en/mcp)
