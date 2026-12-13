const assert = require("node:assert/strict"),
  { readFileSync } = require("node:fs"),
  { createHash } = require("node:crypto");
assert.equal(
  createHash("sha256")
    .update(readFileSync("docs/Vijayawada_Civic_Connect_PRD.docx"))
    .digest("hex"),
  "aa007536e0fd98465817fb4fa0d233d85d508aee5caf7162bf5f3b6d283cfea3",
);
const md = readFileSync("docs/PRD.md", "utf8"),
  matrix = readFileSync("docs/REQUIREMENTS-TRACEABILITY.md", "utf8");
for (let i = 1; i <= 28; i++) {
  const id = "FR-" + String(i).padStart(2, "0");
  assert.ok(md.includes(id) && matrix.includes(id), id);
}
assert.equal((md.match(/^## \d\d /gm) || []).length, 13);
console.log(
  "Source digest, all 13 PRD sections and 28 traceability entries verified.",
);
