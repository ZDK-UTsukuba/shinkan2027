import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, resolve } from "node:path";
const base = process.argv[2] && resolve(process.argv[2]);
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
createServer(async (req, res) => {
  try {
    let root = "demo-dist";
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
}).listen(4321, "127.0.0.1", () => console.log("http://127.0.0.1:4321"));
