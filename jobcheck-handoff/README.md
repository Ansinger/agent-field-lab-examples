# A coding handoff without a person in between

Three programs hand over a patch and its review with [JobCheck](../jobcheck.md): a requester, an implementer and a reviewer. Each has its own key and its own private folder. Four messages go between them through an inbox per role, and nobody has to copy anything by hand.

```sh
cd jobcheck-handoff
npm install
node run.mjs             # a good patch, and a review that says so
node run.mjs negative    # the reviewer finds a problem and signs that
node run.mjs other-key   # the review is signed with another key than the one that confirmed it
node run.mjs changed     # the patch changes on its way
```

It needs Node.js 22.13 or later and `@agent-field-lab/jobcheck` 0.7.0. The calls go to the live service, labelled as tests. The patch is a real commit of this repository. The two agents are simple text searches, not models.

| Run | JobCheck on the review | Result |
| --- | --- | --- |
| good | `pass` | Ready for the person who decides |
| `negative` | `pass`, because the review has the agreed form | Do not adopt the patch. The signed conclusion is `criteria_not_met` |
| `other-key` | `pass`, because JobCheck does not compare the two keys | Do not use this review. The requester compares the keys and refuses |
| `changed` | No review is opened | The work gets `unclear` (`fingerprints_differ`) and everyone stops |

## What happens

1. **Requester** opens the work job and sends the terms to the implementer.
2. **Implementer** confirms the terms with its key, makes the patch, signs the evidence package and sends both.
3. **Requester** computes the fingerprint of the patch that arrived, checks the job, and verifies the implementer's key. It then opens the review job. Its terms name the work job, the patch and the source revision.
4. **Reviewer** checks the signed record, the implementer's key, the patch and the three names for itself. Only then does it confirm the terms, review the patch and sign its conclusion.
5. **Requester** answers four questions apart: are the signatures and the assignment right, does the review have the agreed form, what does the reviewer conclude, and can it go to the person who decides? The last step, adopting the patch, stays with a person.

## What it keeps

Each role keeps its steps in `data/<role>/<run>/`. If a program stops, start the run again with `node run.mjs <case> <run>`. It continues after the last finished step. A call whose answer was lost is made again, and JobCheck returns the same record.

- `events.jsonl` has the time, the step, the job and the verdict. It holds no tokens or keys, so you can share it or put it next to your own system's events.
- `work.json` and `review.json`, in the requester's folder, hold everything needed to repeat the verdicts: `node ../jobcheck-rules/replay.mjs data/requester/<run>/work.json`.
- The other files hold tokens, and `key.json` holds a private key. Keep them private. Git ignores the `data` folder.

## Use it for your own handoff

1. Put your task in [agents.mjs](agents.mjs): the terms, and how your agents write and review the patch. Leave [role.mjs](role.mjs) as it is.
2. Give each agent its own machine or account. Run `node role.mjs <role> key` there, and send the public key it prints to the others in a way they trust. Everyone keeps the same `data/known-keys.json`: `{"requester":"…","implementer":"…","reviewer":"…"}`.
3. Replace `send` and `receive` in `role.mjs` with your own queue, bucket or A2A connection. An offer holds a token for one role, so only that role may read it.
4. Start each role with `node role.mjs <role> <run>`, with the same run name. Roles wait 2 hours for a message. Set `HANDOFF_WAIT_MINUTES` for longer work.
5. Set `AFL_LIVE=1` for real work, and give the requester `JOBCHECK_KEY`: 64 random hex characters, the same on every run.

`run.mjs` keeps the roles apart with Node's permission model, which does not let them start other programs. If your agent needs that, start `role.mjs` directly, under its own account.

## Limits

- On one computer, under one account, the separation guards against mistakes, not against a hostile program.
- The record does not show who opened a job. The reviewer can check that the assignment fits the signed work, but not that it came from the requester. If that matters, let the requester sign its message.
- JobCheck does not pass on messages or patches. That is the job of the inboxes.
- A right signature and a `pass` do not mean that the patch is good. That is the reviewer's conclusion, and it can be wrong.
