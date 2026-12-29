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

## Run it

```sh
npm install
npm test
node freeze.mjs   # reads the list again and rewrites subset.tsv
```

The list changes daily, so a new run gives other counts and another file hash. Freeze again shortly before a round, and commit the result before the first payment.
