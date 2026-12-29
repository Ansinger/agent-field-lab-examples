"""Second check in Python, written from the README rather than shared with replay.mjs.
It recomputes the digests and outcomes from the fixture files and compares them with observations.json.
  python3 check.py
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
read = lambda p: (ROOT / p).read_bytes()
digest = lambda b: "sha256:" + hashlib.sha256(b).hexdigest()
# Equal to RFC 8785 for the plain ASCII keys and short numbers in these fixtures, not in general.
canonical = lambda v: json.dumps(v, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
is_number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
problems = []


def same(case, what, expected, actual):
    if expected != actual:
        problems.append(f"{case}: {what}: recorded {expected}, computed {actual}")


def compare(version, required, value):
    reasons = []
    for field, kind in required.items():
        v = value.get(field)
        numeric_text = version == "1.0.0" and isinstance(v, str) and re.fullmatch(r"-?[0-9]+(\.[0-9]+)?", v)
        if field not in value:
            reasons.append("missing:" + field)
        elif not (isinstance(v, str) if kind == "string" else is_number(v) or numeric_text):
            reasons.append("wrong_type:" + field)
    return ("fail" if reasons else "pass"), reasons


recorded = {c["case"]: c for c in json.loads(read("observations.json"))["cases"]}
folders = sorted(p.name for p in (ROOT / "cases").iterdir())
same("all", "list of cases", sorted(recorded), folders)
for name in folders:
    case, seen = json.loads(read(f"cases/{name}/case.json")), recorded[name]
    original, recovered = read(f"cases/{name}/original.json"), read(f"cases/{name}/recovered.json")
    value, delivery, agreement = json.loads(recovered), seen["delivery_integrity"], seen["agreement_compliance"]
    for label, data in (("original", original), ("recovered", recovered)):
        same(name, label + " bytes", delivery[label]["bytes_digest"], digest(data))
        same(name, label + " canonical", delivery[label]["canonical_digest"], digest(canonical(json.loads(data))))
    same(name, "byte_identical", delivery["byte_identical"], original == recovered)
    same(name, "canonical_identical", delivery["canonical_identical"], json.loads(original) == value)
    committed = case["commitment"]["criteria_digest"]
    same(name, "committed criteria", agreement["criteria_digest_committed"], committed)
    same(name, "number of evaluations", len(agreement["evaluations"]), len(case["evaluations"]))
    for given, e in zip(case["evaluations"], agreement["evaluations"]):
        version = re.search(r"-(\d+\.\d+\.\d+)\.mjs$", given["comparator"]).group(1)
        criteria = read(given["criteria"]) if given["criteria"] else None
        if committed is None:
            result = ("not_evaluated", ["no_criteria_agreed"])
        elif digest(criteria) != committed:
            result = ("undetermined", ["criteria_differ_from_commitment"])
        else:
            result = compare(version, json.loads(criteria)["required"], value)
        same(name, "outcome", (e["outcome"], e["reasons"]), result)
        same(name, "comparator", (e["comparator"]["version"], e["comparator"]["digest"]), (version, digest(read(given["comparator"]))))
        same(name, "supplied criteria", e["criteria_supplied"] and e["criteria_supplied"]["digest"], criteria and digest(criteria))
        same(name, "artifact", e["artifact_bytes_digest"], digest(recovered))
        same(name, "attribution", (e["by"], e["at"]), (given["by"], given["at"]))
    decision = case["adjudication"]
    if decision:
        same(name, "adjudication", agreement["adjudication"], {**decision, "evaluation_digests": [digest(canonical(e)) for e in agreement["evaluations"]]})
    last = decision or agreement["evaluations"][-1]
    same(name, "effective", agreement["effective"], {"outcome": last["outcome"], "decided_by": last["by"]})
    ref, semantic = json.loads(read(case["reference"])), seen["semantic_correctness"]
    same(name, "reference", semantic["reference"]["digest"], digest(read(case["reference"])))
    comparable = value["pair"] == ref["pair"] and value["observed_at"] == ref["observed_at"]
    close = abs(float(value["rate"]) - ref["rate"]) <= ref["tolerance"]
    same(name, "content", semantic["outcome"], ("correct" if close else "incorrect") if comparable else "undetermined")
print("\n".join(problems) or f"{len(folders)} cases agree with observations.json")
sys.exit(1 if problems else 0)
