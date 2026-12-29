/* GYM — كاش علشان التطبيق يفتح بسرعة حتى مع نت ضعيف.
   يترفع في نفس الفولدر اللي فيه index.html. */
const PREFIX = "gym";
const V = PREFIX + "-v1";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./favicon-32.png"];
const FBV = "https://www.gstatic.com/firebasejs/10.12.2/";
const FBMODS = [FBV + "firebase-app.js", FBV + "firebase-auth.js", FBV + "firebase-firestore.js"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(V)
      .then(c => Promise.all(
        CORE.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {}))
          .concat(FBMODS.map(u => c.add(u).catch(() => {})))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      // يمسح بس كاشات التطبيق ده — باقي التطبيقات على نفس الدومين ماتتلمسش
      .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX + "-") && k !== V).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// الدخول وفايرستور لازم يروحوا للنت على طول — مالهمش كاش
const LIVE = /identitytoolkit|securetoken|firestore\.googleapis|firebaseinstallations|google-analytics|googleapis\.com\/(?!css)/;

/* الإشعارات: بتيجي من خدمة Cloudflare (الكود في Apps/VENTOR-PUSH).
   لازم كل إشعار يظهر، وإلا الموبايل بيقفلها لوحده. */
self.addEventListener("push", e => {
  let n = {}; try { n = e.data.json() || {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(String(n.t || "Ventor"), {
    body: String(n.b || ""), icon: "icon-192.png?v=2", tag: String(n.g || "ventor"), renotify: true, dir: "auto",
    data: { o: n.o === "bell" || n.o === "admin" ? n.o : "home" }
  }));
});
// دوسة على الإشعار: ترجع للتطبيق المفتوح، أو تفتحه. صفحات الأدمن والكوتش وحساب مشترك مفتوح مابتتلمسش
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const o = (e.notification.data && e.notification.data.o) || "home";
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // إشعار الاشتراكات لصاحب التطبيق: يفتح صفحة الأدمن
    if (o === "admin") {
      const ad = all.find(c => new URL(c.url).pathname === new URL("admin.html", self.registration.scope).pathname);
      if (ad) { try { await ad.focus(); return; } catch (x) {} }
      await self.clients.openWindow("./admin.html"); return;
    }
    const app = all.find(c => { const u = new URL(c.url);
      return u.href.startsWith(self.registration.scope) && /\/(index\.html)?$/.test(u.pathname) && !u.searchParams.has("as") && !u.searchParams.has("tpl"); });
    if (app) { try { await app.focus(); app.postMessage({ ntf: o }); return; } catch (x) {} }
    await self.clients.openWindow("./?ntf=" + o);
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (LIVE.test(req.url)) return;

  // أي صفحة تانية (زي admin.html) تروح للنت على طول — مش بتتبدل بالتطبيق
  if (req.mode === "navigate" && !/\/(index\.html)?$/.test(new URL(req.url).pathname)) return;

  // صفحة التطبيق: يفتح من الكاش على طول، ويجيب آخر نسخة من النت في الخلفية (تظهر المرة الجاية)
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      const cache = await caches.open(V);
      const cached = await cache.match("./index.html");
      const net = fetch(req.url, { cache: "no-cache" }).then(r => {
        if (r && r.ok && !r.redirected) cache.put("./index.html", r.clone()).catch(() => {});
        return r;
      });
      e.waitUntil(net.catch(() => {}));
      if (!cached) return fetch(req);
      return cached;
    })());
    return;
  }

  // التطبيق فضل مفتوح ورجعله: بيسأل النت عن آخر نسخة، وتتحفظ عشان شريط «حدّث» يظهر
  if (req.cache === "no-cache" && req.url === self.registration.scope) {
    e.respondWith(fetch(req).then(async r => {
      if (r.ok && !r.redirected) await caches.open(V).then(c => c.put("./index.html", r.clone())).catch(() => {});
      return r;
    }));
    return;
  }

  // باقي الملفات (فايربيز، الأيقونات...): الكاش الأول وبعدين النت
  e.respondWith(
    caches.open(V).then(c => c.match(req, { ignoreVary: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(r => {
        if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone()).catch(() => {});
        return r;
      });
    }))
  );
});
