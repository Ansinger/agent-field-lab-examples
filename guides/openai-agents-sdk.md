# OpenAI Agents SDK: check prices and approvals over MCP

Connect a remote server with `MCPServerStreamableHttp`. [ToolCompare](https://agent-field-lab.ansinger.workers.dev/toolcompare?via=github) needs no key, so it is the quickest one to try.

Tested with openai-agents 0.28.0.

```sh
pip install openai-agents
```

```python
import asyncio
from agents.mcp import MCPServerStreamableHttp

def toolcompare():
    return MCPServerStreamableHttp(
        name="ToolCompare",
        # Remove X-Lab-Source for real runs.
        params={"url": "https://agent-field-lab.ansinger.workers.dev/api/mcp/toolcompare?via=github", "headers": {"X-Lab-Source": "test"}},
        cache_tools_list=True,
    )

async def main():
    async with toolcompare() as server:
        result = await server.call_tool("toolcompare_price_web_search", {"requests": 1000, "max_usd": "0.005"})
        quote = result.structuredContent
        print(quote["lowest"], quote["as_of"], "out of date" if quote["stale"] else "current")

asyncio.run(main())
```

This calls the tool directly, so it needs no OpenAI key. To let an agent decide, hand it the open server:

```python
from agents import Agent, Runner

async def ask():
    async with toolcompare() as server:
        agent = Agent(
            name="Research planner",
            instructions="Before a batch of web searches, price it with ToolCompare. If stale is true or lowest is null, stop and ask.",
            mcp_servers=[server],
        )
        print((await Runner.run(agent, "Plan 5,000 searches at no more than $0.005 each.")).final_output)
```

## Ask a person before a risky action

Add `https://approvalgate.ansinger.workers.dev/mcp/approvalgate` the same way, and have your own code read `allow` before it acts. See [the refund example](../examples/approvalgate-before-refund.mjs). An instruction in a prompt is not a control: keep the check in code when money or customers are involved.

[All examples](../README.md) · [Agents SDK: MCP](https://openai.github.io/openai-agents-python/mcp/)
