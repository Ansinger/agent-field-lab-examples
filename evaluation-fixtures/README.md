# Evaluation fixtures: recovered, as agreed, and correct are different things

Seven synthetic cases that keep four observations apart: settlement, delivery integrity, agreement compliance and semantic correctness. They follow a [discussion in the x402 repository](https://github.com/x402-foundation/x402/issues/4774). Nothing is paid and no service is called. Every name, time and rate is invented, so settlement is always `not_observed`.

These fixtures are independent of JobCheck and do not show its record format.

## Repeat the results

```sh
node replay.mjs      # Node.js 24, nothing to install
python3 check.py     # Python 3, a second implementation
```

Both exit with code 1 if a result differs from `observations.json`.

## The cases

| Case | Original bytes recovered | Agreement | Content |
| --- | --- | --- | --- |
| `01-recovered-criteria-met` | yes | pass | correct |
| `02-recovered-criteria-not-met` | yes | fail, `source` is missing | correct |
| `03-criteria-met-rate-wrong` | yes | pass | incorrect |
| `04-no-criteria-agreed` | yes | not_evaluated | correct |
| `05-evaluations-disagree` | yes | pass, then fail, then a person decides fail | correct |
| `06-same-content-other-bytes` | no, only the canonical content matches | pass | correct |
| `07-criteria-agreed-undetermined` | yes | undetermined | correct |

## How each value is made

- **Digests** are SHA-256 over the exact file bytes. The canonical digest is SHA-256 over the RFC 8785 form of the parsed JSON, and is always recorded separately.
- **Criteria** and **comparators** carry an id, a version and the digest of their file. The commitment holds the criteria digest from before the simulated payment.
- **Agreement**: `not_evaluated` means no criteria were agreed. `undetermined` means criteria were agreed, but the criteria supplied to the evaluator do not match the commitment. Otherwise the comparator answers `pass` or `fail`, with reasons.
- **Comparator versions**: `required-types` 1.0.0 accepts a numeric string as a number. Version 1.1.0 does not. That is why case 05 disagrees.
- **Adjudication** is a separate record. It holds the digests of the canonical form of the evaluations it decides on, and it does not change them. `effective` names the outcome that counts and who decided it. Without an adjudication that is the last evaluation.
- **Content** is compared with the pinned file in `reference/`, for the same pair and observation time, within its tolerance. A numeric string is read as a number here, because its format is a question for the agreement.

A failed check is only an observation. It does not authorize a payment, a new execution or a replacement of the artifact.
