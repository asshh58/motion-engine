#!/usr/bin/env node
/**
 * Deterministic Headless Chrome + FFmpeg MP4 Exporter (zero npm dependencies).
 * Usage:
 *   node cli/render.mjs --demo arabic-launch --out output/arabic-launch.mp4
 *   node cli/render.mjs --scene scenes/my-video.json --out output/my-video.mp4
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function parseArgs(argv) {
  const args = { demo: "arabic-launch", scene: "", out: "output/render.mp4", audio: "", port: 8899 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === "--demo" && v) args.demo = v;
    if (k === "--scene" && v) args.scene = v;
    if (k === "--out" && v) args.out = v;
    if (k === "--audio" && v) args.audio = v;
    if (k === "--port" && v) args.port = Number(v);
  }
  return args;
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Chrome/Chromium binary not found. Set CHROME_PATH env variable.");
}

function startStaticServer(port) {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || "/").split("?")[0]);
      const safe = path.normalize(clean).replace(/^(\.\.[/\\])+/, "");
      let target = path.join(ROOT, safe);
      if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
        target = path.join(target, "index.html");
      }
      if (!fs.existsSync(target)) {
        res.writeHead(404);
        return res.end("Not found");
      }
      res.writeHead(200, { "Content-Type": mime[path.extname(target)] || "application/octet-stream" });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const reqId = ++id;
      pending.set(reqId, { resolve, reject });
      ws.send(JSON.stringify({ id: reqId, method, params }));
    });
  return { ws, call };
}

async function main() {
  const args = parseArgs(process.argv);
  const chromePath = findChrome();
  const outAbs = path.resolve(ROOT, args.out);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });

  const server = await startStaticServer(args.port);
  const cdpPort = 9223;
  const userDataDir = fs.mkdtempSync("/tmp/motion-chrome-");

  const chrome = spawn(
    chromePath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  try {
    let targets = [];
    for (let i = 0; i < 40; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        targets = await res.json();
        if (targets.length > 0) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    const pageTarget = targets.find((t) => t.type === "page") ?? targets[0];
    if (!pageTarget) throw new Error("Failed to connect to headless Chrome CDP target");

    const { ws, call } = await createCdpClient(pageTarget.webSocketDebuggerUrl);
    await call("Page.enable");
    await call("Runtime.enable");

    const query = args.scene
      ? `render=1&scene=${encodeURIComponent("/" + path.relative(ROOT, path.resolve(args.scene)))}`
      : `render=1&demo=${encodeURIComponent(args.demo)}`;

    await call("Page.navigate", { url: `http://127.0.0.1:${args.port}/studio/index.html?${query}` });
    await new Promise((r) => setTimeout(r, 800));

    const metaRes = await call("Runtime.evaluate", {
      expression: "window.__MOTION_ENGINE__.getMeta()",
      returnByValue: true,
    });
    const meta = metaRes.result.value;
    await call("Emulation.setDeviceMetricsOverride", {
      width: meta.width,
      height: meta.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const ffArgs = [
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "png",
      "-r",
      String(meta.fps),
      "-i",
      "pipe:0",
    ];
    if (args.audio) {
      ffArgs.push("-i", path.resolve(args.audio), "-shortest");
    }
    ffArgs.push(
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "18",
      "-preset",
      "medium",
      outAbs
    );

    const ffmpeg = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "inherit"] });

    for (let f = 0; f < meta.totalFrames; f++) {
      await call("Runtime.evaluate", {
        expression: `window.__MOTION_ENGINE__.seekFrame(${f})`,
        returnByValue: true,
      });
      const shot = await call("Page.captureScreenshot", { format: "png" });
      ffmpeg.stdin.write(Buffer.from(shot.data, "base64"));
      if (f % 30 === 0 || f === meta.totalFrames - 1) {
        process.stdout.write(`\rRendered ${f + 1}/${meta.totalFrames} frames`);
      }
    }
    process.stdout.write("\n");
    ffmpeg.stdin.end();
    await new Promise((resolve, reject) => {
      ffmpeg.on("close", (code) => (code === 0 ? resolve(true) : reject(new Error(`ffmpeg exited ${code}`))));
    });
    ws.close();
    console.log(`Saved: ${outAbs}`);
  } finally {
    chrome.kill("SIGKILL");
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
