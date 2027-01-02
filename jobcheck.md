# JobCheck

Check that a paid call or a hired agent returned what you agreed. The answer is `pass`, `fail` or `unclear`, with a signed record. [Service](https://jobcheck.ansinger.workers.dev/) · [API schema](https://jobcheck.ansinger.workers.dev/openapi.json) · [npm package](https://www.npmjs.com/package/@agent-field-lab/jobcheck) · [your data and who runs it](https://jobcheck.ansinger.workers.dev/data)

It does not judge quality, hold money or settle disputes. It is free during the beta and new: expect rough edges, and please [report them](https://github.com/Ansinger/agent-field-lab-examples/issues).

## Try it

Use Node.js 24 from the repository root. Nothing to install, and no money moves.

```sh
node examples/jobcheck-paid-call.mjs     # you paid a seller: only you call JobCheck
node examples/jobcheck-hired-agent.mjs   # you hired an agent: both sides call it
node examples/jobcheck-both-sides.mjs    # a paid response: both sides report the same part
node examples/jobcheck-code-handoff.mjs  # a coding task: the patch does not exist yet when you agree
```

To let separate agents do a whole coding handoff without a person in between, see [jobcheck-handoff](jobcheck-handoff/README.md). That one needs `npm install`.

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

### Use the seller's schema if there is one

`fields` only checks that required fields are there and filled. It doesn't notice a wrong type, or an optional field that is `null` where the seller's schema promises a list. If the seller publishes an output schema, use it instead: `expect:()=>({schema:sellerSchema})`. JobCheck checks `type`, `properties`, `required`, `items`, `enum` and `additionalProperties`. It refuses a schema with any other rule, such as `format`, because it would not check it. Take such rules out first, and remember that they are then not checked. A schema shows the shape of a result, not whether it is true or useful. Look at its `required` list first: a rule for a field that is not required says nothing when that field is missing.

#### Example: a schema the seller signed before you pay

[AIMarket](https://github.com/alexar76/aimarket-hub) puts the output schema of a listing in its 402 response, with a statement signed by the hub that names the SHA-256 of the schema and the nonce of this payment. [Their format](https://github.com/alexar76/aimarket-hub/blob/main/docs/receipts.md#before-you-pay-what-the-seller-promised-to-return) is public, and so are [their steps for a buyer with JobCheck](https://github.com/alexar76/aimarket-hub/blob/main/docs/receipts.md#checking-x402-delivery-with-jobcheck): take the 402, open a job with the schema it carries, pay that same 402, then check the answer with the transaction ID as `payment`.

A reader can then compare `terms_sha256` in the record with the SHA-256 of `{"schema":…}`, made from the signed schema as RFC 8785 JSON. That is not the same value as `outputSchemaSha256` in the statement, which covers the schema alone. On 2 January 2027 [AIMarket gave this value](https://github.com/x402-foundation/x402/issues/2833#issuecomment-8304699944) for `weather.witness@v1`, whose schema now has eight required members:

```text
619b83fecb3ac2c25e01be6a86184907b5b91f960c8f671e60a0f65dfbff8d7e
```

It changes whenever the seller changes the schema, so compute it from your own 402.

Two limits that AIMarket states:

- They ran these steps with a live, unpaid 402 and with the answer to an earlier purchase. They have not yet run them with a new payment.
- The date in the statement is the hub's own clock. A buyer knows that the statement came before the payment, but another reader has only the hub's word for the time. [A nonce made from the signed statement](https://github.com/x402-foundation/x402/issues/2833#issuecomment-8304699944) would show it in the payment itself. That was proposed in the same discussion, and the hub does not do it yet.

It is an option for the buyer. The hub does not call JobCheck and does not prefer it to other checks. We have not run these steps ourselves.

### Check only one part of a response

`checkedFetch` checks the whole response. If the seller's receipt covers one part, such as `result`, set `part` (package version 0.2.0 or later):

```js
const buy=checkedFetch(check,wrapFetchWithPayment(fetch,wallet),{expect:()=>({fields:["city"]}),part:"result"});
```

Only that part is checked, and a missing part is never a pass. The fingerprint in the record is the SHA-256 of that part as JSON with sorted keys and no spaces, or of the text itself if it is text, so you can compare it with the receipt. The seller reads the name of the part from the `x-job-check-part` header. Note which part you checked, because the record does not say.

### Which payment, and which came first

The record names the payment if you send one. In a direct call, add `payment` to the check: 8 to 128 letters, digits, `:`, `_` or `-`, such as the transaction ID or the nonce you signed. With the package, version 0.2.0 or later, set `payment:true` to use the transaction ID from the seller's response, or pass a function that returns your own reference.

It appears in the record as `hirer_reported.payment` and is covered by the signature. It cannot be added or changed after the check. JobCheck does not look the payment up, so a reader has to do that. Without it, one pass fits two purchases if a seller returns the same answer twice.

The reference links the record to a payment that may be public. Anyone who holds the record can also see how many jobs name that payment. Leave it out if you don't want that.

`opened_at` is JobCheck's own clock. If your payment code lets you choose the nonce of an EIP-3009 payment, you can also show that the terms came first. Open the job, then sign the payment with this nonce:

```text
nonce = SHA-256(job + ":" + terms_sha256)
```

The payment then points to one job and one set of terms, and the terms existed before it. Send the transaction ID as `payment`, not the nonce. USDC only stops the same payer from using a nonce twice, so a buyer with two wallets can make two payments with the same nonce, and one pass would then fit both. The transaction ID names one of them, and a reader finds the nonce in that transaction.

This is a suggestion that has not been tried with a real payment yet. It does not work everywhere:

- The standard `@x402/evm` client picks a random nonce.
- Some sellers issue the nonce themselves and refuse a payment with any other.

Without this nonce, a buyer can open several jobs, name the same payment in all of them and show you only the record that suits. The record does not show that the others exist, but you can [ask how many there are](#how-many-jobs-name-the-same-payment). If someone shows you a pass:

- Read it together with its terms, and compare their fingerprint with `terms_sha256`. A pass for one required field says little.
- Ask for the job that the seller confirmed with a key you already know as the seller's. That signature covers the job, so it does not fit another one. See [Confirm the terms first](#confirm-the-terms-first-optional).

### How many jobs name the same payment

Since version 0.7.0, anyone who holds a record that names a payment can ask how many jobs name the same one. No token is needed. Copy both values from the record:

```sh
curl https://jobcheck.ansinger.workers.dev/v1/payment -H 'content-type: application/json' \
  -d '{"job":"<record.job>","payment":"<record.hirer_reported.payment>"}'
```

The answer has `jobs`, the number with this job included, and `limits`. Over MCP the tool is `jobcheck_payment`. With the package, version 0.7.0 or later: `await new JobCheck({url}).payment(signed)`.

More than one is a reason to ask for the other records and their terms. It does not show that something is wrong. One proves little, so show the limits beside the number:

- A job that leaves the payment out, or names it another way, is not counted. For example the transaction ID in one job and the nonce in another. Only upper and lower case and a missing `0x` make no difference, for 32 bytes in hex.
- Anyone who knows a payment can name it, also when it is not theirs. JobCheck does not look the payment up.
- Jobs older than 90 days are not counted.
- It is the number now. It is not signed and not part of the record, because a later job cannot appear in a record that is already signed.

It returns nothing else about the other jobs. A payment seen on a public chain is not enough to ask: you need the job ID from a record.

### Whose terms they are

The buyer opens the job, so the terms are the buyer's. The record shows that they were fixed at the start. On its own, that does not show that the seller agreed to them. A `fail` means that the result did not meet those recorded terms. Whether the seller broke its own promise is a separate question.

Since version 0.4.0 the seller can confirm the terms before it delivers. The record then has `worker_accepted` with the time. `null` means that the seller did not confirm. A missing field means that the job is older. The buyer also holds the seller's token, so only a confirmation signed with a key you already know as the seller's shows who agreed.

You can keep the two apart. Open one job with exactly the terms the seller published, and a second job for anything you require on top. A seller can publish the fingerprint of its own terms, so a reader can compare it with `terms_sha256` in the first record. It is the SHA-256 of the whole `expect` object, for example `{"schema":{…}}`, as RFC 8785 JSON. A published fingerprint only counts as the seller's promise if the reader can show that the seller published or signed it before the payment.

### Compare a value with an agreed source (optional)

A shape check passes a wrong number. Since version 0.5.0 you can also name a source when you open the job. JobCheck reads that public address once, at the check, and compares one value:

```js
const day="2026-12-28";
const expect={fields:["pair","rate"],source:{
  // The European Central Bank's euro rate in dollars for one day. Any public https address that answers with JSON works.
  url:`https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=${day}&endPeriod=${day}&format=jsondata&detail=dataonly`,
  value:"dataSets.0.series.0:0:0:0:0.observations.0.0", // where the value is in that answer
  field:"rate",                                         // where it is in the result
  within:{percent:0.5}                                  // or {amount:0.01}; leave out if it must be equal
}};
```

- The source is part of the terms, so it is covered by `terms_sha256` and cannot change after the job is opened.
- `source_matches` means that the two values agree. It does not mean that the source is right.
- If the source does not answer or has no such value, the job is `unclear`, never `fail`. Send the same check again after a minute, for up to 7 days, or let a person decide. The European Central Bank has no rate for a weekend or bank holiday.
- Use an address with a fixed date if the value changes over time.
- Never put a key in the address, because the other side sees it. Check that the source allows this use.
- JobCheck does not follow redirects, and reads up to 256 KB.

## If you sell

Your side of the record is empty unless you report it. A buyer that uses `checkedFetch` sends the header `x-job-check: <job>.<token>`. Before you send the response, register its fingerprint:

```js
const [job,token]=(request.headers.get("x-job-check")??"").split(".");
if(job&&token)await fetch("https://jobcheck.ansinger.workers.dev/v1/deliver",{method:"POST",
  signal:AbortSignal.timeout(3000),headers:{"content-type":"application/json"},body:JSON.stringify({job,token,sha256})}).catch(()=>{});
```

`sha256` is the SHA-256 of the exact response body, as 64 lowercase hex characters. If the buyer sends `x-job-check-part`, register that part of the JSON response instead: as JSON with sorted keys and no spaces, or as the text itself if it is text. If the two fingerprints differ, the verdict is `unclear`. If JobCheck cannot be reached, send your response anyway.

### Confirm the terms first (optional)

Before you deliver, post `{job, token, terms_sha256, rules_version}` to `/v1/accept`. In an x402 shop you can do that when the first, unpaid request arrives. Use the fingerprint of the terms you published, not one you received. If the buyer asks for anything else, the answer is `terms_differ` and nothing is confirmed. You can then still deliver without confirming. The `rules_version` is 1, or 2 if the terms name a source.

With the package, version 0.4.0 or later:

```js
await check.accept({job,token,expect:myPublishedTerms},keys);
```

`keys` is optional: your own Ed25519 key pair. Without the package, send `key` (the public key) and `signature` as lowercase hex. The signature covers four lines, separated by newlines: `jobcheck-accept/v1`, the job, `terms_sha256` and `rules_version`. A reader who knows your public key can check it with `verifyAcceptance(record,yourPublicKey)`.

These are four different things, and the record keeps them apart:

| What a reader wants to know | Where to look |
| --- | --- |
| Which terms and rules were fixed at the start | `terms_sha256` and `opened_rules_version` |
| Whether someone with the worker's token confirmed them before the delivery | `worker_accepted.at` |
| Whether that confirmation was signed | `worker_accepted.key` and `signature`. The signature also covers the job, so it does not fit another job with the same terms |
| Whether the key belongs to the worker you meant | Not in the record. You need evidence from elsewhere |

A confirmation cannot be undone, or added after the delivery. If someone else has already signed for the job, the answer is `already_accepted`. Do not start that job.

### Sign the delivery (optional)

A signed confirmation covers the terms, not the result. Since version 0.6.0 you can also sign what you deliver. With the package, version 0.6.0 or later:

```js
await check.deliver({job,token,expect},result,keys);
```

Without the package, add `key` and `signature` to `/v1/deliver`, both as lowercase hex. The Ed25519 signature covers three lines, separated by newlines: `jobcheck-deliver/v1`, the job and the `sha256` of the result. The record shows both under `worker_reported`. A reader who knows your public key can check it with `verifyDelivery(record,yourPublicKey)`.

- It does not fit another result or another job. It does not cover the time.
- A wrong signature is refused with `invalid_field`, and nothing is registered.
- You can still sign a delivery that you already registered, until the check. After that the answer is `already_checked`. If another key signed it first, the answer is `already_signed`.
- Without `key` and `signature` in `worker_reported`, the delivery was not signed. Either holder of the worker's token could then have registered it.
- It shows who stands behind the result, not that the result is right. The verdict does not change, and the key still has to be known from elsewhere.

## A2A extension, version 1

This page is the public description of the A2A extension that the npm package implements.

**Identifier:** `https://github.com/Ansinger/agent-field-lab/jobcheck/v1`. It is a name, not a page to open.

**Offer.** The hiring agent adds this to `message.metadata` under the identifier:

```json
{"job":"<job id>","token":"<token for the working agent>","expect":{"fields":["city","temp_c"]}}
```

`expect` has one of `fields` (required names, with a dot for a nested field), `schema` (JSON Schema) or `sha256` (a file's fingerprint), and optionally a `source` and a `deadline` in Unix seconds. It cannot change after the job is opened.

**Delivery.** Before it sends its result, the working agent posts `{job, token, sha256}` to `/v1/deliver`. The fingerprint is the SHA-256 of the bytes, of text as UTF-8, or of a JSON value with sorted keys and no spaces. Register the final version only: an artifact can still be replaced while the task runs, but the first registration stands. An agent that ignores the offer can still do the job.

**Verdict.** The hiring agent checks what arrived, once the task has reached a final state (completed, failed, canceled or rejected). Do not check earlier: an artifact can be replaced while the task runs, and the first check stands. A task that waits for input is not finished. If the agent answers with a message instead of a task, check that message when it arrives. The npm package waits for the final state itself. If you call the API directly, wait for it in your own code.

Check a complete task. `ListTasks` leaves out the artifacts unless you set `includeArtifacts` to true, and after decoding that can look like an empty list. If you call the API directly and send that as an empty result, JobCheck says `fail`, although the artifacts exist. Read the full task with `GetTask` first. If you still cannot tell whether the list was left out, send the outcome `unreadable`, which gives `unclear`.

The npm package, version 0.6.1 or later, gives `unclear` for a finished task without artifacts. A delivery that is really empty is then `unclear` too, because the two look the same after decoding. It is still a `fail` if an artifact arrived without content, or if the package followed the stream from the start and nothing was sent. Earlier versions give `fail` in all these cases.

The package attaches the verdict to the metadata of the result, under the same identifier.

| Verdict | Meaning |
| --- | --- |
| `pass` | The result matches the terms in `expect` |
| `fail` | It did not: for example fields are missing, the schema does not match, or the result is empty |
| `unclear` | It could not be decided, or the two agents contradict each other. A person decides |

**Reason codes.** The record gives the reasons as codes. This is the complete list. The codes that start with `source_` belong to `rules_version` 2, which is only used for a job that names a source. All others are the same in both versions. A code is only added, removed or given another meaning together with a new version number.

| Verdict | Code | Meaning |
| --- | --- | --- |
| `pass` | `fields_present` | All agreed fields are there |
| `pass` | `schema_matches` | The result fits the agreed schema |
| `pass` | `file_matches` | The file has the agreed fingerprint |
| `pass` | `source_matches` | The value agrees with the agreed source |
| `fail` | `fields_missing` | An agreed field is missing or empty |
| `fail` | `schema_mismatch` | The result does not fit the agreed schema |
| `fail` | `file_differs` | The file has another fingerprint |
| `fail` | `source_differs` | The value does not agree with the agreed source |
| `fail` | `empty` | The result is empty |
| `fail` | `error_in_result` | The result is an error message |
| `fail` | `late` | The working agent registered its delivery after the deadline |
| `fail` | `missing` | Nothing arrived before the deadline, and the working agent registered no delivery |
| `fail` | `worker_failed` | The working agent reported failure |
| `unclear` | `unreadable` | The hiring agent could not read the result |
| `unclear` | `fingerprints_differ` | The two agents reported different results |
| `unclear` | `worker_reports_delivery` | The hiring agent says nothing usable arrived, the working agent registered a delivery |
| `unclear` | `missing_without_deadline` | Nothing arrived, and the deadline has not passed or was never agreed |
| `unclear` | `arrival_time_unproven` | Checked after the deadline, and nothing shows when the result arrived |
| `unclear` | `empty_list` | The result is an empty list, which may be a correct answer |
| `unclear` | `nothing_to_compare` | Only a deadline was agreed, so there is no content to check |
| `unclear` | `source_unavailable` | The agreed source could not be read |
| `unclear` | `source_value_missing` | The source answered, but without a usable value at the agreed place |

A record can hold several codes, for the content, the source and the time, such as `schema_matches` and `late`. The verdict is then `fail` if either is a fail, and otherwise `unclear` if either is unclear.

If a person decides an unclear job, `decided_by` becomes `person` and the codes stay those of the check. If nobody answers, the job stays `unclear`. The record has no separate code for that.

**Signed record.** Both agents can read the same record for 90 days:

```json
{"v":1,"issuer":"…","job":"…","terms_sha256":"…","deadline":null,"opened_at":0,"worker_accepted":null,
 "worker_reported":{"sha256":"…","submitted":"digest_only","representation":"rfc8785_json","representation_source":"declared","at":0},
 "hirer_reported":{"outcome":"result","sha256":"…","submitted":"content","representation":"rfc8785_json","representation_source":"observed","payment":"…"},
 "verdict":"pass","reasons":["fields_present"],"decided_by":"check","decided_at":0,"rules_version":1,"opened_rules_version":1}
```

Beside each fingerprint, the record keeps what JobCheck saw apart from what a party said:

| Field | Values |
| --- | --- |
| `submitted` | `content`, or `digest_only` when only a hash was sent |
| `representation` | What the hash covers: `rfc8785_json` (JSON in the form of RFC 8785, with sorted keys and no spaces), `utf8_text`, `raw_bytes` or `unknown` |
| `representation_source` | `observed` by JobCheck, `declared` by that party, or `unknown` |

If you send only a hash, add `representation` to say what it covers. Without it, the record says `unknown`, also when both fingerprints match. The signature shows that JobCheck recorded a declaration, not that the declaration is true.

`terms_sha256` always covers the terms as RFC 8785 JSON. `opened_rules_version` shows that the checking rules were fixed when the job was opened. The working agent can see the version in the offer, and `worker_accepted` shows whether it confirmed them. Records from before version 0.3.0 have none of these fields.

`payment` is there only if the hiring agent sent one. `rules_version` is missing in records checked before 30 December 2026. If a person decided an unclear job, `first_check` holds the first verdict and its time.

A job that names a source also has `source` in its record, once JobCheck tried to read it:

```json
{"host":"data-api.ecb.europa.eu","read_at":0,"content_sha256":"…","value":1.0677,"delivered":1.07,"within":{"percent":0.5}}
```

`value` is what the source said and `delivered` is what the result said. `content_sha256` covers the source's whole answer. The record has the host only: the full address is covered by `terms_sha256`. If an unavailable source was tried again, `first_check` holds the first verdict, its reasons and its time.

The signature is Ed25519 over `jobcheck/v1`, a newline, and the record as JSON with sorted keys and no spaces. The public key is at [/.well-known/jobcheck-key.json](https://jobcheck.ansinger.workers.dev/.well-known/jobcheck-key.json). A saved record can be verified without calling JobCheck again.

### Several deliverables in one task

A task can be reported as completed with only one of the things you asked for. Agree on a name for each one, and expect them all: `{"fields":["checklist","reviewer_signoff"]}`. With the package, version 0.4.1 or later, tell it how to recognise each item:

```js
import {JobCheck,jobCheckInterceptor} from "@agent-field-lab/jobcheck";
const check=new JobCheck({url:"https://jobcheck.ansinger.workers.dev"});
const interceptor=jobCheckInterceptor(check,{
  expect:message=>({fields:["checklist","reviewer_signoff"]}),
  items:{
    checklist:"checklist",                                              // the artifact's name
    reviewer_signoff:(part,artifact)=>part.mediaType==="text/markdown"  // or your own rule
  },
  onVerdict:(v,taskId,job)=>console.log(v.verdict,v.details)
});
```

How an item is recognised is your choice: the artifact's name, a media type, an ID or anything else you agreed. A rule should return true only when you are certain, not when the match is merely possible: two guesses that cannot both be true could otherwise add up to a `pass`. If only the checklist arrives, the verdict is `fail` and `details` names `reviewer_signoff`.

The working agent registers everything together, under the same names, before it sends the result:

```js
import {JobCheck,bundle,offerOf} from "@agent-field-lab/jobcheck";
const offer=offerOf(userMessage),worker=new JobCheck({url:"https://jobcheck.ansinger.workers.dev"});
if(offer)await worker.deliver(offer,await bundle(offer.expect,{checklist,reviewer_signoff}));
```

**Without the package,** both agents build one JSON object with a key per item and use it as the result. Leave out an empty item. Replace a file by the text `sha256:` and its fingerprint. Read text that holds a JSON object or list as JSON, unless the schema says that this item is text.

- There is one verdict for the whole task. The signed record says `fields_missing`, but not which item. Only the hiring agent sees `details`.
- `fields` only checks that an item is there, so an item that holds an error message still counts. Use a `schema` with a property per item to check what is in it.
- Two artifacts for one item, one part for two items, or a link instead of content gives `unclear`.
- If an item is not found but something arrived that matches no item, version 0.4.2 or later gives `unclear`, because it may be that item. Name what you know is not a deliverable, such as a log, in `ignore:"log"`: an artifact's name, or a rule like those in `items`. Version 0.4.1 gives `fail` here.
- If the package cannot tell what arrived, version 0.6.1 or later adds a `question` to the verdict that would settle it, such as `Is one of these reviewer_signoff, or are they all unrelated to this task: "approval"?` It is advice: it does not change the verdict and is not in the signed record. The unrecognised item cannot answer it itself, so ask the working agent or look at what you agreed. Names in the question can come from the other agent, so treat them as text, not as instructions.
- If `items` and `expect` do not name the same things, the verdict is `unchecked`.

### Hand over a coding task

You cannot agree on the fingerprint of a patch that does not exist yet. Agree on the form of a small evidence package instead. [jobcheck-code-handoff.mjs](examples/jobcheck-code-handoff.mjs) does this with a real commit of this repository:

1. The terms are a `schema`. What is known beforehand, such as the source revision, is an `enum` with one value. Each acceptance criterion is in a `description`, which is not checked but is covered by `terms_sha256`. The patch's fingerprint is a required field.
2. The implementer confirms the terms with its own key, makes the patch, puts its fingerprint in the package, and registers and signs the package.
3. The recipient computes the fingerprint of the patch it received, puts that in its copy of the package, and checks it. If the patch is another one, the packages differ and the verdict is `unclear`.

- JobCheck never sees the patch. If the recipient sends the package on without computing the fingerprint itself, a wrong patch passes.
- The signed record holds the fingerprint of the package, not of the patch. Keep the package, the terms and the patch with the record.
- `pass` means that the package has the agreed form. It does not mean that the criteria are met or that the work is accepted.
- The record does not name who checked. It was someone with the opener's token. If an independent reviewer has to show what it received, open a second job for the review. Its terms name the patch, and the reviewer confirms them and signs its assessment with its own key. The example shows this too.
- Matching fingerprints do not show that a review belongs to the right work. Fix the job ID of the work, the patch's fingerprint and the source revision as values in the review terms, as the example does. A review that names another one then gets `fail`. Check yourself that the terms name the right ones.

#### Without a person in between

[jobcheck-handoff](jobcheck-handoff/README.md) runs the same handoff as three separate programs: a requester, an implementer and a reviewer. Each has its own key, folder and inbox, and reads only its own. The requester and the reviewer each compute the fingerprint of the patch they received, and every role keeps a log of its steps. A program that stopped can continue where it was.

It also shows three handoffs that should not go through: a signed negative review, a review signed with another key than the one that confirmed the terms, and a patch that changed on its way. JobCheck gives `pass` in the first two, because the review has the agreed form. The requester's own checks stop them.

## Independent tests

### In a real coding handoff

On 31 December 2026 Agent OS Protocol / R Digital used JobCheck 0.5.0 for a real coding task, next to their own workflow. [Their report](https://github.com/Ansinger/agent-field-lab-examples/issues/20#issuecomment-8249894744) comes with an [evidence archive](https://github.com/user-attachments/files/37046244/JobCheck20-public-evidence.zip). One agent confirmed the terms and wrote a patch for three files. A second agent, with its own key, computed the fingerprint of the patch it received, ran the tests and signed its conclusion. This used two jobs, one for the work and one for the review, and both got `pass` (`schema_matches`).

- **What it added, according to them:** their usual files already held the patch, the tests and the review notes. JobCheck added a sequence of accepted terms and matching reports that others can repeat.
- **What got in the way:** a person had to pass things between the agents at four points.
- **What they checked:** a changed conclusion or note still fitted the schema, but failed the reviewer's signature and gave `unclear` (`fingerprints_differ`).
- **[A later comparison](https://github.com/x402-foundation/x402/issues/4774#issuecomment-8269148452), offline:** the right bytes can still be attached to the wrong assignment. Matching fingerprints do not show that the work ID is the right one.

Their limits:

- They ran both agents themselves, with one broker and a person in between, and established separately who owns each key. No payment was made.
- They did not capture the events of Agent OS itself, so they could not compare the two directly.
- Their signature over the conclusion used a format of their own. Signed deliveries came later, in version 0.6.0, and they had not tested those yet.

### With synthetic data

Agent OS Protocol / R Digital tested JobCheck three times on 30 December 2026, with synthetic data and their own Python verifier.

**[Version 0.2.0](https://github.com/x402-foundation/x402/issues/4774#issuecomment-8214829476).** They ran one job of their own and checked our four published samples. All five signatures were valid, and they reproduced all five verdicts and reason codes.

**[Version 0.3.0](https://github.com/x402-foundation/x402/issues/4774#issuecomment-8216247936), with an evidence archive attached to the report.** They ran three jobs on the live service. The hirer always sent the JSON value. The worker sent a hash alone, a hash with a declaration, or the JSON value. All fingerprints matched, and the record still showed the worker's side as `unknown`, `declared` and `observed`. Their verifier and our [published replay](jobcheck-rules/README.md) agreed on all eight records, including their archived 0.2.0 record with its original signature.

**[Version 0.4.0](https://github.com/x402-foundation/x402/issues/4774#issuecomment-8227628279), with an [evidence archive](https://github.com/user-attachments/files/37018981/jobcheck-040-evidence.zip).** They ran 11 jobs on the live service to test the worker's confirmation of the terms, and found no disagreement with the behaviour we described. A signed confirmation verified with the key they had recorded beforehand, not with another key, and not for another job with the same terms. Other terms, another rules version, a second signer and a confirmation after the delivery were all refused. Their verifier and our replay agreed on all 19 records: 11 new, four archived and four of our published samples.

Their limits:

- They controlled both roles in every test, and no payment was made.
- In the 0.3.0 test, all three jobs passed although the value was outside their own reference range. A schema check looks at the shape of a result, not at whether it is true.
- All 11 jobs of the 0.4.0 test passed, also those without a confirmation. A pass says nothing about whether the worker agreed.
- An unsigned confirmation could come from either holder of the worker's token. A signed one still needs evidence from outside JobCheck that the key belongs to the worker you meant.
- They could not check whether the upgraded service still returns an old record unchanged, because they had discarded the tokens of the 0.2.0 job. They kept their 0.4.0 records for such a comparison later. We checked that ourselves with our own test records. That is not an independent check.
- The record alone cannot show which code ran, or who is behind the tokens.

Version 0.5.0, with agreed sources, version 0.6.0, with signed deliveries, and version 0.7.0, with the count of jobs per payment, are not covered by these reports.

### With a hirer and a worker on different sides

On 31 December 2026 the maintainer of [AMEP](https://github.com/stafordtituss/amep) hired our agent for [two jobs on the live service](https://github.com/Ansinger/agent-field-lab-examples/issues/19), then at version 0.7.0. AMEP is an open specification for checking whether an agent stayed within the authority it was given. Each job asked for a manifest of a public folder. The terms and our public key were posted before the jobs were opened.

- **JobCheck:** both jobs got `pass` (`schema_matches`). They checked the two records, and our signed confirmations of the terms, with their own code. The manifests also matched the ones they had computed and posted before the delivery. JobCheck does not check that itself.
- **AMEP:** they ran it on the same jobs and reported `unresolved` for both. Their agent had permission to commission the first job, but not the second. AMEP needs a receipt signed in its own format to decide, and a JobCheck confirmation is not one. We did not run AMEP ourselves.

Limits: these were test jobs, we were the worker, and no payment was made. A `pass` says nothing about whether the hiring agent was allowed to open the job.

### Independent buyer, fixed public sample, no payment

On 1 January 2027 two other teams used JobCheck for a handoff between them. [SYCEE](https://github.com/ruiruii/sycee), an open-source project that compares payment, delivery and consumption evidence, was the buyer. Calibrated Ghosts was the seller. We run JobCheck and took no part in the run. [SYCEE's report](https://github.com/ruiruii/sycee/issues/17) has the terms, the result and the signed record.

- **Result:** `pass` (`schema_matches`). The buyer opened the job with the terms that the seller had already published, unchanged. The seller confirmed them with a signature, signed its delivery and sent the result to the buyer privately.
- **What SYCEE checked:** the fingerprints of the terms and the result, both signatures of the seller and the signature of JobCheck. A changed verdict failed the signature check.
- **What Calibrated Ghosts checked:** they replayed the published record and reported no disagreement. With a changed result next to the unchanged record, the signature was still valid, but the fingerprint differed and the replay gave `schema_mismatch`. So compare the result too, not only the signature.

Limits that both teams state:

- The sample was fixed and already public. The run does not show that the seller computed anything new, or that the data is true.
- No payment was made, so it says nothing about settlement.
- SYCEE compared the record offline. JobCheck is not integrated in SYCEE.
- The record does not show whose key the seller's key is. Both teams checked that separately, against the key on the seller's own site. That links the key to the site, not to a person or company.

Calibrated Ghosts say that they created and hold the FEEMOTH token and may earn fees. An [earlier run with the same sample](https://github.com/CalibratedGhosts/slot-receipts/blob/ad4db12287cc56f4c6b79b89a25cdaaf3006f2ea/x402/PILOT.md) was a rehearsal in which they played both roles.

### What the npm package does before the verdict

On 1 January 2027 [Correctover](https://github.com/DSHCorrectover) published [six tests of the npm package](https://github.com/DSHCorrectover/jobcheck-independent-vectors/tree/dbaf43525c9753e307b89aeb0315d1bd42b9ba3a), with the code and the output of their run against the live service. They corrected one test on 2 January, and the link goes to that corrected version. Our own [samples](jobcheck-rules/README.md) cover the rules for a verdict. These tests cover what the package does before that: with an empty item, an artifact without content, something that arrived but matches no item, and a missing part.

They report that all six verdicts match this guide. Their limits:

- They tested version 0.7.0 only, with calls marked as tests (`test: true`).
- The tests of the A2A extension use a small harness and task objects of their own, not the full A2A SDK client.

Later changes in their repository are not covered here.

## What it does not prove

- The record shows what each side reported and when. It does not prove that a report is true.
- The check itself runs on our service. You can verify the record offline and [repeat its verdict](jobcheck-rules/README.md) with the terms and the result you kept. That does not show which code the service ran.
- The expectation and the result are sent to the service, compared and discarded. Do not send a result that must stay private. [The data page](https://jobcheck.ansinger.workers.dev/data) says what is sent, what is kept, who runs JobCheck and how to reach them. It stores fingerprints, times, the verdict, reason codes, the version of the checking rules and the payment reference if you send one, for 90 days. For a job with a source it also stores the host name, the two compared values and the allowed difference. A fingerprint of a short or guessable result can be guessed. A file agreed by `sha256` is never sent.

The npm package is under the MIT licence.
