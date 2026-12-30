/* Ventor - how each subscriber is doing, for the coach page and the admin page.
   It only reads: the same log those pages already open, nothing is written.
   Change this file -> bump ?v= where it is loaded (the app's cache keeps it by address).
   © Tarek Selim. All rights reserved. */
(function(){
  "use strict";
  var AR=false; try{ AR=localStorage.getItem("ventor.lang")==="ar"; }catch(e){}
  var t=function(en,ar){ return AR?ar:en; };
  var DAY=864e5;
  var esc=function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var p2=function(n){ return String(n).padStart(2,"0"); };
  /* a training day runs 5am to 5am, as in the app */
  var iso=function(ms){ var d=new Date(ms); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); };
  var today=function(){ return iso(Date.now()-5*36e5); };
  var back=function(n){ var d=new Date(today()+"T12:00:00"); d.setDate(d.getDate()-n); return iso(+d); };
  var gap=function(d){ return Math.round((new Date(today()+"T12:00:00")-new Date(d+"T12:00:00"))/DAY); };
  var isDay=function(d){ return typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d); };
  var full=function(x){ return Array.isArray(x)&&x[0]!==""&&x[0]!=null&&x[1]!==""&&x[1]!=null; };
  var avg=function(a){ return a.length?a.reduce(function(x,y){ return x+y; },0)/a.length:null; };
  var r1=function(n){ return Math.round(n*10)/10; };

  /* the days one closed food record covers, as eatDates in index.html: its own date, and any
     other it ran at least six hours into */
  function eatDates(x){
    var out=[x.d], a=+x.start, b=+x.end, H=36e5, seen={}, t;
    if(!(a>0)||!(b>a)) return out;
    b=Math.min(b,a+60*DAY);
    for(t=a-5*H;t<b-5*H;t+=H){ var d=iso(t); seen[d]=(seen[d]||0)+1; }
    Object.keys(seen).forEach(function(d){ if(d!==x.d&&seen[d]>=6) out.push(d); });
    return out;
  }
  /* ---- exercises whose last three sessions did not move ----
     The same count the client sees on his Home (stallList in index.html): any change there
     goes here too, and tests/app.test.js compares the two. BW = the library's body weight ones. */
  var BW=["push-up","dips (chest)","pull-up","chin-up","back extension","bench dips","crunch","captain's chair knee","lying leg raise","plank","ab wheel rollout","russian twist","side plank","bench knee tuck","flutter kicks","stability ball pass","bird dog plank","roman chair side bend"];
  function key(n){ return String(n||"").toLowerCase().replace(/\s+/g," ").trim(); }
  function kind(e){
    if(e.m==="cardio") return "cardio";
    var n=String(e.n||""), bw=BW.indexOf(key(n))>=0;
    var hold=/^(?!.*bird dog).*\bplank\b|\bwall[- ]sit\b|\bdead hang\b|\bhollow hold\b|\bl-sit\b|بلانك/i.test(n);
    if(e.tm===1) return "hold";
    if(e.tm===0&&hold) return bw?"bw":"load";
    return /\bassist|بمساعدة|العقلة بالجهاز|عقلة بالجهاز/i.test(n)?"assist":hold?"hold":bw?"bw":"load";
  }
  function stalls(S){
    var d=S.deload, D=S.days&&typeof S.days==="object"?S.days:{}, out=[];
    /* a lighter week is on, or ended less than three weeks ago: his Home is quiet about it too */
    if(d&&isDay(d.to)&&gap(d.to)<=21) return out;
    var W=(Array.isArray(S.weights)?S.weights:[]).filter(function(w){ return w&&isFinite(+w.v); }).slice().sort(function(a,b){ return a.d<b.d?-1:1; });
    var B=W.length&&+W[W.length-1].v||75;
    (Array.isArray(S.program)?S.program:[]).forEach(function(p){ ((p&&p.ex)||[]).forEach(function(e){
      if(!e||!e.id) return;
      var k=kind(e), L=((D[p.id]||{}).sessions)||[], z=0, n=0, R=[]; if(k==="cardio") return;
      L.forEach(function(s){ ((s&&s.ex&&s.ex[e.id])||[]).forEach(function(x){ if(full(x)){ n++; if(+x[0]===0) z++; } }); });
      var body=k!=="assist"&&k!=="hold"&&(k==="bw"?z>0:z*2>n);
      L.forEach(function(s){
        if(!s||!isDay(s.date)||!s.ex||(isDay(e.fr)&&s.date<e.fr)||(s.dl&&Array.isArray(s.dl.x)&&s.dl.x.indexOf(e.id)>=0)) return;
        var best=null;
        (s.ex[e.id]||[]).forEach(function(x){
          if(!full(x)) return; var w=+x[0], r=+x[1]; if(!isFinite(w)||!isFinite(r)) return;
          var v=k==="assist"?Math.max(5,B-w)*(1+r/30):k==="hold"?(r>0?r*(1+w/B):null):body?(B+w)*(1+r/30):w?w*(1+r/30):null;
          if(v!==null&&(best===null||v>best)) best=v;
        });
        if(best!==null) R.push(best);
      });
      R=R.slice(-3);
      if(R.length===3&&R[2]<=R[0]+0.05) out.push(String(e.n||""));
    }); });
    return out;
  }

  /* everything the card says, out of one log */
  function read(S){
    var o={days:0,plan:0,last:null,kg:null,dkg:null,wAgo:null,food:0,kcal:null,goalK:null,foodAgo:null,goal:"lose",why:[],note:null};
    if(!S||typeof S!=="object") return null;
    var prog=(Array.isArray(S.program)?S.program:[]).filter(function(p){ return p&&Array.isArray(p.ex)&&p.ex.length; });
    var fixed=prog.filter(function(p){ return p.wd!==null&&p.wd!==undefined&&p.wd!==""; });
    o.plan=(fixed.length||prog.length)||0;
    var seen={}, first=null, from=back(6), D=S.days&&typeof S.days==="object"?S.days:{};
    Object.keys(D).forEach(function(k){ ((D[k]&&D[k].sessions)||[]).forEach(function(s){
      if(!s||!isDay(s.date)||!s.ex) return;
      if(!Object.keys(s.ex).some(function(e){ return (s.ex[e]||[]).some(full); })) return;
      if(!o.last||s.date>o.last) o.last=s.date;
      if(!first||s.date<first) first=s.date;
      if(s.date>=from) seen[s.date]=1; }); });
    o.days=Object.keys(seen).length;
    o.ago=o.last?Math.max(0,gap(o.last)):null;

    /* weight: this week's average against four weeks ago (two at the least) */
    var W=(Array.isArray(S.weights)?S.weights:[]).filter(function(w){ return w&&isDay(w.d)&&isFinite(+w.v)&&+w.v>0; })
      .sort(function(a,b){ return a.d<b.d?-1:1; });
    if(W.length){
      var L=W[W.length-1]; o.kg=+L.v; o.wAgo=Math.max(0,gap(L.d));
      var lt=new Date(L.d+"T12:00:00"), near=[], old=[];
      W.forEach(function(w){ var g=Math.round((lt-new Date(w.d+"T12:00:00"))/DAY); if(g<7) near.push(+w.v); else if(g>=21&&g<=35) old.push(+w.v); });
      o.span=28;
      if(!old.length){ W.forEach(function(w){ var g=Math.round((lt-new Date(w.d+"T12:00:00"))/DAY); if(g>=14&&g<21) old.push(+w.v); }); o.span=17; }
      if(old.length) o.dkg=r1(avg(near)-avg(old));
    }

    /* food: the closed days of the last seven */
    var g=S.diet&&typeof S.diet==="object"?S.diet:{};
    o.goal=g.goal==="gain"||g.goal==="hold"||g.goal==="recomp"?g.goal:"lose";
    o.goalK=+g.k>0?Math.round(+g.k):null;
    var E={}, M={}, lastE=null;
    (Array.isArray(S.eatLog)?S.eatLog:[]).forEach(function(x){
      if(!x||!isDay(x.d)||!Array.isArray(x.rows)||!x.rows.length) return;
      if(!lastE||x.d>lastE) lastE=x.d;
      /* a day he closed saying food was missing (x.part in index.html) is not an average */
      var ds=eatDates(x), k=x.rows.reduce(function(a,r){ return a+(+(r&&r.k)||0); },0);
      ds.forEach(function(d){ if(d<back(7)) return; if(x.part) M[d]=1; else E[d]=(E[d]||0)+k/ds.length; });
    });
    Object.keys(M).forEach(function(d){ delete E[d]; });
    var open=S.eatNow&&Array.isArray(S.eatNow.rows)&&S.eatNow.rows.length&&Date.now()-(+S.eatNow.start||0)<2*DAY;
    var ks=Object.keys(E);
    o.food=Math.min(7,ks.length);
    o.kcal=ks.length?Math.round(avg(ks.map(function(d){ return E[d]; }))):null;
    o.foodAgo=open?0:lastE?Math.max(0,gap(lastE)):null;

    o.st=stalls(S);
    var c=S.cnote; if(c&&typeof c==="object"&&String(c.n||"").trim()) o.note=c.seen?"seen":"new";

    /* the weekly report suggests a new target and his coach makes his program: it waits
       for the coach (store.wrep in index.html; yes or no is given from the bell there) */
    var R=(Array.isArray(S.wrep)?S.wrep:[]).filter(function(r){ return r&&isDay(r.d); }).sort(function(a,b){ return a.d<b.d?-1:1; }).pop();
    if(S.wzBy==="c"&&R&&R.sg&&typeof R.sg==="object"&&!R.sg.no&&!R.act&&gap(R.d)<=14&&o.goalK===Math.round(+R.sg.now)&&+R.sg.k>0) o.sug={now:Math.round(+R.sg.now),k:Math.round(+R.sg.k)};

    /* who needs a word, and why */
    var w=o.why;
    if(o.ago===null) w.push(t("has not trained yet","لسه مبدأش تمرين"));
    else if(o.ago>=7) w.push(t("no training for "+o.ago+" days","مش بيتمرن من "+o.ago+" يوم"));
    else if(o.plan>=2&&o.days<o.plan/2&&first<from) w.push(t("trained "+o.days+" of "+o.plan+" days","اتمرن "+o.days+" من "+o.plan+" أيام"));
    /* the 50+ health program: he said it is hard, in the last two weeks (store.hl in index.html) */
    var hl=S.hl; if(hl&&typeof hl==="object"&&+hl.v===-1&&hl.by!=="c"&&hl.p===S.progFrom&&isDay(hl.at)&&hl.at>=back(14)) w.push(t("said the program is hard","قال إن البرنامج صعب عليه"));
    if(o.dkg!==null&&o.wAgo<=14){
      if(o.goal==="lose"&&o.dkg>=0.5) w.push(t("weight going up while cutting","وزنه بيزيد وهو بينشف"));
      else if(o.goal==="gain"&&o.dkg<=-0.3) w.push(t("weight going down while building","وزنه بينزل وهو بيضخم"));
      else if(o.goal==="hold"&&Math.abs(o.dkg)>=1.5) w.push(t("weight moved while holding","وزنه اتحرك وهو عايز يثبت"));
      /* losing fat and building muscle: a flat scale is the plan, only a big move is news */
      else if(o.goal==="recomp"&&Math.abs(o.dkg)>=1.5) w.push(t("weight moved a lot during recomp","وزنه اتحرك كتير وهو بينشف ويبني عضل"));
    }
    if(o.foodAgo!==null&&o.foodAgo>=5&&o.foodAgo<=60) w.push(t("stopped logging food "+o.foodAgo+" days ago","بطّل يسجّل أكله من "+o.foodAgo+" يوم"));
    else if(o.food>=3&&o.goalK&&(o.goal==="lose"||o.goal==="recomp")&&o.kcal>o.goalK+300) w.push(t("eating "+(o.kcal-o.goalK)+" over target","بياكل "+(o.kcal-o.goalK)+" فوق هدفه"));
    return o;
  }

  var n=function(x){ return '<bdi dir="ltr">'+esc(x)+'</bdi>'; };
  function line(o){
    var b=[];
    b.push("🏋️ "+(o.ago===null?t("no training yet","لسه مفيش تمرين")
      :n(o.days+(o.plan?"/"+o.plan:""))+t(" this week"," الأسبوع ده")+" · "+(o.ago===0?t("trained today","اتمرن النهارده"):o.ago===1?t("last time yesterday","آخر مرة امبارح"):t("last time ","آخر مرة من ")+o.ago+t(" days ago"," يوم"))));
    b.push("⚖️ "+(o.kg===null?t("no weigh-ins","مفيش وزن متسجل")
      :n(r1(o.kg))+t(" kg"," كيلو")+(o.dkg===null?"":" · "+n((o.dkg>0?"+":"")+o.dkg)+t(" in "+Math.round(o.span/7)+" weeks"," في "+Math.round(o.span/7)+" أسابيع"))+(o.wAgo>=10?" · "+t("weighed "+o.wAgo+" days ago","اتوزن من "+o.wAgo+" يوم"):"")));
    b.push("🍽️ "+(o.kcal===null?t("no food logged this week","مسجلش أكل الأسبوع ده")
      :n(o.food+"/7")+t(" days logged"," أيام متسجلة")+" · "+n(o.kcal)+(o.goalK?t(" of "," من ")+n(o.goalK):"")+t(" kcal"," سعر")));
    if(o.st&&o.st.length) b.push("🌙 "+(o.st.length===1?t("1 exercise stalled: ","تمرين واقف: "):o.st.length+t(" exercises stalled: "," تمارين واقفة: "))+
      o.st.slice(0,3).map(n).join(t(", ","، "))+(o.st.length>3?t(" and "+(o.st.length-3)+" more"," و"+(o.st.length-3)+" كمان"):""));
    if(o.sug) b.push("💡 "+t("Weekly report suggests ","تقرير الأسبوع بيقترح ")+n(o.sug.k)+t(" kcal instead of "," سعر بدل ")+n(o.sug.now)+t(": open their account and tap the bell 🔔","، افتح حسابه ودوس على الجرس 🔔"));
    if(o.note) b.push("💬 "+(o.note==="seen"?t("your note was read","قرا رسالتك"):t("your note is not read yet","لسه مقراش رسالتك")));
    return (o.why.length?'<div class="flwhy">📞 '+esc(t("Talk to them: ","كلّمه: ")+o.why.join(t(", ","، ")))+'</div>':'')+b.join("<br>");
  }

  var C={}, USERS=[];                        /* uid -> {at, o} or {at, err} */
  function paint(){
    document.querySelectorAll(".flw[data-flw]").forEach(function(el){
      var c=C[el.getAttribute("data-flw")];
      el.innerHTML=!c?t("Loading…","بيحمّل…"):c.err?t("Could not read the log.","مقدرتش أقرا السجل."):c.o?line(c.o):t("No log yet.","لسه مفيش سجل.");
      el.classList.toggle("call",!!(c&&c.o&&c.o.why.length));
    });
    var top=document.getElementById("flwTop"); if(!top) return;
    var L=USERS.filter(function(u){ var c=C[u.uid]; return c&&c.o&&c.o.why.length; });
    var left=USERS.filter(function(u){ return !C[u.uid]; }).length;
    var bad=USERS.filter(function(u){ return C[u.uid]&&C[u.uid].err; }).length;
    top.hidden=!USERS.length;
    top.innerHTML='<b>'+(left?t("Checking… ","بيراجع… ")+n((USERS.length-left)+"/"+USERS.length)
      :L.length?"📞 "+t("Talk to these","كلّم دول")+" ("+L.length+")":bad?t("Nobody to call so far","مفيش حد محتاج كلام لحد دلوقتي"):"✓ "+t("Everyone is on track","كله ماشي تمام"))+'</b>'+
      (bad&&!left?'<div>'+t("Could not read: ","مقدرتش أقرا: ")+bad+'</div>':'')+
      L.map(function(u){ return '<div><a href="index.html?as='+encodeURIComponent(u.uid)+'">'+esc(u.name||t("(no name)","(من غير اسم)"))+'</a> · '+esc(C[u.uid].o.why.join(t(", ","، ")))+'</div>'; }).join("");
  }
  /* users: [{uid,name}]; where(uid) -> {data:{s}}; four at a time, kept for five minutes */
  function run(users,where){
    USERS=users; paint();
    var q=users.filter(function(u){ var c=C[u.uid]; return !c||c.err||Date.now()-c.at>3e5; }), on=0;
    (function next(){
      while(on<4&&q.length){ (function(u){
        on++;
        Promise.resolve().then(function(){ return where(u.uid); }).then(function(w){
          var s=w&&w.data&&w.data.s;
          C[u.uid]={at:Date.now(),o:s?read(JSON.parse(s)):null};
        }).catch(function(){ C[u.uid]={at:Date.now(),err:1}; }).then(function(){ on--; paint(); next(); });
      })(q.shift()); }
    })();
  }
  var st=document.createElement("style");
  st.textContent=".flw{margin:9px 0 0;padding:9px 11px;border-radius:10px;background:rgba(0,0,0,.16);font-size:13px;line-height:1.75;color:#D6E4EB}"+
    ".flw.call{background:rgba(236,176,83,.1);box-shadow:inset 0 0 0 1px rgba(236,176,83,.4)}.flwhy{color:#FFE0A3;font-weight:700}"+
    "#flwTop{margin:12px 0 4px;padding:12px 14px;border-radius:12px;border:1px solid #386E88;background:rgba(0,0,0,.14);font-size:13.5px;line-height:1.8}"+
    "#flwTop a{color:#4CDCD6;font-weight:700;text-decoration:none}";
  document.head.appendChild(st);
  window.FLW={run:run,paint:paint,read:read,box:function(uid){ return '<div class="flw" data-flw="'+esc(uid)+'"></div>'; }};
})();
