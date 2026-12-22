import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "./contract.mjs";
const fixture = () =>
  JSON.parse(readFileSync(new URL("./sample.json", import.meta.url)));
test("valid organizations, aliases and slots", () => {
  const data = fixture();
  validate(data, [
    { title: "出演", time: "10:00", orgPageId: data.organizations[0].id },
  ]);
});
for (const [label, mutate] of Object.entries({
  duplicate: (d) => d.organizations.push(d.organizations[0]),
  private: (d) => (d.organizations[0].attributes.subject = "private"),
  unsafe: (d) =>
    (d.organizations[0].attributes.contacts_website = "javascript:bad()"),
  broken: (d) => (d.redirects.old = "unknown"),
  collision: (d) => (d.redirects[d.organizations[0].id] = ""),
  malformed: (d) => (d.organizations[0].attributes.tags = [2]),
  unknown: (d) => (d.organizations[0].attributes.type = "other"),
}))
  test(label, () => {
    const d = fixture();
    mutate(d);
    assert.throws(() => validate(d));
  });
test("missing organization in timetable", () =>
  assert.throws(() =>
    validate(fixture(), [
      { title: "出演", time: "10:00", orgPageId: "notfound" },
    ]),
  ));

test("custom group URLs and timetable references through old URLs", () => {
  const data = fixture();
  const old = data.organizations[0].id;
  data.organizations[0].id = "ramen-27";
  for (const key in data.redirects)
    if (data.redirects[key] === old) data.redirects[key] = "ramen-27";
  data.redirects[old] = "ramen-27";
  validate(data, [{ time: "10:00", title: "演奏", orgPageId: old }]);
  for (const invalid of ["", "-ramen", "a--b", "a-", "A", "a/b", "a.b", "あ", "a".repeat(65)]) {
    const bad = fixture();
    bad.organizations[1].id = invalid;
    assert.throws(() => validate(bad));
  }
});
