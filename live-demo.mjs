// Only loaded by the explicit local preview command. No access from public builds.
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, mkdir, readFile, rm, writeFile, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { validate } from "./contract.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const run = promisify(execFile);

// The demo also includes the experimental groups whose eligibility is still
// being checked. Never read drafts, logins, review notes or member records.
export function snapshot(db, sample) {
  const data = structuredClone(sample);
  const activities = {};
  const images = new Map();
  db.exec("BEGIN");
  try {
    const hasPaths = db.prepare("SELECT 1 FROM sqlite_master WHERE type='view' AND name='group_paths'").get();
    const groups = db.prepare(`
      SELECT ${hasPaths ? "u.slug" : "g.public_id"} id, g.id gid, s.id sid, p.content
      FROM shinkan s JOIN student_groups g ON g.id=s.group_id
      ${hasPaths ? "JOIN group_paths u ON u.group_id=g.id" : ""}
      JOIN shinkan_pages p ON p.sid=s.id
      WHERE s.year=2027 AND s.group_id>0 AND s.response='submitted'
        AND s.eligibility IN ('eligible','checking')
        AND p.version=(SELECT max(version) FROM shinkan_pages
                       WHERE sid=s.id AND status='approved')
      ORDER BY g.id`).all();
    const paths = new Map(groups.map(({ gid, id }) => [gid, id]));
    const reserved = new Set(paths.values());
    if (hasPaths) {
      for (const { old_id, group_id } of db.prepare("SELECT old_id,group_id FROM group_redirects").all()) {
        if (!paths.has(group_id)) continue;
        data.redirects[old_id] = paths.get(group_id);
        reserved.add(old_id);
      }
    }
    // Platform paths take precedence over fictional fixture IDs.
    for (const id of paths.values()) delete data.redirects[id];
    for (const org of data.organizations) {
      if (!reserved.has(org.id)) continue;
      const old = org.id;
      let n = 1;
      do { org.id = "demo-" + old + "-" + n++; }
      while (reserved.has(org.id) || Object.hasOwn(data.redirects, org.id));
      for (const [key, target] of Object.entries(data.redirects))
        if (target === old && !reserved.has(key)) data.redirects[key] = org.id;
    }
    const feed = db.prepare(`
      SELECT r.message FROM activities a JOIN revisions r ON a.id=r.activity
      WHERE a.sid=? AND r.cancelled=0
        AND r.version=(SELECT max(version) FROM revisions
                       WHERE activity=a.id AND status='approved')
      ORDER BY a.id`);
    const photo = db.prepare("SELECT jpeg FROM images WHERE sid=? AND digest=?");
    for (const { id, sid, content } of groups) {
      const attributes = JSON.parse(content);
      data.organizations.push({ id, attributes });
      const messages = feed.all(sid).map((row) => row.message);
      if (messages.length) activities[id] = messages;
      for (const hash of attributes.images ?? []) {
        const image = photo.get(sid, hash);
        if (!image) throw Error("承認済みの画像がありません");
        images.set(hash, image.jpeg);
      }
    }
    return { data: validate(data), activities, images };
  } finally {
    db.exec("ROLLBACK");
  }
}

async function buildPreview({ data, activities, images }, site) {
  const dir = await mkdtemp(join(tmpdir(), "shinkan-live-"));
  const root = join(dir, "dist");
  try {
    await writeFile(join(dir, "candidate.json"), JSON.stringify(data));
    await mkdir(join(dir, "images"));
    for (const [hash, bytes] of images)
      await writeFile(join(dir, "images", hash + ".jpg"), bytes);
    await run(process.execPath, ["build.mjs", dir, "--live-demo"], {
      cwd: here,
      env: { ...process.env, SITE_URL: site },
    });
    await writeFile(join(root, "activities.json"), JSON.stringify(activities));
    await appendFile(join(root, "search.js"), await readFile(join(here, "demo-refresh.js")));
    return { dir, root, ids: data.organizations.map((org) => org.id) };
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}

function stillCurrent(db, sample, content) {
  const { data, activities } = snapshot(db, sample);
  return JSON.stringify([data, activities]) === content;
}

export async function watchDemo(path, site) {
  if (!path) throw Error("実験用 platform.db のパスを指定してください");
  const db = new DatabaseSync(resolve(path), { readOnly: true });
  db.exec("PRAGMA busy_timeout=1500; PRAGMA query_only=ON");
  const sample = JSON.parse(await readFile(join(here, "sample.json"), "utf8"));
  const version = db.prepare("PRAGMA data_version");
  let lastVersion, lastContent, current;
  async function update() {
    const v = version.get().data_version;
    if (v === lastVersion) return;
    const state = snapshot(db, sample);
    const content = JSON.stringify([state.data, state.activities]);
    if (content !== lastContent) {
      const next = await buildPreview(state, site);
      // Recheck after the build in case an approval or withdrawal changed.
      if (version.get().data_version !== v && !stillCurrent(db, sample, content)) {
        await rm(next.dir, { recursive: true, force: true });
        return;
      }
      const previous = current;
      current = { ...next, version: Date.now().toString() };
      lastContent = content;
      console.log(new Date().toISOString(), "プレビュー更新", next.ids.length, "団体");
      if (previous) setTimeout(() => rm(previous.dir, { recursive: true, force: true })
        .catch(() => console.warn("旧プレビューの削除に失敗しました")), 15000).unref();
    }
    lastVersion = v;
  }
  do { await update(); } while (!current);
  async function poll() {
    try {
      await update();
    } catch (error) {
      console.error("プレビューの更新を再試行します", error.code ?? error.name);
    } finally {
      setTimeout(poll, 2000);
    }
  }
  setTimeout(poll, 2000);
  return () => current;
}
