/* «Make me a program» (WZ.build and its screens), and a coach's ready program
   arriving in the app (giveIn). Runs in the same test copy of index.html as
   app.test.js, after it (window.mk is already there). */

/* What each injury rules out, as agreed (2026-12-23). The test keeps its own copy:
   the app may add to its list, but nothing here may ever come back for that injury. */
const NO_FIXED = {
  knee: ["Back Squat", "Front Squat", "Narrow Hack Squat", "Smith Squat", "Goblet Squat", "Landmine Squat", "Dumbbell Sumo Squat", "Bulgarian Split Squat", "Walking Lunge", "Step-up", "Leg Extension"],
  back: ["Romanian Deadlift", "Dumbbell RDL", "Barbell Row", "T-Bar Row", "Back Squat", "Front Squat", "Deadlift", "One-Arm Dumbbell Row", "Barbell Overhead Press", "Goblet Squat"],
  shoulder: ["Barbell Overhead Press", "Seated Dumbbell Press", "Smith Shoulder Press", "Machine Shoulder Press", "Arnold Press", "Pull-up", "Wide Grip Pull-up / Lat Pulldown", "Upright Row", "Dips (Machine)", "Dips (Chest)", "Flat Bench Press", "Incline Bench Press", "Skull Crusher", "Close Grip Bench Press"],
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
      if(!health){ const walks=P.days.filter(d=>d.ex.some(e=>e.n==="Incline Treadmill Walk")).length;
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
      if(k==="sex") API.wzPick("sex","m");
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
      /sex>wdays>lvl>split>focus>int>inj>sum>prev/.test(r.seen), r);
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
  t.ok("a subscriber whose coach makes the program never gets the wizard",
    await a.T('mk(); delete store.wiz; store.wzBy="c"; !wzNeed()'));
  t.ok("a new subscriber gets the wizard",
    await a.T('mk(); delete store.wiz; delete store.wzBy; wzNeed()'));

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
