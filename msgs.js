/* Ventor - messages to one subscriber, for the coach page and the admin page.
   They live in his log (store.msgs: [{id,n,at}], the last 20) and he reads them from
   the bell; store.msgSeen is the newest one he has seen. A message is never changed
   after it is sent, only removed, so two sides can never disagree about it.
   The phone notification goes out after the message is saved (push.js).
   Change this file -> bump ?v= where it is loaded (the app's cache keeps it by address).
   © Tarek Selim. All rights reserved. */
(function(){
  "use strict";
  var AR=false; try{ AR=localStorage.getItem("ventor.lang")==="ar"; }catch(e){}
  var t=function(en,ar){ return AR?ar:en; };
  var KEEP=20, MAX=500;
  var esc=function(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var list=function(o){ return (Array.isArray(o&&o.msgs)?o.msgs:[]).filter(function(m){ return m&&typeof m==="object"&&m.id&&String(m.n||"").trim(); }); };
  var when=function(at){ return new Date(+at||0).toLocaleString(AR?"ar-EG-u-nu-latn":"en-GB",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}); };
  function add(o,id,text){
    var L=list(o), last=L.reduce(function(a,m){ return Math.max(a,+m.at||0); },+o.msgSeen||0);
    /* always later than what he has seen, whatever this computer's clock says */
    L.push({id:id,n:text,at:Math.max(Date.now(),last+1)});
    o.msgs=L.sort(function(a,b){ return a.at-b.at; }).slice(-KEEP);
  }
  function del(o,id){ var L=list(o).filter(function(m){ return m.id!==id; }); if(L.length) o.msgs=L; else delete o.msgs; }

  /* pn: the card's panel. x.where() -> {path,data}; x.edit(path,base,fn) changes the log in
     one step (a Firestore transaction) and gives it back */
  function open(pn,x){
    var o=null, w=null;
    pn.innerHTML='<label>'+t("Message to ","رسالة لـ ")+'<b>'+esc(x.name||"")+'</b><textarea data-m="t" maxlength="'+MAX+'"></textarea></label>'+
      '<div style="margin-top:10px"><button class="go" data-m="send" style="width:100%">🔔 '+t("Send","ابعت")+'</button></div>'+
      '<p class="msg" data-m="say">'+t("It rings on their phone and stays in the bell.","بتوصله إشعار على الموبايل، وبتفضل عنده في الجرس.")+'</p><div data-m="list"></div>';
    var q=function(k){ return pn.querySelector('[data-m="'+k+'"]'); };
    var ta=q("t"), b=q("send"), sy=q("say"), li=q("list");
    ta.style.cssText="width:100%;min-height:80px;margin-top:4px;font-size:16px;font-family:inherit;padding:10px 11px;border-radius:10px;border:1px solid var(--line);background:var(--deep);color:var(--chalk);resize:vertical";
    ta.dir="auto";
    var say=function(m,c){ sy.className="msg"+(c?" "+c:""); sy.textContent=m; };
    var paint=function(){
      var L=list(o).slice().sort(function(a,z){ return z.at-a.at; }), seen=+(o&&o.msgSeen)||0;
      li.innerHTML=L.map(function(m){ return '<div data-id="'+esc(m.id)+'" style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);margin-top:10px">'+
        '<div style="flex:1;min-width:0"><div dir="auto" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px">'+esc(m.n)+'</div>'+
        '<small style="color:var(--muted)">'+esc(when(m.at))+' · '+(+m.at<=seen?t("Read ✓","قراها ✓"):t("Not read yet","لسه مقراهاش"))+'</small></div>'+
        '<button class="danger" data-del="1" style="flex:0 0 auto">'+t("Delete","امسح")+'</button></div>'; }).join("");
    };
    var none=t("Nothing is saved for them yet. Send it after they open the app once.","لسه مفيش بيانات ليه. ابعتله بعد ما يفتح التطبيق أول مرة.");
    var look=function(){ return Promise.resolve().then(x.where).then(function(r){ w=r; var s=r&&r.data&&r.data.s; if(!s) throw new Error("nolog"); o=JSON.parse(s); return o; }); };
    var why=function(e){ return e&&e.message==="nolog"?none:t("Did not work. Check your internet.","منفعتش. شوف النت."); };
    look().then(paint,function(e){ say(why(e),"err"); });
    b.onclick=function(){
      var text=ta.value.trim().slice(0,MAX); if(!text) return say(t("Write the message first.","اكتب الرسالة الأول."),"err");
      var id="m"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      b.disabled=true; say(t("Sending…","بتتبعت…"));
      look().then(function(){ return x.edit(w.path,w.data.s,function(k){ add(k,id,text); }); }).then(function(k){
        o=k; ta.value=""; paint(); b.disabled=false;
        var bell=t("Saved in their bell ✓ ","وصلت الجرس عنده ✓ ");
        if(!window.VP||!VP.ready()) return say(bell,"ok");
        return VP.call("/msg",{uid:x.uid,text:text,id:id}).then(function(r){
          say(bell+(+r.n>0?t("and rang on their phone.","ووصلتله إشعار على الموبايل."):t("Their phone notifications are off.","بس مش مشغّل إشعارات الموبايل.")),"ok");
        },function(){ say(bell+t("The phone notification did not go out.","بس إشعار الموبايل ماخرجش."),"ok"); });
      }).catch(function(e){ b.disabled=false; say(why(e),"err"); });
    };
    li.onclick=function(e){
      var d=e.target.closest("[data-del]"); if(!d||d.disabled) return;
      if(d.getAttribute("data-arm")!=="1"){ d.setAttribute("data-arm","1"); d.textContent=t("Sure?","متأكد؟");
        setTimeout(function(){ d.removeAttribute("data-arm"); if(!d.disabled) d.textContent=t("Delete","امسح"); },3500); return; }
      var id=d.closest("[data-id]").getAttribute("data-id"); d.disabled=true;
      look().then(function(){ return x.edit(w.path,w.data.s,function(k){ del(k,id); }); })
        .then(function(k){ o=k; paint(); say(t("Deleted from their bell.","اتمسحت من الجرس عنده."),"ok"); })
        .catch(function(e2){ d.disabled=false; d.textContent=t("Delete","امسح"); say(why(e2),"err"); });
    };
  }
  window.MSGS={open:open,add:add,del:del,list:list};
})();
