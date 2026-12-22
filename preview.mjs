import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
import { isIPv4 } from "node:net";
const live = process.argv[2] === "--live-demo";
const base = !live && process.argv[2] && resolve(process.argv[2]);
const host = (live && process.argv[4]) || "127.0.0.1";
if (!isIPv4(host) || !/^(127\.0\.0\.1$|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host))
  throw Error("ローカルまたは LAN の IPv4 アドレスを指定してください");
let demo;
if (live) {
  const { watchDemo } = await import("./live-demo.mjs");
  demo = await watchDemo(process.argv[3], "http://" + host + ":4321");
}
const types = {
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};
async function handle(req, res) {
  try {
    if (demo && req.headers.host !== req.socket.localAddress + ":4321" &&
        !(req.socket.localAddress === "127.0.0.1" && req.headers.host === "localhost:4321")) {
      res.writeHead(403).end();
      return;
    }
    if (demo && req.url === "/demo-version") {
      const { version, ids } = demo();
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ version, ids }));
      return;
    }
    let root = demo ? demo().root : "demo-dist";
    if (base) {
      const id = await readFile(join(base, "current-2027"), "utf8");
      if (!/^[1-9]\d*$/.test(id)) throw Error();
      root = join(base, "release-" + id, "dist");
    }
    const path = new URL(req.url, "http://127.0.0.1").pathname.replace(
      /\/$/,
      "",
    );
    if (
      !/^\/(?:orgs\/[a-zA-Z0-9_-]+|about|unlisted|(?:logo|logo_horizontal|favicon)\.svg|images\/[0-9a-f]{64}\.jpg|_astro\/[\w.-]+\.(?:css|js|woff2?)|(?:organizations|activities)\.json|search\.js)$/.test(
        path,
      ) &&
      path !== ""
    )
      throw Error();
    if (path.startsWith("/orgs/")) {
      const { redirects } = JSON.parse(
        await readFile(join(root, "organizations.json")),
      );
      const key = path.slice(6);
      if (Object.hasOwn(redirects, key)) {
        res.writeHead(302, {
          Location: redirects[key] ? "/orgs/" + redirects[key] : "/unlisted",
        });
        res.end();
        return;
      }
    }
    const file = join(root, path, extname(path) ? "" : "index.html");
    const body = await readFile(file);
    res.writeHead(200, {
      "content-type": types[extname(file)],
      "cache-control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}
for (const address of new Set(["127.0.0.1", host])) {
  createServer(handle).listen(4321, address, () => console.log("http://" + address + ":4321"));
}
