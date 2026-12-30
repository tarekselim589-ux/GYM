/* coach.html with a pretend Firebase inside the test copy: the documents live in
   window.FAKE.docs (path -> data). coach.html itself is not changed, and nothing
   leaves this computer. The real security rules are not tested here. */
const fs = require("fs"), path = require("path");
const { openBrowser, GUARD } = require("./browser.js");

const FAKE = `
const FK=window.FAKE={docs:{},user:null,cbs:[],writes:[]};
const cl=x=>JSON.parse(JSON.stringify(x));
const initializeApp=()=>({}), getAuth=()=>({}), getFirestore=()=>({});
const onAuthStateChanged=(a,cb)=>{ FK.cbs.push(cb); };
FK.go=()=>FK.cbs.forEach(cb=>cb(FK.user));
const signInWithEmailAndPassword=async()=>{ throw {code:"auth/invalid-credential"}; };
const signOut=async()=>{ FK.user=null; FK.go(); };
const doc=(db,p)=>({p:p}), collection=(db,p)=>({p:p});
const where=(f,op,v)=>({f:f,v:v}), query=(c,...w)=>({p:c.p,w:w});
const snap=p=>({id:p.split("/").pop(),exists:()=>p in FK.docs,data:()=>cl(FK.docs[p])});
const getDoc=async r=>snap(r.p);
const setDoc=async(r,v,o)=>{ FK.writes.push(r.p); FK.docs[r.p]=Object.assign(o&&o.merge?cl(FK.docs[r.p]||{}):{},cl(v)); };
const deleteDoc=async r=>{ FK.writes.push("delete "+r.p); delete FK.docs[r.p]; };
/* FK.race: something his phone saves in the middle; the real one then starts over, and so does this */
const runTransaction=async(db,f)=>{ for(;;){ const w=[]; const r=await f({get:getDoc,set:(d,v)=>{ w.push(()=>setDoc(d,v)); },delete:d=>{ w.push(()=>deleteDoc(d)); }});
  if(FK.race){ const g=FK.race; FK.race=null; g(); continue; } for(const x of w) await x(); return r; } };
const getDocs=async q=>{ const pre=q.p+"/", out=[];
  Object.keys(FK.docs).forEach(k=>{ if(k.indexOf(pre)===0&&k.slice(pre.length).indexOf("/")<0&&(q.w||[]).every(w=>FK.docs[k][w.f]===w.v)) out.push(snap(k)); });
  return {forEach:f=>out.forEach(f)}; };
`;
/* the coach page's test copy: its three Firebase imports become the pretend one */
function coachCopy(src) {
  let h = fs.readFileSync(src, "utf8");
  const imp = /import \{[^}]*\} from "https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+\/firebase-(app|auth|firestore)\.js";\n/g;
  const n = (h.match(imp) || []).length;
  if (n !== 3) throw new Error("coach test copy: expected 3 Firebase imports, found " + n);
  h = h.replace(imp, "").replace('<script type="module">', '<script type="module">' + FAKE);
  if (!h.includes("<head>")) throw new Error("coach test copy: cannot find <head>");
  return h.replace("<head>", "<head>" + GUARD);
}

const DAY = 864e5;
/* subscribers of coach C1 (and one of another coach), as the owner sets them up */
const seed = now => {
  const log = (ids) => JSON.stringify({ program: [
    { id: ids[0], day: "Sunday", short: "Sun", label: "Push", wd: 0, bench: [], ex: [{ id: ids[1], n: "Machine Chest Press", s: 3, r: "8-12", m: "chest" }] }],
    days: { [ids[0]]: { sessions: [{ date: "2026-12-01", ex: { [ids[1]]: [["50", "10", ""]] } }] } }, ts: 5 });
  return {
    "users/C1": { role: "coach", active: true, name: "Coach One" },
    "users/S1": { coach: "C1", active: true, name: "Free Sam", free: true },
    "users/S2": { coach: "C1", active: true, name: "Ten Days", until: now + 10 * DAY },
    "users/S3": { coach: "C1", active: true, name: "Soon Sara", until: now + 3 * DAY },
    "users/S4": { coach: "C1", active: true, name: "Grace Gus", until: now - 1 * DAY },
    "users/S5": { coach: "C1", active: true, name: "Old Olga", until: now - 10 * DAY },
    "users/S6": { coach: "C1", active: false, name: "Off Omar", until: now + 30 * DAY },
    "users/X1": { coach: "C2", active: true, name: "Not Mine", free: true },
    "devlock/S2": { k: "K2", t: 1 },
    "users/S2/v/K2": { s: log(["d2", "e2"]), ts: 5 },
    "users/S3/hold/state": { s: log(["d3", "e3"]), ts: 5 },
  };
};

module.exports = async (t, root) => {
  /* GYM_COACH_SRC: run on another copy of coach.html (to check that a planted bug is caught) */
  const src = process.env.GYM_COACH_SRC ? path.resolve(process.env.GYM_COACH_SRC) : path.join(root, "coach.html");
  const a = await openBrowser(src, { build: coachCopy, files: [path.join(root, "follow.js"), path.join(root, "push.js"), path.join(root, "msgs.js")] });
  try {
    /* the page loads once; each sign-in after that is the page's own sign-in change */
    let loaded = false;
    const start = async (uid, extra) => {
      if (!loaded) { await a.load(); loaded = true; }
      await a.ev(`(()=>{ const now=Date.now(); FAKE.docs=Object.assign(${JSON.stringify(seed(Date.now()))},${JSON.stringify(extra || {})});
        FAKE.user=${uid ? JSON.stringify({ uid }) : "null"}; FAKE.go(); return true; })()`);
      await a.sleep(250);
    };

    /* ---------- 1. who gets in ---------- */
    await start("U9", { "users/U9": { role: "user", active: true } });
    t.ok("coach page: a subscriber account is turned away",
      await a.ev('!document.getElementById("deny").hidden&&document.getElementById("app").hidden&&/Not a coach/.test(document.getElementById("dTitle").textContent)'));
    await start("C9", { "users/C9": { role: "coach", active: false } });
    t.ok("coach page: a coach account that is off is turned away",
      await a.ev('!document.getElementById("deny").hidden&&/is off/.test(document.getElementById("dTitle").textContent)'));
    await start(null);
    t.ok("coach page: signed out shows the sign-in box", await a.ev('!document.getElementById("login").hidden&&document.getElementById("app").hidden'));

    /* ---------- 2. the list of subscribers ---------- */
    await start("C1");
    const L = await a.ev(`(()=>{ const card=n=>[...document.querySelectorAll("#list .user")].find(x=>x.textContent.includes(n));
      const chip=n=>{ const c=card(n); return c?c.querySelector(".chip").textContent:null; };
      return {app:!document.getElementById("app").hidden, names:[...document.querySelectorAll("#list .user b")].map(x=>x.textContent),
        old:[...document.querySelectorAll("#oldList .user b")].map(x=>x.textContent), count:document.getElementById("count").textContent,
        free:chip("Free Sam"), ten:chip("Ten Days"), soon:card("Soon Sara")&&card("Soon Sara").className, grace:chip("Grace Gus"), off:chip("Off Omar")}; })()`);
    t.ok("coach page: only this coach's subscribers, the ended ones apart", L.app && L.names.length === 5 && !L.names.includes("Not Mine") &&
      !L.names.includes("Old Olga") && L.old.join() === "Old Olga" && L.count === "(5)", L);
    t.ok("coach page: each subscriber's state is right", L.free === "Free" && /^(9|10) days left$/.test(L.ten) && /st-soon/.test(L.soon || "") &&
      L.grace === "Ended · read only" && L.off === "Off", L);
    t.ok("coach page: search finds by name", await a.ev(`(()=>{ const s=document.getElementById("search"); s.value="ten"; s.dispatchEvent(new Event("input"));
      const n=[...document.querySelectorAll("#list .user b")].map(x=>x.textContent); s.value=""; s.dispatchEvent(new Event("input")); return n.join()==="Ten Days"; })()`));

    /* ---------- 3. ready programs ---------- */
    const make = (name, src) => a.ev(`(async()=>{ document.getElementById("tName").value=${JSON.stringify(name)};
      document.getElementById("tSrc").value=${JSON.stringify(src)}; document.getElementById("tSave").click();
      await new Promise(r=>setTimeout(r,250)); return document.getElementById("tMsg").textContent; })()`);
    t.ok("ready program: a name is needed", /Give the program a name/.test(await make("", "empty")));
    t.ok("ready program: made from empty", /Created/.test(await make("Start", "empty")) &&
      await a.ev('Object.keys(FAKE.docs).filter(k=>k.indexOf("coachTpl/C1/t/")===0).length===1'));
    t.ok("ready program: the same name twice is refused", /already have/.test(await make("start", "empty")));
    const fromSub = await make("From Ten", "S2");
    const T = await a.ev(`(()=>{ const k=Object.keys(FAKE.docs).find(k=>k.indexOf("coachTpl/C1/t/")===0&&FAKE.docs[k].name==="From Ten");
      const st=JSON.parse(FAKE.docs[k].s); return {days:st.program.length, label:st.program[0].label, ex:st.program[0].ex[0].n,
        newIds:st.program[0].id!=="d2"&&st.program[0].ex[0].id!=="e2", noLog:!st.days&&!st.eatLog&&!st.weights}; })()`);
    t.ok("ready program: copied from a subscriber, with new ids and none of his numbers",
      /Created/.test(fromSub) && T.days === 1 && T.label === "Push" && T.ex === "Machine Chest Press" && T.newIds && T.noLog, T);

    /* ---------- 4. giving it to subscribers ---------- */
    const G = await a.ev(`(async()=>{ const W=ms=>new Promise(r=>setTimeout(r,ms));
      const box=[...document.querySelectorAll("#tpls [data-t]")].find(x=>x.textContent.includes("From Ten"));
      box.querySelector("[data-give]").click(); await W(50);
      box.querySelectorAll('.panel input[type="checkbox"]').forEach(c=>{ if(c.value==="S2"||c.value==="S3") c.checked=true; });
      const before2=JSON.parse(FAKE.docs["users/S2/v/K2"].s), before3=JSON.parse(FAKE.docs["users/S3/hold/state"].s);
      window.CALLS=[]; VP.URL="x"; VP.KEY="k"; VP.call=async(p,b)=>{ CALLS.push([p,b.uid]); return {}; };
      box.querySelector("[data-apply]").click(); await W(300);
      const s2=JSON.parse(FAKE.docs["users/S2/v/K2"].s), s3=JSON.parse(FAKE.docs["users/S3/hold/state"].s);
      return {msg:box.querySelector(".panel p.msg:last-child").textContent,
        linked:!!s2.give&&s2.give.n==="From Ten"&&s2.give.days.length===1, waiting:!!s3.give&&s3.give.n==="From Ten",
        fresh:s2.give.days[0].id!==s3.give.days[0].id&&s2.give.days[0].id!=="d2",
        untouched:JSON.stringify(s2.days)===JSON.stringify(before2.days)&&JSON.stringify(s2.program)===JSON.stringify(before2.program)&&JSON.stringify(s3.days)===JSON.stringify(before3.days),
        nothingElse:!FAKE.writes.some(w=>/^users\\/(S1|S4|S5|S6|X1)/.test(w))}; })()`);
    t.ok("giving a program: it reaches the linked phone and the one not linked yet", /Given to 2/.test(G.msg) && G.linked && G.waiting, G);
    t.ok("giving a program: both are told on their phones, nobody else", await a.ev('CALLS.map(c=>c.join(":")).sort().join()') === "/prog:S2,/prog:S3", await a.ev("CALLS"));
    t.ok("giving a program: each gets new ids", G.fresh, G);
    t.ok("giving a program: their program and logged numbers are not touched (the app takes it in later)", G.untouched, G);
    t.ok("giving a program: nobody else is written to", G.nothingElse, G);
    t.ok("giving a program: at least one subscriber must be ticked", await a.ev(`(async()=>{
      const box=[...document.querySelectorAll("#tpls [data-t]")].find(x=>x.textContent.includes("Start"));
      box.querySelector("[data-give]").click(); await new Promise(r=>setTimeout(r,50)); const n=FAKE.writes.length;
      box.querySelector("[data-apply]").click(); await new Promise(r=>setTimeout(r,100));
      return /Tick at least one/.test(box.querySelector(".panel p.msg:last-child").textContent)&&FAKE.writes.length===n; })()`));

    /* ---------- messages: the bell on a subscriber's card (msgs.js) ---------- */
    const M = await a.ev(`(async()=>{ const W=ms=>new Promise(r=>setTimeout(r,ms)), o={};
      const P="users/S2/v/K2", log=()=>JSON.parse(FAKE.docs[P].s), rest=x=>{ const y=Object.assign({},x); delete y.msgs; delete y.ts; return JSON.stringify(y); };
      const card=n=>[...document.querySelectorAll("#list .user")].find(x=>x.textContent.includes(n)); window.CALLS=[]; VP.call=async(p,b)=>{ CALLS.push([p,b]); return {n:1}; };
      const c=card("Ten Days"), pn=c.querySelector(".panel"), g=k=>pn.querySelector('[data-m="'+k+'"]'), before=rest(log()), n0=FAKE.writes.length;
      c.querySelector("[data-ring]").click(); await W(60); g("send").click(); await W(40); o.empty=/Write the message/.test(g("say").textContent)&&FAKE.writes.length===n0;
      g("t").value=" <b>hi</b> "; g("send").click(); await W(80); let m=log().msgs;
      o.sent=m.length===1&&m[0].n==="<b>hi</b>"&&CALLS.length===1&&CALLS[0][0]==="/msg"&&CALLS[0][1].uid==="S2"&&CALLS[0][1].id===m[0].id&&/rang on their phone/.test(g("say").textContent);
      o.safe=!g("list").querySelector("b")&&/Not read yet/.test(g("list").textContent); o.same=rest(log())===before&&FAKE.docs[P].ts===log().ts;
      /* his phone saves a set and reads the first message while the second is on its way */
      FAKE.race=()=>{ const x=log(); x.days.d2.sessions[0].ex.e2.push(["60","8",""]); x.msgSeen=m[0].at; x.ts=9e12; FAKE.docs[P]={s:JSON.stringify(x),ts:9e12}; };
      g("t").value="two"; g("send").click(); await W(120); m=log().msgs;
      o.race=m.length===2&&log().days.d2.sessions[0].ex.e2.length===2&&log().ts>9e12&&/Not read yet[\\s\\S]*Read ✓/.test(g("list").textContent);
      const d=()=>g("list").querySelector("[data-del]"); d().click(); await W(30); o.arm=log().msgs.length===2; d().click(); await W(80);
      o.del=log().msgs.length===1&&log().msgs[0].n==="<b>hi</b>"&&log().days.d2.sessions[0].ex.e2.length===2;
      d().click(); d().click(); await W(80); o.gone=!("msgs" in log())&&!d();
      const x={msgSeen:9e15}; for(let i=0;i<25;i++) MSGS.add(x,"i"+i,"n"+i); o.cap=x.msgs.length===20&&x.msgs[19].n==="n24"&&x.msgs.every(z=>z.at>9e15);
      const c1=card("Free Sam"); c1.querySelector("[data-ring]").click(); await W(60); const q=k=>c1.querySelector('[data-m="'+k+'"]'); q("t").value="x"; q("send").click(); await W(60);
      o.nolog=/Nothing is saved/.test(q("say").textContent)&&!Object.keys(FAKE.docs).some(k=>/^users\\/S1\\//.test(k));
      o.only=FAKE.writes.slice(n0).every(z=>z===P); return o; })()`);
    t.ok("messages: sent into the bell and to the phone, an empty one is not", M.empty && M.sent && M.safe, M);
    t.ok("messages: nothing else in the log changes, and nobody else's", M.same && M.only && M.nolog, M);
    t.ok("messages: a set his phone saves at that very moment is kept", M.race, M);
    t.ok("messages: read or not is shown, two taps delete one, only 20 are kept", M.arm && M.del && M.gone && M.cap, M);

    /* ---------- 5. deleting a ready program takes two taps ---------- */
    const D = await a.ev(`(async()=>{ const W=ms=>new Promise(r=>setTimeout(r,ms));
      const key=()=>Object.keys(FAKE.docs).find(k=>k.indexOf("coachTpl/C1/t/")===0&&FAKE.docs[k].name==="Start");
      const box=()=>[...document.querySelectorAll("#tpls [data-t]")].find(x=>x.textContent.includes("Start"));
      box().querySelector("[data-del]").click(); await W(80); const one=!!key();
      const b=box(); if(b) b.querySelector("[data-del]").click(); await W(250);
      return {afterOne:one, afterTwo:!key(), other:Object.keys(FAKE.docs).some(k=>k.indexOf("coachTpl/C1/t/")===0)}; })()`);
    t.ok("deleting a ready program: one tap does nothing, the second deletes only that one", D.afterOne && D.afterTwo && D.other, D);

    /* ---------- 6. the weekly report: a new target waits for the coach who makes the program ---------- */
    const R6 = await a.ev(`(()=>{ const d=new Date(Date.now()-2*864e5), p=n=>String(n).padStart(2,"0"), f=d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());
      const S={program:[],diet:{k:2450,goal:"lose"},wzBy:"c",wrep:[{d:f,sg:{k:2200,now:2450,src:"own"}}]};
      const o=FLW.read(S), self=FLW.read(Object.assign({},S,{wzBy:undefined})), done=FLW.read(Object.assign({},S,{wrep:[{d:f,sg:{k:2200,now:2450},act:"y"}]})),
        moved=FLW.read(Object.assign({},S,{diet:{k:2600,goal:"lose"}}));
      return {sug:!!o.sug&&o.sug.k===2200&&o.sug.now===2450, self:!self.sug, done:!done.sug, moved:!moved.sug}; })()`);
    t.ok("coach page: the weekly report's new target shows when the coach makes the program, and only while it still fits", R6.sug && R6.self && R6.done && R6.moved, R6);
    const R7 = await a.ev(`(()=>{ const p=n=>String(n).padStart(2,"0"), dd=b=>{ const d=new Date(Date.now()-5*36e5-b*864e5); return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); };
      const o=FLW.read({program:[],diet:{k:2000},eatLog:[{d:dd(2),rows:[{k:2000}]},{d:dd(3),rows:[{k:800}],part:1}]});
      return {food:o.food, kcal:o.kcal}; })()`);
    t.ok("coach page: a day closed as missing food is not in the food average", R7.food === 1 && R7.kcal === 2000, R7);

    /* a ready program given while his phone saves a set: both stay */
    await start("C1", { "coachTpl/C1/t/T1": { name: "Tpl", s: JSON.stringify({ program: [{ id: "z", label: "A", ex: [{ id: "y", n: "Leg Press", s: 3, r: "8-12" }] }] }) } });
    const R8 = await a.ev(`(async()=>{ const W=m=>new Promise(r=>setTimeout(r,m)), P="users/S2/v/K2";
      FAKE.race=()=>{ const o=JSON.parse(FAKE.docs[P].s); o.days.d2.sessions[0].ex.e2.push(["55","8",""]); o.ts=9; FAKE.docs[P]={s:JSON.stringify(o),ts:9}; };
      const box=document.querySelector('#tpls [data-t="T1"]'); box.querySelector("[data-give]").click(); await W(50); box.querySelectorAll('.panel input[type="checkbox"]').forEach(c=>{ c.checked=c.value==="S2"; }); box.querySelector("[data-apply]").click(); await W(250); const o=JSON.parse(FAKE.docs[P].s); return {sets:o.days.d2.sessions[0].ex.e2.length, give:!!o.give, raced:!FAKE.race}; })()`);
    t.ok("coach page: a set saved while a ready program is given is kept", R8.sets === 2 && R8.give && R8.raced, R8);

    const left = await a.errors();
    t.ok("coach page: no hidden errors", !left.length, left);
  } finally {
    await a.close();
  }
};

module.exports.FAKE = FAKE;
