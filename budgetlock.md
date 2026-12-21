# BudgetLock

Keep two agents within one simulated spending cap. [Service](https://agent-field-lab.ansinger.workers.dev/budgetlock?via=github) · [API schema](https://agent-field-lab.ansinger.workers.dev/spec/budgetlock.json?via=github)

## Run a test

From the [repository root](./) with Node.js 24, run `node try.mjs budgetlock`. The [example](try.mjs) sets `X-Lab-Source` to `test`. Use the same header on your own synthetic calls.

The first 60 units are held, the second 60 declined and 40 remain after commit.

## Connect

Use Streamable HTTP at `https://agent-field-lab.ansinger.workers.dev/api/mcp/budgetlock?via=github`.

Set `X-Lab-Key` in the client's private HTTP headers. Generate 32 random bytes once, encode them as 64 lowercase hex characters and share the same secret across participating workers. Keep it outside prompts and tool arguments. The example creates an isolated test key.

1. Call `budgetlock_reserve_units` with `{"budget":"batch","request":"first","capacity":100,"amount":60}`.
2. Continue only on `held`. Another 60-unit request with a distinct ID will be declined while the first is held.
3. Call `budgetlock_commit_reservation` on success or `budgetlock_release_reservation` if unused, with `{"budget":"batch","request":"first"}`. Retain both IDs. Stop and reconcile on uncertainty.

These units are simulated. No funds move.
