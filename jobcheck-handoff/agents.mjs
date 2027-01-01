// The task and the work. This is the file you replace: the terms, and how your two agents write and review the patch.
// Here the patch is a real commit of this repository, and both agents are simple searches instead of a model.
// License: MIT
import {readFileSync} from "node:fs";
import {fingerprint} from "@agent-field-lab/jobcheck";

const agreed=value=>({type:"string",enum:[value]}); // a value that is known beforehand
const strict=(properties,description)=>({type:"object",additionalProperties:false,required:Object.keys(properties),properties,...(description?{description}:{})});
const claim=description=>strict({claim:{type:"string",enum:["met","not_met"]},evidence:{type:"string"}},description);

// What the requester asks for. The criteria are descriptions: not checked by JobCheck, but covered by the fingerprint of the terms.
export const workTerms={schema:strict({
  repository:agreed("https://github.com/Ansinger/agent-field-lab-examples"),
  source_revision:agreed("3b5f8c2c7ec346006c230a635a21f66a09a7b966"),
  patch_sha256:{type:"string",description:"SHA-256 of the exact bytes of the patch file, as lowercase hex."},
  criteria:strict({
    unclear_explained:claim("jobcheck.md says when an unrecognised deliverable is unclear, and from which version."),
    only_the_guide:claim("The patch changes jobcheck.md and no other file.")
  })
})};
// What the reviewer must deliver. The three values are fixed, so a review of other work gets a fail.
export const reviewTerms=({reviewed_job,patch_sha256,source_revision})=>({schema:strict({
  reviewed_job:agreed(reviewed_job),patch_sha256:agreed(patch_sha256),source_revision:agreed(source_revision),
  conclusion:{type:"string",enum:["criteria_met","criteria_not_met","undecided"]},notes:{type:"string"}
})});

// The implementer's work: terms in, patch and evidence out.
export async function implement(terms){
  let patch=readFileSync(new URL("../examples/data/code-handoff.patch",import.meta.url));
  // For the run "negative": a patch that also changes another file, while the implementer claims that it does not.
  if(process.env.HANDOFF_CASE==="negative")patch=Buffer.concat([patch,Buffer.from("diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n@@ -1 +1,2 @@\n # Agent Field Lab examples\n+One more line.\n")]);
  const fixed=terms.schema.properties;
  return {patch,evidence:{repository:fixed.repository.enum[0],source_revision:fixed.source_revision.enum[0],patch_sha256:await fingerprint(patch),criteria:{
    unclear_explained:{claim:"met",evidence:"Added a line that names the version and the verdict."},
    only_the_guide:{claim:"met",evidence:"I changed one file."}
  }}};
}
// The reviewer's work: it looks at the patch it received, not at what the implementer claims.
export async function review(patch){
  const lines=patch.toString().split("\n"),files=lines.filter(l=>l.startsWith("+++ ")).map(l=>l.slice(6));
  const explained=lines.some(l=>l.startsWith("+")&&l.includes("0.4.2")&&l.includes("`unclear`")),alone=files.join()==="jobcheck.md";
  return {conclusion:explained&&alone?"criteria_met":"criteria_not_met",notes:"Files in the patch: "+files.join(", ")+". Version and verdict explained: "+(explained?"yes":"no")+"."};
}
