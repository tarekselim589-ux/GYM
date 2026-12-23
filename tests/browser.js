/* Opens a test copy of index.html in a hidden Chrome (or Edge) and gives the tests
   a way to run code inside the app. Nothing reaches Firebase: the Firebase script
   is taken out of the copy, and every http(s) request is refused. Needs nothing
   installed besides Node 22+ and Chrome or Edge. */
const fs = require("fs"), cp = require("child_process"), path = require("path"), os = require("os");

const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* The copy the tests run on. Each change must find its place in the page, or the
   run stops: a test that quietly runs on nothing would pass and mean nothing. */
function testCopy(src) {
  let h = fs.readFileSync(src, "utf8");
  const swap = (what, from, to) => {
    if (!(typeof from === "string" ? h.includes(from) : from.test(h))) throw new Error("test copy: cannot find " + what);
    h = h.replace(from, to);
  };
  swap("the Firebase script", /<script type="module">[\s\S]*?<\/script>/, "");
  swap("the service worker", /navigator\.serviceWorker\.register/g, "(function(){return Promise.reject(new Error('test'))})");
  /* window.__T runs code inside the app's own scope, so the tests can reach its parts */
  swap("the app scope", "/* A new account (admin marks it askLang)", "window.__T=x=>eval(x);\n/* A new account (admin marks it askLang)");
  swap("<head>", "<head>", "<head>" + GUARD);
  return h;
}
/* first thing in every test page: no internet, and every error is written down */
const GUARD = "<script>(function(){" +
  "const f=window.fetch;window.fetch=(u,...a)=>/^https?:/i.test(String(u&&u.url||u))?Promise.reject(new Error('offline test')):f(u,...a);" +
  "window.ERRS=[];addEventListener('error',e=>ERRS.push(e.message+' @'+e.lineno));" +
  "addEventListener('unhandledrejection',e=>ERRS.push('rejection: '+(e.reason&&e.reason.message||e.reason)));" +
  "})();</script>";

/* opts.build(src): the test copy of another page (default: index.html's, above);
   opts.files: other files the page loads, copied next to it */
async function openBrowser(src, opts) {
  opts = opts || {};
  const exe = BROWSERS.find(p => fs.existsSync(p));
  if (!exe) throw new Error("Chrome or Edge was not found");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gym-tests-"));
  const page = path.join(dir, path.basename(src));
  fs.writeFileSync(page, (opts.build || testCopy)(src));
  (opts.files || []).forEach(f => fs.copyFileSync(f, path.join(dir, path.basename(f))));
  const port = 9300 + Math.floor(Math.random() * 600);
  const ch = cp.spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=" + port, "--user-data-dir=" + path.join(dir, "profile"), "about:blank"], { stdio: "ignore" });
  let t = null;
  for (let i = 0; i < 80 && !t; i++) {
    await sleep(250);
    try { t = (await (await fetch("http://127.0.0.1:" + port + "/json")).json()).find(x => x.type === "page"); } catch (e) {}
  }
  if (!t) { ch.kill(); throw new Error("the browser did not start"); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0; const W = {};
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && W[d.id]) { W[d.id](d); delete W[d.id]; } };
  const cmd = (m, p) => new Promise(r => { const id = ++n; W[id] = r; ws.send(JSON.stringify({ id, method: m, params: p || {} })); });
  await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1.5, mobile: true });
  await cmd("Page.enable");

  /* code run in the page; an exception comes back as an Error here */
  const ev = async x => {
    const r = await cmd("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true });
    const ex = r.result && r.result.exceptionDetails;
    if (ex) throw new Error((ex.exception && ex.exception.description || ex.text || "error").split("\n")[0]);
    return r.result.result && r.result.result.value;
  };
  /* code run inside the app's scope (store, render, API...) */
  const T = x => ev("window.__T(" + JSON.stringify(x) + ")");
  const app = {
    ev, T, sleep,
    async open() {
      await cmd("Page.navigate", { url: "file:///" + page.replace(/\\/g, "/") });
      for (let i = 0; i < 40; i++) { await sleep(150); try { if (await ev("!!(window.GYM4&&window.__T)")) break; } catch (e) {} }
      await ev('document.getElementById("lg").hidden=true; Promise.resolve(GYM4.init())');
      await sleep(200);
    },
    /* any page: load it and wait until it is read */
    async load() {
      await cmd("Page.navigate", { url: "file:///" + page.replace(/\\/g, "/") });
      for (let i = 0; i < 40; i++) { await sleep(150); try { if (await ev("document.readyState==='complete'")) break; } catch (e) {} }
      await sleep(150);
    },
    errors: () => ev("(window.ERRS||[]).splice(0)"),
    async close() {
      try { await Promise.race([cmd("Browser.close"), sleep(2000)]); } catch (e) {}
      try { ch.kill(); } catch (e) {}
      await sleep(300);
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {}
    },
  };
  return app;
}

module.exports = { openBrowser, testCopy, GUARD };
