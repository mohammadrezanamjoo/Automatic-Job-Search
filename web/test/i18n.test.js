import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const en = JSON.parse(
  readFileSync(new URL("../src/locales/en.json", import.meta.url)),
);
const fa = JSON.parse(
  readFileSync(new URL("../src/locales/fa.json", import.meta.url)),
);
test("English and Persian catalogs cover the same messages and interpolation parameters", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fa).sort());
  for (const key of Object.keys(en)) {
    assert.ok(en[key].trim(), key);
    assert.ok(fa[key].trim(), key);
    assert.deepEqual(
      en[key].match(/\{\d+\}/g) || [],
      fa[key].match(/\{\d+\}/g) || [],
      key,
    );
  }
  assert.equal(en.Language, "Language");
  assert.equal(fa.Language, "زبان");
});
