/* Family password: decrypts js/data.enc.js (PBKDF2-SHA256 -> AES-256-GCM), then boots the app.
   The derived key is remembered on this device so people only type the password once. */
(function () {
  "use strict";
  var enc = window.PH_ENC, STORE = "ph.k";
  var form = document.getElementById("gate-form"), input = document.getElementById("gate-pw");
  var msg = document.getElementById("gate-msg"), fields = document.getElementById("gate-fields");
  var subtle = window.crypto && window.crypto.subtle;
  function b64d(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function b64e(buf) { var a = new Uint8Array(buf), s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function derive(pw) {
    return subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return subtle.deriveKey({ name: "PBKDF2", salt: b64d(enc.salt), iterations: enc.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
    });
  }
  function unlock(key) {
    return subtle.decrypt({ name: "AES-GCM", iv: b64d(enc.iv) }, key, b64d(enc.ct)).then(function (buf) { return new TextDecoder().decode(buf); });
  }
  function boot(code) {
    (new Function(code))();
    document.body.classList.remove("locked");
    var g = document.getElementById("gate"); if (g) g.parentNode.removeChild(g);
    window.PH_BOOT();
  }
  function remember(key) {
    subtle.exportKey("raw", key).then(function (raw) { try { localStorage.setItem(STORE, JSON.stringify({ salt: enc.salt, k: b64e(raw) })); } catch (e) {} }, function () {});
  }
  if (!enc || !subtle) { msg.textContent = "This browser can't open the app. Try Safari or Chrome."; fields.hidden = true; return; }
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) {}
  if (saved && saved.salt === enc.salt) {
    subtle.importKey("raw", b64d(saved.k), "AES-GCM", true, ["decrypt"]).then(unlock).then(boot, function () {
      try { localStorage.removeItem(STORE); } catch (e) {}
      input.focus();
    });
  } else {
    setTimeout(function () { input.focus(); }, 50);
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = input.value.trim().toLowerCase();
    if (!pw) return;
    msg.textContent = "Opening…";
    derive(pw).then(function (key) {
      return unlock(key).then(function (code) { remember(key); msg.textContent = ""; boot(code); });
    }).catch(function () { msg.textContent = "That's not it. Try again, or ask Rami."; input.select(); });
  });
})();
