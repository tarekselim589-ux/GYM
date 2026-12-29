/* admin.html with the same pretend Firebase as coach.test.js: what it tells the notification service. */
const fs = require("fs"), path = require("path");
const { openBrowser, GUARD } = require("./browser.js"), { FAKE } = require("./coach.test.js");
const OWNER = "A4QrA1vaUuaF5CxPiGPkfXJPXbK2", DAY = 864e5;
function adminCopy(src) {
  const imp = /import \{[^}]*\} from "https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+\/firebase-(app|auth|firestore)\.js";\r?\n/g;
  let h = fs.readFileSync(src, "utf8"); const n = (h.match(imp) || []).length;
  if (n !== 3) throw new Error("admin test copy: expected 3 Firebase imports, found " + n);
  return h.replace(imp, "").replace('<script type="module">', () => '<script>window.CALLS=[];VP.call=async(p,b)=>{ CALLS.push([p,b]); return {n:1}; };</script><script type="module">' + FAKE +
    "\nconst serverTimestamp=()=>1,increment=n=>n,Timestamp={fromMillis:x=>x};").replace("<head>", () => "<head>" + GUARD);
}
module.exports = async (t, root) => {
  const now = Date.now(), a = await openBrowser(path.join(root, "admin.html"), { build: adminCopy, files: ["follow.js", "push.js", "msgs.js"].map(f => path.join(root, f)) });
  const docs = { "users/S1": { active: true, name: "Sam", until: now + 3 * DAY }, "users/S2": { active: true, name: "Free", free: true, until: 9e12 }, "users/S3": { active: false, name: "Off", until: now + 9 * DAY },
    "users/S4": { active: true, name: "Old", until: now - 9 * DAY }, "users/C1": { active: true, role: "coach", name: "Coach", free: true } };
  try {
    await a.load();
    const r = await a.ev(`(async()=>{ const W=m=>new Promise(r=>setTimeout(r,m)), o={}; FAKE.docs=${JSON.stringify(docs)}; FAKE.user={uid:"${OWNER}"}; FAKE.go(); await W(400);
      const L=()=>{ const c=CALLS.filter(x=>x[0]==="/subs").pop(); return c?c[1].l:[]; }; o.first=L().map(x=>x.uid+":"+x.name+":"+x.until).join();
      const card=[...document.querySelectorAll("#list .user")].find(x=>x.textContent.includes("Sam")); card.querySelector('[data-act="renew"]').click(); await W(40);
      const n=CALLS.length; card.querySelector('.panel [data-add="30"]').click(); card.querySelector(".panel [data-save]").click(); await W(500);
      o.saved=FAKE.docs["users/S1"].until; o.sent=(L().find(x=>x.uid==="S1")||{}).until; o.again=CALLS.length>n; return o; })()`);
    t.ok("admin page: the service gets each subscription's last day; free is 0, switched off is 1, old ones and coaches stay out",
      r.first === ["S1:Sam:" + (now + 3 * DAY), "S2:Free:0", "S3:Off:1"].join(), r);
    t.ok("admin page: a renewal reaches the service at once", r.again && r.sent === r.saved && r.sent > now + 20 * DAY, r);
    const left = await a.errors(); t.ok("admin page: no hidden errors", !left.length, left);
  } finally { await a.close(); }
};
