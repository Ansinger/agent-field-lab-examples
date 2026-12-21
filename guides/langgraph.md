# LangGraph: stop loops and overspending in a graph

Put the check in a node, not in the prompt. A node always runs, while a model can forget to call a tool. This graph holds budget before each paid step with [BudgetLock](https://agent-field-lab.ansinger.workers.dev/budgetlock?via=github), and a second worker with the same key cannot spend the same units.

Tested with langgraph 1.3.5 and langchain-mcp-adapters 0.3.2. LangChain is moving MCP support into [`langchain.mcp`](https://docs.langchain.com/oss/python/migrate/langchain-mcp-adapters), which is in beta, so pin the version you use.

```sh
pip install langgraph langchain-mcp-adapters
export LAB_WORKSPACE=$(openssl rand -hex 32)
```

```python
import asyncio, os, uuid
from typing import TypedDict
from langchain_mcp_adapters.client import MultiServerMCPClient
from langgraph.graph import StateGraph, START, END

client = MultiServerMCPClient({"budgetlock": {
    "transport": "streamable_http",
    "url": "https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github",
    # Every worker that shares the budget uses the same key. Remove X-Lab-Source for real runs.
    "headers": {"X-Lab-Key": os.environ["LAB_WORKSPACE"], "X-Lab-Source": "test"},
}})

class State(TypedDict):
    budget: str
    request: str
    state: str

async def call(name, args):
    async with client.session("budgetlock") as session:
        result = await session.call_tool(name, args)
        if result.isError:
            raise RuntimeError(result.structuredContent)
        return result.structuredContent

async def reserve(s: State):
    r = await call("budgetlock_reserve_units", {"budget": s["budget"], "request": s["request"], "capacity": 100, "amount": 60})
    return {"state": r["state"]}

async def work(s: State):
    # Your paid step goes here. If it fails, call budgetlock_release_reservation instead.
    r = await call("budgetlock_commit_reservation", {"budget": s["budget"], "request": s["request"]})
    return {"state": r["state"]}

graph = StateGraph(State)
graph.add_node("reserve", reserve)
graph.add_node("work", work)
graph.add_edge(START, "reserve")
graph.add_conditional_edges("reserve", lambda s: "work" if s["state"] == "held" else END)
graph.add_edge("work", END)
app = graph.compile()

async def main():
    budget = "graph-" + uuid.uuid4().hex[:8]
    for request in ("first", "second"):
        print(request, (await app.ainvoke({"budget": budget, "request": request, "state": ""}))["state"])

asyncio.run(main())
```

It prints `first committed` and `second declined`, because 60 of the 100 units are already spent.

## Other checks that fit a graph

- Before a node that repeats, call `loop_beat` on `https://loopbreaker.ansinger.workers.dev/mcp` and route to `END` on `stop`.
- Before a node that sends or orders something, claim it with [RetryLatch](../examples/retrylatch-order-timeout.mjs). LangGraph reruns a node from its start when it resumes, so an unguarded side effect can run twice.
- To let the model pick the tools itself, pass `await client.get_tools()` to your agent.

[All examples](../README.md) · [LangChain MCP adapters](https://docs.langchain.com/oss/python/langchain/mcp)
