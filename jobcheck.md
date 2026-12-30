# JobCheck

Check that a paid call or a hired agent returned what you agreed. The answer is `pass`, `fail` or `unclear`, with a signed record. [Service](https://jobcheck.ansinger.workers.dev/) · [API schema](https://jobcheck.ansinger.workers.dev/openapi.json) · [npm package](https://www.npmjs.com/package/@agent-field-lab/jobcheck)

It does not judge quality, hold money or settle disputes. It is free during the beta and new: expect rough edges, and please [report them](https://github.com/Ansinger/agent-field-lab-examples/issues).

## Try it

Use Node.js 24 from the repository root. Nothing to install, and no money moves.

```sh
node examples/jobcheck-paid-call.mjs     # you paid a seller: only you call JobCheck
node examples/jobcheck-hired-agent.mjs   # you hired an agent: both sides call it
node examples/jobcheck-both-sides.mjs    # a paid response: both sides report the same part
```

## In an x402 buyer

`checkedFetch` wraps the fetch that already pays.

```js
import {JobCheck,checkedFetch} from "@agent-field-lab/jobcheck";
const check=new JobCheck({url:"https://jobcheck.ansinger.workers.dev"});
const buy=checkedFetch(check,wrapFetchWithPayment(fetch,wallet),{expect:()=>({fields:["city","temp_c"]})});
const {response,verdict}=await buy("https://shop.example/weather");
if(verdict.verdict!=="pass"){ /* do not use it */ }
```

The check runs after payment. It cannot stop or return a payment. If JobCheck cannot be reached, you still get the response and the verdict is `unchecked`, which is never a pass.

### Check only one part of a response

`checkedFetch` checks the whole response. If the seller's receipt covers one part, such as `result`, take that part out yourself and check it with `open` and `check`. The fingerprint in the record is then the SHA-256 of that part as JSON with sorted keys and no spaces, so you can compare it with the receipt. Note which part you checked, because the record does not say.

### Which payment, and which came first

The record does not name the payment. If a seller returns the same answer twice, one pass fits both purchases. `opened_at` is JobCheck's own clock.

If your payment code lets you choose the nonce of an EIP-3009 payment, both can be solved. Open the job first, then sign the payment with this nonce:

```text
nonce = SHA-256(job + ":" + terms_sha256)
```

The payment then points to one job and one set of terms, and the terms existed before it. This is a suggestion that has not been tried with a real payment yet. The standard `@x402/evm` client picks a random nonce, so it cannot do this.

## If you sell

Your side of the record is empty unless you report it. A buyer that uses `checkedFetch` sends the header `x-job-check: <job>.<token>`. Before you send the response, register its fingerprint:

```js
const [job,token]=(request.headers.get("x-job-check")??"").split(".");
if(job&&token)await fetch("https://jobcheck.ansinger.workers.dev/v1/deliver",{method:"POST",
  signal:AbortSignal.timeout(3000),headers:{"content-type":"application/json"},body:JSON.stringify({job,token,sha256})}).catch(()=>{});
```

`sha256` is the SHA-256 of the exact response body, as 64 lowercase hex characters. If the buyer checks only one part, register that same part. If the two fingerprints differ, the verdict is `unclear`. If JobCheck cannot be reached, send your response anyway.

## A2A extension, version 1

This page is the public description of the A2A extension that the npm package implements.

**Identifier:** `https://github.com/Ansinger/agent-field-lab/jobcheck/v1`. It is a name, not a page to open.

**Offer.** The hiring agent adds this to `message.metadata` under the identifier:

```json
{"job":"<job id>","token":"<token for the working agent>","expect":{"fields":["city","temp_c"]}}
```

`expect` has one of `fields` (required names, with a dot for a nested field), `schema` (JSON Schema) or `sha256` (a file's fingerprint), and optionally `deadline` in Unix seconds. It cannot change after the job is opened.

**Delivery.** Before it sends its result, the working agent posts `{job, token, sha256}` to `/v1/deliver`. The fingerprint is the SHA-256 of the bytes, of text as UTF-8, or of a JSON value with sorted keys and no spaces. An agent that ignores the offer can still do the job.

**Verdict.** The hiring agent checks what arrived. The package attaches the verdict to the metadata of the result, under the same identifier.

| Verdict | Meaning |
| --- | --- |
| `pass` | The agreed result arrived |
| `fail` | It did not: for example fields are missing, the schema does not match, or the result is empty |
| `unclear` | It could not be decided, or the two agents contradict each other. A person decides |

**Signed record.** Both agents can read the same record for 90 days:

```json
{"v":1,"issuer":"…","job":"…","terms_sha256":"…","deadline":null,"opened_at":0,
 "worker_reported":{"sha256":"…","at":0},"hirer_reported":{"outcome":"result","sha256":"…"},
 "verdict":"pass","reasons":["fields_present"],"decided_by":"check","decided_at":0}
```

The signature is Ed25519 over `jobcheck/v1`, a newline, and the record as JSON with sorted keys and no spaces. The public key is at [/.well-known/jobcheck-key.json](https://jobcheck.ansinger.workers.dev/.well-known/jobcheck-key.json). A saved record can be verified without calling JobCheck again.

## What it does not prove

- The record shows what each side reported and when. It does not prove that a report is true.
- The check itself runs on our service. Only the record can be verified offline.
- The expectation and the result are sent to the service, compared and discarded. It stores fingerprints, times, the verdict and reason codes for 90 days. A fingerprint of a short or guessable result can be guessed. A file agreed by `sha256` is never sent.

The npm package is under the MIT licence.
