import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

const siteRoot = new URL("../_site/", import.meta.url);
const home = await readFile(new URL("index.html", siteRoot), "utf8");
for (const route of ["documents/", "en/documents/"]) {
  assert.equal(existsSync(new URL(route + "index.html", siteRoot)), false, route);
  assert.ok(!home.includes('href="/' + route + '"'), route);
}
assert.doesNotMatch(home, /data-nav-translation-key="documents"|data-author-action="feishu-document-create"/);
console.log("Retired documents page and navigation checks passed.");
