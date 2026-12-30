# JobCheck rules: repeat a verdict yourself

`rules.mjs` holds the rules that turn agreed terms and a result into `pass`, `fail` or `unclear`. This is `rules_version` 1, used by JobCheck 0.2.0 since 30 December 2026.

```sh
node jobcheck-rules/replay.mjs                # the four samples
node jobcheck-rules/replay.mjs my-job.json    # a job of your own
```

It needs Node.js 24, installs nothing and sends nothing. For your own job, keep the terms, the exact result you sent to `check`, and the signed record:

```json
{"expect":{"fields":["city"]},"result":{"city":"Utrecht"},"signed":{"record":{},"signature":"…","key":"…"}}
```

The replay checks the signature, compares the fingerprints of the terms and the result, and decides again. It exits with code 1 if anything differs. The public key is written in `replay.mjs`, so a different key inside a record is not trusted.

## The samples

Each one is a real signed record of the live service, made with the invented exchange rate report from the [evaluation fixtures](../evaluation-fixtures/README.md).

| Sample | Verdict | Why |
| --- | --- | --- |
| `1-shape-matches` | pass | Both sides report the same result and it matches the schema |
| `2-field-missing` | fail | `source` is missing |
| `3-shape-matches-rate-wrong` | pass | The rate is wrong, but JobCheck only checks the agreed shape |
| `4-reports-differ` | unclear | The two sides report different fingerprints |

Sample 3 was sent as text, so its fingerprint covers the exact bytes. The others were sent as JSON, so theirs covers the JSON with sorted keys and no spaces. These samples are from version 0.2.0, which did not say so in the record. Since 0.3.0 the record names it in `representation`.

## What a matching replay shows

- The stated verdict follows from these rules, these terms and this result.
- It does not show that the service ran exactly this file. The rest of the service is not public.
- It does not show that a report or a time is true. The times are the service's own clock, and the replay uses them as recorded.
- It does not show that both sides agreed to this rules version. Since version 0.3.0, `opened_rules_version` shows that it was fixed when the job was opened.
- It cannot repeat a person's decision, only the check before it.

Records checked before 30 December 2026 do not name a rules version, so the replay reports their verdict as different.

The files in this folder are under the MIT licence.
