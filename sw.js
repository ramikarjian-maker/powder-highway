/* Powder Highway offline support.
   - The app itself: network first (so updates show up right away), falling back to the last copy on the phone
     when there's no signal or the network takes more than a few seconds.
   - Radio episodes (radio/*.bin, encrypted): served from the phone if saved. The app decides what gets saved.
   - Firestore and everything else go straight to the network. */
var SHELL = "ph-shell-v1", RADIO = "ph-radio-v1";
var CORE = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(function (c) { return c.addAll(CORE); }).catch(function () {}));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("ph-") === 0 && k !== SHELL && k !== RADIO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, wait) {
  return caches.open(SHELL).then(function (c) {
    var net = fetch(req).then(function (res) {
      if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone()).catch(function () {});
      return res;
    });
    var slow = new Promise(function (r) { setTimeout(r, wait); }).then(function () {
      return c.match(req).then(function (hit) { return hit || net; });
    });
    return Promise.race([net, slow]).catch(function () {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return c.match("index.html").then(function (i) { return i || c.match("./"); });
        return Response.error();
      });
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var same = url.origin === self.location.origin;
  if (same && url.pathname.indexOf("/radio/") >= 0) {
    e.respondWith(caches.open(RADIO).then(function (c) { return c.match(req); }).then(function (hit) { return hit || fetch(req); }));
    return;
  }
  var fonts = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  var firebaseSdk = url.hostname === "www.gstatic.com" && url.pathname.indexOf("/firebasejs/") === 0;
  if (!same && !fonts && !firebaseSdk) return;
  e.respondWith(networkFirst(req, same ? 4000 : 6000));
});
