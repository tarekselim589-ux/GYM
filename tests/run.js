/* GYM tests. Run from the GYM folder:
     node tests/run.js            run everything (about a minute)
     node tests/run.js --update   save the current results as the new baseline;
                                  only after a change that was meant to move them
   Exit code 0 = all passed, 1 = something failed. The pre-push hook uses it. */
const fs = require("fs"), path = require("path"), cp = require("child_process"), crypto = require("crypto");
const { openBrowser } = require("./browser.js");

const ROOT = path.join(__dirname, ".."), BASE = path.join(__dirname, "baseline.json");
/* GYM_SRC: run the browser tests on another copy of index.html (to check that they catch a planted bug) */
const SRC = process.env.GYM_SRC ? path.resolve(process.env.GYM_SRC) : path.join(ROOT, "index.html");
const UPDATE = process.argv.includes("--update");
const results = [];
const ok = (name, passed, detail) => {
  results.push({ name, passed: !!passed });
  console.log((passed ? "  PASS  " : "  FAIL  ") + name + (passed || detail === undefined ? "" : "\n          " + JSON.stringify(detail).slice(0, 400)));
};

/* ---------- quick checks, no browser ---------- */
function syntax() {
  const files = ["index.html", "coach.html", "admin.html", "follow.js", "push.js", "msgs.js", "sw.js"];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    const parts = f.endsWith(".js") ? [{ code: src, mod: false }]
      : [...src.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].map(m => ({ code: m[2], mod: /module/.test(m[1]) }));
    let bad = null;
    parts.forEach((p, i) => {
      if (bad) return;
      const tmp = path.join(require("os").tmpdir(), "gym-syntax-" + process.pid + "-" + i + (p.mod ? ".mjs" : ".js"));
      fs.writeFileSync(tmp, p.code);
      try { cp.execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" }); }
      catch (e) { bad = "script " + (i + 1) + ": " + String(e.stderr || e.message).split("\n").slice(0, 5).join(" | "); }
      fs.rmSync(tmp, { force: true });
    });
    ok("syntax: " + f + " (" + parts.length + " script" + (parts.length === 1 ? "" : "s") + ")", !bad, bad);
  }
}
/* sw.js: every push shows a notification, and a tap goes to the right place */
async function pushWorker() {
  const H = {}, shown = [], opened = [], got = []; let wins = [];
  const self = { addEventListener: (n, f) => H[n] = f, registration: { scope: "https://x.io/GYM/", showNotification: async (t, o) => { shown.push([t, o]); } },
    clients: { matchAll: async () => wins, openWindow: async u => { opened.push(u); } } };
  require("vm").runInNewContext(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), { self, URL, console });
  const fire = async (n, e) => { let p; H[n](Object.assign({ waitUntil: x => { p = x; } }, e)); await p; };
  await fire("push", { data: { json: () => ({ t: "A", b: "B", g: "msg", o: "bell" }) } });
  await fire("push", { data: { json: () => { throw new Error("not json"); } } }); await fire("push", { data: null });
  ok("push: every push shows a notification, a broken one too", shown.length === 3 && shown[0][0] === "A" && shown[0][1].body === "B" && shown[0][1].data.o === "bell" && shown[2][0] === "Ventor", shown);
  const win = url => ({ url, focus: async () => {}, postMessage: m => got.push([url, m.ntf]) });
  const tap = () => fire("notificationclick", { notification: { close() {}, data: { o: "bell" } } });
  wins = [win("https://x.io/GYM/admin.html"), win("https://x.io/GYM/index.html?as=U1"), win("https://x.io/GYM/")]; await tap();
  ok("push: a tap goes back to the open app, not to an admin page or a client's log", got.length === 1 && got[0].join() === "https://x.io/GYM/,bell" && !opened.length, [got, opened]);
  const tapAd = () => fire("notificationclick", { notification: { close() {}, data: { o: "admin" } } });
  await tapAd(); ok("push: the renewals notice goes to the open admin page", got.length === 1 && !opened.length, [got, opened]);
  wins = [win("https://x.io/GYM/")]; await tapAd(); ok("push: or opens it", got.length === 1 && opened.splice(0).join() === "./admin.html", [got, opened]);
  wins = [win("https://x.io/GYM/coach.html"), win("https://x.io/SAFWA/")]; await tap();
  ok("push: with the app closed, a tap opens it", got.length === 1 && opened.join() === "./?ntf=bell", [got, opened]);
}
/* sw.js: the app asking for a newer page gets the net's copy, and it is kept; the rest still comes from the cache */
async function newVersion() {
  const H = {}, store = {}, net = []; let ok1 = true;
  const res = (t, k = true) => ({ ok: k, redirected: false, t, clone() { return this; } });
  const c = { match: async q => store[q.url || q], put: async (q, r) => { store[q.url || q] = r; } };
  const S = "https://x.io/GYM/", self = { addEventListener: (n, f) => H[n] = f, registration: { scope: S } };
  require("vm").runInNewContext(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), { self, URL, console, Request: class {}, caches: { open: async () => c }, fetch: async q => { net.push(q.url); return res("new", ok1); } });
  const get = async (url, cache) => { let p; H.fetch({ request: { url, cache, method: "GET", mode: "cors" }, respondWith: x => { p = x; }, waitUntil() {} }); return p; };
  store["./index.html"] = res("old"); store[S] = res("old"); store[S + "push.js?v=1"] = res("js");
  ok1 = false; await get(S, "no-cache"); const bad = store["./index.html"].t; ok1 = true;
  const r = await get(S, "no-cache"), f = await get(S + "push.js?v=1", "no-cache");
  ok("sw: a newer page is fetched and kept, an error page never is, other files stay cached", bad === "old" && r.t === "new" && store["./index.html"].t === "new" && f.t === "js" && net.length === 2, [bad, net]);
}
/* What a phone downloads the first time (GitHub sends it gzipped). About 300 KB on
   2026-12-23; past 400 KB something heavy got in by mistake (a picture, a video, data). */
const GZ_MAX = 400 * 1024;
function appSize() {
  const raw = fs.readFileSync(SRC);
  const gz = require("zlib").gzipSync(raw).length;
  ok("download size stays under 400 KB (now " + Math.round(gz / 1024) + " KB)", gz <= GZ_MAX,
    "index.html is " + Math.round(gz / 1024) + " KB gzipped: look for something heavy that was added");
}
/* a changed index.html needs a new APP_V, or open phones never hear of the new copy */
function appVersion() {
  const v = s => (String(s).match(/const APP_V="([^"]+)"/) || [])[1];
  const now = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  let up = null;
  try { up = cp.execSync("git show @{u}:index.html", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 }).toString(); } catch (e) {}
  if (up === null) return ok("APP_V: nothing on GitHub to compare with", true);
  ok("APP_V changes when index.html changes (" + v(up) + " -> " + v(now) + ")",
    up.replace(/\r\n/g, "\n") === now.replace(/\r\n/g, "\n") || v(up) !== v(now), "index.html changed but APP_V is still " + v(now));
}

(async () => {
  const t0 = Date.now();
  console.log("GYM tests\n");
  syntax();
  await pushWorker();
  await newVersion();
  appVersion();
  appSize();

  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, "utf8")) : {};
  const fresh = {};
  /* a long result is kept as its size and fingerprint, and a few lines to show what moved */
  const same = (name, value) => {
    const arr = Array.isArray(value) ? value : [value];
    const rec = { n: arr.length, sha: crypto.createHash("sha256").update(JSON.stringify(arr)).digest("hex").slice(0, 16),
      sample: arr.filter((x, i) => i % Math.max(1, Math.floor(arr.length / 40)) === 0).slice(0, 40) };
    fresh[name] = rec;
    if (UPDATE) return ok(name + " (baseline saved)", true);
    const b = base[name];
    if (!b) return ok(name + ": no baseline yet, run with --update", false);
    let detail;
    if (b.sha !== rec.sha) {
      const moved = rec.sample.map((x, i) => [b.sample[i], x]).filter(p => JSON.stringify(p[0]) !== JSON.stringify(p[1])).slice(0, 3);
      detail = { was: b.n + " results", now: rec.n + " results", examples: moved };
    }
    ok(name, b.sha === rec.sha, detail);
  };

  let app = null;
  try {
    app = await openBrowser(SRC, { files: [path.join(ROOT, "push.js")] });
    app.src = SRC;
    await require("./app.test.js")(app, { ok, same });
    await require("./wizard.test.js")(app, { ok, same });
  } catch (e) {
    ok("the app tests ran to the end", false, e.message);
  } finally {
    if (app) await app.close();
  }
  /* the coach page, in a browser of its own (GYM_SRC changes only index.html) */
  try {
    await require("./coach.test.js")({ ok, same }, ROOT);
  } catch (e) {
    ok("the coach page tests ran to the end", false, e.message);
  }
  try {
    await require("./admin.test.js")({ ok, same }, ROOT);
  } catch (e) {
    ok("the admin page tests ran to the end", false, e.message);
  }

  if (UPDATE) {
    fs.writeFileSync(BASE, JSON.stringify(fresh, null, 1) + "\n");
    console.log("\nbaseline saved: tests/baseline.json");
  }
  const bad = results.filter(r => !r.passed).length;
  console.log("\n" + (bad ? "FAILED: " + bad + " of " + results.length : "ALL PASSED: " + results.length + " checks") +
    " · " + Math.round((Date.now() - t0) / 1000) + "s");
  process.exit(bad ? 1 : 0);
})();
