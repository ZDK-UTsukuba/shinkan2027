import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { snapshot } from "./live-demo.mjs";

const sample = JSON.parse(readFileSync(new URL("./sample.json", import.meta.url)));
test("preview follows approvals, cancellations and eligibility without mutating samples", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE student_groups(id, public_id);
    CREATE TABLE shinkan(id, group_id, year, eligibility, response);
    CREATE TABLE shinkan_pages(sid, version, status, content);
    CREATE TABLE activities(id,sid);
    CREATE TABLE revisions(activity,version,message,status,cancelled);
    CREATE TABLE images(sid,digest,jpeg);
    INSERT INTO student_groups VALUES(1,'gtest1');
    INSERT INTO shinkan VALUES('private',1,2027,'checking','submitted');
    INSERT INTO activities VALUES(1,'private');
    INSERT INTO revisions VALUES(1,1,'first','approved',0),(1,2,'new','pending',0);
  `);
  const post = db.prepare("INSERT INTO shinkan_pages VALUES('private',?,?,?)");
  const attributes = sample.organizations[0].attributes;
  post.run(1, "pending", JSON.stringify({ ...attributes, name: "First" }));
  const read = () => snapshot(db, sample);
  assert.deepEqual(read().data, sample);
  assert.deepEqual(read().activities, {});
  db.exec("UPDATE shinkan_pages SET status='approved'");
  post.run(2, "returned", JSON.stringify({ ...attributes, name: "Returned" }));
  post.run(3, "pending", JSON.stringify({ ...attributes, name: "Update" }));
  const name = () => read().data.organizations.at(-1).attributes.name;
  assert.equal(name(), "First");
  assert.deepEqual(read().activities.gtest1, ["first"]);
  db.exec("UPDATE shinkan_pages SET status='approved' WHERE version=3; UPDATE revisions SET status='approved' WHERE version=2");
  assert.equal(name(), "Update");
  assert.deepEqual(read().activities.gtest1, ["new"]);
  db.exec("INSERT INTO revisions VALUES(1,3,'stop','approved',1)");
  assert.deepEqual(read().activities, {});
  db.exec("UPDATE shinkan SET eligibility='ineligible'");
  assert.deepEqual(read().data, sample);
  db.exec("UPDATE shinkan SET eligibility='eligible', response='withdrawn'");
  assert.deepEqual(read().data, sample);
  assert.equal(sample.organizations.length, 4);
  db.close();
});

test("custom URLs route approved activities and old links straight to the latest path", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE student_groups(id,public_id);
    CREATE TABLE shinkan(id,group_id,year,eligibility,response);
    CREATE TABLE shinkan_pages(sid,version,status,content);
    CREATE TABLE images(sid,digest,jpeg);
    CREATE TABLE activities(id,sid);
    CREATE TABLE revisions(activity,version,message,status,cancelled);
    CREATE VIEW group_paths AS SELECT 1 group_id, 'ramen-27' slug;
    CREATE VIEW group_redirects AS SELECT 1 group_id,'gtest1' old_id UNION ALL SELECT 1,'ramen';
    INSERT INTO student_groups VALUES(1,'gtest1');
    INSERT INTO shinkan VALUES('private',1,2027,'eligible','submitted');
    INSERT INTO activities VALUES(1,'private');
    INSERT INTO revisions VALUES(1,1,'event','approved',0);
  `);
  db.prepare("INSERT INTO shinkan_pages VALUES('private',1,'approved',?)")
    .run(JSON.stringify(sample.organizations[0].attributes));
  const { data, activities } = snapshot(db, sample);
  assert.equal(data.organizations.at(-1).id, "ramen-27");
  assert.equal(data.redirects.gtest1, "ramen-27");
  assert.equal(data.redirects.ramen, "ramen-27");
  assert.deepEqual(activities["ramen-27"], ["event"]);
  db.close();
});
