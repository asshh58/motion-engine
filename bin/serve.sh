#!/bin/sh
set -e
PORT="${1:-8787}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if command -v node >/dev/null 2>&1; then
  exec node -e '
    const http = require("http");
    const fs = require("fs");
    const path = require("path");
    const port = Number(process.argv[1]);
    const mime = {
      ".html": "text/html; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".mjs": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".jpg": "image/jpeg",
    };
    http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const safePath = path.normalize(urlPath === "/" ? "/studio/index.html" : urlPath).replace(/^(\.\.[/\\])+/, "");
      let filePath = path.join(process.cwd(), safePath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(filePath).pipe(res);
    }).listen(port, "127.0.0.1", () => {
      console.log("Motion Engine Studio listening at http://127.0.0.1:" + port + "/studio/");
    });
  ' "$PORT"
else
  exec ruby "$ROOT_DIR/bin/server.rb" "$PORT"
fi
