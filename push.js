/* Ventor - notifications on the phone, for the app, the coach page and the admin page.
   The phone registers with the notification service (a Cloudflare Worker, code in
   Apps/VENTOR-PUSH) and the service sends. Nothing here touches the log or Firebase;
   the caller is known by his own sign-in token.
   Change this file -> bump ?v= where it is loaded (the app's cache keeps it by address).
   © Tarek Selim. All rights reserved. */
(function(){
  "use strict";
  var LS="vpush";                 /* this phone only: {uid, sig, at} while it is on */
  var get=function(){ try{ return JSON.parse(localStorage.getItem(LS)||"null"); }catch(e){ return null; } };
  var set=function(o){ try{ if(o) localStorage.setItem(LS,JSON.stringify(o)); else localStorage.removeItem(LS); }catch(e){} };
  var unb=function(s){ var b=atob(s.replace(/-/g,"+").replace(/_/g,"/")), a=new Uint8Array(b.length); for(var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return a; };
  var b64=function(b){ var s=""; new Uint8Array(b).forEach(function(x){ s+=String.fromCharCode(x); }); return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); };
  var VP={
    URL:"https://ventor-push.tarekselim589.workers.dev",                       /* the service's address; empty = the whole feature is hidden */
    KEY:"BM1IXCFmugcPmI10CzaeTK47HbQv46EI59XPnJP8sN4VloqBU0sB11SJgyW6jQvqbvsl-RkFiAtmGmN88VyUzSw",                       /* its public key */
    OPEN:true,                    /* false: only the owner (and TRY) can turn it on. true: every subscriber */
    TRY:[],                       /* account UIDs that may try it before it opens */
    tok:null,                     /* set by each page: () -> promise of the sign-in token */
    ready:function(){ return !!(VP.URL&&VP.KEY&&VP.tok); },
    can:function(){ return "serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window; },
    denied:function(){ return "Notification" in window&&Notification.permission==="denied"; },
    uid:function(){ var o=get(); return o?o.uid:null; },
    on:function(uid){ return !!uid&&VP.uid()===uid&&"Notification" in window&&Notification.permission==="granted"; },
    call:function(path,body){
      if(!VP.ready()) return Promise.reject(new Error("off"));
      return VP.tok().then(function(t){ return fetch(VP.URL+path,{method:"POST",keepalive:true,headers:{"Content-Type":"application/json",Authorization:"Bearer "+t},body:JSON.stringify(body||{})}); })
        .then(function(r){ return r.json().then(function(o){ if(!r.ok) throw new Error(o.e||r.status); return o; }); });
    },
    sub:async function(){
      var g=await navigator.serviceWorker.ready;
      var s=await g.pushManager.getSubscription(), o={userVisibleOnly:true,applicationServerKey:unb(VP.KEY)};
      /* made with another key: useless now */
      if(s&&s.options&&s.options.applicationServerKey&&b64(s.options.applicationServerKey)!==VP.KEY){ await s.unsubscribe(); s=null; }
      return s||g.pushManager.subscribe(o);
    },
    send:async function(uid,info,hi){
      var j=(await VP.sub()).toJSON();
      var b=Object.assign({ep:j.endpoint,p256:j.keys.p256dh,au:j.keys.auth},info);
      await VP.call("/sub",hi?Object.assign({hi:1},b):b);
      set({uid:uid,sig:JSON.stringify(b),at:Date.now()});
    },
    /* from a tap, nothing before the question: iPhone only asks inside the tap itself.
       -> "on", "denied", "later" (closed the question), "none" (this phone cannot) */
    turnOn:async function(uid,info){
      if(!VP.can()) return "none";
      var p=await Notification.requestPermission();
      if(p!=="granted") return p==="denied"?"denied":"later";
      /* the copy running may be older than notifications: take the new one first */
      try{ var g=await navigator.serviceWorker.getRegistration(); if(g) await g.update(); }catch(e){}
      await VP.send(uid,info,true);
      return "on";
    },
    /* on every use: at most twice a day, unless something it needs changed */
    sync:async function(uid,info){
      var o=get(); if(!o||!VP.can()) return;
      /* another account on this phone now: the old one must not be heard here */
      if(o.uid!==uid) return VP.drop();
      if(Notification.permission!=="granted") return;
      var j=(await VP.sub()).toJSON(), b=Object.assign({ep:j.endpoint,p256:j.keys.p256dh,au:j.keys.auth},info);
      if(o.sig===JSON.stringify(b)&&Date.now()-o.at<12*36e5) return;
      await VP.send(uid,info);
    },
    /* the phone's side alone; the service forgets it at the first try after */
    drop:async function(){
      set(null);
      if(!VP.can()) return null;
      var g=await navigator.serviceWorker.getRegistration(), s=g&&await g.pushManager.getSubscription();
      if(!s) return null;
      var ep=s.endpoint; await s.unsubscribe(); return ep;
    },
    turnOff:async function(){ var ep=await VP.drop(); if(ep) await VP.call("/off",{ep:ep}); }
  };
  window.VP=VP;
})();
