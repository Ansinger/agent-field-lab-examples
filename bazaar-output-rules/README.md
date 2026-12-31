# Does a paid response follow the seller's own rules?

A proposed subset and comparator for a small x402 purchase round, both fixed before the first paid call. It makes no payments and contacts no seller.

## Where the rule lives

In a listing from the [public Bazaar list](https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources):

- The JSON Schema for the response body: `extensions.bazaar.schema.properties.output.properties.example`. It sits under `example` because the listing's schema describes the listing's own `info` object.
- The seller's sample response: `extensions.bazaar.info.output.example`. This is an example, not a rule.
- The rule belongs to one listing, so it is keyed to the `resource` URL and the method in `extensions.bazaar.info.input.method`, not to the seller. MCP listings have no method.
- A listing without a rule lacks that path, or has only a bare type such as `{"type":"object"}`.

## The groups

Counted on 29 December 2026, 07:46 UTC, over 61,601 listings:

| Group | Listings | Sites | Meaning |
| --- | --- | --- | --- |
| `required` | 9,343 | 907 | The rule names at least one required top-level field. |
| `loose` | 16,035 | 611 | There are rules, but no required top-level field. Many of these accept an unrelated object. |
| `none` | 36,223 | 2,444 | No usable rule. |

One site can be in several groups. Only `required` is in the proposed subset. For the other two groups a pass says little, so a failure rate there stays a lower bound.

`subset.tsv` holds the subset: method, resource and the SHA-256 of the rule (JSON with sorted keys). SHA-256 of the file: `9c8ebb0399d4fce74e4a443528252dc1deb282cf30da69a747afd60258b5fa2b`.

## The comparator

`compare({rule, frozen, body, complete})` in [rules.mjs](rules.mjs) reads the exact bytes that were served and records their SHA-256.

| Verdict | Reasons |
| --- | --- |
| `pass` | `follows_rules` |
| `fail` | `breaks_rules`, `not_json` |
| `unclear` | `rule_changed`, `rule_not_usable`, `response_not_read_completely` |

A pass means the response has the promised shape. It does not mean the content is true. `format` rules are not checked.

## Results from others

Both come from the [x402 discussion](https://github.com/x402-foundation/x402/issues/4367), and both authors agreed to the link. Read each one with its limits.

**[Stored responses checked against the full schema](https://github.com/x402-foundation/x402/issues/4367#issuecomment-8230932117)**, by sarmadahsan. The check used Ajv on saved purchases from October, for routes in `subset.tsv` whose rule was the same in October and December. Nine responses broke the seller's schema although every required field was there: an optional field was `null` where the schema promises an array. Without that field, local copies of all nine passed. A check on required fields alone misses this, so use the full schema.

- All nine came from one route, so this is not a rate. The sample was selective.
- The October and December rules match, but that can't establish the exact rule at payment time.
- It isn't known whether the mismatch affected anyone's work.

**[One response, published exactly as served](https://github.com/x402-foundation/x402/issues/4367#issuecomment-8230285894)**, by hristovdimitri2-hub. The comparator at commit `fa9b1ada` gave [`pass` with `follows_rules`](https://github.com/x402-foundation/x402/issues/4367#issuecomment-8231784663).

- It is one response from a seller buying from itself, not a rate.
- The pass covers the shape of that response only. The response itself says that its window was not read completely, and the rule doesn't look at that.
- The pass doesn't cover delivery.

## Run it

```sh
npm install
npm test
node freeze.mjs   # reads the list again and rewrites subset.tsv
```

The list changes daily, so a new run gives other counts and another file hash. Freeze again shortly before a round, and commit the result before the first payment.
