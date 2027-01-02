/* The app's tests. Each one runs inside the test copy (see browser.js) through
   T(code), which runs code in the app's own scope.
   t.ok(name, passed, detail)  checks one thing.
   t.same(name, value)         compares with tests/baseline.json: a change there is
                               only fine when it was meant (then: node tests/run.js --update). */
const fs = require("fs"), path = require("path");

/* A clean test log, like a new subscriber who already went through the first questions. */
const MK = `window.mk=(o)=>{ o=o||{};
  ACC=Object.assign({mode:"user",uid:"t",name:"Test",free:true},o.acc||{});
  Store.readonly=false; store={}; normalize();
  store.lang=o.lang||"ar"; LANG=store.lang; delete store.askLang;
  store.rsN=1; store.dietSet=1; store.ds2=1; store.gdSeen=1;
  store.diet=Object.assign(seedDiet(),{goal:"hold",est:{sex:"m",age:30}});
  store.mig=Object.assign(store.mig||{},{tw1:1,s3:1});
  store.wiz={a:{}};                       /* already went through «make me a program» */
  document.querySelectorAll("#g4diet,#g4wiz,#g4lang,.fsheet,.sheet").forEach(x=>x.remove());
  home=true; editing=false; pastDate=null; waiting=null; bhAnim=0; confirmId=null; openId=null; day=store.program[0].id;
  render(); return true; };
/* a session with numbers in it: dayIndex, date, [[weight,reps],...] for the first exercise */
window.addSess=(di,date,sets)=>{ const p=store.program[di], e=p.ex[0], L=logs(p.id);
  L.sessions=L.sessions.filter(s=>s.date!==date);
  L.sessions.push({date:date,ex:{[e.id]:sets.map(x=>[String(x[0]),String(x[1]),""])}});
  L.sessions.sort((a,b)=>a.date<b.date?-1:1); return e.id; };
window.isoAgo=n=>iso(new Date(gymNow().getTime()-n*864e5));
true;`;

module.exports = async (a, t) => {
  await a.open();
  await a.T(MK);
  await a.errors();
  t.ok("the test subscriber starts with nothing open over the screen",
    await a.T('mk(); !syHands()&&!wzNeed()&&!$("g4wiz")&&!$("g4diet")&&!$("g4lang")'));

  /* ---------- 1. every button points at something that exists ---------- */
  {
    const html = fs.readFileSync(a.src || path.join(__dirname, "..", "index.html"), "utf8");
    const used = [...new Set([...html.matchAll(/GYM4\.([A-Za-z_$][\w$]*)/g)].map(m => m[1]))];
    const have = await a.ev("Object.keys(GYM4)");
    const missing = used.filter(n => !have.includes(n));
    t.ok("every GYM4.x the page calls exists (" + used.length + ")", !missing.length, missing);
  }

  /* ---------- 2. every screen opens without an error ---------- */
  const screens = [
    ["home", "API.home()"],
    ["a training day", "API.go(store.program[0].id)"],
    ["edit a day", "API.go(store.program[0].id); editing=false; API.toggleEdit()"],
    ["an open exercise in edit", "API.go(store.program[0].id); editing=true; render(); API.editOne(store.program[0].ex[0].id)"],
    ["food", "editing=false; API.go('fd')"],
    ["plan", "API.go('pl')"],
    ["stats", "API.go('st')"],
    ["body", "API.go('bd')"],
    ["supplements", "API.go('sp')"],
    ["settings", "API.settings()"],
    ["app guide", "API.guide()"],
    ["training days page", "API.home(); API.daysOpen()"],
    ["new training day", "API.dayNew()"],
    ["exercise library", "API.go(store.program[0].id); editing=true; render(); API.libOpen()"],
    ["notifications (the bell)", "API.home(); API.ntfOpen()"],
    ["rough estimate", "editing=false; API.go('fd'); API.fdEst()"],
  ];
  for (const [who, setup] of [["subscriber (Arabic)", "mk()"], ["owner (English)", 'mk({acc:{mode:"owner"},lang:"en"})']]) {
    for (const [name, code] of screens) {
      let err = null;
      try { await a.T(setup + "; closeAll(); " + code + "; true"); await a.sleep(60); } catch (e) { err = e.message; }
      const errs = await a.errors();
      const shown = await a.T('($("g4main").innerText||"").trim().length>0||!!document.querySelector(".fsheet,.sheet")');
      t.ok(who + ": " + name + " opens", !err && !errs.length && shown, err || errs);
    }
  }
  await a.T("closeAll(); mk()");

  /* ---------- 3. the numbers the owner chose (change only on purpose) ---------- */
  t.ok("calorie floor: 1500 men, 1200 women and unknown",
    await a.T('kFloor("m")===1500&&kFloor("f")===1200&&kFloor(undefined)===1200'));
  t.ok("protein: 2.0 gain and hold, 2.2 lose and recomp",
    await a.T('ppkDef("gain")===2.0&&ppkDef("hold")===2.0&&ppkDef("lose")===2.2&&ppkDef("recomp")===2.2'));
  /* each level: its pace, then a gentler one if the first leaves too few carbs */
  t.ok("gain pace by experience: 0.25 / 0.175 / 0.1",
    await a.T('GAINR.b[0]===0.25&&GAINR.i[0]===0.175&&GAINR.a[0]===0.1'));

  /* ---------- 3b. 31 Dec 2026: false «new weight», wording for women, Arabic day names, large text, far goals ---------- */
  t.ok("20 kg x 12 at 10-12 goes up in reps, not to the same weight called new",
    await a.T('(()=>{ const o=nextLadder([["20","12",""],["20","12",""],["20","12",""]],"10-12",3,null); return o.mode==="bridge"&&o.items.every(x=>x.w===20&&x.r===13); })()'));
  t.same("a new weight always has a heavier set (count of the ones that do not)", await a.T(`(()=>{ let bad=0;
    for(const L of [null,{step:0},{step:2.5},{step:5}]) for(const r of ["5-8","8-12","10-12","10-15","12-15"]) for(let w=2.5;w<=100;w+=2.5) for(const d of [0,2,4]){
      const top=repMax(r), o=nextLadder([0,1,2].map(()=>[String(w),String(top+d),""]),r,3,L);
      if(o&&o.mode==="stepped"&&!o.items.some(x=>x.w>w)) bad++; }
    return bad; })()`));
  t.ok("a woman is spoken to as a woman; a man, the coach and typed names are not changed", await a.T(`(()=>{ mk(); const s="دوس على أي عضلة", f=()=>tr("",s);
    store.sex="m"; const m=f(); store.sex="f"; const w=f(), one=fem("أيوه، غيّره")+"|"+fem("وجّه")+"|"+fem("كل عضلة تاخد كفايتها"); ACC.mode="view"; const v=f(); mk();
    return m===s&&v===s&&w==="دوسي على أي عضلة"&&one==="أيوه، غيّريه|وجّهي|كل عضلة تاخد كفايتها"; })()`));
  t.ok("day names: shown in Arabic, saved as they are, typed ones untouched", await a.T(`(()=>{ mk(); const was=store.program[0].label; store.program[0].label="Upper A"; store.program[1].label="يوم الوحوش"; render();
    const txt=$("g4").innerText, ok=labAR("Upper A")==="الجزء العلوي أ"&&labAR("Leg day")==="Leg day"&&labAR("يوم الوحوش")==="يوم الوحوش"&&progAR("برنامجي · Push / Pull / Legs (2)")==="برنامجي · دفع / سحب / رجل (2)"&&store.program[0].label==="Upper A"&&!/Upper A/.test(txt);
    LANG="en"; const en=labAR("Upper A")==="Upper A"; mk(); return ok&&en; })()`));
  t.ok("large text: off until picked, on and off again", await a.T(`(()=>{ localStorage.removeItem("g4big"); mk(); const H=document.documentElement, o=[H.classList.contains("big")]; API.bigT(); o.push(H.classList.contains("big"),!!$("g4bigcss")); API.bigT(); o.push(H.classList.contains("big"),!!$("g4bigcss")); mk(); return o.join()==="false,true,true,false,false"; })()`));
  t.ok("a far goal gets a first stop, a near one does not",
    await a.T('/>86</.test(firstStop(88,70,0.25,72))&&/>72</.test(firstStop(70,80,0.25,40))&&firstStop(88,85,0.25,12)===""'));

  t.ok("Plan: calories first, then the weight; the rest opens with a tap, and nothing is lost", await a.T(`(()=>{ mk(); store.weights=[{d:gymIso(),v:88}]; Object.assign(store.diet,{goal:"lose",rate:0.5,burn:2600,tgtkg:75}); render(); API.go("pl");
    const T=()=>$("g4").innerHTML, at=x=>T().indexOf(x), o=[];
    o.push(at("plkk")>0&&at("plkk")<at("g4pw")&&at("g4pw")<at("plreal")&&at("plreal")<at("plTog('goal')"));
    o.push(at("plSet('goal'")<0&&at("fdShift")<0&&at("plrg")<0);
    ["goal","burn","cyc","real"].forEach(k=>API.plTog(k));
    o.push(["plSet('goal'","plSet('rate'","plSet('burn'","fdShift","fdDayLoad","plrg"].every(x=>at(x)>0));
    API.plSet("goal","hold"); o.push(document.querySelectorAll("#g4 .plapply").length===3);
    API.plApply(); o.push(!document.querySelector("#g4 .plapply")&&store.diet.k===2600);
    ["goal","burn","cyc","real"].forEach(k=>API.plTog(k)); store.diet.burn=0; render(); o.push(at("plSet('burn'")>0&&at("plSet('burn'")<at("g4pw"));
    store.weights=[]; render(); o.push(at("g4pw")<at("plSet('burn'"));
    API.home(); mk(); return o.join(); })()`)==="true,true,true,true,true,true,true");

  t.ok("Plan: a small drift shows the target he is on; a real gap or his own change shows the new numbers", await a.T(`(()=>{ mk(); plTouch=false; store.weights=[{d:gymIso(),v:88}]; Object.assign(store.diet,{goal:"lose",rate:0.5,burn:2600,tgtkg:75}); render(); API.go("pl");
    const o=[], btn=()=>!!document.querySelector("#g4 .plapply"), big=()=>document.querySelector("#g4 .plkk").textContent.replace(/[^0-9]/g,"")*1, c=planCalc();
    const set=(k,p)=>{ Object.assign(store.diet,{k:c.kcal+k,p:c.p+p,f:c.f,b:c.b}); render(); };
    set(40,5); o.push(!btn()&&big()===c.kcal+40); set(50,0); o.push(btn()&&big()===c.kcal); set(0,10); o.push(btn());
    set(20,0); const was=JSON.stringify(store.diet); render(); o.push(!btn()&&JSON.stringify(store.diet)===was);
    API.plSet("burn","2610"); o.push(btn()); API.plApply(); o.push(!btn()&&!plTouch); API.home(); mk(); return o.join(); })()`)==="true,true,true,true,true,true");

  /* ---------- 4. the calculations, against the baseline ---------- */
  t.same("next-weight suggestions (6000 cases)", await a.T(`(()=>{ let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const ranges=["8-12","6-10","10-15","12-15","5-8"], Ls=[null,{step:2},{step:2.5},{step:5},{step:10}], res=[];
    for(let i=0;i<6000;i++){
      const r=ranges[i%5], L=Ls[Math.floor(rnd()*5)], n=3+Math.floor(rnd()*3), base=10+Math.floor(rnd()*30)*2;
      const sets=[]; let w=base; for(let k=0;k<n;k++){ if(rnd()<0.5) w+=2*(1+Math.floor(rnd()*2)); sets.push([String(w),String(4+Math.floor(rnd()*14)),""]); }
      const o=nextLadder(sets,r,n,L,rnd()<0.2);
      res.push(o?o.mode+"|"+o.items.map(x=>x.w+"x"+x.r).join(","):"null");
    }
    return res; })()`));

  const calc = await a.T(`(()=>{ const out=[], low=[]; const keep=JSON.stringify(store.diet);
    store.diet={};
    for(const sex of ["m","f"]) for(const age of [17,25,40,60]) for(const w of [50,75,110]) for(const h of [158,175,190])
    for(const act of DACT.map(x=>x[0])) for(const goal of ["lose","hold","gain","recomp"]) for(const lvl of (goal==="gain"?["b","i","a"]:[""])){
      Object.assign(DS,{sex:sex,age:age,w:w,h:h,act:act,goal:goal,lvl:lvl});
      const c=dsCalc();
      out.push([sex,age,w,h,act,goal,lvl,c.k,c.p,c.f,c.b,c.rate].join("|"));
      if(c.k<kFloor(sex)&&c.ok!==false) low.push(out[out.length-1]);
    }
    store.diet=JSON.parse(keep); return {out:out,low:low}; })()`);
  t.same("calories and macros from the first questions (" + calc.out.length + " people)", calc.out);
  t.ok("no calorie target under the floor", !calc.low.length, calc.low.slice(0, 5));

  t.same("rest time for exercises added by hand", await a.T(
    '["Flat Bench Press","Barbell Squat","Romanian Deadlift","Lat Pulldown","Seated Cable Row","Leg Extension","Lateral Raise","Cable Curl","Triceps Pushdown","Hip Thrust","My own exercise"].map(n=>n+"="+restFor(n))'));

  /* ---------- 5. saved numbers are never lost ---------- */
  {
    const r = await a.T(`(()=>{ mk(); const d=store.program[0].id, e=store.program[0].ex[0].id;
      const base=jcp(store);
      base.days[d]={sessions:[{date:"2026-12-01",ex:{[e]:[["50","10",""],["","",""],["","",""]]}}]};
      base.weights=[{d:"2026-12-01",v:80}];
      const here=jcp(base), there=jcp(base);
      here.days[d].sessions[0].ex[e][1]=["55","8",""];        /* this phone typed set 2 */
      there.days[d].sessions[0].ex[e][2]=["60","6",""];       /* the other phone typed set 3 */
      here.days[d].sessions.push({date:"2026-12-02",ex:{[e]:[["50","9",""]]}});
      there.days[d].sessions.push({date:"2026-12-03",ex:{[e]:[["52","9",""]]}});
      here.weights.push({d:"2026-12-02",v:79.5}); there.weights.push({d:"2026-12-03",v:79.2});
      const m=merge3(base,here,there), S=m.days[d].sessions, s1=S.find(s=>s.date==="2026-12-01");
      return {sets:s1.ex[e].map(x=>x[0]+"x"+x[1]), dates:S.map(s=>s.date), w:m.weights.map(x=>x.d)}; })()`);
    t.ok("two phones: the sets typed on each are both kept", JSON.stringify(r.sets) === '["50x10","55x8","60x6"]', r.sets);
    t.ok("two phones: workouts of both are kept", r.dates.join() === "2026-12-01,2026-12-02,2026-12-03", r.dates);
    t.ok("two phones: weigh-ins of both are kept", r.w.join() === "2026-12-01,2026-12-02,2026-12-03", r.w);
  }
  {
    const r = await a.T(`(()=>{ mk(); const d=store.program[0].id, e=store.program[0].ex[0].id, e2=store.program[0].ex[1].id;
      const own=jcp(store);                                    /* an old copy on this phone */
      own.days[d]={sessions:[{date:"2026-11-29",ex:{[e]:[["40","12",""]]}},{date:"2026-12-05",ex:{[e]:[["99","1",""]],[e2]:[["20","15",""]]}}]};
      store.days[d]={sessions:[{date:"2026-12-05",ex:{[e]:[["45","10",""]]}}]};   /* the account's newer copy */
      const n=addLogs(own), S=store.days[d].sessions, s5=S.find(s=>s.date==="2026-12-05");
      return {n:n, dates:S.map(s=>s.date), kept:s5.ex[e][0][0], added:(s5.ex[e2]||[[""]])[0][0]}; })()`);
    t.ok("old copy: its own workout days are added", r.dates.join() === "2026-11-29,2026-12-05", r);
    t.ok("old copy: it never writes over a set the newer copy has", r.kept === "45", r);
    t.ok("old copy: a set only it has comes along", r.added === "20", r);
  }
  /* The phone meets the account copy for the first time (no common start known).
     here: what the phone holds; ago: how old its save date is, in days */
  const meet = (ago) => a.T(`(async()=>{ mk(); const d=store.program[0].id, e=store.program[0].ex[0].id;
      const keepW=Store.write; Store.write=async()=>true;
      const acct=jcp(store); acct.days[d]={sessions:[{date:"2026-12-09",ex:{[e]:[["70","8",""]]}}]}; acct.ts=Date.now()-864e5;
      store.days[d]={sessions:[{date:"2026-11-28",ex:{[e]:[["60","8",""]]}}]}; store.ts=Date.now()-${ago}*864e5;
      SY.raw=null; SY.ts=0; SY.sent=[]; SY.ask=null; SY.wait=false;
      /* nothing open and nothing being typed in, or the app rightly waits */
      closeAll(); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur();
      let res; try{ res=await syGot({s:JSON.stringify(acct)}); await safeQ; } finally{ Store.write=keepW; }
      const safe=(await safeGet()).map(x=>typeof x.s==="string"?x.s:JSON.stringify(x)).join(" ");
      return {res:res, dates:store.days[d].sessions.map(s=>s.date), safe:safe.includes("2026-11-28")}; })()`);
  {
    const r = await meet(0);            /* the 29 Nov case: an old copy with a fresh save date */
    t.ok("old copy with a new date meets the account: both sides' workouts stay (29 Nov case)",
      r.res === "both" && r.dates.join() === "2026-11-28,2026-12-09", r);
  }
  {
    const r = await meet(30);           /* the account is newer: it is taken, the phone's copy is put aside */
    t.ok("account newer than the phone: the account's workouts are taken", r.res === "theirs" && r.dates.includes("2026-12-09"), r);
    t.ok("account newer than the phone: the phone's copy is kept in its safety copies", r.safe, r);
  }
  {
    const r = await a.T(`(()=>{ mk(); addSess(0,"2026-12-01",[[50,10],[55,8],[60,6]]); addSess(1,"2026-12-02",[[100,5]]);
      store.program[0].label="دفع «تقيل»"; store.weights=[{d:"2026-12-01",v:81.4}];
      store.eatLog=[{d:"2026-12-01",rows:[{n:"فول",k:250,p:15,f:8,b:30}]}];
      const before=JSON.stringify(store); cleanStore(); const a1=JSON.stringify(store);
      normalize(); const a2=JSON.stringify(store); normalize(); const a3=JSON.stringify(store);
      return {clean:before===a1, norm:a2===a3}; })()`);
    t.ok("cleaning a normal log changes nothing", r.clean);
    t.ok("opening a log twice gives the same log", r.norm);
  }

  /* ---------- 6. coach-made program: the subscriber still sets his own numbers ---------- */
  {
    const r = await a.T(`(()=>{ mk(); store.wzBy="c"; const p=store.program[0], e=p.ex[0];
      const h=editView(e,0,p.ex.length,""); eAdv.delete(e.id);
      store.wzBy=undefined; delete store.wzBy; const own=editView(e,0,p.ex.length,"");
      return {lk:coLock(), sets:h.includes("GYM4.set(0,'s'"), rest:h.includes("GYM4.rtSet(0"), rungs:h.includes("'rungs'"),
        rungsFirst:h.indexOf("'rungs'")<h.indexOf("GYM4.advTog"), muscle:h.includes("GYM4.set(0,'m'"), ownMuscle:own.includes("GYM4.set(0,'m'")}; })()`);
    t.ok("coach program: sets, reps and rest can be changed", r.sets && r.rest, r);
    t.ok("coach program: plate numbers show without «Advanced»", r.rungs && r.rungsFirst, r);
    t.ok("coach program: muscle stays with the coach; own program shows it", !r.muscle && r.ownMuscle, r);
  }

  /* ---------- 7. training days: weekday, or in order ---------- */
  {
    const r = await a.T(`(()=>{ mk(); const P=store.program, out={};
      const w=gymNow().getDay(), byWd=(P.find(x=>x.wd===w)||{}).id||null;
      out.weekday=todayDayId()===byWd;
      addSess(0,isoAgo(1),[[50,10]]);
      store.dOrd=1;
      out.next=todayDayId()===P[1].id; out.name=dayName(P[1])==="يوم 2";
      out.hero=homeView().includes("اللي عليه الدور");
      addSess(P.length-1,isoAgo(0),[[30,10]]);
      out.today=todayDayId()===P[P.length-1].id;
      logs(P[P.length-1].id).sessions=[]; addSess(P.length-1,isoAgo(1),[[30,10]]); logs(P[0].id).sessions=[]; addSess(0,isoAgo(2),[[50,10]]);
      out.wrap=todayDayId()===P[0].id;
      const id1=P[1].id; API.daysMove(1,-1); out.moved=store.program[0].id===id1&&dayName(store.program[0])==="يوم 1";
      out.pageOrd=daysBody().includes("GYM4.daysMove"); delete store.dOrd; out.pageWd=daysBody().includes("GYM4.daysSet(0,'wd'");
      out.back=dayName(store.program[0])!=="يوم 1";
      closeAll(); return out; })()`);
    t.ok("by weekday: Home opens the day of today's weekday", r.weekday, r);
    t.ok("in order: the day after the last one trained is next", r.next && r.name && r.hero, r);
    t.ok("in order: a day started today stays today's day", r.today, r);
    t.ok("in order: after the last day it goes back to Day 1", r.wrap, r);
    t.ok("in order: ▲▼ changes the order and the numbers follow", r.moved, r);
    t.ok("days page: arrows in order, weekdays otherwise; back to weekday names", r.pageOrd && r.pageWd && r.back, r);
  }
  /* a delete button beside every day on the Days page */
  {
    const r = await a.T(`(()=>{ mk(); const out={}, sh=()=>document.querySelector("#g4 .fsheet.dys .fsbody"), L0=LANG; try{
      const n=store.program.length, id=store.program[1].id, other=store.program.filter(p=>p.id!==id).map(p=>p.id).join(); addSess(0,isoAgo(3),[[40,10]]); addSess(1,isoAgo(2),[[50,10]]);
      const P0=JSON.stringify(store.program), D0=JSON.stringify(store.days), day1=JSON.stringify(store.program[1]);
      API.home(); API.daysOpen(); const xs=()=>[...sh().querySelectorAll(".dyx")]; out.each=xs().length===n;
      xs()[1].click(); out.ask=sh().querySelectorAll(".confirm").length===1&&sh().querySelector(".confirm").textContent.includes(labAR(store.program[1].label))&&JSON.stringify(store.program)===P0;
      sh().querySelector(".confirm button:not(.yes)").click(); out.keep=!sh().querySelector(".confirm")&&JSON.stringify(store.program)===P0&&!(store.archive||[]).length;
      xs()[1].click(); closeAll(); API.daysOpen(); out.reopen=!sh().querySelector(".confirm");
      xs()[1].click(); sh().querySelector(".confirm .yes").click();
      out.gone=store.program.map(p=>p.id).join()===other&&store.archive.length===1&&JSON.stringify(store.archive[0])===day1&&JSON.stringify(store.days)===D0;
      out.open=!!sh()&&xs().length===n-1&&!sh().querySelector(".confirm")&&home===true; out.card=homeView().includes("dayBack('"+id+"')");
      API.dayBack(id); out.back=store.program.length===n&&!store.archive.length&&JSON.stringify(store.days)===D0;
      store.dOrd=1; daysPaint(); out.ord=xs().length===n&&sh().textContent.includes(tr("Day ","يوم ")+n); delete store.dOrd;
      while(store.program.length>1) API.dayRemove(store.program[0].id); daysPaint(); const last=store.program[0].id; out.last=xs().length===0; API.dayRemove(last); out.last=out.last&&store.program.length===1;
      /* the old way, from the day's own Edit, still goes back to Home */
      mk(); API.go(store.program[0].id); const e0=store.program[0].id; API.toggleEdit(); API.dayAsk(); const y=[...document.querySelectorAll("#g4 .confirm .yes")].find(b=>/dayRemove\\(\\)/.test(b.getAttribute("onclick"))); out.editAsk=!!y; y.click(); out.edit=home===true&&!store.program.some(p=>p.id===e0)&&store.archive.some(p=>p.id===e0);
    } finally { LANG=L0; closeAll(); mk(); } return out; })()`);
    t.ok("days page: every day has a delete button that asks first, and «keep it» changes nothing", r.each && r.ask && r.keep && r.reopen && r.ord, r);
    t.ok("days page: a deleted day goes to the removed days with every number, and comes back whole", r.gone && r.open && r.card && r.back, r);
    t.ok("days page: the last day cannot be deleted", r.last, r);
    t.ok("taking a day out from its Edit works as before", r.editAsk && r.edit, r);
  }

  /* ---------- 8. carb cycling follows the real training day ---------- */
  {
    const r = await a.T(`(()=>{ mk(); const w=foodDay().getDay(), D=[0,0,0,0,0,0,0]; D[(w+1)%7]=1; D[(w+3)%7]=1;
      store.diet.shift=50; store.diet.days=D; delete store.hiD;
      const out={}; out.light=isHeavy()===false;
      const bLight=dietOf().b;
      addSess(0,iso(foodDay()),[[50,10]]);
      out.trained=isHeavy()===true&&hiToday().w==="t"&&dietOf().b>bLight;
      API.hiTog(); out.flip=isHeavy()===false;
      API.hiTog(); out.back=isHeavy()===true&&!(iso(foodDay()) in (store.hiD||{}));
      const past=new Date(foodDay().getTime()-7*864e5); out.past=isHeavy(past)===!!D[past.getDay()];
      return out; })()`);
    t.ok("carbs: a weekday with no training is light", r.light, r);
    t.ok("carbs: a day with a logged set turns heavy", r.trained, r);
    t.ok("carbs: the tap switches today, and a second tap brings it back", r.flip && r.back, r);
    t.ok("carbs: past days keep their weekday", r.past, r);
  }

  /* ---------- 9. the account log does not grow without end ----------
     One account document holds at most 1 MiB. The food log keeps 60 days item by
     item; older days stay as their totals only (store.eatSum). */
  {
    const r = await a.T(`(()=>{ mk(); const out={};
      const day=i=>iso(new Date(Date.UTC(2026,0,1)+i*864e5+12*36e5));
      const rows=i=>[{n:"a",k:400+i,p:30,f:10,b:50},{n:"b",k:200,p:12.5,f:5,b:20}];
      store.eatLog=[]; for(let i=0;i<70;i++) store.eatLog.push({d:day(i),start:1,end:2,rows:rows(i)});
      store.eatSum={"2025-06-01":[2000,150,60,200]};
      eatTrim();
      out.cap=store.eatLog.length===60&&store.eatLog[0].d===day(10);
      const s=store.eatSum[day(0)], s9=store.eatSum[day(9)];
      out.totals=!!s&&s[0]===600&&s[1]===42.5&&s[2]===15&&s[3]===70&&!!s9&&s9[0]===609&&!store.eatSum[day(10)];
      out.oldKept=JSON.stringify(store.eatSum["2025-06-01"])==="[2000,150,60,200]";
      out.safety=("e/"+day(0)) in logKeys(store);          /* old totals count when two copies are compared */
      /* closing a real food day keeps the cap too */
      store.eatNow={start:Date.now(),rows:[{n:"c",k:300,p:20,f:8,b:30}]};
      API.fdClose(); out.close=store.eatLog.length===60&&!!store.eatSum[day(10)];
      /* and opening the log trims an old long one */
      for(let i=0;i<15;i++) store.eatLog.unshift({d:day(-20-i),start:1,end:2,rows:rows(0)});
      normalize(); out.open=store.eatLog.length===60;
      return out; })()`);
    t.ok("food log: 60 days kept item by item", r.cap, r);
    t.ok("food log: older days keep their totals", r.totals, r);
    t.ok("food log: totals from before are never touched", r.oldKept, r);
    t.ok("food log: old totals count when two copies are compared", r.safety, r);
    t.ok("food log: closing a day keeps the 60-day cap", r.close, r);
    t.ok("food log: opening an old long log trims it", r.open, r);
  }
  {
    const r = await a.T(`(()=>{ mk(); const keep=Store.cloud; Store.cloud=true; const out={};
      sizeAt=store.ts; sizeB=Math.round(DOC_MAX*0.5); out.calm=sizeBanner()==="";
      sizeAt=store.ts; sizeB=Math.round(DOC_MAX*0.85); out.warn=sizeBanner().includes("85%");
      sizeAt=null; out.real=dataBytes()>1000&&dataBytes()<DOC_MAX;
      Store.cloud=keep; return out; })()`);
    t.ok("account size: no warning at 50%", r.calm, r);
    t.ok("account size: a warning on Home at 80% and over", r.warn, r);
    t.ok("account size: measured from the real log", r.real, r);
  }

  {
    /* the day is open with nothing typed, another copy replaces the log (sync, a
       coach edit), then the first number goes in: it must land in the new log */
    const r = await a.T(`(()=>{ mk(); const d=store.program[0];
      API.go(d.id); todaySess();                          /* held back, not filed yet */
      store=JSON.parse(JSON.stringify(store)); normalize(); render();
      API.log(0,0,0,"50"); API.log(0,0,1,"10");
      const s=logs(d.id).sessions.find(x=>x.date===sessIso());
      return JSON.stringify(s&&s.ex[d.ex[0].id]&&s.ex[d.ex[0].id][0]); })()`);
    t.ok("first number after the log was replaced is kept", r === '["50","10",""]', r);
  }

  /* ---------- the new look (Settings › App look) ---------- */
  {
    const r = await a.T(`(()=>{ mk(); const out={};
      localStorage.removeItem("g4look"); API.home();
      out.onByDefault=$("g4").classList.contains("nlk")&&!!document.querySelector("#g4main .bh")&&!document.querySelector("#g4main .hero");
      localStorage.setItem("g4look","old"); render();
      out.old=!$("g4").classList.contains("nlk")&&!document.querySelector("#g4main .bh")&&!!document.querySelector("#g4main .hero")
        &&!document.querySelector("#g4main .nlcard");
      API.lookSet("new"); out.back=localStorage.getItem("g4look")===null&&!!document.querySelector("#g4main .bh");
      /* the body lights what is trained on the day it shows, nothing else */
      const p=store.program[0], S=bhState(p), want=new Set(p.ex.map(e=>e.m));
      out.lit=MZ.every(k=>(S[k].c==="tod")===want.has(k));
      out.panel=(API.bhPick(p.ex[0].m),!!document.querySelector(".bhpan"))&&(API.bhPick(p.ex[0].m),!document.querySelector(".bhpan"));
      out.flip=(()=>{ const s0=bhSide; API.bhFlip(); return bhSide!==s0; })();
      return out; })()`);
    t.ok("new look: on by default", r.onByDefault, r);
    t.ok("new look: «Classic» brings the old home back exactly", r.old, r);
    t.ok("new look: «New» turns it on again", r.back, r);
    t.ok("new look: the body lights only the muscles of the day", r.lit, r);
    t.ok("new look: a muscle opens and closes its card", r.panel, r);
    t.ok("new look: the body turns front/back", r.flip, r);
  }
  {
    const r = await a.T(`(()=>{ mk(); const out={};
      const M0=medals(); out.none=M0.length>0&&!M0.some(m=>m.got);
      out.zero=wkStreak()===0;
      /* two training days in each of the last 3 weeks, nothing yet this week */
      const P=store.program;
      for(let b=3;b>=1;b--) [0,1].forEach(di=>{ const d=isoPlus(iso(weekStart(b)),di*2);
        const L=logs(P[di].id); L.sessions.push({date:d,ex:{[P[di].ex[0].id]:[["40","10",""]]}}); L.sessions.sort((x,y)=>x.date<y.date?-1:1); });
      out.streak=wkStreak()===3;
      /* one day only in the week before does not count */
      const M=medals(); out.first=M.find(m=>m.need===1&&m.ic==="bell").got&&!M.find(m=>m.ic==="fire"&&m.need===4).got;
      out.weekN=wkFacts(1).n===2;
      return out; })()`);
    t.ok("medals: none on an empty log", r.none, r);
    t.ok("weeks in a row: 0 on an empty log", r.zero, r);
    t.ok("weeks in a row: counts weeks with 2 training days", r.streak, r);
    t.ok("medals: first workout earned, 4 weeks not yet", r.first, r);
    t.ok("week in review: counts last week's training days", r.weekN, r);
  }
  {
    /* the day streak: one open a day, a missed day starts it again */
    const r = await a.T(`(()=>{ mk(); const out={}, t=gymIso(), D=n=>isoPlus(t,n);
      delete store.ostk; stkTouch(); out.first=!!store.ostk&&stkNow()===1&&store.ostk.s===t;
      store.ostk={s:D(-5),l:D(-1),m:4,d:[D(-2),D(-1)]}; stkTouch();
      out.grow=stkNow()===6&&store.ostk.m===6&&store.ostk.d[store.ostk.d.length-1]===t;
      const b=JSON.stringify(store.ostk); stkTouch(); out.once=JSON.stringify(store.ostk)===b;
      store.ostk={s:D(-9),l:D(-2),m:8,d:[D(-2)]}; out.broken=stkNow()===0;
      stkTouch(); out.restart=stkNow()===1&&store.ostk.s===t&&store.ostk.m===8;
      const keep=ACC; ACC=Object.assign({},ACC,{mode:"view"}); store.ostk={s:D(-3),l:D(-1),m:3,d:[D(-1)]};
      stkTouch(); out.coach=store.ostk.l===D(-1); ACC=keep;
      store.ostk={s:"<b>",l:D(-1),m:"x",d:["bad",D(-1),D(-1)]}; stkFix();
      out.clean=store.ostk.s===D(-1)&&store.ostk.d.length===1&&store.ostk.m===1;
      const c=JSON.stringify(store.ostk); stkFix(); out.idem=JSON.stringify(store.ostk)===c;
      store.ostk="junk"; stkFix(); out.junk=store.ostk===undefined;
      stkTouch(); API.home(); const pill=document.querySelector("#g4main .stk b"); out.pill=!!pill&&pill.textContent==="1";
      API.stkOpen(); out.page=!!document.querySelector(".skhero")&&document.querySelectorAll(".skwk>div").length===7; closeAll();
      return out; })()`);
    t.ok("day streak: the first open starts it at 1", r.first, r);
    t.ok("day streak: opening the next day adds one and keeps the longest", r.grow, r);
    t.ok("day streak: opening again the same day changes nothing", r.once, r);
    t.ok("day streak: a missed day ends it, and it starts again at 1", r.broken && r.restart, r);
    t.ok("day streak: a coach looking in does not count", r.coach, r);
    t.ok("day streak: bad values are cleaned, and cleaning twice is the same", r.clean && r.idem && r.junk, r);
    t.ok("day streak: the flame on Home and its page open", r.pill && r.page, r);
  }
  {
    /* the body turns with a finger: a short move springs back, a long one turns it */
    const r = await a.T(`(()=>{ mk(); localStorage.removeItem("g4bhsw"); API.home();
      const P=(type,x,tg)=>(tg||window).dispatchEvent(new PointerEvent(type,{clientX:x,clientY:300,bubbles:true}));
      const out={hand:!!document.querySelector(".bhhand"), btn:!document.querySelector(".bhflip")};
      const s0=bhSide; P("pointerdown",100,document.querySelector(".bhstage")); P("pointermove",130); P("pointermove",200); P("pointerup",200);
      out.turned=bhSide!==s0; out.seen=!document.querySelector(".bhhand");
      bhAnim=0; render();
      const s1=bhSide; P("pointerdown",100,document.querySelector(".bhstage")); P("pointermove",120); P("pointerup",120);
      out.short=bhSide===s1;
      /* only front and back: half way it flips straight to the other side, never a side view */
      bhAnim=0; bhSide="front"; render();
      const svg=()=>document.querySelector(".bhstage svg[role=img]"), vis=()=>[...svg().querySelectorAll("g[data-v]")].filter(g=>g.style.display!=="none").map(g=>g.getAttribute("data-v")).join();
      out.rest=vis()==="f"; out.noSide=!svg().querySelector('g[data-v="s"]')&&svg().querySelectorAll("g[data-v]").length===2;
      P("pointerdown",100,document.querySelector(".bhstage")); P("pointermove",115); P("pointermove",130);
      out.early=vis()==="f"&&/scaleX\\(0\\.[0-9]/.test(svg().style.transform);
      P("pointermove",160); out.flipMid=vis()==="k";
      P("pointermove",100); out.backF=vis()==="f"; P("pointerup",100); out.backFSide=bhSide==="front";
      bhAnim=0; render();
      P("pointerdown",100,document.querySelector(".bhstage")); P("pointermove",85); P("pointermove",40);
      out.left=vis()==="k"; P("pointerup",40); out.leftSide=bhSide==="back";
      bhAnim=0; bhSide="back"; render(); out.restK=vis()==="k";
      /* the dark drawing (no sculpture), the day's muscles lit and glowing: on a training day (a rest day stays dark) */
      delete store.dOrd; store.program.forEach(p=>{ p.wd=-1; }); store.program[0].wd=gymNow().getDay();
      bhSide="front"; render();
      const g=svg().querySelector('g[data-v="f"]');
      out.sculpt=!svg().querySelector("feDiffuseLighting")&&!g.querySelector("g[filter]")&&getComputedStyle(g.querySelector("path.bhm.tod")).animationName==="g4glow";
      const nt=g.querySelectorAll("path.bhm.tod").length;
      out.glow=nt>0&&!g.querySelector(".bhgl");
      const k0=store.program[0].ex[0].m; bhMoved=0; API.bhPick(k0);
      out.pick=!!document.querySelector('.bhstage g[data-v="f"] path[stroke="#FFFFFF"]')&&!!document.querySelector(".bhpan");
      bhMoved=0; API.bhPick(k0); bhSide=null; render();
      return out; })()`);
    t.ok("body: no turn button, a moving hand shows how first", r.hand && r.btn, r);
    t.ok("body: a long swipe turns it, and the hand goes away", r.turned && r.seen, r);
    t.ok("body: a short move does not turn it", r.short, r);
    t.ok("body: at rest only the front (or back) shows, and there is no side view", r.rest && r.restK && r.noSide, r);
    t.ok("body: half way it flips straight to the back, either way", r.early && r.flipMid && r.left && r.leftSide, r);
    t.ok("body: back to the start shows the front again and stays", r.backF && r.backFSide, r);
    t.ok("body: the dark drawing, the day's muscles glow, a picked muscle is outlined", r.sculpt && r.glow && r.pick, r);
  }
  {
    /* the record moment: a heavier set than ever, once per exercise a day */
    await a.T(`mk(); localStorage.removeItem("g4prC"); (()=>{ const P=store.program, d=P[0];
      addSess(0,isoAgo(7),[[40,10],[40,10],[40,10]]); API.go(d.id); })(); true`);
    await a.T(`API.log(0,0,0,"50"); API.log(0,0,1,"10"); true`);
    await a.sleep(1800);
    const shown = await a.T(`!!document.querySelector(".g4pr")&&$("g4r-0-0").classList.contains("ok")`);
    await a.T(`API.prClose(); API.log(0,1,0,"55"); API.log(0,1,1,"10"); true`);
    await a.sleep(1800);
    const again = await a.T(`!!document.querySelector(".g4pr")`);
    await a.T(`API.prClose(); clearTimeout(prT); localStorage.removeItem("g4prC"); true`);
    t.ok("record moment: shows after a heavier set, and the set gets its check", shown);
    t.ok("record moment: once per exercise a day", !again);
    t.ok("record moment: classic look has none", await a.T(`(()=>{ localStorage.setItem("g4look","old"); mk();
      addSess(0,isoAgo(7),[[40,10]]); API.go(store.program[0].id); API.log(0,0,0,"60"); API.log(0,0,1,"10");
      const ok=!$("g4r-0-0").classList.contains("ok"); localStorage.removeItem("g4look"); return ok; })()`));
    await a.sleep(1700);
    t.ok("record moment: classic look shows no celebration", !(await a.T(`!!document.querySelector(".g4pr")`)));
  }
  {
    /* the screens, and a heavy log stays quick: 2 years, 4 days a week */
    const r = await a.T(`(()=>{ mk(); const out={}; const P=store.program;
      for(let w=104;w>=1;w--) P.forEach((p,di)=>{ const ex={}; p.ex.forEach((e,k)=>ex[e.id]=[[String(30+k*5+Math.floor(w/4)),"10",""],[String(30+k*5),"9",""],[String(30+k*5),"8",""]]);
        logs(p.id).sessions.push({date:isoPlus(iso(weekStart(w)),di),ex:ex}); });
      P.forEach(p=>logs(p.id).sessions.sort((a,b)=>a.date<b.date?-1:1));
      window.G4DEMO=1; const t0=performance.now(); API.home(); out.ms=Math.round(performance.now()-t0); delete window.G4DEMO;
      API.wkSum(); out.week=!!document.querySelector(".wshero"); closeAll();
      API.mdOpen(); out.med=document.querySelectorAll(".mdgrid>div").length>0; closeAll();
      return out; })()`);
    t.ok("new look: week in review and medals open", r.week && r.med, r);
    t.ok("new look: home with a 2-year log draws in under 400 ms (" + r.ms + " ms)", r.ms < 400, r);
  }

  {
    /* complete my day with picks: the meals are his picks only, a pick can come back in
       several meals, and what they cannot reach is a card of its own from his usual foods */
    const r = await a.T(`(()=>{ mk(); const out={};
      store.diet=Object.assign(store.diet||{},{k:3000,p:180,f:80,b:400});
      /* by name: the ids differ from one account to another */
      const ID=n=>foodsAll().find(x=>x&&x.n===n).id, RICE=ID("رز أبيض"), CH=ID("صدور فراخ"), BAN=ID("موزة");
      const N=id=>foodById(id), row=(id,q)=>{ const x=N(id), m=x.u==="pc"?q:q/100; return {n:x.n,u:x.u,q:q,k:x.k*m,p:x.p*m,f:x.f*m,b:x.b*m}; };
      /* his usual foods: eaten on a few days */
      store.eatLog=[0,1,2].map(i=>({start:Date.now()-(i+2)*864e5,end:Date.now()-(i+2)*864e5+36e5,rows:[row(ID("بطاطس مسلوقة أو مشوية"),200),row(ID("تونة مصفاة"),150),row(ID("تفاحة"),1),row(ID("مكرونة"),250)]}));
      store.eatNow={start:Date.now(),rows:[]};
      const go=ids=>{ fillOut=[]; fillCnt=0; fillMl=null; fillPick={day:gymIso(),ids:ids}; return fillPlan(); };
      const PK=[RICE,CH,BAN]; let P=go(PK); const its=P.M.ms.flatMap(m=>m.items);
      out.onlyPicks=its.length>0&&its.every(i=>PK.includes(i.v.id)&&i.v.own===true);
      out.repeat=P.M.ms.filter(m=>m.items.some(i=>i.v.id===RICE)).length>=3;
      out.allUsed=PK.every(id=>its.some(i=>i.v.id===id));
      out.main100=its.filter(i=>i.v.id===CH).every(i=>i.q>=100);
      out.close=P.M.ok&&!P.top;
      /* one banana cannot make a day: the meals stay bananas, the rest is apart */
      P=go([BAN]); const b=P.M.ms.flatMap(m=>m.items);
      out.topApart=b.every(i=>i.v.id===BAN)&&!!P.top&&P.top.ms.length>0&&P.top.ms.every(m=>m.items.every(i=>i.v.id!==BAN));
      out.topCloser=!!P.top&&fillE(P.top.total,P.G)<fillE(P.M.total,P.G);
      fillShow(); const sh=document.querySelector(".fillsh");
      out.card=!!sh&&!!sh.querySelector(".filltop")&&!sh.querySelector(".mplw.x")&&/اللي اخترته بيوصلك|What you picked brings you/.test(sh.textContent);
      closeAll(); fillPick={day:"",ids:[]}; return out; })()`);
    t.ok("complete my day: with picks, the meals are made of the picks only", r.onlyPicks, r);
    t.ok("complete my day: a pick can come back in more than two meals", r.repeat, r);
    t.ok("complete my day: every pick is used, and chicken is never under 100 g", r.allUsed && r.main100, r);
    t.ok("complete my day: picks that reach the target need no extra card", r.close, r);
    t.ok("complete my day: what picks cannot reach is a card of its own, from other foods", r.topApart && r.topCloser && r.card, r);
  }

  {
    /* the bell: the weekly report (Saturday 6am), its suggestion, the weigh-in reminder */
    const r = await a.T(`(()=>{ mk(); const out={}, D=n=>iso(new Date(Date.now()-n*864e5));
      const f=rpDay(), ft=new Date(f+"T06:00:00");
      out.fri=ft.getDay()===6&&ft.getTime()<=Date.now()&&Date.now()-ft.getTime()<7*864e5;
      /* Friday's food still open on Saturday morning is in the week; a new day (Saturday's) is not */
      { const keepL=store.eatLog, keepN=store.eatNow; store.eatLog=[];
        const fr=new Date(isoPlus(f,-1)+"T20:00:00").getTime(), sa=new Date(f+"T09:00:00").getTime();
        store.eatNow={start:fr,rows:[{n:"x",k:2400,p:150,f:70,b:300}]};
        const a1=rpEat(isoPlus(f,-7),isoPlus(f,-1),1), a0=rpEat(isoPlus(f,-7),isoPlus(f,-1));
        store.eatNow={start:sa,rows:[{n:"x",k:2400,p:150,f:70,b:300}]};
        const a2=rpEat(isoPlus(f,-7),isoPlus(f,-1),1);
        out.open=a1.fd===1&&a1.ak===2400&&a0.fd===0&&a2.fd===0; store.eatLog=keepL; store.eatNow=keepN; }
      /* a cut at 0.5 kg a week, his own burn typed, the scale flat for three weeks, no food logged */
      store.diet=Object.assign(store.diet,{goal:"lose",rate:0.5,burn:2700,burnMode:"auto",k:2150,p:195,f:70,b:0}); store.height=180;
      store.weights=[20,17,14,11,8,5,2,0].map((n,i)=>({d:D(n),v:88.4-i*0.03}));
      const pc=planCalc(); store.diet.k=pc.kcal; store.diet.p=pc.p; store.diet.f=pc.f; store.diet.b=pc.b;
      let R=rpBuild(f); const now=store.diet.k;
      out.scale=!!R&&!!R.sg&&R.sg.src==="scale"&&R.sg.k===now-150&&R.sg.now===now&&rpVerdict(R)==="slow";
      /* nothing in the week: no report */
      const keep=store.weights; store.weights=[]; out.empty=rpBuild(f)===null; store.weights=keep;
      store.wrep=[R]; render();
      const bell=$("g4bell"), badge=()=>{ const b=$("g4bell").querySelector("b"); return b?b.textContent:""; };
      out.badge=!bell.hidden&&badge()==="1";
      API.ntfOpen(); const it=document.querySelector(".fsheet .ntit.new");
      out.list=!!it&&/تقرير الأسبوع/.test(it.textContent)&&!document.querySelector(".fsheet #g4ntw");
      API.rpOpen(R.d); const sh=document.querySelector(".fsheet");
      out.report=!!sh.querySelector(".rpv.warn")&&!!sh.querySelector(".rpch polyline")&&/متوسط السعرات|مفيش أكل متسجل/.test(sh.textContent)&&/شلت في الأسبوع/.test(sh.textContent)&&!!sh.querySelector(".rprow .yes");
      out.seen=!!store.wrep[0].seen&&badge()==="";
      /* yes: the target moves, and the typed burn with it so the plan stays in step */
      const b0=store.diet.burn; API.rpYes(R.d);
      out.yes=store.diet.k===now-150&&store.diet.burn===b0-150&&store.wrep[0].act==="y"&&planCalc().kcal===store.diet.k&&/✓/.test(document.querySelector(".fsheet").textContent)&&!document.querySelector(".fsheet .rprow");
      closeAll();
      /* his own burn known and far off: one step of 250 at the most */
      mk(); store.height=180;
      store.diet=Object.assign(store.diet,{goal:"lose",rate:0.5,burn:2700,burnMode:"auto",k:3000,p:195,f:70,b:335});
      store.weights=[]; store.eatLog=[];
      for(let n=20;n>=1;n--){ store.weights.push({d:D(n),v:r1(88.4-(20-n)*0.01)}); store.eatLog.push({d:D(n),rows:[{n:"x",k:2450,p:180,f:70,b:260}]}); }
      const sg=rpSug(); out.cap=!!sg&&sg.src==="own"&&sg.k===2750&&sg.full<2100&&sg.b>=80;
      /* never under the floor */
      store.diet.k=1600; const sf=rpSug(); out.floor=!!sf&&sf.k>=myFloor();
      /* his coach makes his program: he sees it, the coach says yes */
      mk(); store.diet=Object.assign(store.diet,{goal:"lose",rate:0.5,burn:2700,burnMode:"auto"});
      store.height=180; store.weights=[20,14,8,2,0].map((n,i)=>({d:D(n),v:88.4-i*0.02}));
      const pc2=planCalc(); store.diet.k=pc2.kcal; store.diet.p=pc2.p; store.diet.f=pc2.f; store.diet.b=pc2.b;
      store.wzBy="c"; const R2=rpBuild(f); store.wrep=[R2];
      API.rpOpen(R2.d); let t=document.querySelector(".fsheet").textContent;
      out.coLock=!!R2.sg&&!document.querySelector(".fsheet .rprow")&&/الكوتش هيراجع/.test(t);
      closeAll(); ACC={mode:"view",uid:"t",name:"Test"}; render();
      out.coachCount=ntfCount()===1&&!$("g4bell").hidden;
      API.rpOpen(R2.d); out.coachBtn=!!document.querySelector(".fsheet .rprow .yes");
      API.rpNo(R2.d); out.coachNo=store.wrep[0].act==="n"&&store.wrep[0].by==="c"&&ntfCount()===0;
      closeAll();
      /* the weigh-in reminder: 3 days without one; turned off in Settings */
      mk(); store.weights=[{d:D(4),v:80}]; store.wrep=[{d:f,seen:1,act:"n"}]; render();
      out.wDue=!!rpWeighDue()&&$("g4bell").querySelector("b").textContent==="1";
      API.ntfOpen(); const inp=$("g4ntw"); out.wList=!!inp&&!!store.wseen&&!$("g4bell").querySelector("b");
      inp.value="79.6"; API.ntfWeigh(); out.wSaved=store.weights.some(w=>w.d===iso()&&+w.v===79.6)&&!rpWeighDue();
      store.weights=[{d:D(5),v:80}]; API.settings(); const row=[...document.querySelectorAll(".fsheet .sgr")].find(b=>/تذكير الوزن/.test(b.textContent));
      out.wRow=!!row; API.wOffT(); out.wOff=store.wOff===1&&!rpWeighDue();
      API.wOffT(); out.wOn=!store.wOff&&!!rpWeighDue();
      closeAll(); mk(); return out; })()`);
    t.ok("bell: the report day is the last Saturday 6am, Friday's open food day counted", r.fri && r.open, r);
    t.ok("bell: from the scale alone, a slow cut suggests 150 less; an empty week makes no report", r.scale && r.empty, r);
    t.ok("bell: a new report puts a red number on the bell, and opening it clears it", r.badge && r.list && r.seen, r);
    t.ok("bell: the report shows the verdict, the weight line, food and training", r.report, r);
    t.ok("bell: yes changes the target (and the burn with it), once", r.yes, r);
    t.ok("bell: one step is never more than 250, and never under the floor", r.cap && r.floor, r);
    t.ok("bell: when the coach makes the program, the coach says yes or no, not him", r.coLock && r.coachCount && r.coachBtn && r.coachNo, r);
    t.ok("bell: weigh-in reminder after 3 days, saved from the bell, turned off in Settings", r.wDue && r.wList && r.wSaved && r.wRow && r.wOff && r.wOn, r);
  }

  {
    /* his real burn: 6 weeks, 4 weigh-ins; a jump of more than 300 in a week waits for him */
    const r = await a.T(`(()=>{ mk(); ACC={mode:"owner"}; const out={}, D=n=>iso(new Date(Date.now()-n*864e5));
      store.diet=Object.assign(store.diet,{goal:"gain",rate:0.25,burn:2300,burnMode:"auto"}); delete store.diet.mb;
      store.eatLog=[]; for(let n=42;n>=1;n--) store.eatLog.push({d:D(n),rows:[{n:"x",k:3000,p:180,f:80,b:390}]});
      /* two weigh-ins only: not enough, the typed number stays */
      store.weights=[{d:D(20),v:88},{d:D(2),v:87}];
      const c2=fdCalib(); out.two=!c2.ok&&c2.why==="weight"&&planBurn().src==="typed";
      /* a flat scale for 6 weeks: about what he eats */
      store.weights=[]; for(let n=40;n>=4;n-=4) store.weights.push({d:D(n),v:88});
      const c=fdCalib(), B=planBurn(); out.flat=c.ok&&Math.abs(c.maint-3000)<=20&&B.src==="own"&&!B.jump&&B.v===c.maint;
      /* one low weigh-in today: the burn jumps; last week's stays, said on the Plan, one tap takes it */
      store.weights.push({d:D(0),v:84});
      const J=planBurn(), now=fdCalib().maint;
      out.jump=!!J.jump&&J.jump===now&&now-J.v>300&&Math.abs(J.v-3000)<=20&&planCalc().kcal===Math.round((J.v+275)/10)*10;
      home=false; day="pl"; render();
      const pl=document.querySelector(".plwarn .pllink[onclick*='plBurnUse']");
      out.shown=!!pl;
      API.plBurnUse(); const T=planBurn();
      out.took=store.diet.mb===now&&!T.jump&&T.v===now;
      /* a client whose coach makes the program: no button */
      delete store.diet.mb; ACC={mode:"user",uid:"u1",name:"U",free:true}; store.wzBy="c"; render();
      out.lock=!!planBurn().jump&&!document.querySelector(".pllink[onclick*='plBurnUse']");
      delete store.wzBy; return out; })()`);
    t.ok("real burn: two weigh-ins are not enough, it needs 4 over two weeks", r.two, r);
    t.ok("real burn: 6 weeks of a flat scale come out at what he eats", r.flat, r);
    t.ok("real burn: one odd weigh-in that jumps it 300+ in a week keeps last week's, until he takes it", r.jump && r.shown && r.took, r);
    t.ok("real burn: a client whose coach makes the program has no button to take it", r.lock, r);
  }

  {
    /* food he did not log: a rough estimate, and a day closed as missing food */
    const r = await a.T(`(()=>{ mk(); const out={}, D=n=>iso(new Date(Date.now()-n*864e5));
      editing=false; API.go("fd"); store.eatNow={start:0,rows:[]};
      API.fdEst(); out.sheet=document.querySelectorAll(".fsheet .fest").length===3&&/شاورما/.test(document.querySelector(".fsheet").textContent);
      API.fdEstAdd(1); const r1=eatToday()[0];
      out.est=!!r1&&r1.k===500&&r1.est===1&&r1.p===0&&!foodsAll().some(x=>x&&x.n===r1.n);
      API.fdEst(); $("g4estk").value="350"; API.fdEstAdd(-1); out.own=eatToday().length===2&&eatToday()[1].k===350;
      /* closing asks; "some food is missing" marks the day */
      API.fdClose(document.createElement("button")); out.ask=!!$("g4fdc")&&store.eatNow.rows.length===2;
      API.fdCloseDo(1); const L=store.eatLog[store.eatLog.length-1];
      out.part=!!L&&L.part===1&&L.rows.length===2&&!store.eatNow.rows.length&&!$("g4fdc");
      out.tag=/ناقص/.test($("g4main").textContent);
      /* the burn and the weekly report leave such days out */
      store.weights=[]; store.eatLog=[];
      for(let n=20;n>=1;n--){ store.weights.push({d:D(n),v:r1x(80-(20-n)*0.01)}); store.eatLog.push({d:D(n),rows:[{n:"x",k:n%2?2400:1200,p:150,f:60,b:250}],part:n%2?undefined:1}); }
      function r1x(v){ return Math.round(v*10)/10; }
      store.eatLog.forEach(x=>{ if(x.part===undefined) delete x.part; });
      const E=eatSince(D(21)); out.burn=E.dates.length===10&&E.part===10&&Math.round(E.avg)===2400;
      const W=rpEat(D(7),D(1)); out.week=W.miss>0&&W.ak===2400&&W.fd+W.miss===7;
      /* a closed day can be marked either way later */
      const i=store.eatLog.length-1, was=!!store.eatLog[i].part; API.fdPart(i); out.toggle=!!store.eatLog[i].part!==was&&/سجلت كل حاجة|فيه حاجات مسجلتهاش/.test(document.querySelector(".fsheet").textContent);
      /* closing without the button (old path) still closes as complete */
      /* (an empty log: before 5am the open day would join yesterday's, marked above) */
      closeAll(); store.eatLog=[]; store.eatNow={start:Date.now(),rows:[{n:"y",k:300,p:1,f:1,b:1}]}; API.fdClose();
      out.plain=store.eatLog.length===1&&store.eatLog[0].rows[0].n==="y"&&!store.eatLog[0].part;
      closeAll(); mk(); return out; })()`);
    t.ok("rough estimate: three sizes with examples, it goes in the day, never in the food list", r.sheet && r.est && r.own, r);
    t.ok("closing the day asks; «some food is missing» marks it, and the closed days list says so", r.ask && r.part && r.tag, r);
    t.ok("days missing food are kept out of the real burn and the weekly report", r.burn && r.week, r);
    t.ok("a closed day can be marked missing food or complete later", r.toggle && r.plain, r);
  }

  {
    /* the body on Home: a rest day keeps it dark, a training day lights today's muscles */
    const r = await a.T(`(()=>{ mk(); delete store.dOrd; const w=gymNow().getDay(), out={};
      store.program.forEach((p,i)=>{ p.wd=(w+[3,1,5,5][i%4])%7; }); bhSel=null; bhSide=null; API.home();
      /* the next day in his week, not the one that waited longest */
      const go=document.querySelector("#g4main .bh .go");
      out.next=!!go&&go.getAttribute("onclick").indexOf(store.program[1].id)>=0&&/بكرة/.test($("g4main").textContent);
      const lit=()=>document.querySelectorAll("#g4main .bhm.tod").length, leg=()=>(document.querySelector("#g4main .bhleg")||{}).textContent||"";
      out.rest=lit()===0&&/يوم راحة/.test(leg())&&!!document.querySelector("#g4main .bh .go");
      store.program[0].wd=w; bhSide=null; API.home();
      out.train=lit()>0&&/النهارده/.test(leg());
      mk(); return out; })()`);
    t.ok("body on Home: dark on a rest day, today's muscles lit on a training day", r.rest && r.train, r);
    t.ok("rest day: next up is the next day in the week (tomorrow here)", r.next, r);

    /* weekly sets per muscle follow his experience; none given stays the old range */
    t.ok("muscle targets: by experience (beginner lower, advanced higher), the newer answer wins", await a.T(`(()=>{ mk(); const c=()=>mzState().chest.t.join("-");
      const none=c()==="10-20"; store.wiz={a:{lvl:"b"},t:1000}; const b=c()==="6-12"&&mzState().calves.t.join("-")==="3-8";
      store.wiz={a:{lvl:"a"},t:1000}; const ad=c()==="12-22";
      store.diet.est=Object.assign(store.diet.est||{},{lvl:"b",at:2000}); const newer=c()==="6-12";
      store.wiz.t=3000; const older=c()==="12-22";
      store.wiz={a:{}}; delete store.diet.est.lvl; const back=c()==="10-20";
      return none&&b&&ad&&newer&&older&&back; })()`));
    t.ok("muscle targets: a focus muscle asks 2 more at the bottom and 4 more at the top, balanced changes nothing", await a.T(`(()=>{ mk();
      store.wiz={a:{lvl:"i",focus:["arms","glutes"]},t:1000}; const m=mzState();
      const up=m.biceps.t.join("-")==="10-20"&&m.triceps.t.join("-")==="10-20"&&m.glutes.t.join("-")==="8-18"&&m.chest.t.join("-")==="10-20";
      store.wiz={a:{lvl:"b",focus:["legs"]},t:1000}; const b=mzState().quads.t.join("-")==="8-16"&&mzState().hams.t.join("-")==="6-14";
      store.wiz={a:{lvl:"i",focus:["bal"]},t:1000}; const bal=mzState().glutes.t.join("-")==="6-14";
      store.wiz={a:{}}; return up&&b&&bal; })()`));
    /* "last time": a session's gym day counted from today's gym day, at 2am as at 10am; weights keep the calendar */
    t.ok("last time: counted by the gym day, so 2am does not add a day", await a.T(`(()=>{ const real=Date.now; try{
      Date.now=()=>new Date(2026,11,29,2,0).getTime(); const night=sessAgo("2026-12-26")===2&&sessAgo("2026-12-28")===0;
      Date.now=()=>new Date(2026,11,29,10,0).getTime(); const day=sessAgo("2026-12-26")===3&&sessAgo("2026-12-29")===0&&daysAgo("2026-12-26")===3;
      return night&&day; } finally { Date.now=real; } })()`));
    /* the forearm, the inner thigh (adduction) and the side of the hip (abduction) on Home's body */
    { const r = await a.T(`(()=>{ mk(); const out={}, p=store.program[0];
      delete store.dOrd; store.program.forEach(q=>{ q.wd=-1; }); p.wd=gymNow().getDay();
      p.ex.push({id:"fx1",n:"Dumbbell Wrist Curl",s:3,r:"12-15",rest:60,m:"forearms",h:"flexors"},
                {id:"fx2",n:"hip adduction",s:3,r:"12-15",rest:60,m:"quads",h:"adduction"},
                {id:"fx3",n:"Hip Abduction",s:3,r:"12-15",rest:60,m:"glutes",h:"medius"});
      logs(p.id).sessions.push({date:isoAgo(2),ex:{fx1:[["12","15",""],["12","14",""]]}});
      bhSel=null; bhSide="front"; API.home();
      const pth=(v,k)=>[...document.querySelectorAll('#g4main g[data-v="'+v+'"] path.bhm')].filter(x=>(x.getAttribute("onclick")||"").indexOf("'"+k+"'")>=0);
      out.lit=pth("f","forearms").length===6&&pth("f","forearms").every(x=>x.classList.contains("tod"))&&pth("f","adductors").length===6&&pth("f","adductors")[0].classList.contains("tod");
      out.back=pth("k","forearms").length===8&&pth("k","abductors").length===2&&pth("k","glutes").length===2&&pth("k","adductors").length===2&&pth("k","abductors")[0].classList.contains("tod");
      bhMoved=0; API.bhPick("forearms"); let pn=(document.querySelector(".bhpan")||{}).textContent||"";
      out.fore=/الساعد/.test(pn)&&/ساعد دمبل/.test(pn)&&/2 ست الأسبوع ده/.test(pn)&&!/المطلوب/.test(pn)&&/يومين/.test(pn)&&!!document.querySelector('#g4main path.bhm[stroke="#FFFFFF"]');
      bhMoved=0; API.bhPick("adductors"); pn=(document.querySelector(".bhpan")||{}).textContent||"";
      out.add=/الضامة/.test(pn)&&/ضم/.test(pn)&&!/فتح/.test(pn)&&/لسه متمرّنتش/.test(pn);
      bhMoved=0; API.bhPick("abductors"); pn=(document.querySelector(".bhpan")||{}).textContent||"";
      out.abd=/فتح الرجل/.test(pn)&&/فتح/.test(pn)&&!/ضم/.test(pn);
      /* a rest day: they stay dark */
      p.wd=-1; bhSel=null; API.home(); out.dark=pth("f","forearms").every(x=>!x.classList.contains("tod"))&&pth("f","adductors").every(x=>!x.classList.contains("tod"));
      /* the muscle page and its count stay the eleven */
      API.go("mu"); out.mu=!document.querySelector('[onclick*="mzPick(\\'forearms"]')&&!document.querySelector('[onclick*="adductors"]')&&!document.querySelector('[onclick*="abductors"]');
      bhSel=null; bhSide=null; mk(); return out; })()`);
    t.ok("body on Home: forearm, inner thigh and side of the hip light up with today's exercises, and stay dark on a rest day", r.lit && r.back && r.dark, r);
    t.ok("body on Home: tapping them opens their own exercises and sets, with no weekly target", r.fore && r.add && r.abd, r);
    t.ok("muscle page: still the eleven muscles", r.mu, r); }
  }

  /* ---------- the coach's messages in the bell (msgs.js writes them) ---------- */
  { const r = await a.T(`(()=>{ const out={}, N=()=>{ const b=$("g4bell").querySelector("b"); return b?+b.textContent:0; }, L=()=>[...document.querySelectorAll(".ntm")];
      mk(); store.weights=[{d:iso(),v:80}]; store.wrep=[]; API.home(); const n0=N();
      store.msgs=[{id:"m1",n:"<i>one</i>",at:5000},{id:"m2",n:"two",at:9000},{id:"x');alert(1)//",n:"bad",at:1},null,{id:"m3",n:"  ",at:2}]; API.home();
      out.count=n0===0&&N()===2; API.ntfOpen(); out.list=L().length===2&&/two/.test(L()[0].textContent)&&L().every(x=>x.classList.contains("new"))&&!document.querySelector(".ntm i");
      out.seen=store.msgSeen===9000&&N()===0; API.ntfOpen(); out.old=!L().some(x=>x.classList.contains("new"));
      L()[0].querySelector(".ntdel").click(); out.arm=L().length===2; L()[0].querySelector(".ntdel").click(); out.del=L().length===1&&!store.msgs.some(m=>m&&m.id==="m2");
      Store.readonly=true; API.ntfOpen(); out.ro=L().length===1&&!document.querySelector(".ntdel"); Store.readonly=false;
      closeAll(); ACC={mode:"view",uid:"S",name:"Sam"}; store.msgSeen=0; API.ntfOpen(); out.view=store.msgSeen===0; closeAll(); mk();
      /* two sides at once: the coach deletes one and adds one while he logs and reads */
      const b={msgs:[{id:"a",n:"a",at:1},{id:"b",n:"b",at:2}],w:1}, l={msgs:b.msgs,w:2,msgSeen:2}, c={msgs:[b.msgs[1],{id:"c",n:"c",at:3}],w:1}, m=merge3(b,l,c);
      out.merge=m.msgs.map(x=>x.id).join()==="b,c"&&m.w===2&&m.msgSeen===2;
      out.last=!("msgs" in merge3({msgs:[b.msgs[0]]},{msgs:[b.msgs[0]],msgSeen:1},{})); return out; })()`);
    t.ok("coach's messages: a red number, the newest first, opening the bell reads them", r.count && r.list && r.seen && r.old, r);
    t.ok("coach's messages: he can delete one with two taps; read only and the coach looking in change nothing", r.arm && r.del && r.ro && r.view, r);
    t.ok("coach's messages: a delete or a new one from the coach meets his own changes with nothing lost", r.merge && r.last, r); }

  /* ---------- notifications on the phone (push.js), with a pretend service ---------- */
  { const r = await a.T(`(async()=>{ const out={}, W=ms=>new Promise(r=>setTimeout(r,ms)), V=window.VP, keep=Object.assign({},V), C=[];
      const fb=window.FB, st=started, hold=Store.hold; const H=()=>document.querySelector("#g4main").textContent, card=()=>!!document.querySelector(".pnc");
      const srow=()=>{ closeAll(); API.settings(); const x=[...document.querySelectorAll(".sgr")].find(b=>/إشعارات الموبايل/.test(b.textContent)); const v=x?x.textContent:""; closeAll(); return v; };
      try{
        localStorage.removeItem("vpush"); localStorage.removeItem("vpush.no");
        window.FB={user:{uid:"t"},OWNER:"own",token:async()=>"tk"}; started=true; Store.hold=false;
        V.URL=""; mk(); API.home(); out.off=!V.ready()&&!card()&&!srow();            /* not set up: nothing shows */
        V.URL="https://x"; V.KEY="k"; V.can=()=>true; V.denied=()=>false; let on=false, info=null; V.on=u=>on&&u==="t"; V.uid=()=>on?"t":null;
        V.OPEN=false; API.home(); out.mine=!card()&&!srow();               /* a subscriber, before it opens */
        ACC.mode="owner"; API.home(); out.owner=card()&&/مقفولة/.test(srow());
        ACC.mode="user"; V.TRY=["t"]; API.home(); out.tri=card(); V.TRY=[];
        V.OPEN=true; API.home(); out.open=card();
        /* the owner opens early: Home is there before the sign-in is known, the card comes with it */
        { const e0=early, u0=earlyUid, a0=authSeen, l0=localStorage.getItem(LASTUID), own={uid:"own"}, sign=()=>window.dispatchEvent(new CustomEvent("fbauth",{detail:own}));
          ACC.mode="owner"; early=true; earlyUid="own"; authSeen=true; window.FB.user=undefined; API.home(); out.lateNo=!card();
          window.FB.user=own; cnEdit=true; sign(); out.lateBusy=!card(); cnEdit=false; sign(); out.late=card();
          early=e0; earlyUid=u0; authSeen=a0; if(l0===null) localStorage.removeItem(LASTUID); else localStorage.setItem(LASTUID,l0);
          window.FB.user={uid:"t"}; ACC.mode="user"; API.home(); }
        Store.readonly=true; API.home(); out.ro=!card(); Store.readonly=false;
        store.weights=[{d:"2026-12-20",v:80}]; store.wrep=[{d:"2026-12-26",seen:1},{d:"2027-01-02"}]; ACC.free=false; ACC.until=777;
        V.turnOn=async(u,i)=>{ info=i; on=true; return "on"; }; await API.pnOn();
        out.info=info.wd==="2026-12-23"&&info.rs==="2026-12-26"&&info.until===777&&info.lang==="ar"&&Object.keys(info).sort().join()==="lang,rs,tz,until,wd";
        out.turned=!card()&&/شغالة/.test(srow());
        store.wOff=1; out.noWeigh=pnInfo().wd===""; delete store.wOff; store.weights=[]; out.never=pnInfo().wd==="0";
        V.sync=async(u,i)=>{ C.push(["sync",u,i.wd]); }; clearTimeout(pnT); pnSync(); out.sync=C.length===1&&C[0][1]==="t"; C.length=0;
        let off=0; V.turnOff=async()=>{ off++; on=false; }; await API.pnOff(); out.offd=off===1&&!on&&!card()&&/مقفولة/.test(srow());
        localStorage.removeItem("vpush.no"); API.home(); const c1=card(); API.pnNo(); out.no=c1&&!card();
        { const no=x=>{ if(x!==undefined) localStorage.setItem("vpush.no",x); API.home(); return card(); }, D=864e5, t=Date.now();
          out.again=Math.abs(localStorage.getItem("vpush.no")-t)<5e3&&!no(String(t-6*D))&&no(String(t-7*D)); API.pnNo();
          out.again=out.again&&localStorage.getItem("vpush.no")==="1"&&!no();
          localStorage.removeItem("vpush.no"); await API.pnOff(); closeAll(); out.again=out.again&&localStorage.getItem("vpush.no")==="1"&&!no(); }
        /* signing out stops the phone first */
        let order=[]; on=true; const ob=window.FB.signOut; window.FB.signOut=()=>order.push("out"); V.turnOff=async()=>{ order.push("off"); on=false; };
        const b=document.createElement("button"); b.setAttribute("data-arm","1"); API.signOut(b); await W(30); out.signout=order.join()==="off,out"; outHand=false;
        /* a tap on a notification */
        await pnGo("bell"); out.bell=!!document.querySelector(".ntl"); closeAll();
        /* the coach's save: only what this save changed */
        V.call=async(p,x)=>{ C.push([p,x.uid,x.text]); return {n:1}; };
        ACC={mode:"view",uid:"S9",name:"Sam"}; pnHas=null; API.home(); await W(30); out.stat=C.length===1&&C[0][0]==="/stat"&&/(إشعاراته شغالة|Notifications are on)/.test(H()); C.length=0;
        const J=f=>{ const o=JSON.parse(JSON.stringify(store)); if(f) f(o); return JSON.stringify(o); }, was=J();
        const ask=(a,b)=>{ C.length=0; pnAfter(a,b); return C.map(x=>x[0]+(x[2]||"")).join(); };
        out.same=ask(was,J(o=>{ o.ts=9; o.diet.tgtkg=70; }))==="";
        out.food=ask(was,J(o=>{ o.diet.k=(+o.diet.k||0)+150; }))==="/food"&&ask(was,J(o=>{ o.diet.p=(+o.diet.p||0)+10; o.program[0].ex[0].s=(+o.program[0].ex[0].s||3)+1; }))==="/prog,/food";
        out.msg=ask(was,J(o=>{ o.cnote={n:"شد حيلك",at:5,seen:0}; }))==="/msgشد حيلك";
        out.msgOnce=ask(J(o=>{ o.cnote={n:"x",at:5,seen:0}; }),J(o=>{ o.cnote={n:"x",at:5,seen:0}; o.ts=9; }))===""&&ask(J(o=>{ o.cnote={n:"x",at:5,seen:0}; }),J())==="";
        out.prog=ask(was,J(o=>{ o.program[0].ex[0].s=(+o.program[0].ex[0].s||3)+1; }))==="/prog";
        out.give=ask(J(o=>{ o.give={n:"p"}; }),J(o=>{ o.program=[]; }))==="";
        ACC={mode:"user",uid:"t"}; out.self=ask(was,J(o=>{ o.diet.k=999; o.program=[]; o.cnote={n:"x",at:7}; }))==="";
        ACC={mode:"view",uid:"C",tpl:true}; out.tpl=ask(was,J(o=>{ o.program=[]; }))==="";
      } finally { Object.assign(V,keep); if(fb===undefined) delete window.FB; else window.FB=fb; started=st; Store.hold=hold; pnHas=null; clearTimeout(pnT);
        localStorage.removeItem("vpush"); localStorage.removeItem("vpush.no"); mk(); }
      return out; })()`);
    t.ok("phone notifications: hidden until set up, then the owner only, then everyone", r.off && r.mine && r.owner && r.tri && r.open && r.ro, r);
    t.ok("phone notifications: the card also comes when the sign-in is known after Home was drawn, never while he types", r.lateNo && r.lateBusy && r.late, r);
    t.ok("phone notifications: turned on and off from Home and Settings, «not now» stays", r.turned && r.offd && r.no, r);
    t.ok("phone notifications: after «not now» the card comes back once, a week later; never after a second no or after turning them off", r.again, r);
    t.ok("phone notifications: the service gets dates only, never a weight", r.info && r.noWeigh && r.never && r.sync, r);
    t.ok("phone notifications: signing out stops them first", r.signout, r);
    t.ok("phone notifications: a tap opens the bell", r.bell, r);
    t.ok("phone notifications: the coach's note and program edit are sent once, nothing else is", r.stat && r.same && r.msg && r.msgOnce && r.prog && r.give, r);
    t.ok("phone notifications: the coach's change of the food targets is told, on its own or with the program", r.food, r);
    t.ok("phone notifications: a client's own changes and ready programs send nothing", r.self && r.tpl, r); }

  /* a new version while the app stayed open */
  { const r = await a.T(`(async()=>{ const out={}, of=window.fetch, oc=caches.match, sw=navigator.serviceWorker, n=[]; let v=APP_V;
      const W=ms=>new Promise(y=>setTimeout(y,ms)), bar=()=>!!$("g4upd"), txt=()=>'const APP_V="'+v+'"';
      Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{controller:{}}});
      try{ if(bar()) $("g4upd").remove();
        window.fetch=async(u,o)=>{ n.push([u,o&&o.cache]); return new Response(txt()); }; caches.match=async()=>new Response(txt());
        updAt=Date.now(); await lookUpdate(); out.soon=!n.length&&!bar();
        updAt=Date.now()-6e5; await lookUpdate(); out.same=n.length===1&&n[0].join()==="./,no-cache"&&!bar();
        v="9999.1.1-1"; updAt=Date.now()-6e5; document.dispatchEvent(new Event("visibilitychange")); await W(100); out.bar=n.length===2&&bar();
        const st=started, lg=LANG, ls=localStorage.getItem("ventor.lang"), say=async(s,l,p)=>{ $("g4upd").remove(); started=s; LANG=l; localStorage.setItem("ventor.lang",p); await checkUpdate(); return $("g4upd").textContent; };
        try{ out.lang=[await say(true,"ar","en"),await say(true,"en","ar"),await say(false,"mix","ar"),await say(false,"mix","en")].map(x=>/حدّث/.test(x)?"ar":/Update/.test(x)?"en":"?").join(); }
        finally{ started=st; LANG=lg; if(ls===null) localStorage.removeItem("ventor.lang"); else localStorage.setItem("ventor.lang",ls); }
        $("g4upd").remove(); window.fetch=async()=>{ throw new Error("offline"); }; v=APP_V; updAt=0; await lookUpdate(); out.off=!bar();
      } finally { window.fetch=of; caches.match=oc; delete navigator.serviceWorker; if(bar()) $("g4upd").remove(); }
      return out; })()`);
    t.ok("a new version: the Update bar shows on coming back to an app left open, not more than every 5 minutes", r.soon && r.same && r.bar && r.off, r);
    t.ok("a new version: the Update bar speaks the app's language, and before sign-in the phone's last one", r.lang === "ar,en,ar,en", r); }

  /* the review of 30 Dec 2026 */
  { const r = await a.T(`(()=>{ const out={}, lg=LANG; try{
      const D=(o)=>{ Object.assign(DS,{lvl:"b",act:1.2,t:""},o); store.diet={}; return dsCalc(); };
      const hv=D({sex:"f",age:35,h:162,w:110,goal:"hold"}), ok=D({sex:"f",age:35,h:162,w:70,goal:"hold"});
      out.fat=[hv.f,ok.f]; out.teen=[Math.round(bmrOf("m",16,65,175)),Math.round(bmrOf("f",15,55,160)),bmrOf("m",18,65,175)===10*65+6.25*175-90+5];
      const see=(lang,k,g,from,to,wa,wb,days)=>{ mk({lang:lang,acc:{mode:"user",free:true}}); store.sex="m"; store.height=175; Object.assign(store.diet,{goal:g,k:k,rate:g==="gain"?.25:.5});
        store.weights=[{d:isoAgo(days),v:from},{d:isoAgo(0),v:to}]; const c=x=>({d:isoAgo(x),neck:38}); const A=c(0),B=c(days); if(wa){ A.waist=wb; B.waist=wa; } return measureReport(A,B,days); };
      out.floor=["en","ar"].map(l=>see(l,1500,"lose",80,80,90,90,28)); out.near=see("ar",1650,"lose",80,80,90,90,28); out.far=see("ar",2200,"lose",80,80,90,90,28);
      out.wait=see("en",2200,"lose",80,79.5,90,90,28); out.quick=see("en",2200,"lose",80,76,90,90,28); out.track=see("en",2200,"lose",80,79.5,90,88,28);
      out.fatg=see("en",2800,"gain",80,80.5,90,92,28); out.fastg=see("en",2800,"gain",80,83,90,90,28);
      mk({lang:"ar",acc:{mode:"user",free:true}}); store.sex="m"; Object.assign(store.diet,{goal:"lose",k:1500,rate:.5}); store.weights=[0,2,4].map(i=>({d:isoAgo(i),v:80})).concat([8,10,12].map(i=>({d:isoAgo(i),v:80}))); out.body=bodyView();
      const B=(inj,hp)=>WZ.build({sex:"m",wd:[6,1,3],split:null,lvl:"b",focus:["bal"],int:"m",inj:inj,hp:hp},hp?60:30,"hold",0).days.reduce((a,d)=>a.concat(d.ex.map(e=>e.n)),[]);
      out.back=B(["back"]); out.back50=B(["back"],"h"); out.ar=["No match for “zz”.","3 items in the open day, biggest first","100g · 45% of today’s protein","Look it up","· 5 sets · target 10-20"].map(txFind);
    } finally { mk(); } return out; })()`);
    const cut = x => (x.match(/[Cc]ut (about )?\d|قلّل/g) || []).length, add = x => /Add (about )?\d/.test(x);
    t.ok("fat follows a weight that suits the height past a BMI of 30, and only then", r.fat[0] === 71 && r.fat[1] === 70, r.fat);
    t.ok("under 18 the burn uses the teens' equation, from 18 the adults' one", r.teen[0] === 1812 && r.teen[1] === 1404 && r.teen[2], r.teen);
    t.ok("nobody on the lowest safe number is told to eat less", r.floor.every(x => !cut(x)) && /1500 calories is the least/.test(r.floor[0]) && /1500 سعر أقل رقم آمن/.test(r.floor[1]) && /1500 سعر أقل رقم آمن/.test(r.body) && !cut(r.body), [r.floor, r.body.slice(0, 300)]);
    t.ok("close to it the cut is smaller, far from it the cut is as before", /قلّل حوالي 150 سعر/.test(r.near) && /قلّل حوالي 300 سعر/.test(r.far), [r.near, r.far]);
    t.ok("the measurement report never says two opposite things", /two more weeks/.test(r.wait) && !cut(r.wait) && add(r.quick) && !/two more weeks/.test(r.quick) && /on track/.test(r.track) && !cut(r.track) && cut(r.fatg) === 1 && !add(r.fatg) && cut(r.fastg) === 1 && !/Keep the same intake/.test(r.fastg), r);
    t.ok("a back injury still gets its abs, with the back straight", r.back.includes("Pallof Press") && r.back50.includes("Pallof Press") && !r.back50.includes("Abdominal Machine"), [r.back, r.back50]);
    t.ok("food details and the barcode page are in Arabic", r.ar.every(x => x && /[\u0600-\u06ff]/.test(x)), r.ar); }

  /* ---------- 31 Dec 2026, the team review: each fix has its check ---------- */
  { const r = await a.T(`(async()=>{ const out={}, W=n=>new Promise(r=>setTimeout(r,n)), fb=window.FB, st=started, keep={cloud:Store.cloud,hold:Store.hold,noLocal:Store.noLocal}, sy=Object.assign({},SY); try{
      /* a slow answer from the account: nothing is sent blind */
      mk(); const sent=[]; window.FB={user:{uid:"t"},write:async(s,t)=>{ sent.push(t); },readSrv:async()=>null}; started=true; Store.cloud=true; Store.hold=false;
      Object.assign(SY,{at:1,ts:1,fly:0,wait:false,ask:null,raw:"",sent:[],due:false}); store.ts=Date.now();
      SY.busy=Promise.resolve("slow"); await pushCloud(); out.slow=sent.length===0&&SY.due===true;
      SY.busy=Promise.resolve("same"); await pushCloud(); out.then=sent.length===1&&!SY.due; SY.busy=null;
      /* the coach leaves at once: the change still on its way goes first */
      Store.noLocal=true; Object.assign(ACC,{mode:"view"}); SY.at=Date.now(); store.ts=Date.now()+5; await Store.write(JSON.stringify(store)); out.owes=syOwes();
      out.flushed=await syFlush(3000)&&sent.length===2&&!syOwes(); await W(850); out.once=sent.length===2;
      /* it cannot be sent: he is asked before it is lost */
      window.FB.write=async()=>{ throw {code:"unavailable"}; }; store.ts=Date.now()+50; await Store.write(JSON.stringify(store)); await API.leave("about:blank#x"); await W(20);
      out.asks=!!$("g4sure")&&/هيضيع/.test($("g4sure").textContent)&&location.hash!=="#x"; closeAll();
    } finally { if($("g4sure")) $("g4sure").remove(); clearTimeout(Store._t); Store._p=false; Object.assign(Store,keep); if(fb===undefined) delete window.FB; else window.FB=fb; Object.keys(SY).forEach(k=>delete SY[k]); Object.assign(SY,sy); started=st; mk(); } return out; })()`);
    t.ok("sync: a slow answer sends nothing, the next good one does", r.slow && r.then, r);
    t.ok("coach: leaving waits for the last change, and asks when it cannot be sent", r.owes && r.flushed && r.once && r.asks, r); }

  { const r = await a.T(`(()=>{ const out={}, at=SY.at; try{
      /* a program from the coach before the first open */
      mk(); SY.at=1; delete store.rsN; delete store.wiz; store.give={n:"C",days:[{id:"q1",day:"Sunday",label:"A",wd:0,ex:[{id:"q2",n:"Leg Press",s:3,r:"8-12",m:"quads"}]}],t:5};
      giveIn(); rsAsk(); out.coach=!store.rsW&&store.rsF===1&&!wzNeed()&&store.program[0].id==="q1";
      mk(); delete store.rsN; delete store.wiz; rsAsk(); out.self=store.rsW===1&&wzNeed();
      /* waiting for the coach */
      mk(); store.wzBy="c"; delete store.wiz; let h=homeView(); out.wait=wzWait()&&/بيجهزلك/.test(h)&&!/dayNew|class="bh|class="hero/.test(h)&&/go\\('fd'\\)/.test(h);
      addSess(0,isoAgo(3),[[20,10]]); out.trains=!wzWait()&&/dayNew/.test(homeView());
      mk({acc:{mode:"view"}}); store.wzBy="c"; delete store.wiz; out.btn=/wzReady/.test(wzCoCard()); const p0=JSON.stringify(store.program); API.wzReady(); out.ready=wzFromC()&&JSON.stringify(store.program)===p0; ACC.mode="user"; LANG="ar"; out.sees=!wzWait()&&/عملك برنامج/.test(wzCoCard());
    } finally { SY.at=at; mk(); } return out; })()`);
    t.ok("a coach's program given before the first open is not asked over", r.coach && r.self, r);
    t.ok("waiting for the coach: no start button on days that are not his; one who trains keeps them", r.wait && r.trains, r);
    t.ok("the coach can say the days he made by hand are ready", r.btn && r.ready && r.sees, r); }

  { const r = await a.T(`(()=>{ const out={}; try{
      mk(); store.wiz={a:{inj:["knee"]}}; const p=store.program[0]; day=p.id; p.ex[0]={id:"lp",n:"Leg Press",s:3,r:"8-12",m:"quads",h:"general"}; p.bench=[]; render();
      const names=()=>xlRows.map(x=>x.n), bad=new Set(WZ.NOPE.knee); API.swapAsk(0); out.knee=names().filter(n=>bad.has(n)); out.empty=/مفيش بديل تاني لنفس العضلة/.test($("g4").parentNode.innerHTML+document.body.innerHTML); closeAll(); p.ex[0].n="Back Squat"; API.swapAsk(0); out.knee=out.knee.concat(names().filter(n=>bad.has(n))); out.some=names().length; closeAll(); p.ex[0].n="Leg Press";
      API.libOpen(0); out.tag=(($("g4xl")||{}).innerHTML||"").split("بيضغط على الركبة").length-1; closeAll();
      store.wiz={a:{inj:["none"]}}; API.swapAsk(0); out.free=names().some(n=>bad.has(n)); API.libOpen(0); out.noTag=!/بيضغط على/.test($("g4xl").innerHTML); closeAll();
      out.lib=Object.keys(WZ.NOPE).every(k=>WZ.NOPE[k].every(n=>EXLIB.some(x=>x[0]===n)||["Dips (Chest)"].indexOf(n)>=0));
      const B=(inj,g,hp,o)=>WZ.build(Object.assign({sex:"m",wd:[6,1,3],split:null,lvl:"i",focus:["bal"],int:"m",inj:inj,hp:hp},o||{}),hp?60:30,g,0).days.reduce((a,d)=>a.concat(d.ex),[]), N=L=>L.map(e=>e.n);
      const b=B(["back"],"hold"), k=N(B(["knee"],"lose")), k5=B(["knee"],"hold","h"), s=B(["shoulder"],"hold");
      out.back=!N(b).some(n=>/Squat$/.test(n)&&n!=="Bulgarian Split Squat")&&b.some(e=>e.n==="Leg Press"&&/المسند/.test(e.why));
      out.kn=k.includes("Stationary Bike")&&!k.includes("Incline Treadmill Walk"); out.bk=N(B(["back"],"lose")).includes("Recumbent Bike"); out.ok=N(B(["none"],"lose")).includes("Incline Treadmill Walk");
      out.k50=k5.filter(e=>e.cardio===15).every(e=>e.n==="Stationary Bike"); out.sh=s.filter(e=>/Lateral/.test(e.n)).every(e=>/مستوى الكتف/.test(e.why))&&!N(s).includes("Assisted Pull-up");
      /* under 18 */
      mk(); store.diet.est={sex:"m",age:16}; WZS.a={wd:[0,1,2,3,4],inj:[],focus:[]}; out.t5=wzBad("wdays")==="x"; WZS.a.wd=[0,1,3,4]; out.t4=wzBad("wdays")===""; store.diet.est.age=30; WZS.a.wd=[0,1,2,3,4,6]; out.a6=wzBad("wdays")===""; delete store.diet.est.age; WZS.age=""; out.noAge=wzMaxD()===6;
    } finally { closeAll(); WZS.a=null; mk(); } return out; })()`);
    t.ok("swap: nothing his injury rules out is offered, the library says so", !r.knee.length && r.some > 0 && r.empty && r.tag >= 8 && r.free && r.noTag, r);
    t.ok("injuries: back without squats, knee on the upright bike, shoulder raises stop at the shoulder", r.back && r.kn && r.bk && r.ok && r.k50 && r.sh && r.lib, r);
    t.ok("under 18: 4 days a week at most, everyone else as before", r.t5 && r.t4 && r.a6 && r.noAge, r); }

  { const r = await a.T(`(async()=>{ const out={}, at=SY.at, W=n=>new Promise(r=>setTimeout(r,n)); try{
      /* his own program and the food questions, closed half way */
      mk(); SY.at=1; delete store.wiz; delete store.wzBy; WZS.a=null; API.wzOpen(0); Object.assign(WZS.a,{by:"own",wd:[0,2],osp:"free"}); WZS.i=3; wzDraw(0);
      const i=EXLIB.findIndex(x=>x[0]==="Leg Press"); API.wzOwnPick(0,i); API.wzOwnSet(0,0,"s","5"); const dr=JSON.parse(JSON.stringify(store.wzDraft)); API.wzClose(); WZS.a=null; WZS.own={}; store.wzDraft=dr; API.wzOpen(0);
      out.own=(WZS.own[0]||[]).map(e=>e.n+e.s).join()==="Leg Press5"&&wzQs()[WZS.i]==="own"; out.junk=JSON.stringify(wzOwnBack({0:[{n:"<img>"},{n:"Leg Press",s:99,r:"x"},{n:"Leg Press"}],9:[1],1:"z"})); API.wzClose(); WZS.a=null; WZS.own={};
      mk(); SY.at=1; delete store.dietSet; store.diet=seedDiet(); delete store.sex; DSK.forEach(k=>delete DS[k]); DS.i=0; DS.busy=false; $("g4diet")&&$("g4diet").remove(); dietAsk();
      DS.sex="f"; API.dsNext(); await W(450); DS.age="30"; API.dsNext(); await W(450); const d=JSON.parse(JSON.stringify(store.dsDraft)); out.draft=d;
      $("g4diet").remove(); DSK.forEach(k=>delete DS[k]); DS.i=0; dietAsk(); out.back=DS.i===2&&DS.sex==="f"&&DS.age==="30";
      $("g4diet").remove(); DSK.forEach(k=>delete DS[k]); DS.i=0; store.dsDraft={i:6,sex:"zz",age:"-4"}; dietAsk(); out.bad=DS.i===0&&!DS.sex&&!DS.age;
      Object.assign(DS,{sex:"f",age:"30",h:"165",w:"60",act:1.375,goal:"hold"}); DS.i=6; API.dsSave(); out.gone=!("dsDraft" in store)&&store.dietSet===1;
    } finally { SY.at=at; DSK.forEach(k=>delete DS[k]); DS.i=0; WZS.a=null; WZS.own={}; $("g4wiz")&&$("g4wiz").remove(); $("g4diet")&&$("g4diet").remove(); mk(); } return out; })()`);
    t.ok("his own program: a closed app keeps the exercises, and only good ones come back", r.own && JSON.parse(r.junk)[0].length === 1 && JSON.parse(r.junk)[0][0].s === 3, r);
    t.ok("food questions: a closed app goes on from the same question", r.back && r.bad && r.gone, r); }

  { const r = await a.T(`(()=>{ const out={}, now=Date.now; try{
      /* the safe floor on Home and in the time left */
      mk(); store.sex="f"; store.height=155; store.weights=[{d:isoAgo(0),v:55}]; Object.assign(store.diet,{goal:"lose",rate:.25,burn:1270,k:1200,p:120,tgtkg:50,est:{sex:"f",age:60}});
      const pc=planCalc(); out.pc=[pc.kcal,pc.no]; out.eta=planEta(pc).wks; out.tile=/<b>1,200<\\/b> سعر/.test(homeView())&&!/<b>995/.test(homeView()); store.diet.burn=1210; out.none=planEta(planCalc()).wks===0&&/ببطء جداً/.test(planView());
      /* a new program keeps the weeks and the records; a swap keeps the sets */
      mk(); for(let w=1;w<=5;w++) [1,3].forEach((d,j)=>addSess(j,isoPlus(iso(weekStart(w)),d),[[20+(6-w)*2,10]])); const g=()=>medals().map(m=>m.have).join(), a0=g(), b0=wkBest(), v0=wkFacts(1).prs.length;
      store.archive=store.archive||[]; store.archive=store.archive.concat(store.program); store.program=[{id:"new1",day:"Sunday",label:"N",wd:0,ex:[{id:"nx",n:"Leg Press",s:3,r:"8-12",m:"quads"}],bench:[]}]; day="new1"; render();
      out.medals=a0===g()&&b0===wkBest()&&b0>=5&&v0>0&&wkFacts(1).prs.length===v0;
      mk(); const P=store.program[0], e=P.ex[0], m=e.m; addSess(0,isoAgo(1),[[20,10],[20,10],[20,10],[20,10]]); const n0=weeklyVolume(now())[m].total; P.ex.splice(0,1); P.bench=[e]; render(); out.swap=n0===4&&(weeklyVolume(now())[m]||{}).total===4;
      /* one verdict on the Body page and in the report */
      out.same=[["hold",.5,.6],["hold",.5,.8],["lose",.25,-.8],["lose",.5,-2],["gain",.25,.2],["recomp",.5,-.8]].map(x=>{ const want=r1((x[0]==="lose"?-1:x[0]==="gain"?1:0)*x[1]*2), rep=rpVerdict({goal:x[0],want:want,dk:x[2]});
        mk(); Object.assign(store.diet,{goal:x[0],rate:x[1],k:2500}); store.weights=[1,3].map(i=>({d:isoAgo(i),v:r1(80+x[2]/2*1)})).concat([9,11].map(i=>({d:isoAgo(i),v:80}))); const b=bodyView(); const good=/ماشي صح|<b>ثابت\\.|On target/.test(b.split("wrows")[0]); return [x.join(),rep,(rep==="ok")===good]; });
      /* a record open for two days is two days, one with food missing is none */
      mk(); const day0=n=>{ const d=new Date(isoAgo(n)+"T06:00:00"); return +d; }; const row=k=>[{n:"x",q:1,k:k,p:0,f:0,b:0}]; const sk=sumRows(row(2000)).k;
      store.eatLog=[8,7,6,5,4].map(n=>({d:isoAgo(n),start:day0(n),end:day0(n)+12*36e5,rows:row(2000)})).concat({d:isoAgo(3),start:day0(3),end:day0(3)+40*36e5,rows:row(4000)},{d:isoAgo(1),rows:row(100),part:1}); const A=fdAvg7(); out.avg=[Math.round(A.k),A.n,sk]; out.months=/2000<em>/.test(fdMonths());
      /* protein per kilo as the plan counts it; the day left out is said */
      mk(); store.height=170; store.weights=[{d:isoAgo(0),v:120}]; out.ppk=(Math.round(protKg(120,170)*2.2/5)*5/protKg(120,170)).toFixed(1);
      store.eatLog=[7,6,5,4,3,2,1].map((n,i)=>({d:isoAgo(n),rows:row(i?2000:600)})); const E=rpEat(isoAgo(7),isoAgo(1)); out.low=[E.low,E.fd]; out.lowTxt=/شكله ناقص/.test(rpBody(Object.assign({goal:"hold",rate:0,want:0,dk:null,tk:2000,tp:100,pts:[],vol:0,vol0:0,tn:0,pn:4,prs:0},E)));
      /* half past midnight after a Saturday workout is still Saturday's week */
      Date.now=()=>+new Date(2026,11,27,0,30); out.week=iso(weekStart())==="2026-12-20"; Date.now=()=>+new Date(2026,11,27,5,30); out.week2=iso(weekStart())==="2026-12-27";
    } finally { Date.now=now; mk(); } return out; })()`);
    t.ok("under the safe floor: 1200 on the tile, about 79 weeks", r.pc[1] && r.tile && Math.abs(r.eta - 79) <= 1 && r.none, r);
    t.ok("a new program keeps the medals, the weeks in a row and the records", r.medals, r);
    t.ok("a swapped exercise keeps its sets in the week's count", r.swap, r);
    t.ok("the Body page and the weekly report give one verdict", r.same.every(x => x[2]), r.same);
    t.ok("food average: a record over two days is two days, a day missing food is none", r.avg[0] === r.avg[2] && r.avg[1] === 7 && r.months, r.avg);
    t.ok("report: protein per kilo as planned, a half-logged day is said", r.ppk === "2.2" && r.low[0] === 1 && r.low[1] === 7 && r.lowTxt, r);
    t.ok("the week turns at 5am, with the gym day", r.week && r.week2, r); }

  { await a.ev(fs.readFileSync(path.join(__dirname, "..", "follow.js"), "utf8") + ";true");
    const r = await a.T(`(()=>{ const out={}; let sd=7; const R=n=>{ sd=(sd*16807)%2147483647; return sd%n; }; try{
      out.bw=EXLIB.filter(x=>x[3]==="Bodyweight").every(x=>{ mk(); store.program=[{id:"p",ex:[{id:"e",n:x[0],s:3,r:"8-12",m:x[1]}],bench:[]}]; store.days={p:{sessions:[5,3,1].map((n,i)=>({date:isoAgo(n),ex:{e:[["0",String(8+i),""]]}}))}}; latCache={}; return stallList().length===FLW.read(store).st.length; });
      let bad=[], some=0; const NM=["Leg Press","Pull-up","Plank","Assisted Pull-up","Incline Treadmill Walk","Back Squat","Push-up"];
      for(let c=0;c<400;c++){ mk(); store.weights=R(2)?[{d:isoAgo(2),v:60+R(50)}]:[]; store.program=[{id:"p",bench:[],ex:NM.map((n,i)=>Object.assign({id:"e"+i,n:n,s:3,r:"8-12",m:i===4?"cardio":"quads"},R(6)?{}:{fr:isoAgo(R(12))},R(8)?{}:{tm:R(2)}))}];
        store.days={p:{sessions:[14,11,8,5,2].map(n=>{ const s={date:isoAgo(n),ex:{}}; NM.forEach((x,i)=>{ if(R(5)) s.ex["e"+i]=[0,1,2].map(()=>R(9)?[String(R(3)?20+R(4)*5:0),String(6+R(5)),""]:["","",""]); }); if(!R(6)) s.dl={p:1,x:["e0","e1"]}; return s; })}}; latCache={};
        const A=stallList().map(x=>x.e.n).join(), B=FLW.read(store).st.join(); if(A) some++; if(A!==B) bad.push([c,A,B]); }
      out.bad=bad.slice(0,3); out.nbad=bad.length; out.some=some; store.deload={from:isoAgo(3),to:isoPlus(gymIso(),3)}; out.dl=FLW.read(store).st.length===0;
    } finally { mk(); } return out; })()`);
    t.ok("coach page: the stalled exercises are the ones the client sees (400 random logs)", r.bw && !r.nbad && r.some > 100 && r.dl, r); }

  { const r = await a.T(`(()=>{ const out={}; try{ mk();
      out.ar=["Keep it","Delete the combo","Normal during a return from a layoff or a heavy work stretch. Watch it again in two weeks.","Recovery is the first thing to check: sleep, food, then training volume.","Acceptable, but do not let it drift further."].map(txFind);
      store.sex="f"; FEMC.clear(); out.f=["تمرين واحد مبدأتوش","3 تمارين مبدأتهمش","بتقف بدري؟","متمرنتش","بتتقدّم"].map(fem).join("|"); store.sex="m"; FEMC.clear(); out.m=fem("بتقف بدري؟");
    } finally { FEMC.clear(); mk(); } return out; })()`);
    t.ok("no English left in these places, and a woman is spoken to as one", r.ar.every(x => x && !/[A-Za-z]/.test(x)) && r.f === "تمرين واحد مبدأتيهوش|3 تمارين مبدأتيهمش|بتقفي بدري؟|متمرنتيش|بتتقدّمي" && r.m === "بتقف بدري؟", r); }

  /* ---------- 1 Jan 2027: the browser's translation, Arabic before sign-in, a day with a focus move ---------- */
  t.ok("no page lets the browser translate it", ["index.html", "coach.html", "admin.html"].every(f => { const h = fs.readFileSync(path.join(__dirname, "..", f), "utf8").slice(0, 1500);
    return /<html lang="en" translate="no" class="notranslate">/.test(h) && h.includes('<meta name="google" content="notranslate">'); }));
  { const r = await a.T(`(()=>{ const out={}, st=started, was=localStorage.getItem("ventor.lang"), l0=LANG; try{ mk(); out.lang=document.documentElement.lang;
      mk({lang:"en"}); out.en=document.documentElement.lang; mk(); started=false; LANG="mix"; localStorage.setItem("ventor.lang","mix"); instGuide(); out.a=$("vinst").querySelector(".lglang").textContent; out.t1=/Install Ventor/.test($("vinst").textContent); $("vinst").remove();
      localStorage.setItem("ventor.lang","ar"); instGuide(); out.b=$("vinst").querySelector(".lglang").textContent; out.t2=/ثبّت Ventor/.test($("vinst").textContent); $("vinst").remove(); started=true; instGuide(); out.in=!$("vinst").querySelector(".lglang"); $("vinst").remove();
      LANG="ar"; store.program[0].ex[1].why="وقّف قبل الفشل بتكرار · زيادة عشان التركيز على الرجل"; day=store.program[0].id; home=false; openId=store.program[0].ex[0].id; render(); out.n=[...document.querySelectorAll("#g4main .foct")].map(x=>x.textContent).join("|"); out.form=document.querySelectorAll("#lgForm .lglang").length;
    } finally { started=st; LANG=l0; if(was===null) localStorage.removeItem("ventor.lang"); else localStorage.setItem("ventor.lang",was); if($("vinst")) $("vinst").remove(); mk(); } return out; })()`);
    t.ok("the page says its real language, and Arabic is one tap before sign-in", r.lang === "ar" && r.en === "en" && r.a === "عربي" && r.t1 && r.b === "English" && r.t2 && r.in && r.form === 1, r);
    t.ok("an exercise there for the focus carries one small mark, the others none", r.n === "تركيز", r.n); }

  { const r = await a.T(`(()=>{ const out={}, W=w=>whyTxt({why:w}); try{
      const bad=[], RX=/failure|warm-up set|warm up|3 more|الفشل|للفشل|للتسخين|تسخين خفاف|3 كمان/; let n=0, inj=0, foc=0, car=0;
      ["ar","en"].forEach(l=>{ mk({lang:l}); ["l","m","h"].forEach(int=>["b","i","a"].forEach(lvl=>[["none"],["back"],["shoulder"]].forEach(ij=>[["bal"],["legs"]].forEach(f=>["m","h"].forEach(hp=>{
        const P=WZ.build({sex:"m",wd:[6,1,3],split:"PPL3",lvl:lvl,focus:f,int:int,inj:ij,hp:hp},hp==="h"?60:30,"lose",0); wzProg(P).forEach(d=>d.ex.forEach(e=>{ n++; if(RX.test(e.why)||e.why!==whyTxt(e)) bad.push(e.why); if(/مستوى الكتف|shoulder height|المسند|off the pad/.test(e.why)) inj++; if(focTag(e)) foc++; if(e.m==="cardio"&&e.why) car++; })); }))))); });
      out.n=n; out.bad=bad.slice(0,3); out.keep=[inj>0,foc>0,car>0];
      out.own=[W("2 warm-up sets. Stop one rep before failure. The weight is for each hand"),W("1 warm-up set"),W("خلي ضهرك مفرود"),W("Stop 1 rep before failure · وقّف قبل ما ضهرك يترفع من المسند.")].join("|");
      /* a program already running: shown without it, saved as it was */
      mk(); const p=store.program[0], e=p.ex[0]; e.why="ستين تسخين خفاف الأول · وقّف قبل الفشل بتكرار"; day=p.id; home=false; openId=e.id; render(); out.none=!/الفشل|تسخين خفاف/.test($("g4main").textContent); out.saved=e.why.length>20;
      e.why+=" · متعدّيش مستوى الكتف."; render(); const L=$("g4main").querySelector(".why:not(.stw)"); out.line=L&&L.textContent;
    } finally { mk(); } return out; })()`);
    t.ok("no warm-up or failure sentence in a new program; injury, focus and cardio lines stay", r.n > 1000 && !r.bad.length && r.keep.every(Boolean), r);
    t.ok("a running program shows none either, keeps the injury note, and what is typed stays", r.none && r.saved && r.line === "متعدّيش مستوى الكتف." && r.own === "The weight is for each hand||خلي ضهرك مفرود|وقّف قبل ما ضهرك يترفع من المسند.", r); }

  const left = await a.errors();
  t.ok("no hidden errors during the tests", !left.length, left);
};
