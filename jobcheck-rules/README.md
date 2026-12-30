# JobCheck rules: repeat a verdict yourself

`rules.mjs` holds the rules that turn agreed terms and a result into `pass`, `fail` or `unclear`. It has two versions. `rules_version` 1 is used since JobCheck 0.2.0, 30 December 2026. Version 2, since 0.5.0, is only used for a job that names a [source](../jobcheck.md#compare-a-value-with-an-agreed-source-optional).

```sh
node jobcheck-rules/replay.mjs                # the samples
node jobcheck-rules/replay.mjs my-job.json    # a job of your own
```

It needs Node.js 24, installs nothing and sends nothing. For your own job, keep the terms, the exact result you sent to `check`, and the signed record:

```json
{"expect":{"fields":["city"]},"result":{"city":"Utrecht"},"signed":{"record":{},"signature":"…","key":"…"}}
```

The replay checks the signature, compares the fingerprints of the terms and the result, and decides again. For a job with a source it does not read the source again: it uses the value in the record. It exits with code 1 if anything differs. The public key is written in `replay.mjs`, so a different key inside a record is not trusted.

## The samples

Each one is a real signed record of the live service. Samples 1 to 4 use the invented exchange rate report from the [evaluation fixtures](../evaluation-fixtures/README.md). Samples 5 to 7 are our own test jobs, compared with the bank's real rate.

| Sample | Verdict | Why |
| --- | --- | --- |
| `1-shape-matches` | pass | Both sides report the same result and it matches the schema |
| `2-field-missing` | fail | `source` is missing |
| `3-shape-matches-rate-wrong` | pass | The rate is wrong, but JobCheck only checks the agreed shape |
| `4-reports-differ` | unclear | The two sides report different fingerprints |
| `5-source-matches` | pass | The rate is within 0.5 percent of the European Central Bank's rate for that day |
| `6-source-differs` | fail | The shape is right, but the rate is not |
| `7-source-has-no-value` | unclear | The day is a Saturday, for which the bank has no rate |

Sample 3 was sent as text, so its fingerprint covers the exact bytes. The others were sent as JSON, so theirs covers the JSON with sorted keys and no spaces. Samples 1 to 4 are from version 0.2.0, which did not say so in the record. Since 0.3.0 the record names it in `representation`.

## What a matching replay shows

- The stated verdict follows from these rules, these terms and this result.
- It does not show that the service ran exactly this file. The rest of the service is not public.
- It does not show that a report or a time is true. The times are the service's own clock, and the replay uses them as recorded.
- It does not show that both sides agreed to this rules version. Since version 0.3.0, `opened_rules_version` shows that it was fixed when the job was opened.
- It does not show that the source really said this, or that the source is right. `content_sha256` in the record lets you compare a copy of the source's answer that you saved yourself.
- It cannot repeat a person's decision, only the check before it.

Records checked before 30 December 2026 do not name a rules version, so the replay reports their verdict as different.

The files in this folder are under the MIT licence.
