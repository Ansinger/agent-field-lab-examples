# CrewAI: one spending limit for the whole crew

Agents in a crew work side by side, so each can see the same budget left and spend it. Give them [BudgetLock](https://agent-field-lab.ansinger.workers.dev/budgetlock?via=github) with one shared key and only what fits is held.

Tested with crewai 1.15.54.

```sh
pip install "crewai[mcp]"
export LAB_WORKSPACE=$(openssl rand -hex 32)
```

```python
import os
from crewai import Agent
from crewai.mcp import MCPServerHTTP

budgetlock = MCPServerHTTP(
    url="https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github",
    # The same key for every agent. Remove X-Lab-Source for real runs.
    headers={"X-Lab-Key": os.environ["LAB_WORKSPACE"], "X-Lab-Source": "test"},
    streamable=True,
)

researcher = Agent(
    role="Researcher",
    goal="Finish the research within the shared budget",
    backstory="You reserve units before paid work. On held you work, then commit. On declined you stop and say so.",
    llm="gpt-4o-mini",
    mcps=[budgetlock],
)
```

Add the same `mcps=[budgetlock]` to every agent that spends. Keep the key in `headers`, never in a role, goal or task.

CrewAI fills in optional arguments that a model leaves out. If a call is refused, the error names the field to correct.

For agents that repeat themselves, add `https://loopbreaker.ansinger.workers.dev/mcp` with one shared `X-Gate-Key`, and have each agent call `loop_beat` before it tries again.

[All examples](../README.md) · [CrewAI: MCP](https://docs.crewai.com/en/mcp/overview)
