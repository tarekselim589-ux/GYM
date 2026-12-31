/* «Make me a program» (WZ.build and its screens), and a coach's ready program
   arriving in the app (giveIn). Runs in the same test copy of index.html as
   app.test.js, after it (window.mk is already there). */

/* What each injury rules out, as agreed (2026-12-23). The test keeps its own copy:
   the app may add to its list, but nothing here may ever come back for that injury. */
const NO_FIXED = {
  knee: ["Back Squat", "Front Squat", "Narrow Hack Squat", "Smith Squat", "Goblet Squat", "Landmine Squat", "Dumbbell Sumo Squat", "Bulgarian Split Squat", "Walking Lunge", "Step-up", "Leg Extension"],
  back: ["Romanian Deadlift", "Dumbbell RDL", "Barbell Row", "T-Bar Row", "Back Squat", "Front Squat", "Deadlift", "One-Arm Dumbbell Row", "Barbell Overhead Press", "Goblet Squat",
    /* added 2026-12-30 */ "Abdominal Machine", "Kneeling Cable Crunch", "Cable Woodchop", "Ab Wheel Rollout", "Captain's Chair Knee"],
  shoulder: ["Barbell Overhead Press", "Seated Dumbbell Press", "Smith Shoulder Press", "Machine Shoulder Press", "Arnold Press", "Pull-up", "Wide Grip Pull-up / Lat Pulldown", "Upright Row", "Dips (Machine)", "Dips (Chest)", "Flat Bench Press", "Incline Bench Press", "Skull Crusher", "Close Grip Bench Press",
    /* added 2026-12-30 */ "Overhead Rope Extension", "Overhead Cable Triceps", "Overhead Dumbbell Extension", "One-Arm Overhead Extension", "Dumbbell Pullover"],
};

module.exports = async (a, t) => {
  t.ok("injury lists: nothing agreed was taken out", await a.T(`(()=>{ const F=${JSON.stringify(NO_FIXED)};
    return Object.keys(F).every(k=>F[k].every(n=>(WZ.NOPE[k]||[]).indexOf(n)>=0)); })()`));
  await a.T("mk(); true");
  await a.errors();

  /* ---------- 1. thousands of answers: the rules hold for every program ---------- */
  const r = await a.T(`(()=>{ const keepL=LANG; LANG="en"; const FIXED=${JSON.stringify(NO_FIXED)};
    const WD={2:[0,3],3:[0,2,4],4:[0,1,3,4],5:[0,1,2,4,5],6:[0,1,2,3,4,5]};
    const INJ=[["none"],["knee"],["back"],["shoulder"],["knee","back","shoulder"]];
    const FOC=[["bal"],["legs","glutes"]];
    const HSN=new Set([].concat(...Object.values(WZ.HS).map(x=>x.b)));
    const bad={}, add=(k,x)=>{ (bad[k]=bad[k]||[]).length<3&&bad[k].push(x); }, out=[];
    const strength=e=>e.m!=="cardio";
    const line=P=>P.days.map(d=>d.label+"@"+d.wd+":"+d.ex.map(e=>e.n+"/"+(e.s||"")+"/"+(e.r||"")+"/"+(e.rest||"")+(e.ss?"/ss":"")+(e.drop?"/dr":"")+(e.cardio?"/c"+e.cardio:"")).join(",")).join(";");
    const check=(a,age,goal,P,tag)=>{
      const wd=a.wd.slice().sort().join(), got=P.days.map(d=>d.wd).sort().join();
      if(P.days.length!==a.wd.length||wd!==got) add("days",tag);
      const no=new Set([].concat(...a.inj.map(k=>(WZ.NOPE[k]||[]).concat(FIXED[k]||[]))));
      const health=a.hp==="h"&&age>=50;
      let absDays=0;
      P.days.forEach(d=>{
        const names=d.ex.filter(strength).map(e=>e.n);
        if(new Set(names).size!==names.length) add("repeat in a day",tag);
        if(d.ex.some(e=>e.m==="abs")) absDays++;
        d.ex.forEach(e=>{
          if(no.has(e.n)) add("injury",tag+" "+e.n);
          if(!strength(e)) return;
          if(!(e.s>=3&&e.s<=5)) add("sets 3 to 5",tag+" "+e.n+" "+e.s);
          if([60,90,150].indexOf(e.rest)<0) add("rest",tag+" "+e.n+" "+e.rest);
          if(health&&!HSN.has(e.n)) add("50+ machines only",tag+" "+e.n);
          if((age<18||a.lvl==="b"||health)&&(e.ss||e.drop)) add("no supersets or drops for beginners, under 18, 50+",tag);
        });
        if(health&&!(d.ex[0].m==="cardio"&&d.ex[d.ex.length-1].m==="cardio")) add("50+ warm-up and cool-down",tag);
      });
      if(!!P.hp!==health) add("50+ program only for 50+ who chose it",tag);
      if(!health&&absDays<Math.min(2,P.days.length)) add("abs on two days",tag);
      if(age<18&&(P.lv!=="b"||P.int==="h")) add("under 18: beginner level, not the hardest",tag);
      if(!health){ const walks=P.days.filter(d=>d.ex.some(e=>e.n===(a.inj.includes("knee")?"Stationary Bike":a.inj.includes("back")?"Recumbent Bike":"Incline Treadmill Walk"))).length;
        const want=Math.min(P.days.length,goal==="lose"?3:goal==="recomp"?2:0); if(walks!==want) add("walking after training by goal",tag+" "+walks); }
    };
    let n=0;
    for(const sex of ["m","f"]) for(const age of [16,30]) for(const nd of [2,3,4,5,6]) for(const lvl of ["b","i","a"])
    for(const int of ["l","m","h"]) for(const focus of FOC) for(const inj of INJ){
      const a0={sex:sex,wd:WD[nd].slice(),split:null,lvl:lvl,focus:focus.slice(),int:int,inj:inj.slice()};
      for(const sp of WZ.opts(jcp(a0),age)){ const a=Object.assign(jcp(a0),{split:sp});
        const P=WZ.build(jcp(a),age,"hold",0); n++; check(a,age,"hold",P,JSON.stringify([sex,age,nd,lvl,int,focus,inj,sp])); out.push(line(P)); } }
    /* 50 and over: the health program when chosen, the usual one otherwise */
    for(const sex of ["m","f"]) for(const hp of ["h","m"]) for(const nd of [2,3,4]) for(const inj of INJ) for(const goal of ["hold","lose"]){
      const a={sex:sex,wd:WD[nd].slice(),split:null,lvl:"b",focus:["bal"],int:"m",inj:inj.slice(),hp:hp};
      const P=WZ.build(jcp(a),58,goal,0); n++; check(a,58,goal,P,JSON.stringify([sex,58,hp,nd,inj,goal])); out.push(line(P)); }
    /* the goal adds walking after training */
    for(const goal of ["lose","recomp","gain"]) for(const nd of [2,3,4,5,6]){
      const a={sex:"m",wd:WD[nd].slice(),split:null,lvl:"i",focus:["bal"],int:"m",inj:["none"]};
      const P=WZ.build(jcp(a),30,goal,0); n++; check(a,30,goal,P,JSON.stringify([goal,nd])); out.push(line(P)); }
    /* 10 weeks on: the same answers give the next exercises, with the same rules */
    for(const rot of [1,2]){ const a={sex:"f",wd:WD[4].slice(),split:null,lvl:"i",focus:["legs","glutes"],int:"h",inj:["knee"]};
      const P=WZ.build(jcp(a),30,"hold",rot); n++; check(a,30,"hold",P,"rot "+rot); out.push(line(P)); }
    LANG=keepL; return {n:n,bad:bad,out:out}; })()`);
  const rules = [
    ["days", "the days he picked, on those weekdays"],
    ["sets 3 to 5", "every exercise has 3 to 5 sets"],
    ["injury", "nothing an injury rules out"],
    ["repeat in a day", "no exercise twice on one day"],
    ["rest", "rest is 60, 90 or 150 seconds"],
    ["abs on two days", "abs on two days at least"],
    ["no supersets or drops for beginners, under 18, 50+", "no supersets or drops for beginners, under 18 or 50+"],
    ["under 18: beginner level, not the hardest", "under 18: beginner level, never the hardest setting"],
    ["50+ program only for 50+ who chose it", "the 50+ program only for 50+ who chose it"],
    ["50+ machines only", "50+ program: machines and cables only"],
    ["50+ warm-up and cool-down", "50+ program: warm-up and cool-down on the bike or walk"],
    ["walking after training by goal", "walking after training: 3 days cutting, 2 recomp, none otherwise"],
  ];
  for (const [k, name] of rules) t.ok("wizard (" + r.n + " programs): " + name, !r.bad[k], r.bad[k]);
  const other = Object.keys(r.bad).filter(k => !rules.some(x => x[0] === k));
  t.ok("wizard: no other rule broken", !other.length, other);
  /* starting over from the Days page */
  { const r = await a.T(`(async()=>{ const out={}, W=n=>new Promise(r=>setTimeout(r,n)), at=SY.at; try{
      const base=()=>{ mk(); SY.at=1; WZS.a=null; WZS.fresh=0; store.diet.est={sex:"m",age:30,lvl:"b"}; store.wiz={a:{sex:"m",wd:[6,0,1,3,4],split:"BRO",lvl:"i",focus:["legs"],int:"h",inj:["knee"]},at:gymIso(),t:1}; addSess(0,isoAgo(2),[[50,10]]); };
      const btn=()=>/wzFresh\\(\\)/.test(daysBody());
      base(); const p0=JSON.stringify(store.program), d0=JSON.stringify(store.days), h0=progsOf().length, f0=JSON.stringify(store.diet.est); out.btn=btn(); API.daysOpen(); API.wzFresh();
      out.q=wzQs()[WZS.i]; out.blank=!WZS.a.by&&!WZS.a.wd.length&&!WZS.a.lvl&&!WZS.a.focus.length&&!WZS.a.inj.length&&!WZS.a.int; out.x=!!document.querySelector("#g4wiz .wzx");
      /* closed half way: nothing changed, and Settings opens with his old answers, not these */
      WZS.a.by="app"; WZS.a.wd=[0]; API.wzClose(); out.same=JSON.stringify(store.program)===p0&&store.wiz.a.wd.length===5&&!store.wzDraft; API.wzOpen(); out.old=WZS.a.wd.length===5&&wzQs()[0]!=="who"; API.wzClose();
      /* four days, made by the app */
      API.wzFresh(); Object.assign(WZS.a,{by:"app",sex:"m",wd:[6,0,2,3]}); out.lvl=wzQs().includes("lvl"); Object.assign(WZS.a,{lvl:"b",split:"UL4",focus:["bal"],int:"m",inj:["none"]}); WZS.i=99; wzDraw(0); API.wzStart(); await W(30);
      out.app=store.program.length===4&&store.wiz.a.wd.length===4&&progsOf().length===h0+1&&!$("g4wiz"); out.days=Object.keys(JSON.parse(d0)).every(k=>JSON.stringify(store.days[k])===JSON.stringify(JSON.parse(d0)[k])); out.est=JSON.stringify(store.diet.est)===f0;
      /* by himself */
      base(); API.wzFresh(); Object.assign(WZS.a,{by:"own",wd:[0,2],osp:"free"}); const i=EXLIB.findIndex(x=>x[0]==="Leg Press"); WZS.i=3; wzDraw(0); API.wzOwnPick(0,i); API.wzOwnPick(2,i); API.wzOwnGo(); out.own=store.program.length===2&&store.wiz.own===1&&progsOf().length===h0+1;
      /* a program from the coach, or the coach looking: no button, and the call does nothing */
      base(); store.wzBy="c"; const n1=btn(); API.wzFresh(); const w1=!!$("g4wiz"); base(); store.wiz.by="c"; const n2=btn(); base(); ACC.mode="view"; const n3=btn(); out.no=!n1&&!w1&&!n2&&!n3;
      base(); store.sex="f"; FEMC.clear(); out.fem=/ابدئي برنامج من الأول/.test(fem(daysBody()))&&/لو عايزة أيام/.test(fem(daysBody()))&&/أو إنتي بنفسك/.test(fem(daysBody()));
    } finally { SY.at=at; if($("g4wiz")) $("g4wiz").remove(); WZS.a=null; WZS.fresh=0; WZS.own={}; FEMC.clear(); mk(); } return out; })()`);
    t.ok("start over: who makes it is asked again, everything blank, and closing it changes nothing", r.btn && r.q==="who" && r.blank && r.x && r.same && r.old && r.lvl, r);
    t.ok("start over: 4 days by the app, or by himself; the old program is in the history and no number is touched", r.app && r.days && r.est && r.own, r);
    t.ok("start over: never over a program from the coach", r.no, r); t.ok("start over: a woman is spoken to as one", r.fem, r); }

  /* legs on the chest day only because he asked for the focus: the name and the line say so */
  { const r = await a.T(`(()=>{ const B=f=>WZ.build({sex:"m",wd:[6,0,2,3,5],split:"BRO",lvl:"i",focus:f,int:"h",inj:[]},30,"gain",0).days, c=B(["legs"]).find(d=>/^Chest/.test(d.label)), n=B(["bal"]).find(d=>/^Chest/.test(d.label));
      const x=c.ex.filter(e=>e.m==="quads"||e.m==="hams"); return {l:c.label, x:x.length>0&&x.every(e=>/focus on the legs|التركيز على الرجل/.test(e.why)), o:c.ex.filter(e=>e.m==="chest").every(e=>!/focus on|التركيز/.test(e.why)), n:n.label, no:!n.ex.some(e=>["quads","hams","glutes"].includes(e.m))}; })()`);
    t.ok("a focus move on a day that is not its own is said under the exercise, and the day keeps its name", r.l==="Chest" && r.x && r.o && r.n==="Chest" && r.no, r); }

  t.same("wizard programs (exercises, sets, reps, rest)", r.out);

  /* ---------- 2. the wizard screens, start to end, like a subscriber ---------- */
  /* The screens wait for their own slide (about 0.7 s a question). In the test copy
     only, every wait is cut to 20 ms while the wizard runs: same order, less time. */
  const flow = `async(mode)=>{ const st0=window.setTimeout;
    window.setTimeout=(f,ms,...x)=>st0(f,Math.min(+ms||0,20),...x);
    try{ return await (async()=>{
    const W=ms=>new Promise(r=>st0(r,ms));
    /* a screen sliding in holds the buttons for a moment (WZS.busy), as a hand would wait */
    const idle=async()=>{ await W(30); for(let i=0;i<60&&WZS.busy;i++) await W(25); };
    if(mode==="coach") mk({acc:{mode:"view",uid:"s1",name:"Sam"}}); else mk();
    delete store.wiz; delete store.wzBy;
    /* every exercise of the old program has numbers, so the new one shares some of them */
    store.program.forEach(p=>{ const L=logs(p.id), ex={}; p.ex.forEach(e=>{ ex[e.id]=[["60","10",""],["60","9",""],["60","8",""]]; });
      L.sessions.push({date:isoAgo(3),ex:ex}); });
    const before=JSON.stringify(store.days), oldIds=store.program.map(p=>p.id).join();
    API.wzOpen(0); await W(50);
    const seen=[];
    for(let step=0;step<25;step++){
      await idle();
      const k=wzQs()[WZS.i]; if(seen[seen.length-1]!==k) seen.push(k);
      if(k==="prev") break;
      if(k==="who") API.wzPick("by","app");
      else if(k==="sex") API.wzPick("sex","m");
      else if(k==="age") API.wzIn("30");
      else if(k==="wdays"){ if(!WZS.a.wd.length){ API.wzPick("wd",0); API.wzPick("wd",2); API.wzPick("wd",4); } }
      else if(k==="lvl") API.wzPick("lvl","i");
      else if(k==="split") API.wzPick("split",WZ.opts(jcp(WZS.a),wzAge())[0]);
      else if(k==="focus") API.wzPick("focus","bal");
      else if(k==="int") API.wzPick("int","m");
      else if(k==="inj"){ if(WZS.a.inj.indexOf("knee")<0) API.wzPick("inj","knee"); }
      await W(60); await idle();
      if(wzQs()[WZS.i]===k) API.wzNext();
    }
    await idle();
    const shown=!!$("g4wiz"), P=WZS.P, onLast=wzQs()[WZS.i]==="prev";
    /* the coach's page: «Add the program» first, before the first day, and no other start button */
    const add=$("g4wzadd"), d1=document.querySelector("#g4wiz .wzday");
    const top=!!(add&&d1&&(add.compareDocumentPosition(d1)&Node.DOCUMENT_POSITION_FOLLOWING))&&document.querySelectorAll('#g4wiz .dsq [onclick="GYM4.wzStart()"]').length===1;
    if(add) add.click(); else API.wzStart(); await W(80);
    const asked=!!document.querySelector(".fsheet.pga")||!!$("g4sure");
    if(document.querySelector(".fsheet.pga")) API.progGo(1); else if($("g4sure")) API.sure(1);   /* «Yes, change it» */
    await W(80);
    const no=new Set(WZ.NOPE.knee.concat(${JSON.stringify(NO_FIXED.knee)}));
    return {seen:seen.join(">"), shown:shown, top:top, add:!!add, onLast:onLast, planned:P?P.days.length:0, asked:asked,
      days:store.program.length, wd:store.program.map(p=>p.wd).sort().join(),
      newIds:store.program.map(p=>p.id).join()!==oldIds,
      kept:(store.progs||[]).some(g=>g.program.map(p=>p.id).join()===oldIds),
      logged:JSON.stringify(store.days)===before,
      knee:store.program.every(p=>p.ex.every(e=>!no.has(e.n))),
      by:(store.wiz||{}).by||"", wizOpen:!!$("g4wiz") };
    })(); } finally { window.setTimeout=st0; }
  }`;
  {
    const r = await a.T("(" + flow + ")('client')");
    t.ok("wizard screens: every question in order up to the program page", r.shown && r.onLast && r.planned === 3 &&
      /^who>wdays>lvl>split>focus>int>inj>sum>prev$/.test(r.seen), r);   /* his sex is known already: not asked again */
    t.ok("wizard start: nothing is asked, even with logged weights", !r.asked, r);
    t.ok("wizard: «Start this program» is the one start button, at the top of the page", r.add && r.top, r);
    t.ok("wizard start: the new program is in, on the days picked", r.days === 3 && r.wd === "0,2,4" && r.newIds && !r.wizOpen, r);
    t.ok("wizard start: the old program is kept in the history", r.kept, r);
    t.ok("wizard start: logged numbers are not touched", r.logged, r);
    t.ok("wizard start: the knee injury is respected", r.knee, r);
    t.ok("wizard: a subscriber who made his own is not asked again", await a.T("!wzNeed()"));
  }
  {
    const r = await a.T("(" + flow + ")('coach')");
    t.ok("coach makes a subscriber's program: it goes in, marked as the coach's", r.days === 3 && r.by === "c" && r.logged && r.kept, r);
    t.ok("coach: «Add the program» is the one button, at the top, and nothing is asked after it", r.add && r.top && !r.asked && !r.wizOpen, r);
    t.ok("that subscriber is not asked to make his own", await a.T('ACC={mode:"user",uid:"s1",name:"Sam",free:true}; !wzNeed()'));
  }
  {
    /* a new subscriber makes his own: who first, his days, each day empty, + Add an exercise */
    const r = await a.T(`(async()=>{ const st0=window.setTimeout; window.setTimeout=(f,ms,...x)=>st0(f,Math.min(+ms||0,20),...x);
      try{ const W=ms=>new Promise(r=>st0(r,ms)), idle=async()=>{ await W(30); for(let i=0;i<60&&WZS.busy;i++) await W(25); };
      mk(); WZS.a=null; delete store.wiz; delete store.wzBy; const oldIds=store.program.map(p=>p.id).join(), before=JSON.stringify(store.days), out={};
      API.wzOpen(0); await idle();
      out.first=wzQs()[WZS.i]==="who"&&document.querySelectorAll("#g4wiz .dso").length===2;
      API.wzPick("by","own"); await W(60); await idle();
      out.days=wzQs().join()==="who,wdays,osplit,own"&&wzQs()[WZS.i]==="wdays";
      API.wzPick("wd",6); API.wzPick("wd",1); API.wzPick("wd",3); API.wzNext(); await idle();
      out.kind=wzQs()[WZS.i]==="osplit"&&document.querySelectorAll("#g4wiz .dso").length===4;
      API.wzPick("osp","free"); await W(60); await idle();
      const add=$("g4wzadd");
      out.page=wzQs()[WZS.i]==="own"&&document.querySelectorAll("#g4wiz .wzday").length===3&&document.querySelectorAll("#g4wiz .wzadd").length===3&&!!add&&add.disabled;
      const ix=n=>EXLIB.findIndex(x=>x[0]===n);
      API.wzOwnAdd(6); out.picker=document.querySelectorAll("#g4wzsh .wzex").length===EXLIB.length;
      API.wzOwnQ("squat"); out.search=[...document.querySelectorAll("#g4wzsh .wzex")].filter(b=>b.style.display!=="none").length<10;
      API.wzOwnPick(6,ix("Flat Bench Press")); API.wzOwnPick(6,ix("Cable Crossover")); API.wzOwnPick(6,ix("Cable Crossover")); API.wzOwnShut();
      out.toggle=wzOwnL(6).length===1&&wzOwnL(6)[0].s===3&&wzOwnL(6)[0].r==="8-12"&&wzOwnL(6)[0].rest===120;
      API.wzOwnPick(1,ix("Lat Pulldown")>=0?ix("Lat Pulldown"):EXLIB.findIndex(x=>x[1]==="back"));
      out.still=$("g4wzadd").disabled&&!!document.querySelector("#g4wiz .dsmiss")&&/كل يوم|every day/.test(document.querySelector("#g4wiz .dsmiss").textContent);
      API.wzOwnPick(3,EXLIB.findIndex(x=>x[1]==="quads")); API.wzOwnPick(3,EXLIB.findIndex(x=>x[1]==="cardio"));
      API.wzOwnEx(6,0); API.wzOwnSet(6,0,"s","4"); API.wzOwnSet(6,0,"r","6-10"); API.wzOwnSet(6,0,"rest","150"); API.wzOwnSet(6,0,"s","9"); API.wzOwnShut();
      out.set=wzOwnL(6)[0].s===4&&wzOwnL(6)[0].r==="6-10"&&wzOwnL(6)[0].rest===150;
      out.ready=!$("g4wzadd").disabled;
      $("g4wzadd").click(); await W(80);
      const P=store.program, sat=P.find(p=>p.wd===6), wed=P.find(p=>p.wd===3), c=wed&&wed.ex.find(e=>e.m==="cardio");
      out.prog=P.length===3&&P.map(p=>p.wd).sort().join()==="1,3,6"&&!!sat&&sat.ex.length===1&&sat.ex[0].n==="Flat Bench Press"&&sat.ex[0].s===4&&sat.ex[0].r==="6-10"&&sat.ex[0].rest===150&&
        /صدر|chest/i.test(sat.label)&&!!c&&c.tr==="15"&&!$("g4wiz");
      out.kept=(store.progs||[]).some(g=>g.program.map(p=>p.id).join()===oldIds)&&JSON.stringify(store.days)===before;
      out.done=!!store.wiz&&store.wiz.own===1&&!wzNeed()&&!wzCard();
      /* not for a subscriber who already has one, nor for the coach */
      API.wzOpen(0); await idle(); out.oldNo=wzQs()[0]!=="who"; API.wzClose();
      mk({acc:{mode:"view",uid:"s1",name:"Sam"}}); WZS.a=null; delete store.wiz; delete store.wzBy; API.wzOpen(0); await idle(); out.coachNo=wzQs()[0]!=="who"; API.wzClose();
      return out; } finally { window.setTimeout=st0; } })()`);
    t.ok("own program: a new subscriber is asked first who makes it, then his days and the kind of program", r.first && r.days && r.kind, r);
    t.ok("own program: his days, each empty with + Add an exercise, start off until every day has one", r.page && r.toggle && r.still && r.ready, r);
    t.ok("own program: the library by muscle with a search; sets, reps and rest from the choices only", r.picker && r.search && r.set, r);
    t.ok("own program: it starts with his days and exercises, named by muscle, the old one kept, numbers untouched", r.prog && r.kept, r);
    t.ok("own program: made counts as made (no wizard, no 10-week card); not offered to old subscribers or the coach", r.done && r.oldNo && r.coachNo, r);
  }
  {
    /* his own, as Push / Pull / Legs: each day its name, its movements first in the picker, Fill this day */
    const r = await a.T(`(async()=>{ const st0=window.setTimeout; window.setTimeout=(f,ms,...x)=>st0(f,Math.min(+ms||0,20),...x);
      try{ const W=ms=>new Promise(r=>st0(r,ms)), idle=async()=>{ await W(30); for(let i=0;i<60&&WZS.busy;i++) await W(25); };
      mk(); WZS.a=null; delete store.wiz; delete store.wzBy; const out={};
      API.wzOpen(0); await idle(); API.wzPick("by","own"); await W(60); await idle();
      API.wzPick("wd",6); API.wzPick("wd",1); API.wzPick("wd",3); API.wzNext(); await idle();
      out.opts=wzOspOpts().join()==="FB3,ULF3,PPL3";
      API.wzPick("osp","PPL3"); await W(60); await idle();
      const heads=[...document.querySelectorAll("#g4wiz .wzdh b")].map(b=>b.textContent);
      out.names=wzQs()[WZS.i]==="own"&&heads.join()==="Push,Pull,Legs"&&document.querySelectorAll("#g4wiz .wzfill").length===3;
      API.wzOwnAdd(6); const sh=$("g4wzsh"), all=$("g4wzall");
      out.sug=!!$("g4wzsug")&&/ضغط صدر|Chest press/.test($("g4wzsug").textContent)&&!/سكوات|Squat/.test($("g4wzsug").textContent)&&all.style.display==="none";
      API.wzOwnQ("curl"); out.search=all.style.display===""&&$("g4wzsug").style.display==="none"; API.wzOwnQ(""); out.back=all.style.display==="none";
      /* one picked from the suggestions shows ticked in the full list too */
      const b=$("g4wzsug").querySelector(".wzex"); b.click();
      out.both=document.querySelectorAll('#g4wzsh [data-i="'+b.dataset.i+'"].on').length===2;
      API.wzOwnShut();
      API.wzOwnFill(6); const P=wzOwnL(6), names=P.map(e=>e.n);
      out.fill=P.length>=6&&new Set(names).size===names.length&&P.some(e=>e.m==="triceps")&&!P.some(e=>e.m==="quads"||e.m==="glutes")&&
        P.every(e=>e.s===3)&&P.some(e=>e.r==="8-12"&&e.rest===120)&&P.some(e=>e.r==="10-15"&&e.rest===90)&&!document.querySelector('#g4wiz .wzfill[onclick*="(6)"]');
      API.wzOwnFill(1); API.wzOwnFill(3);
      $("g4wzadd").click(); await W(80);
      const L=WZ.wkSort([6,1,3]).map(d=>store.program.find(p=>p.wd===d).label);
      out.start=L.join()==="Push,Pull,Legs"&&store.wiz&&store.wiz.own===1&&store.program.find(p=>p.wd===3).ex.some(e=>e.m==="quads");
      return out; } finally { window.setTimeout=st0; } })()`);
    t.ok("own program: the kinds for his days (3 days: Full Body, Upper/Lower/Full, Push/Pull/Legs), each day named by it", r.opts && r.names, r);
    t.ok("own program: the picker shows the day's movements first, a search looks through all", r.sug && r.search && r.back && r.both, r);
    t.ok("own program: Fill this day puts one of each movement, no doubles, nothing from other days", r.fill && r.start, r);
  }
  t.ok("a subscriber whose coach makes the program never gets the wizard",
    await a.T('mk(); delete store.wiz; store.wzBy="c"; !wzNeed()'));
  t.ok("a new subscriber gets the wizard",
    await a.T('mk(); delete store.wiz; delete store.wzBy; wzNeed()'));
  {
    /* the questions he must answer: nothing asked twice, the step line, and a closed app
       starts again at the same question (store.wzDraft), gone once the program is made */
    const r = await a.T(`(async()=>{ const st0=window.setTimeout; window.setTimeout=(f,ms,...x)=>st0(f,Math.min(+ms||0,20),...x);
      try{ const W=ms=>new Promise(r=>st0(r,ms)), idle=async()=>{ await W(30); for(let i=0;i<60&&WZS.busy;i++) await W(25); };
      const keepL=LANG; LANG="ar";
      const fresh=()=>{ mk(); delete store.wiz; delete store.wzBy; delete store.askLang; delete store.rsF; delete store.wzDraft;
        store.sex="m"; store.dietSet=1; store.diet=Object.assign(store.diet||{},{est:{sex:"m",age:30,h:177,act:1.55,lvl:"i",at:Date.now()}}); SY.at=Date.now(); };
      fresh(); const out={must:wzMust()};
      document.querySelectorAll("#g4wiz").forEach(x=>x.remove()); WZS.a=null; API.wzOpen(1); await idle();
      out.food=wzQs().indexOf("lvl")<0&&wzQs().indexOf("sex")<0&&WZS.a.lvl==="i";
      out.line=/الخطوة 2 من 2/.test($("g4wzstep").textContent)&&/فاضل/.test($("g4wzstep").textContent);
      API.wzPick("by","app"); await W(60); await idle();
      [0,1,3,4].forEach(d=>API.wzPick("wd",d)); API.wzNext(); await idle();
      out.at=wzQs()[WZS.i];
      const d=store.wzDraft; out.kept=!!d&&d.i===WZS.i&&d.from===1&&d.kL===1&&d.a.wd.length===4;
      /* the app closed and opened again */
      API.wzClose(); WZS.a=null; WZS.food=0; API.wzOpen(0); await idle();
      out.back=wzQs()[WZS.i]===out.at&&WZS.a.wd.length===4&&/كمّلنا من مكان ما وقفت/.test($("g4wzstep").textContent)&&wzQs().indexOf("lvl")<0;
      API.wzBack(); await idle(); out.backKept=store.wzDraft.i===WZS.i;
      /* made on another phone: the place goes */
      API.wzClose(); store.wiz={a:jcp(WZS.a),at:gymIso(),t:Date.now()}; wzAsk(); out.gone=!("wzDraft" in store);
      /* no step line and no draft when he opens it himself later */
      API.wzOpen(0); await idle(); out.self=$("g4wzstep").textContent===""&&!("wzDraft" in store); API.wzClose();
      /* the food questions show they are part 1 of 2 */
      fresh(); const w=document.createElement("div"); w.id="g4diet"; document.body.appendChild(w); DS.i=1; dsDraw();
      out.dsline=/الخطوة 1 من 2/.test($("g4dsstep").textContent); w.remove();
      /* the coach still sees the experience page */
      mk({acc:{mode:"view",uid:"s1",name:"Sam"}}); delete store.wiz; delete store.wzBy; store.diet=Object.assign(store.diet||{},{est:{sex:"m",age:30,lvl:"i"}});
      WZS.a=null; API.wzOpen(0); await idle(); out.coach=wzQs().indexOf("lvl")>=0&&!("wzDraft" in store); API.wzClose();
      LANG=keepL; return out; } finally { window.setTimeout=st0; } })()`);
    t.ok("wizard after the food questions: experience and sex not asked again, step line shown", r.must && r.food && r.line && r.dsline, r);
    t.ok("wizard: a closed app opens at the same question, with what he picked", r.at === "split" && r.kept && r.back && r.backKept, r);
    t.ok("wizard: the place he reached goes once the program is made; none when he opens it himself", r.gone && r.self, r);
    t.ok("wizard: the coach still sees the experience page", r.coach, r);
  }
  {
    /* 29 Dec 2026: the same program for men and women; every muscle up to the bottom of its weekly
       range within the day's size and sets; old wizard programs filled once, only by adding */
    const r = await a.T(`(()=>{ mk(); const out={}, WD={2:[0,3],3:[0,2,4],4:[0,1,3,4],5:[0,1,2,4,5],6:[0,1,2,3,4,5]};
      const ser=P=>P.days.map(d=>d.wd+":"+d.ex.map(e=>e.n+"/"+e.s+"/"+e.r).join(",")).join(";");
      const sets=P=>{ const c={}; P.days.forEach(d=>d.ex.forEach(e=>{ if(e.m!=="cardio") c[e.m]=(c[e.m]||0)+e.s; })); return c; };
      let same=true, full=true, inDay=true; const miss=[];
      ["b","i","a"].forEach(lvl=>[2,3,4,5,6].forEach(nd=>[["bal"],["glutes"],["arms","chest"]].forEach(focus=>{
        const a={sex:"m",wd:WD[nd],split:null,lvl:lvl,focus:focus,int:"m",inj:["none"]};
        WZ.opts(jcp(a),30).forEach(sp=>{ a.split=sp;
          const M=WZ.build(jcp(a),30,"hold",0), Fm=WZ.build(Object.assign(jcp(a),{sex:"f"}),30,"hold",0);
          if(ser(M)!==ser(Fm)) same=false;
          const bud=lvl==="b"?20:lvl==="a"?28:26;
          M.days.forEach(d=>{ const ds=d.ex.reduce((x,e)=>x+(e.m==="cardio"?0:e.s),0); if(ds>bud||d.ex.length>8) inDay=false; });
          if(nd>=5){ const c=sets(M), T=TARGET_LV[lvl], fm=new Set([].concat(...focus.map(f=>WZ.FOCUS_OF[f]||[])));
            MZ.forEach(m=>{ if((c[m]||0)<T[m][0]+(fm.has(m)?2:0)&&!(lvl!=="b"&&nd===5)&&!(m==="traps"&&nd===5)) { full=false; miss.push(lvl+nd+sp+m); } }); }
        }); })));
      out.same=same; out.full=full; out.inDay=inDay; out.miss=miss.slice(0,5);
      /* an old program (made before, without calves and with less chest), filled once */
      mk(); delete store.mig.fill2; const a={sex:"f",wd:[0,1,3,4],split:"UL4",lvl:"i",focus:["bal"],int:"m",inj:["none"]};
      const P=wzProg(WZ.build(jcp(a),30,"hold",0)); P.forEach(p=>{ p.ex=p.ex.filter(e=>e.m!=="calves"); });
      const ch=P.find(p=>p.ex.some(e=>e.m==="chest")); ch.ex=ch.ex.filter((e,i)=>!(e.m==="chest"&&i>0));
      store.program=P; store.progFrom=gymIso(); store.progName="برنامجي · Upper / Lower"; store.wiz={a:a,at:store.progFrom,t:Date.now()};
      const e0=P[0].ex[0]; logs(P[0].id).sessions.push({date:isoAgo(2),ex:{[e0.id]:[["40","10",""],["40","9",""],["40","8",""]]}});
      const before=JSON.stringify(store.days), ids=P.map(p=>p.ex.map(e=>e.id).join()).join(";");
      const c0=sets({days:store.program}); fill1(); const c1=sets({days:store.program});
      out.added=(c1.calves||0)>=4&&(c1.traps||0)>=4&&(c1.chest||0)>(c0.chest||0)&&!c0.calves;
      out.kept=store.program.every((p,i)=>ids.split(";")[i].split(",").every(id=>p.ex.some(e=>e.id===id)))&&JSON.stringify(store.days)===before;
      out.newOk=store.program.every(p=>p.ex.every(e=>e.id&&e.n&&e.m&&+e.s>=3&&e.r&&e.rest));
      const snap=JSON.stringify(store.program); fill1(); out.once=store.mig.fill2===1&&JSON.stringify(store.program)===snap;
      /* not his own hand-made one, not a ready one from the coach */
      mk(); delete store.mig.fill2; store.program=jcp(P); store.wiz={own:1,at:gymIso(),t:Date.now()}; store.progFrom=gymIso(); store.progName="برنامجي · Upper / Lower";
      let sn=JSON.stringify(store.program); fill1(); out.own=JSON.stringify(store.program)===sn;
      mk(); delete store.mig.fill2; store.program=jcp(P); store.wiz={a:a,at:gymIso(),t:Date.now(),by:"c"}; store.progFrom=gymIso(); store.progName="Coach plan";
      sn=JSON.stringify(store.program); fill1(); out.ready=JSON.stringify(store.program)===sn;
      return out; })()`);
    t.ok("wizard: men and women with the same answers get the same program", r.same, r);
    t.ok("wizard: on 6 days (5 for a beginner) every muscle reaches the bottom of its weekly range (traps on 6 days)", r.full, r);
    t.ok("wizard: no day past its sets (20 / 26 / 28) or 8 moves", r.inDay, r);
    t.ok("old wizard program: filled once, only by adding (calves, more chest), logged numbers and moves kept", r.added && r.kept && r.newOk && r.once, r);
    t.ok("old program fill: not a hand-made one, not a ready one from the coach", r.own && r.ready, r);
  }

  /* ---------- 3. a ready program from the coach arrives ---------- */
  {
    const r = await a.T(`(()=>{ mk(); delete store.wiz; SY.at=Date.now();
      addSess(0,isoAgo(2),[[80,8],[80,8],[80,7]]);
      const before=JSON.stringify(store.days), oldIds=store.program.map(p=>p.id).join();
      store.give={n:"Coach plan",t:Date.now(),days:[
        {id:"gA",day:"Any day",short:"Any",label:"Day A",wd:null,bench:[],ex:[{id:"gx1",n:"Leg Press",s:3,r:"10-12",m:"quads",rest:150},{id:"gx2",n:"Leg Curl",s:3,r:"10-15",m:"hams",rest:90}]},
        {id:"gB",day:"Any day",short:"Any",label:"Day B",wd:null,bench:[],ex:[{id:"gx3",n:"Machine Chest Press",s:3,r:"8-12",m:"chest",rest:150}]}]};
      giveIn();
      return {labels:store.program.map(p=>p.label).join(), gone:!store.give, by:(store.wiz||{}).by,
        kept:(store.progs||[]).some(g=>g.program.map(p=>p.id).join()===oldIds), logged:JSON.stringify(store.days)===before,
        asked:wzNeed()}; })()`);
    t.ok("coach's ready program: it takes the place of the old one", r.labels === "Day A,Day B" && r.gone, r);
    t.ok("coach's ready program: the old one is kept in the history", r.kept, r);
    t.ok("coach's ready program: logged numbers are not touched", r.logged, r);
    t.ok("coach's ready program: he is not asked to make his own", r.by === "c" && !r.asked, r);
  }
  {
    const r = await a.T(`(()=>{ mk(); SY.at=0; const ids=store.program.map(p=>p.id).join();
      store.give={n:"x",t:1,days:[{id:"z",label:"Z",ex:[{id:"q",n:"Leg Press"}]}]}; giveIn();
      return store.program.map(p=>p.id).join()===ids&&!!store.give; })()`);
    t.ok("coach's ready program: waits until the account itself was read", r);
  }

  await a.T("closeAll(); API.wzClose(); mk(); true");
  const left = await a.errors();
  t.ok("wizard: no hidden errors", !left.length, left);
};
