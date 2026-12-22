import { build } from "astro";
import icon from "astro-icon";
import {
  readFile,
  readdir,
  writeFile,
  copyFile,
  mkdir,
  mkdtemp,
  rm,
  cp,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validate } from "./contract.mjs";

process.env.ASTRO_TELEMETRY_DISABLED = "1";
const here = dirname(fileURLToPath(import.meta.url));
const input = process.argv[2];
if (!input) throw Error("node build.mjs <公開候補ディレクトリ>");
const demo = input === "--demo";
const dir = demo ? here : resolve(input);
const slots = JSON.parse(await readFile(join(here, "timetable.json"), "utf8"));
const data = validate(
  JSON.parse(
    await readFile(join(dir, demo ? "sample.json" : "candidate.json"), "utf8"),
  ),
  slots,
);
// Container root is read-only. Keep the build on disk under /app,
// where Astro can still resolve /app/node_modules.
const cwd = process.cwd();
const temp = await mkdtemp(join(resolve(process.env.SHINKAN_STAGE || here), ".stage-"));
const output = demo ? join(here, "demo-dist") : join(dir, "dist");
try {
  const src = join(temp, "src"),
    pages = join(src, "pages"),
    assets = join(temp, "public");
  await copyFile(join(here, "package.json"), join(temp, "package.json"));
  await mkdir(join(src, "icons"), { recursive: true });
  await mkdir(join(pages, "orgs"), { recursive: true });
  await mkdir(join(assets, "images"), { recursive: true });
  for (const [name, target] of Object.entries({
    "Home.astro": "pages/index.astro",
    "Detail.astro": "pages/orgs/[id].astro",
    "Layout.astro": "Layout.astro",
    "missing.astro": "pages/unlisted.astro",
    "contract.mjs": "contract.mjs",
    "About.astro": "pages/about.astro",
    "Card.astro": "Card.astro",
    "Header.astro": "Header.astro",
    "Heart.astro": "Heart.astro",
    "Search.astro": "Search.astro",
    "reset.css": "reset.css",
    "global.css": "global.css",
    "md-content.css": "md-content.css",
  }))
    await copyFile(join(here, name), join(src, target));
  await writeFile(
    join(src, "data.json"),
    JSON.stringify({
      ...data,
      slots: slots.map((s) => ({
        ...s,
        orgPageId: s.orgPageId !== null && Object.hasOwn(data.redirects, s.orgPageId)
          ? data.redirects[s.orgPageId] : s.orgPageId,
      })),
      notice: demo
        ? "新歓Web 2027 の動作確認用ページです。掲載している団体と活動内容は架空のものです。"
        : process.argv[3] === "--live-demo"
          ? "動作確認用です。架空の団体と、掲載資格を確認中の団体を含む実験用の承認済み情報を表示しています。"
          : "",
    }),
  );
  // The artwork is supplied separately from the licensed source (U17).
  const previous = resolve(here, "../shinkan2026/public");
  const brand = process.env.BRAND_DIR ||
    (existsSync(join(previous, "logo.svg")) ? previous : join(here, "public"));
  for (const asset of ["logo.svg", "logo_horizontal.svg", "favicon.svg"])
    await copyFile(join(brand, asset), join(assets, asset));
  await copyFile(join(here, "search.js"), join(assets, "search.js"));
  await writeFile(join(assets, "organizations.json"), JSON.stringify(data));
  await writeFile(join(assets, "activities.json"), "{}");
  const redirects = Object.entries(data.redirects).map(
    ([old, id]) =>
      "/orgs/" + old + " " + (id ? "/orgs/" + id : "/unlisted") + " 301",
  );
  await writeFile(join(assets, "_redirects"), redirects.join("\n") + "\n");
  for (const hash of new Set(
    data.organizations.flatMap((o) => o.attributes.images ?? []),
  )) {
    const b = await readFile(join(dir, "images", hash + ".jpg"));
    if (
      b[0] !== 255 ||
      b[1] !== 216 ||
      createHash("sha256").update(b).digest("hex") !== hash
    )
      throw Error("画像が一致しません。");
    await writeFile(join(assets, "images", hash + ".jpg"), b);
  }
  const site = process.env.SITE_URL || "http://127.0.0.1:4321";
  // Astro falls back to <cwd>/.astro if the output is outside cwd.
  if (process.env.SHINKAN_STAGE) process.chdir(temp);
  await build({
    root: temp,
    integrations: [
      icon({
        iconDir: join(src, "icons"),
        include: {
          ri: [
            "search-line",
            "question-line",
            "heart-3-line",
            "heart-3-fill",
            "twitter-x-fill",
            "instagram-line",
            "line-line",
          ],
          mdi: ["web"],
          "material-symbols": ["mail-outline"],
        },
      }),
    ],
    site,
    output: "static",
    trailingSlash: "never",
    telemetry: false,
    logLevel: "warn",
  });
  if (demo) await rm(output, { force: true, recursive: true });
  // Reserve the directory exclusively. Some Node releases reject cp()
  // onto an existing directory when errorOnExist is enabled.
  await mkdir(output);
  const dist = join(temp, "dist");
  for (const entry of await readdir(dist)) {
    await cp(join(dist, entry), join(output, entry), {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
  console.log("新歓Web", data.year, data.organizations.length + "団体", output);
} finally {
  process.chdir(cwd);
  await rm(temp, { recursive: true, force: true });
}
