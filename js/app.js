/* Powder Highway family app. Plain JS, no build step. Trip data lives in data.js; snow in snow.json (Snow desk). */
window.PH_BOOT = function () {
  "use strict";
  var D = window.PH;
  var Z = { PT: -8, PCT: -7, MT: -7 };
  var ZNAME = { PT: "PT", PCT: "PCT", MT: "MT" };
  var NAMES = {}; D.PEOPLE.forEach(function (p) { NAMES[p.id] = p.name; });
  var RES_ORDER = ["apex", "silverstar", "revelstoke", "red"];
  var RES_DATES = { apex: ["2026-12-26"], silverstar: ["2026-12-27"], revelstoke: ["2026-12-28"], red: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"] };
  var RES_COL = { apex: [0], silverstar: [1], revelstoke: [2], red: [3, 4, 5, 6] };

  /* ---------- storage ---------- */
  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem("phw." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("phw." + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem("phw." + k); } catch (e) {} }
  };

  var S = {
    me: LS.get("me", null), town: LS.get("town", "kelowna"), dayId: null, mode: LS.get("mode", "mine"), snow: null, snowDb: null,
    db: null, user: null, sample: null, dict: null, isOwner: (/[?&]captain=1/.test(location.search) && LS.set("captain", true), LS.get("captain", false) === true), canWrite: null,
    pool: {}, poolAnswers: null, songs: [], todos: LS.get("todos", {}), flags: [], dbReady: false
  };

  /* ---------- time ---------- */
  function inst(d, t, z) {
    var a = d.split("-").map(Number), b = t.split(":").map(Number);
    return Date.UTC(a[0], a[1] - 1, a[2], b[0] - Z[z], b[1]);
  }
  function instA(arr) { return inst(arr[0], arr[1], arr[2]); }
  function nowMs() {
    var p = LS.get("preview", null);
    if (p && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p)) return inst(p.slice(0, 10), p.slice(11), "PCT");
    return Date.now();
  }
  function dayKey(ms, z) { return new Date(ms + Z[z] * 3600e3).toISOString().slice(0, 10); }
  function wall(ms, z) { var s = new Date(ms + Z[z] * 3600e3).toISOString(); return s.slice(11, 16); }
  function fmtT(t) {
    var b = t.split(":").map(Number), h = b[0], m = b[1];
    var ap = h >= 12 ? "PM" : "AM"; h = h % 12; if (h === 0) h = 12;
    return h + ":" + (m < 10 ? "0" : "") + m + " " + ap;
  }
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function fmtD(d) { var a = d.split("-").map(Number); var dt = new Date(Date.UTC(a[0], a[1] - 1, a[2])); return DOW[dt.getUTCDay()] + " " + MON[a[1] - 1] + " " + a[2]; }
  function dnum(d) { var a = d.split("-").map(Number); return Date.UTC(a[0], a[1] - 1, a[2]) / 864e5; }
  function rel(ms) {
    var m = Math.round(ms / 6e4);
    if (m < 1) return "now";
    if (m < 60) return "in " + m + " min";
    var h = Math.floor(m / 60), r = m % 60;
    if (h < 24) return "in " + h + " h" + (r ? " " + r + " min" : "");
    var d = Math.round(h / 24); return "in " + d + " day" + (d === 1 ? "" : "s");
  }
  function phase() {
    var n = nowMs();
    if (n < instA(D.TRIP_START)) return "pre";
    if (n < inst("2027-01-02", "22:00", "PCT")) return "trip";
    return "post";
  }
  function tripDay() { var k = dayKey(nowMs(), "PCT"); return D.DAYS.filter(function (d) { return d.date === k; })[0] || null; }
  function isNYE() { var n = nowMs(); return n >= inst("2026-12-31", "00:00", "PCT") && n < inst("2027-01-01", "03:00", "PCT"); }

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function nm(id) { return NAMES[id] || "Someone"; }
  function names(ids) { var a = ids.map(nm); return a.length <= 2 ? a.join(" & ") : a.slice(0, -1).join(", ") + " & " + a[a.length - 1]; }
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add("hidden"); }, 2200); }
  function telHref(n) { return "tel:+1" + n.replace(/[^0-9]/g, "").replace(/^1(?=\d{10}$)/, ""); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  var IC = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8Z"/></svg>',
    out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3ZM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/></svg>',
    mtn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20 9 7l4 7 2-3 7 9H2Z"/></svg>'
  };

  /* ---------- items ---------- */
  var ALL = [];
  D.DAYS.forEach(function (day, di) {
    day.items.forEach(function (it, ii) {
      it.day = day; it.ms = inst(it.d || day.date, it.t, it.z); it.key = day.id + "-" + ii; ALL.push(it);
    });
    day.items.sort(function (a, b) { return a.ms - b.ms; });
  });
  ALL.sort(function (a, b) { return a.ms - b.ms; });
  function involves(it, me) {
    if (!me) return true;
    if (it.who) return it.who.indexOf(me) >= 0;
    if (it.not && it.not.indexOf(me) >= 0) return false;
    if (it.day && it.day.away && it.day.away.indexOf(me) >= 0) return false;
    return true;
  }
  function dayIndex(day) { return D.DAYS.indexOf(day) + 1; }

  /* ---------- header ---------- */
  function renderChips() {
    var ph = phase(), out = [];
    if (ph === "pre") {
      var dd = dnum("2026-12-26") - dnum(dayKey(nowMs(), "PT"));
      out.push('<span class="chip hot">' + (dd > 1 ? dd + " days to go" : dd === 1 ? "We leave tomorrow" : "Today we drive north") + "</span>");
      out.push('<span class="chip">Dec 26 to Jan 2</span>');
    } else if (ph === "trip") {
      var td = tripDay();
      out.push('<span class="chip hot">' + (td ? "Day " + Math.min(dayIndex(td), 8) + " of 8" : "On the road") + "</span>");
      out.push('<span class="chip">' + fmtT(wall(nowMs(), "PCT")) + " PCT</span>");
    } else {
      out.push('<span class="chip hot">Home safe</span>');
    }
    out.push('<span class="chip">7 of us (9 in Rossland) · 2 dogs</span>');
    $("chips").innerHTML = out.join("");
    $("mebtn").textContent = S.me ? nm(S.me) : "Who are you?";
    $("capbtn").classList.toggle("hidden", !S.isOwner);
    document.body.classList.toggle("nye", isNYE());
  }
  function makeFlakes() {
    var f = $("flakes"), h = "";
    for (var i = 0; i < 16; i++) {
      var l = (i * 61) % 100, dur = 6 + (i * 7) % 9, del = (i * 13) % 9, s = 2 + (i % 3);
      h += '<i class="flake" style="left:' + l + "%;width:" + s + "px;height:" + s + "px;animation-duration:" + dur + "s;animation-delay:-" + del + 's"></i>';
    }
    f.innerHTML = h;
  }

  /* ---------- nav ---------- */
  var TABS = [
    ["today", "Today", '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'],
    ["days", "Days", '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
    ["route", "Route", '<path d="M5 19c3-1 4-4 7-7s6-4 7-8"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="4" r="2"/>'],
    ["radio", "Radio", '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="7" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="7" rx="1.5"/>'],
    ["snow", "Snow", '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>'],
    ["crew", "Crew", '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3A5 5 0 0 1 21 19"/>']
  ];
  function renderNav(tab) {
    $("navin").innerHTML = TABS.map(function (t) {
      return '<button class="navbtn" data-go="' + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : "") + '><svg viewBox="0 0 24 24" aria-hidden="true">' + t[2] + "</svg>" + t[1] + "</button>";
    }).join("");
  }

  /* ---------- shared bits ---------- */
  function statusTag(s) { return s ? '<span class="tag ' + s[0] + '">' + esc(s[1]) + "</span>" : ""; }
  function placePill(k) { var p = D.PLACES[k]; return p ? '<button class="pill" data-place="' + k + '">' + IC.pin + esc(p.name) + "</button>" : ""; }
  function phonePills(arr) {
    return (arr || []).map(function (p) { return '<a class="pill" href="' + telHref(p[1]) + '">' + IC.phone + esc(p[0]) + " · " + esc(p[1]) + "</a>"; }).join("");
  }
  function confKV(arr) {
    if (!arr || !arr.length) return "";
    return '<dl class="kv">' + arr.map(function (c) { return "<dt>" + esc(c[0]) + '</dt><dd><button class="copy" data-copy="' + esc(c[1]) + '" title="Copy">' + esc(c[1]) + "</button></dd>"; }).join("") + "</dl>";
  }
  function timeCell(it) {
    var t = it.tbd ? esc(it.tbd) : (it.approx ? "~" : "") + fmtT(it.t);
    return '<div class="time">' + t + "<small>" + ZNAME[it.z] + "</small></div>";
  }
  function flightLink(f) { return "https://www.flightaware.com/live/flight/" + f; }

  function itemHTML(it, opts) {
    opts = opts || {};
    var me = S.me, mine = me && it.who && it.who.indexOf(me) >= 0;
    var cls = "item" + (mine ? " mine" : "") + (opts.next ? " next" : "") + (opts.past ? " past" : "");
    var meta = "";
    if (it.tag) meta += '<span class="tag">' + esc(it.tag) + "</span>";
    if (it.who && it.who.length < 7) meta += '<span class="tag">' + esc(names(it.who)) + "</span>";
    meta += statusTag(it.status);
    if (it.dark) meta += '<span class="tag">After dark</span>';
    var h = '<li class="' + cls + '">' + timeCell(it) + '<div class="card">';
    if (opts.next) h += '<span class="nexttag">Up next · ' + rel(it.ms - nowMs()) + "</span>";
    h += "<h3>" + esc(it.title) + "</h3>";
    if (meta) h += '<div class="meta">' + meta + "</div>";
    if (it.what) h += "<p>" + esc(it.what) + "</p>";
    if (it.ferry) h += ferryHTML();
    if (it.spa) h += spaHTML();
    if (it.fireworks) h += countHTML(it.ms, "Fireworks");
    if (it.midnight) h += countHTML(it.ms, "Midnight");
    if (it.dishes) h += '<div class="kicker" style="margin-top:8px">Signature dishes</div><ul class="dots">' + it.dishes.map(function (d) { return "<li><b>" + esc(d[0]) + ":</b> " + esc(d[1]) + "</li>"; }).join("") + "</ul>";
    if (it.logi) h += '<ul class="dots">' + it.logi.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>";
    h += confKV(it.conf);
    var pills = "";
    if (it.place) pills += placePill(it.place);
    if (it.resort) pills += '<button class="pill" data-go="res-' + it.resort + '">' + IC.mtn + esc(D.RESORTS[it.resort].short) + " guide</button>";
    if (it.cats) pills += '<button class="pill" data-go="brc">' + IC.mtn + "Big Red Cats</button>";
    if (it.flight) pills += '<a class="pill" href="' + flightLink(it.flight) + '" target="_blank" rel="noopener">' + IC.out + "Track " + esc(it.flight.replace(/(\D+)(\d+)/, "$1 $2")) + "</a>";
    if (it.border) pills += '<button class="pill" data-go="route">Border checklist</button>';
    if (it.site) (Array.isArray(it.site[0]) ? it.site : [it.site]).forEach(function (w) { pills += '<a class="pill" href="' + esc(w[1]) + '" target="_blank" rel="noopener">' + IC.out + esc(w[0]) + "</a>"; });
    pills += phonePills(it.phone);
    if (pills) h += '<div class="row">' + pills + "</div>";
    return h + "</div></li>";
  }
  function ferryHTML() {
    var sail = inst("2026-12-29", "10:00", "PCT"), n = nowMs(), msg = "Our boat: the 10:00 sailing from Shelter Bay.";
    if (dayKey(n, "PCT") === "2026-12-29" && n < sail) msg = "10:00 sailing " + rel(sail - n) + ". Be in line by 9:45.";
    return '<div class="ferry"><svg viewBox="0 0 54 30" aria-hidden="true"><path d="M4 18h46l-6 8H10Z" fill="var(--accent)"/><rect x="16" y="9" width="20" height="9" rx="1.5" fill="var(--soft)"/><path d="M0 28c5 0 5-2 9-2s5 2 9 2 5-2 9-2 5 2 9 2 5-2 9-2 5 2 9 2" stroke="var(--muted)" fill="none"/></svg><div><b>Shelter Bay → Galena Bay</b><div class="small muted">' + esc(msg) + "</div></div></div>";
  }
  function spaHTML() {
    return '<div class="slots"><div class="slot"><b>12:00</b><span>Pair 1</span></div><div class="slot"><b>1:15</b><span>Pair 2</span></div><div class="slot"><b>2:30</b><span>Pair 3</span></div></div><div class="note">Who\'s in which slot: Rami assigns. Yoga for everyone at 4:00.</div>';
  }
  function countHTML(ms, label) {
    var d = ms - nowMs();
    if (d <= 0 || d > 36 * 3600e3) return "";
    return '<div class="card raise"><div class="nn-label">' + esc(label) + '</div><div class="nn-time count" data-count="' + ms + '">' + clock(d) + "</div></div>";
  }
  function clock(d) { var s = Math.max(0, Math.floor(d / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" : "") + (m < 10 && h ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }

  /* ---------- TODAY ---------- */
  function renderToday() {
    var ph = phase(), n = nowMs(), h = "", banners = "";
    var changes = D.CHANGES.filter(function (c) { return c.v > LS.get("seen", 0); });
    if (changes.length) banners += '<div class="banner"><div><b>What\'s new</b><br>' + changes.map(function (c) { return esc(c.d) + ": " + esc(c.text); }).join("<br>") + '</div><button data-act="seen" aria-label="Dismiss">×</button></div>';
    if (LS.get("preview", null)) banners += '<div class="banner"><div><b>Previewing</b> ' + esc(fmtD(LS.get("preview").slice(0, 10))) + ", " + fmtT(LS.get("preview").slice(11)) + ' PCT</div><button data-act="clearpreview" aria-label="Stop preview">×</button></div>';

    /* hero */
    if (ph === "pre") {
      var dd = dnum("2026-12-26") - dnum(dayKey(n, "PT"));
      h += '<div class="hero"><div class="kicker">Karjian family · Christmas 2026</div><div class="big">' + (dd > 1 ? dd + " days" : dd === 1 ? "Tomorrow" : "Today") + '</div><div class="sub">until the early car leaves Mercer Island, Sat Dec 26 at 5:00 AM PT.</div></div>';
    } else if (ph === "trip") {
      var td = tripDay();
      if (isNYE()) h += '<div class="hero"><div class="kicker">Thu Dec 31 · Rossland</div><div class="big">Happy New Year\'s Eve</div><div class="sub">Fireworks at RED, then dinner at The Josie.</div></div>';
      else h += '<div class="hero"><div class="kicker">' + (td ? esc(fmtD(td.date)) + " · Day " + Math.min(dayIndex(td), 8) + " of 8" : "On the road") + '</div><div class="big">' + esc(td ? td.title : "Powder Highway") + '</div><div class="sub">' + esc(td ? td.where : "") + " · " + fmtT(wall(n, "PCT")) + " PCT (Seattle is an hour behind)</div></div>";
    } else {
      h += '<div class="hero"><div class="kicker">Dec 26, 2026 to Jan 2, 2027</div><div class="big">That was the Powder Highway</div><div class="sub">Four mountains, a cat, hot springs and a New Year in Rossland.</div></div>';
    }

    h += banners;
    if (!S.me) h += pickerCard();

    /* NYE */
    if (isNYE()) {
      var fw = inst("2026-12-31", "20:30", "PCT"), mid = inst("2027-01-01", "00:00", "PCT");
      h += '<div class="section"><div class="card accent"><div class="spread"><div><div class="nn-label">RED fireworks (8:30 PM in 2024)</div><div class="nn-time count" data-count="' + fw + '">' + clock(fw - n) + '</div></div><div><div class="nn-label">Midnight</div><div class="nn-time count" data-count="' + mid + '">' + clock(mid - n) + "</div></div></div><p>Dogs get their meds around 7:30. Then dress up for The Josie.</p></div>" + poolBoardCard(true) + "</div>";
    }

    /* now / next */
    if (ph !== "post") {
      var list = ALL.filter(function (it) { return involves(it, S.me); });
      var nx = list.filter(function (it) { return it.ms > n; })[0];
      var cur = list.filter(function (it) { return it.ms <= n && n - it.ms < 3 * 3600e3; }).pop();
      h += '<div class="section"><div class="sechead"><h2>' + (ph === "pre" ? "First up" : "Now and next") + '</h2><button class="linkbtn" data-go="days">All days</button></div><ul class="rail">';
      if (cur && ph === "trip") h += itemHTML(cur, {});
      if (nx) h += itemHTML(nx, { next: ph === "trip" });
      h += "</ul></div>";
    }

    /* morning brief */
    if (ph === "trip" && tripDay()) h += briefCard(tripDay());

    /* radio */
    h += radioTodayCard();

    /* advent */
    if (ph === "pre") h += adventCard();

    /* pool */
    if (ph === "pre") h += poolCard();
    if (ph === "post") h += '<div class="section"><div class="card accent"><h3>Trip Wrapped</h3><p>The whole trip in a minute: the loop, the mountains, the champion.</p><div class="row"><button class="btn" data-act="wrapped">Play Trip Wrapped</button></div></div>' + poolBoardCard(true) + "</div>";

    /* to-dos */
    h += myTodosCard(5);

    /* ask */
    h += askCard();

    if (ph === "trip" && tripDay()) h += '<div class="section"><button class="btn ghost" data-act="glove" data-day="' + tripDay().id + '">Glovebox card for today</button></div>';
    return h;
  }

  function pickerCard() {
    return '<div class="section"><div class="card accent"><h3>Who are you?</h3><p>Pick your name once. The app filters to your plan and your to-dos.</p><div class="row">' +
      D.PEOPLE.map(function (p) { return '<button class="pill" data-act="setme" data-id="' + p.id + '">' + esc(p.name) + "</button>"; }).join("") + "</div></div></div>";
  }

  function briefCard(day) {
    var h = '<div class="section"><div class="sechead"><h2>Today at a glance</h2><button class="linkbtn" data-go="' + day.id + '">Full day</button></div><div class="card">';
    if (day.mtn) {
      var r = D.RESORTS[day.mtn], s = snowFor(day.mtn), td = s && s.days.filter(function (x) { return x.d === day.date; })[0];
      h += '<div class="spread"><div><div class="kicker">Mountain</div><h3>' + esc(r.name) + '</h3></div><button class="pill" data-go="res-' + r.id + '">Guide</button></div>';
      if (s && (s.report || s.temps)) h += nowTiles(day.mtn);
      if (td) h += "<p>Forecast today: <b>" + (td.snow == null ? "?" : td.snow) + " cm</b> new, high " + td.hi + "°C, low " + td.lo + "°C (mid-mountain).</p>";
      else h += '<p class="note">Today\'s snow numbers appear once the Snow desk has a forecast for today.</p>';
    } else h += "<p>No skiing today.</p>";
    var meal = day.items.filter(function (it) { return it.meal; })[0];
    if (meal) h += '<div><div class="kicker">Dinner</div><p>' + (meal.tbd ? esc(meal.tbd) : (meal.approx ? "~" : "") + fmtT(meal.t)) + " · " + esc(meal.title.replace(/^Dinner( for 7)?: /, "")) + " " + statusTag(meal.status) + "</p></div>";
    var dog = { d31: "Dog meds before the 8:30 fireworks." }[day.id];
    if (dog) h += '<div><div class="kicker">Dogs</div><p>' + esc(dog) + "</p></div>";
    if (day.bring) h += '<div><div class="kicker">Bring</div><ul class="dots">' + day.bring.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></div>";
    return h + "</div></div>";
  }

  /* ---------- ADVENT ---------- */
  function doorOpen(n) {
    if (S.isOwner && S.adventPeek) return true;
    var k = dayKey(nowMs(), "PT");
    return k >= "2026-12-" + (n < 10 ? "0" + n : n) && k >= "2026-12-01";
  }
  function adventCard() {
    var k = dayKey(nowMs(), "PT"), seen = LS.get("doors", []);
    var today = k >= "2026-12-01" && k <= "2026-12-25" ? Number(k.slice(8)) : 0;
    var h = '<div class="section"><div class="sechead"><h2>Powder Advent</h2>' + (S.isOwner ? '<button class="linkbtn" data-act="peek">' + (S.adventPeek ? "Stop peeking" : "Captain peek") + "</button>" : "") + "</div>";
    h += '<div class="card">' + (today ? "<p>Door " + today + " is open. A new one every morning until Christmas.</p>" : k < "2026-12-01" ? "<p>Door 1 opens Tue Dec 1. Then one a day until Christmas.</p>" : "<p>All 25 doors are open.</p>");
    h += '<div class="doors">';
    for (var i = 1; i <= 25; i++) {
      var open = doorOpen(i), c = "door" + (open ? "" : " locked") + (i === today ? " today" : "") + (open && seen.indexOf(i) >= 0 ? " seen" : "") + (open && seen.indexOf(i) < 0 ? " fresh" : "");
      h += '<button class="' + c + '" data-door="' + i + '"' + (open ? "" : ' disabled aria-label="Door ' + i + ', opens Dec ' + i + '"') + ">" + i + "</button>";
    }
    return h + "</div></div></div>";
  }
  function doorSheet(n) {
    var d = D.ADVENT[n - 1]; if (!d) return;
    var seen = LS.get("doors", []); if (seen.indexOf(n) < 0) { seen.push(n); LS.set("doors", seen); }
    var h = "<p>" + esc(d.body || "") + "</p>";
    if (d.q) h = "<p><b>" + esc(d.q) + '</b></p><div class="reveal"><button class="btn sm ghost" data-act="reveal">Reveal the answer</button><p class="hidden" id="ans">' + esc(d.a) + "</p></div>";
    if (d.resort) h += '<div class="row"><button class="btn sm" data-go="res-' + d.resort + '">Open the ' + esc(D.RESORTS[d.resort].short) + " guide</button></div>";
    if (d.todo) h += todoListHTML(myTodos().filter(function (t) { return t.id === d.todo; }));
    if (d.go) h += '<div class="row"><button class="btn sm" data-act="go" data-v="' + d.go + '">' + esc(d.goLabel || "Open") + "</button></div>";
    openSheet("Dec " + n + " · " + d.kind, d.title, h);
  }

  /* ---------- POOL ---------- */
  function poolLocked() { return nowMs() >= instA(D.POOL.lock); }
  function poolCard() {
    var who = Object.keys(S.pool), mine = S.me && (S.pool[S.me] || Object.keys(LS.get("picks", {}) || {}).length);
    var h = '<div class="section"><div class="sechead"><h2>Prediction Pool</h2></div><div class="card">';
    h += "<p>Eight calls about the trip. Picks lock when the first car leaves (Dec 26, 5:00 AM PT); the winner is crowned at New Year's Eve dinner.</p>";
    h += '<p class="small muted">' + (who.length ? "Picked so far: " + esc(names(who)) : "Nobody has picked yet.") + "</p>";
    h += '<div class="row"><button class="btn" data-act="pool">' + (mine ? "Change my picks" : "Make my picks") + "</button></div></div></div>";
    return h;
  }
  var TRIPDAYS = D.DAYS.slice(0, 8);
  function dayIdx(v) { if (v === "never") return 99; for (var i = 0; i < TRIPDAYS.length; i++) if (TRIPDAYS[i].id === v) return i; return NaN; }
  function dayLabel(v) { if (v === "never") return "Never: a bluebird trip"; var d = TRIPDAYS.filter(function (x) { return x.id === v; })[0]; return d ? fmtD(d.date) : String(v); }
  function daySelect(name, v, empty) { return '<select name="' + name + '"><option value="">' + empty + '</option>' + TRIPDAYS.map(function (d) { return '<option value="' + d.id + '"' + (v === d.id ? " selected" : "") + ">" + esc(fmtD(d.date)) + "</option>"; }).join("") + '<option value="never"' + (v === "never" ? " selected" : "") + '>Never: a bluebird trip</option></select>'; }
  function mtnSelect(name, v, empty) { return '<select name="' + name + '"><option value="">' + empty + '</option>' + RES_ORDER.map(function (k) { return '<option value="' + k + '"' + (v === k ? " selected" : "") + ">" + esc(D.RESORTS[k].short) + "</option>"; }).join("") + "</select>"; }
  function toMin(v) { if (typeof v === "number") return v; var b = String(v).split(":").map(Number); return b.length === 2 ? b[0] * 60 + b[1] : Number(v); }
  function scores() {
    var A = S.poolAnswers; if (!A) return null;
    var pts = {}; Object.keys(S.pool).forEach(function (p) { pts[p] = 0; });
    D.POOL.questions.forEach(function (q) {
      var ans = A[q.id]; if (ans == null || ans === "") return;
      var entries = Object.keys(S.pool).map(function (p) { return [p, (S.pool[p].picks || {})[q.id]]; }).filter(function (e) { return e[1] != null && e[1] !== ""; });
      if (q.type === "num" || q.type === "time" || q.type === "day") {
        var f = q.type === "day" ? dayIdx : toMin, target = f(ans), best = Infinity;
        entries.forEach(function (e) { var x = f(e[1]); if (!isNaN(x)) best = Math.min(best, Math.abs(x - target)); });
        entries.forEach(function (e) { if (Math.abs(f(e[1]) - target) === best) pts[e[0]] += 3; });
      } else if (q.type === "person" || q.type === "mtn") {
        entries.forEach(function (e) { if (e[1] === ans) pts[e[0]] += 3; });
      } else if (Array.isArray(ans)) {
        ans.forEach(function (p) { if (pts[p] != null) pts[p] += 3; });
      }
    });
    return Object.keys(pts).map(function (p) { return { p: p, pts: pts[p] }; }).sort(function (a, b) { return b.pts - a.pts; });
  }
  function poolBoardCard(wrapSection) {
    var sc = scores(); if (!sc || !sc.length) return "";
    var h = '<div class="card accent"><h3>Prediction Pool standings</h3><div class="lb">' + sc.map(function (r, i) {
      return '<div class="lbrow"><b>' + (i + 1) + "</b><span>" + esc(nm(r.p)) + (i === 0 ? " 🏆" : "") + '</span><span class="count">' + r.pts + " pts</span></div>";
    }).join("") + "</div></div>";
    return h;
  }
  function pickText(q, v) { return String(q.type === "person" ? nm(v) : q.type === "time" ? fmtT(v) : q.type === "day" ? dayLabel(v) : q.type === "mtn" ? (D.RESORTS[v] ? D.RESORTS[v].short : v) : v); }
  /* Phones not signed in to Claude can't write shared data, so they send it to Rami; the Snow desk adds emailed entries to the family board. */
  function sendSheet(kicker, title, intro, subject, body) {
    var mail = "mailto:" + D.CAPTAIN.email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    var sms = "sms:?&body=" + encodeURIComponent(subject + "\n" + body);
    var h = "<p>" + esc(intro) + '</p><div class="row"><a class="btn" href="' + esc(mail) + '">Email it to ' + esc(D.CAPTAIN.name) + '</a><a class="btn ghost" href="' + esc(sms) + '">Text it instead</a></div><p class="note">' + esc(D.CAPTAIN.name) + " adds it to the family board; the board refreshes every morning.</p>";
    openSheet(kicker, title, h);
  }
  function poolSheet() {
    if (!S.me) { personSheet("pool"); return; }
    var locked = poolLocked(), mine = (S.pool[S.me] && S.pool[S.me].picks) || LS.get("picks", {}) || {};
    var h = "";
    if (locked) {
      h += "<p>Picks are locked. Here's everyone's.</p>" + poolBoardCard();
      h += D.POOL.questions.map(function (q) {
        return '<div class="pick"><label>' + esc(q.q) + '</label><div class="small">' + Object.keys(S.pool).map(function (p) {
          var v = (S.pool[p].picks || {})[q.id]; if (v == null || v === "") return "";
          return "<div><b>" + esc(nm(p)) + ":</b> " + esc(q.type === "person" ? nm(v) : q.type === "time" ? fmtT(v) : q.type === "day" ? dayLabel(v) : q.type === "mtn" ? (D.RESORTS[v] ? D.RESORTS[v].short : v) : v) + "</div>";
        }).join("") + "</div></div>";
      }).join("");
    } else {
      h += '<form id="poolform">' + D.POOL.questions.map(function (q) {
        var v = mine[q.id] == null ? "" : mine[q.id], input;
        if (q.type === "person") input = '<select name="' + q.id + '"><option value="">Pick someone</option>' + D.PEOPLE.map(function (p) { return '<option value="' + p.id + '"' + (v === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>";
        else if (q.type === "time") input = '<input type="time" name="' + q.id + '" value="' + esc(v) + '">';
        else if (q.type === "day") input = daySelect(q.id, v, "Pick a day");
        else if (q.type === "mtn") input = mtnSelect(q.id, v, "Pick a mountain");
        else if (q.type === "num") input = '<input type="number" inputmode="numeric" min="0" name="' + q.id + '" value="' + esc(v) + '">';
        else input = '<input type="text" maxlength="80" name="' + q.id + '" value="' + esc(v) + '">';
        return '<div class="pick"><label>' + esc(q.q) + "</label>" + input + (q.hint ? '<span class="note">' + esc(q.hint) + "</span>" : "") + "</div>";
      }).join("") + '<div class="row"><button class="btn" type="submit">Save my picks</button></div><p class="note" id="poolnote">' + (S.db ? "Everyone sees your picks once they lock on Dec 26." : "Saved on this phone; next you\'ll send them to " + D.CAPTAIN.name + " for the family board.") + "</p></form>";
    }
    openSheet("Prediction Pool · " + nm(S.me), locked ? "The picks" : "Make your calls", h, function () {
      var f = $("poolform"); if (!f) return;
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var picks = {}; D.POOL.questions.forEach(function (q) { var el = f.elements[q.id]; var v = el.value.trim(); if (v !== "") picks[q.id] = q.type === "num" ? Number(v) : v; });
        LS.set("picks", picks);
        if (S.db) {
          S.db.doc("pool/" + S.me).set({ person: S.me, picks: picks, at: Date.now() }).then(function () { toast("Picks saved"); closeSheet(); }, function () { toast("Saved on this phone only"); });
        } else {
          var lines = D.POOL.questions.filter(function (q) { return picks[q.id] != null; }).map(function (q) { return q.q + ": " + pickText(q, picks[q.id]); });
          sendSheet("Prediction Pool", "Send your picks", "Saved on this phone. Send them to " + D.CAPTAIN.name + " so they land on the family board before the lock (Dec 26, 5:00 AM PT).",
            "[Powder Highway] Pool picks: " + nm(S.me), lines.join("\n") + "\n\nPHPICKS " + S.me + " " + JSON.stringify(picks));
        }
      });
    });
  }

  /* ---------- TODOS ---------- */
  function todoKeys(t) { return (t.owners === "all" ? D.PEOPLE.map(function (p) { return p.id; }) : t.owners); }
  function myTodos(person) {
    person = person || S.me; if (!person) return [];
    return D.TODOS.filter(function (t) { return todoKeys(t).indexOf(person) >= 0; }).map(function (t) { return { id: t.id, t: t, key: t.id + "-" + person, person: person }; });
  }
  function isDone(key) { var v = S.todos[key]; return !!(v && v.done); }
  function todoListHTML(list, showWho) {
    if (!list.length) return "";
    var today = dayKey(nowMs(), "PT");
    return '<div class="card">' + list.map(function (x) {
      var done = isDone(x.key), late = !done && x.t.due < today;
      var extra = "";
      if (x.t.link) extra += ' <a class="linkbtn" href="' + x.t.link + '" target="_blank" rel="noopener">Open</a>';
      if (x.t.phone) extra += ' <a class="linkbtn" href="' + telHref(x.t.phone) + '">' + esc(x.t.phone) + "</a>";
      if (x.t.go) extra += ' <button class="linkbtn" data-act="go" data-v="' + x.t.go + '">Go</button>';
      return '<div class="todo' + (done ? " done" : "") + '"><button class="tick" data-act="todo" data-key="' + x.key + '" aria-pressed="' + done + '" aria-label="Done">' + (done ? "✓" : "") + '</button><div><div class="txt">' + esc(x.t.text) + "</div><div class=\"due" + (late ? " late" : "") + '">' + (showWho ? esc(nm(x.person)) + " · " : "") + "by " + esc(fmtD(x.t.due)) + extra + "</div></div></div>";
    }).join("") + "</div>";
  }
  function myTodosCard(max) {
    if (!S.me) return "";
    var list = myTodos().sort(function (a, b) { return (isDone(a.key) - isDone(b.key)) || (a.t.due < b.t.due ? -1 : 1); });
    var open = list.filter(function (x) { return !isDone(x.key); });
    var h = '<div class="section"><div class="sechead"><h2>Your to-dos</h2><button class="linkbtn" data-go="crew">All</button></div>';
    if (!open.length) return h + '<div class="card"><p>All done. Nice.</p></div></div>';
    return h + todoListHTML(open.slice(0, max)) + (open.length > max ? '<p class="note">' + (open.length - max) + " more in Crew.</p>" : "") + "</div>";
  }
  function toggleTodo(key) {
    var cur = isDone(key), v = { done: !cur, by: S.me || "", at: Date.now() };
    S.todos[key] = v; LS.set("todos", S.todos); render();
    if (S.db) S.db.doc("todos/" + key).set(v).catch(function () { toast("Saved on this phone only"); });
  }

  /* ---------- ASK ---------- */
  function askCard() {
    if (!S.sample) return "";
    return '<div class="section"><div class="sechead"><h2>Ask the trip</h2></div><div class="card"><form id="askform" class="field"><label for="askq">Times, places, phone numbers, who\'s where</label><div class="row" style="flex-wrap:nowrap"><input id="askq" name="q" placeholder="When do we leave tomorrow?" autocomplete="off">' + (S.dict ? '<button class="btn ghost sm" type="button" data-act="mic" aria-label="Speak">🎙</button>' : "") + '<button class="btn sm" type="submit">Ask</button></div></form><div class="answer" id="askout"></div><div class="row hidden" id="askflag"><button class="linkbtn" data-act="flagask">Not right? Flag it to Rami</button></div></div></div>';
  }
  function tripContext() {
    var L = [];
    L.push("Karjian family Powder Highway ski road trip, Dec 26, 2026 to Jan 2, 2027 (Rebecca and Jake fly home Jan 3). 7 on the road; Vicken and Rosemary join in Rossland only (booked separately; dates and skiing to confirm). People: " + D.PEOPLE.map(function (p) { return p.name + " (" + p.pass + "; " + p.room + ")"; }).join("; ") + ". Dogs: Minnie (Rami's family) and Aley (Rebecca's).");
    L.push("Time zones: BC is on PCT (UTC-7) all winter, one hour ahead of Seattle (PT, UTC-8). Denver is MT (UTC-7). All times below are local with their zone.");
    D.DAYS.forEach(function (d) {
      L.push("\n" + fmtD(d.date) + " (Day " + dayIndex(d) + "): " + d.title + ". Route: " + d.where + ". Driving: " + d.drive + "." + (d.stay ? " Night: " + D.STAYS[d.stay].name + "." : ""));
      d.items.forEach(function (it) {
        var s = "- " + (it.tbd ? it.tbd : (it.approx ? "about " : "") + fmtT(it.t)) + " " + it.z + ": " + it.title;
        if (it.who) s += " [who: " + names(it.who) + "]"; if (it.tag) s += " [" + it.tag + "]";
        if (it.what) s += ". " + it.what; if (it.logi) s += " Notes: " + it.logi.join("; ") + ".";
        if (it.status) s += " Status: " + it.status[1] + ".";
        if (it.conf) s += " Confirmations: " + it.conf.map(function (c) { return c[0] + " " + c[1]; }).join(", ") + ".";
        if (it.phone) s += " Phone: " + it.phone.map(function (p) { return p[0] + " " + p[1]; }).join(", ") + ".";
        if (it.place && D.PLACES[it.place].addr) s += " Address: " + D.PLACES[it.place].addr + ".";
        L.push(s);
      });
    });
    L.push("\nStays: " + Object.keys(D.STAYS).map(function (k) { var s = D.STAYS[k]; return s.name + " (" + s.nights + "): " + s.note + (s.phone ? " Phones: " + s.phone.map(function (p) { return p[0] + " " + p[1]; }).join(", ") : ""); }).join(" | "));
    L.push("Dogs: " + D.DOGS.map(function (d) { return d.where + ": " + d.text; }).join(" | "));
    L.push("Lift passes: " + D.PASS_NOTES.join(" "));
    L.push("Mountains: " + RES_ORDER.map(function (k) { var r = D.RESORTS[k]; return r.name + " (" + r.day + "): " + r.line + "; " + r.stats.map(function (s) { return s[0] + " " + s[1]; }).join(", ") + "; top expert runs " + r.top.map(function (t) { return t[0]; }).join(", ") + "; lunch: " + r.eat.join(", "); }).join(" | "));
    L.push("Big Red Cats (Dec 30): crew " + names(D.CAT) + ". " + D.BRC.status + " " + D.BRC.facts.map(function (f) { return f[0] + ": " + f[1]; }).join(". ") + ". Phone 250-362-2271.");
    L.push("Border: north Dec 26 (passports, dog rabies certificates, clocks +1 h); south Jan 2 (passports, CDC Dog Import Form receipt per dog, clocks -1 h).");
    if (S.snow) L.push("Latest snow forecast (" + S.snow.updatedLabel + ", mid-mountain): " + RES_ORDER.map(function (k) { var s = S.snow.resorts[k]; return s ? D.RESORTS[k].short + " " + s.days.map(function (x) { return x.d.slice(5) + " " + (x.snow == null ? "?" : x.snow) + "cm"; }).join(", ") : ""; }).join(" | "));
    L.push("Still open: " + D.LOOPS.join("; ") + ".");
    return L.join("\n");
  }
  function ask(q) {
    var out = $("askout"); if (!out || !S.sample) return;
    S.askText = "Thinking…"; S.askDone = false; out.textContent = S.askText; $("askflag").classList.add("hidden");
    var who = S.me ? nm(S.me) : "a family member";
    var prompt = "You answer questions inside the Karjian family's ski-trip app. Use ONLY the trip data below. Today is " + fmtD(dayKey(nowMs(), "PCT")) + ", " + fmtT(wall(nowMs(), "PCT")) + " PCT. The person asking is " + who + ". Give the answer first, in 1 to 3 short sentences, with times in local time and their zone. If the data doesn't say, reply that the plan doesn't cover it yet and suggest flagging it to Rami. Never invent times, numbers or phone numbers. End with '(From: <day or section>)'.\n\nTRIP DATA\n" + tripContext() + "\n\nQUESTION: " + q;
    S.lastQ = q;
    S.sample(prompt, { modelTier: "quick", onText: function (e) { S.askText = e.text; var o = $("askout"); if (o) o.textContent = e.text; } }).then(function (r) {
      S.askText = r.text || S.askText; S.askDone = true; var o = $("askout"); if (o) o.textContent = S.askText; var fl = $("askflag"); if (fl) fl.classList.remove("hidden");
    }, function (e) {
      S.askText = e && e.code === "rate_limited" ? "Too many questions at once. Try again in a minute." : "Ask isn't available right now. Everything is in Days and Crew."; var o = $("askout"); if (o) o.textContent = S.askText;
    });
  }
  function flag(text) {
    if (!S.db) { sendSheet("Flag it", "Send it to " + D.CAPTAIN.name, "One tap and it's on its way.", "[Powder Highway] Flag from " + (S.me ? nm(S.me) : "the family"), String(text).slice(0, 500)); return; }
    S.db.collection("flags").add({ text: String(text).slice(0, 500), by: S.me || "", at: Date.now() }).then(function () { toast("Flagged to Rami"); }, function () { toast("Couldn't send the flag"); });
  }

  /* ---------- DAYS ---------- */
  function renderDays() {
    var td = tripDay();
    var day = D.DAYS.filter(function (d) { return d.id === S.dayId; })[0] || td || D.DAYS[0];
    S.dayId = day.id;
    var h = '<div class="strip"><div class="days" role="tablist">' + D.DAYS.map(function (d) {
      return '<button class="daybtn' + (td && td.id === d.id ? " today" : "") + '" role="tab" aria-selected="' + (d.id === day.id) + '" data-go="' + d.id + '"><span class="dw">' + d.dow + '</span><span class="dn">' + d.num + '</span><span class="dot"></span></button>';
    }).join("") + "</div></div>";
    var idx = dayIndex(day);
    h += '<div class="dayhead fade"><div class="kicker">' + esc(fmtD(day.date)) + (idx <= 8 ? " · Day " + idx + " of 8" : " · After the trip") + "</div><h2>" + esc(day.title) + '</h2><div class="muted">' + esc(day.where) + " · " + esc(day.drive) + "</div>";
    var chips = "";
    if (day.mtn) chips += '<button class="pill" data-go="res-' + day.mtn + '">' + IC.mtn + esc(D.RESORTS[day.mtn].short) + " guide</button>";
    if (day.stay) chips += placePill(D.STAYS[day.stay].place);
    if (!day.short) chips += '<button class="pill" data-act="glove" data-day="' + day.id + '">Glovebox card</button>';
    h += '<div class="row" style="margin-top:6px">' + chips + "</div>";
    var split = !!day.lanes;
    h += '<div class="row" style="margin-top:8px"><div class="toggle" role="group" aria-label="View">' +
      (S.me ? '<button data-act="mode" data-v="mine" aria-pressed="' + (S.mode === "mine") + '">' + esc(nm(S.me)) + "'s day</button>" : "") +
      '<button data-act="mode" data-v="all" aria-pressed="' + (S.mode === "all" || !S.me) + '">Everyone</button>' +
      (split ? '<button data-act="mode" data-v="lanes" aria-pressed="' + (S.mode === "lanes") + '">Who\'s where</button>' : "") + "</div></div></div>";
    var mode = !S.me && S.mode === "mine" ? "all" : S.mode;
    if (mode === "lanes" && split) h += lanesHTML(day);
    else {
      var items = day.items.filter(function (it) { return mode === "all" || involves(it, S.me); });
      var n = nowMs(), nxt = items.filter(function (it) { return it.ms > n; })[0];
      if (!items.length) h += '<div class="card" style="margin-top:12px"><p>' + esc(nm(S.me)) + " isn't with the group today.</p></div>";
      h += '<ul class="rail">' + items.map(function (it) { return itemHTML(it, { next: it === nxt && phase() === "trip", past: it.ms < n - 3 * 3600e3 && phase() === "trip" }); }).join("") + "</ul>";
      if (mode === "mine" && items.length < day.items.length) h += '<p class="note">Showing ' + esc(nm(S.me)) + "'s plan. Switch to Everyone for all " + day.items.length + " items.</p>";
    }
    return h;
  }
  function lanesHTML(day) {
    var h = '<div class="lanes">';
    D.PEOPLE.forEach(function (p) {
      var its = day.items.filter(function (it) { return it.who && it.who.indexOf(p.id) >= 0; });
      if (!its.length) return;
      h += '<div class="lane"><div class="who">' + esc(p.name) + '</div><div class="lane-items">' + its.map(function (it) { return '<div class="li"><b>' + (it.tbd ? esc(it.tbd) : fmtT(it.t)) + "</b>" + esc(it.title) + "</div>"; }).join("") + "</div></div>";
    });
    var group = day.items.filter(function (it) { return !it.who; });
    h += '<div class="lane"><div class="who">Group</div><div class="lane-items">' + group.map(function (it) { return '<div class="li"><b>' + (it.tbd ? esc(it.tbd) : fmtT(it.t)) + "</b>" + esc(it.title) + (it.tag ? ' <span class="muted">· ' + esc(it.tag) + "</span>" : "") + "</div>"; }).join("") + "</div></div>";
    return h + '<p class="note">Car groups (early car, second car, ski car) are still TBD, so those items sit under Group.</p></div>';
  }

  /* ---------- ROUTE ---------- */
  var PX = function (k) { var g = D.GEO[k]; return [13 + (g[1] + 122.6) * 0.656 * 80, 14 + (51.2 - g[0]) * 80]; };
  function routeState() {
    var n = nowMs(), done = 0, pos = PX("home"), status = "At home. The early car leaves Sat Dec 26, 5:00 AM PT.";
    for (var i = 0; i < D.LEGS.length; i++) {
      var L = D.LEGS[i], a = instA(L.dep), b = instA(L.arr);
      if (n >= b) { done += L.hrs; pos = PX(L.path[L.path.length - 1]); status = "At " + L.to + "."; continue; }
      if (n >= a) {
        var f = (n - a) / (b - a); done += L.hrs * f; pos = along(L.path, f); status = "On the road: " + L.from + " to " + L.to + "."; break;
      }
      if (i > 0) status = "At " + D.LEGS[i - 1].to + ". Next drive: " + L.from + " to " + L.to + ", " + L.date + ".";
      break;
    }
    if (n >= instA(D.LEGS[D.LEGS.length - 1].arr)) status = "Home. Loop complete.";
    return { done: done, pos: pos, status: status };
  }
  function along(path, f) {
    var pts = path.map(PX), seg = [], tot = 0;
    for (var i = 1; i < pts.length; i++) { var d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); tot += d; }
    var t = f * tot;
    for (var j = 0; j < seg.length; j++) { if (t <= seg[j]) { var r = seg[j] ? t / seg[j] : 0; return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * r, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * r]; } t -= seg[j]; }
    return pts[pts.length - 1];
  }
  function chipSVG(x, y, t, soft) {
    var w = 12 + String(t).length * 6.4;
    return '<g class="chip-g"><rect x="' + (x - w / 2).toFixed(1) + '" y="' + (y - 9) + '" width="' + w.toFixed(1) + '" height="18" rx="9" fill="var(--surface)" stroke="' + (soft ? "var(--soft)" : "var(--accent)") + '" stroke-width="1.2"' + (soft ? ' stroke-dasharray="3 2"' : "") + '/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">' + esc(t) + "</text></g>";
  }
  /* ---------- town maps ---------- */
  function mtnGlyph(x, y, r, cls) {
    return '<path class="' + (cls || "peak") + '" d="M' + (x - r) + "," + (y + r * 0.7) + " L" + x + "," + (y - r * 0.8) + " L" + (x + r) + "," + (y + r * 0.7) + ' Z"/><path class="cap" d="M' + (x - r * 0.32) + "," + (y - r * 0.24) + " L" + x + "," + (y - r * 0.8) + " L" + (x + r * 0.32) + "," + (y - r * 0.24) + " L" + (x + r * 0.1) + "," + (y - r * 0.36) + " L" + (x - r * 0.08) + "," + (y - r * 0.2) + ' Z"/>';
  }
  function townSVG(T) {
    var id = "tm-" + T.id, s = '<svg class="town" viewBox="0 0 340 250" role="img" aria-label="Schematic map of ' + esc(T.name) + ': the roads in and out, our hotel, ski hill and dinner spots">';
    s += '<defs><marker id="' + id + '-in" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker><marker id="' + id + '-out" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--ok)"/></marker></defs>';
    (T.water || []).forEach(function (w) { s += w.stroke ? '<path d="' + w.d + '" fill="none" stroke="var(--water)" stroke-width="' + w.stroke + '" stroke-linecap="round"/>' : '<path d="' + w.d + '" fill="var(--water)"/>'; });
    if (T.waterLabel) s += '<text class="wl" x="' + T.waterLabel[0] + '" y="' + T.waterLabel[1] + '" transform="rotate(-90 ' + T.waterLabel[0] + " " + T.waterLabel[1] + ')" text-anchor="middle">' + esc(T.waterLabel[2]) + "</text>";
    (T.peaks || []).forEach(function (p) { s += mtnGlyph(p[0], p[1], p[2], "peak bg"); });
    (T.roads || []).forEach(function (r) { s += '<path class="' + (r.hw ? "hw" : "lr") + '" d="' + r.d + '"/>'; });
    if (T.bridge) s += '<path class="br" d="' + T.bridge + '"/>';
    if (T.inn) s += '<path class="inn" d="' + T.inn + '" marker-end="url(#' + id + '-in)"/>';
    if (T.out) s += '<path class="outp" d="' + T.out + '" marker-end="url(#' + id + '-out)"/>';
    (T.shields || []).forEach(function (h) { var w = 8 + h[2].length * 6; s += '<rect class="sh" x="' + (h[0] - w / 2) + '" y="' + (h[1] - 7) + '" width="' + w + '" height="14" rx="3"/><text class="sht" x="' + h[0] + '" y="' + (h[1] + 3.5) + '" text-anchor="middle">' + esc(h[2]) + "</text>"; });
    (T.pins || []).forEach(function (p) {
      if (p.k === "hotel") s += '<rect class="ph" x="' + (p.x - 7) + '" y="' + (p.y - 7) + '" width="14" height="14" rx="3"/><text class="pht" x="' + p.x + '" y="' + (p.y + 3.5) + '" text-anchor="middle">H</text>';
      else if (p.k === "dinner") s += '<circle class="pd" cx="' + p.x + '" cy="' + p.y + '" r="6"/>';
      else if (p.k === "ski") s += mtnGlyph(p.x, p.y, 15, "peak");
      else if (!p.nodot) s += '<circle class="ps" cx="' + p.x + '" cy="' + p.y + '" r="4"/>';
      s += '<text class="lab' + (p.muted ? " mu" : "") + '" x="' + p.tx + '" y="' + p.ty + '" text-anchor="' + (p.a || "start") + '">' + esc(p.t) + "</text>";
      if (p.s) s += '<text class="sub" x="' + p.tx + '" y="' + (p.ty + 12) + '" text-anchor="' + (p.a || "start") + '">' + esc(p.s) + "</text>";
    });
    (T.notes || []).forEach(function (n) { if (n.glyph) s += mtnGlyph(n.glyph[0], n.glyph[1], 7, "peak"); s += '<text class="nt ' + n.c + '" x="' + n.x + '" y="' + n.y + '" text-anchor="' + (n.a || "start") + '">' + esc(n.t) + "</text>"; });
    var cp = T.compass || [322, 225];
    s += '<g class="compass" transform="translate(' + (cp[0] - 322) + "," + (cp[1] - 225) + ')"><path d="M318,240 L322,228 L326,240 L322,237 Z"/><text x="322" y="225" text-anchor="middle">N</text></g>';
    return s + "</svg>";
  }
  function townCard(T) {
    var h = '<div class="card"><div class="spread"><h3>' + esc(T.name) + '</h3><span class="small muted">' + esc(T.when) + "</span></div>" + townSVG(T);
    h += '<div class="tlegend"><span><i class="k-in"></i>Road in</span><span><i class="k-out"></i>Road out</span><span><i class="k-h">H</i>Hotel</span><span><i class="k-d"></i>Dinner</span><span><i class="k-s"></i>Ski</span></div>';
    h += '<dl class="kv tkv">' + T.rows.map(function (r) { return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>";
    h += '<div class="row">' + T.places.map(placePill).join("") + "</div></div>";
    return h;
  }
  function townsSection() {
    var cur = S.town || "kelowna", T = D.TOWNS.filter(function (t) { return t.id === cur; })[0] || D.TOWNS[0];
    var h = '<div class="section"><div class="sechead"><h2>Town maps</h2></div><div class="row" style="margin-bottom:8px"><div class="toggle" role="group" aria-label="Town">' + D.TOWNS.map(function (t) { return '<button data-act="town" data-v="' + t.id + '" aria-pressed="' + (t.id === T.id) + '">' + esc(t.name) + "</button>"; }).join("") + "</div></div>";
    return h + townCard(T) + '<p class="note">Schematic maps, not to scale. Tap a place for directions.</p></div>';
  }
  function mapSVG() {
    var st = routeState(), s = '<svg class="map" viewBox="0 0 370 380" role="img" aria-label="Map of the loop: Mercer Island to Kelowna, SilverStar, Revelstoke, Halcyon, Rossland and home">';
    var by = PX("sumas")[1];
    s += '<line x1="0" x2="370" y1="' + by + '" y2="' + by + '" stroke="var(--line)" stroke-dasharray="2 5"/><text x="150" y="' + (by - 6) + '" text-anchor="middle" font-size="11" fill="var(--muted)">CANADA</text><text x="150" y="' + (by + 15) + '" text-anchor="middle" font-size="11" fill="var(--muted)">USA</text>';
    D.LEGS.forEach(function (L) {
      var p = L.path.map(PX).map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ");
      s += '<polyline points="' + p + '" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/>';
    });
    var k = PX("kelowna"), a = PX("apex");
    s += '<line x1="' + k[0] + '" y1="' + k[1] + '" x2="' + a[0] + '" y2="' + a[1] + '" stroke="var(--soft)" stroke-width="2" stroke-dasharray="4 4"/>';
    D.STOPS.forEach(function (sp) {
      var q = PX(sp.k);
      s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (sp.spur ? 4 : 5.5) + '" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>';
      s += '<text x="' + (q[0] + sp.dx) + '" y="' + (q[1] + sp.dy) + '" text-anchor="' + sp.anchor + '" font-size="13" font-weight="700" fill="var(--ink)">' + esc(sp.label) + "</text>";
    });
    D.LEGS.forEach(function (L) { if (L.chip) s += chipSVG(L.chip[0], L.chip[1], L.chip[2]); });
    s += chipSVG(184, 146, "1½ h", true);
    s += '<circle cx="' + st.pos[0].toFixed(1) + '" cy="' + st.pos[1].toFixed(1) + '" r="9" fill="var(--accent)" opacity=".3"/><circle cx="' + st.pos[0].toFixed(1) + '" cy="' + st.pos[1].toFixed(1) + '" r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>';
    return s + "</svg>";
  }
  function renderRoute() {
    var st = routeState(), total = D.LEGS.reduce(function (a, L) { return a + L.hrs; }, 0);
    var h = '<div class="dayhead fade"><div class="kicker">The loop</div><h2>About ' + Math.round(total) + ' hours of driving</h2><div class="muted">' + esc(st.status) + "</div></div>";
    h += '<div class="section"><div class="card">' + mapSVG() + '<div class="meter" aria-label="Driving done"><i style="width:' + Math.min(100, st.done / total * 100).toFixed(1) + '%"></i></div><div class="spread small"><span>' + st.done.toFixed(1) + " h driven</span><span>" + Math.max(0, total - st.done).toFixed(1) + ' h to go</span></div><p class="note">Schematic map with drive times before stops. The dot moves with the clock against the plan, no GPS. Dashed line: the early car\'s Apex stop.</p></div></div>';
    h += '<div class="section"><div class="sechead"><h2>The drives</h2></div><div class="card legs">' + D.LEGS.map(function (L) {
      var dep = L.dep, tbd = L.id === "L6";
      return '<div class="leg"><div class="hrs">' + L.hrs + "<small>hours</small></div><div><b>" + esc(L.from) + " → " + esc(L.to) + '</b><div class="small muted">' + esc(L.date) + " · leave " + (tbd ? "TBD" : fmtT(dep[1]) + " " + dep[2]) + " · " + esc(L.label) + "</div>" + (L.note ? '<div class="small">' + esc(L.note) + "</div>" : "") + (L.dark ? '<div class="small"><span class="tag">' + esc(L.dark) + "</span></div>" : "") + "</div></div>";
    }).join("") + '<div class="row"><a class="pill" href="' + D.LINKS.drivebc + '" target="_blank" rel="noopener">' + IC.out + "DriveBC road conditions</a></div></div></div>";
    h += townsSection();
    h += '<div class="section"><div class="sechead"><h2>Border checklists</h2></div>' + D.BORDERS.map(function (b) {
      return '<div class="card"><div class="spread"><h3>' + esc(b.title) + '</h3><span class="tag">Clocks ' + esc(b.clock) + '</span></div><div class="small muted">' + esc(b.date) + '</div><ul class="dots">' + b.items.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>" +
        (b.id === "south" ? '<div class="row"><a class="pill" href="' + D.LINKS.cdc + '" target="_blank" rel="noopener">' + IC.out + "CDC dog rules</a></div>" : '<div class="row"><a class="pill" href="' + D.LINKS.cbsa + '" target="_blank" rel="noopener">' + IC.out + "Border wait times</a></div>") + "</div>";
    }).join("") + "</div>";
    h += '<div class="section"><div class="card"><h3>Winter tires</h3><p>BC requires winter tires or chains on most routes from Oct 1 to Apr 30. Check both cars before Dec 19.</p><div class="row"><a class="pill" href="' + D.LINKS.tires + '" target="_blank" rel="noopener">' + IC.out + "BC tire and chain routes</a></div></div>";
    h += '<div class="card"><h3>Cars</h3><p>Two cars leave Mercer Island on Dec 26: the early car via Apex and a second car straight to Kelowna. Who rides where is still TBD: seven of us, two dogs and ski gear.</p></div></div>';
    return h;
  }

  /* ---------- SNOW ---------- */
  function snowFor(k) { var s = S.snow; return s && s.resorts && s.resorts[k] && s.resorts[k].days ? s.resorts[k] : null; }
  function faceSVG(hi) {
    var order = ["apex", "silverstar", "red", "revelstoke"], W = 340, base = 150, maxH = 118, s = '<svg class="face" viewBox="0 0 ' + W + ' 178" role="img" aria-label="Vertical drop of our four mountains, to scale">';
    order.forEach(function (k, i) {
      var r = D.RESORTS[k], hgt = r.vert / 5620 * maxH, cx = 46 + i * 82, half = 48, top = base - hgt;
      var on = !hi || hi === k;
      var fill = hi === k ? "var(--accent)" : on ? "var(--soft)" : "var(--raise)";
      s += '<path d="M' + (cx - half) + " " + base + " L" + cx + " " + top + " L" + (cx + half) + " " + base + 'Z" fill="' + fill + '" stroke="var(--line)" opacity="' + (on ? 1 : .8) + '"/>';
      var capH = Math.min(18, hgt * .28), cw = half * capH / hgt;
      s += '<path d="M' + (cx - cw) + " " + (top + capH) + " L" + cx + " " + top + " L" + (cx + cw) + " " + (top + capH) + " L" + (cx + cw * .3) + " " + (top + capH * .7) + " L" + (cx - cw * .2) + " " + (top + capH) + 'Z" fill="#fff" opacity=".9"/>';
      s += '<text x="' + cx + '" y="' + (top - 6) + '" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">' + r.vert.toLocaleString("en-US") + " ft</text>";
      s += '<text x="' + cx + '" y="' + (base + 18) + '" text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--muted)">' + esc(r.short) + "</text>";
    });
    return s + '<line x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '" stroke="var(--line)"/></svg>';
  }
  function fmtC(v) { return v == null || v === "" ? "—" : (v > 0 ? "+" : "") + v + "°"; }
  function fmtCm(v) { return v == null || v === "" ? "—" : v + " cm"; }
  function nowTiles(k) {
    var s = snowFor(k); if (!s) return "";
    var r = s.report || {}, t = s.temps || {};
    var tiles = [["Base depth", fmtCm(r.base)], ["New 24 h", fmtCm(r.new24)], ["New 48 h", fmtCm(r.new48)], ["Base temp", fmtC(t.base)], ["Peak temp", fmtC(t.peak)]];
    var h = '<div class="now5">' + tiles.map(function (x) { return '<div class="nt"><b>' + esc(x[1]) + "</b><span>" + esc(x[0]) + "</span></div>"; }).join("") + "</div>";
    var src = [];
    if (r.status) src.push(esc(r.status));
    if (r.asOf) src.push("Snow: " + esc(r.src || "resort report") + ", " + esc(r.asOf));
    if (t.issued) src.push("Temps: snow-forecast.com for now at " + (t.baseElev ? t.baseElev.toLocaleString("en-US") + " m" : "base") + " / " + (t.peakElev ? t.peakElev.toLocaleString("en-US") + " m" : "peak") + ", issued " + esc(t.issued));
    if (src.length) h += '<p class="small muted">' + src.join(" · ") + "</p>";
    return h;
  }
  function barsHTML(k) {
    var s = snowFor(k); if (!s) return '<p class="note">The Snow desk hasn\'t posted a forecast yet.</p>';
    var max = Math.max(10, Math.max.apply(null, s.days.map(function (x) { return x.snow || 0; }))), ours = RES_DATES[k];
    return '<div class="bars">' + s.days.slice(0, 6).map(function (x) {
      var v = x.snow == null ? null : x.snow, on = ours.indexOf(x.d) >= 0;
      return '<div class="bar"><span class="v">' + (v == null ? "?" : v) + '</span><i class="col' + (on ? " ours" : "") + '" style="height:' + ((v || 0) / max * 100).toFixed(0) + '%"></i><span class="d">' + fmtD(x.d).slice(0, 3) + " " + Number(x.d.slice(8)) + "</span></div>";
    }).join("") + "</div>";
  }
  function powderMeter(k) {
    var s = snowFor(k), ours = RES_DATES[k], today = dayKey(nowMs(), "PCT");
    if (s) {
      var hit = s.days.filter(function (x) { return ours.indexOf(x.d) >= 0; });
      if (hit.length) {
        var d0 = ours[0], win = s.days.filter(function (x) { return dnum(x.d) >= dnum(d0) - 2 && dnum(x.d) <= dnum(d0); });
        var cm = win.reduce(function (a, x) { return a + (x.snow || 0); }, 0);
        return '<div><div class="spread small"><b>Powder meter: ' + cm + ' cm</b><span class="muted">3 days up to ' + esc(fmtD(d0)) + '</span></div><div class="meter"><i style="width:' + Math.min(100, cm / 40 * 100).toFixed(0) + '%"></i></div></div>';
      }
    }
    var reach = dnum(ours[0]) - 5 - dnum(today);
    if (reach > 0) return '<p class="small muted">The 6-day forecast reaches ' + esc(fmtD(ours[0])) + " in about " + reach + " day" + (reach === 1 ? "" : "s") + ".</p>";
    return "";
  }
  function climateHTML(k) {
    var c = D.RESORTS[k].climate, dots = function (n) { var o = ""; for (var i = 0; i < 7; i++) o += '<i class="' + (n >= i + 1 ? "on" : n > i ? "half" : "") + '"></i>'; return o; };
    return '<dl class="kv"><dt>December</dt><dd>' + c.dec + ' cm a week <span class="daysdots" title="' + c.decDays + ' snowy days a week">' + dots(c.decDays) + '</span></dd><dt>January</dt><dd>' + c.jan + ' cm a week <span class="daysdots" title="' + c.janDays + ' snowy days a week">' + dots(c.janDays) + "</span></dd></dl>";
  }
  function passMatrix() {
    var map = { ok: ["c-ok", "✓"], "$": ["c-buy", "$"], cat: ["c-cat", "Cat"], no: ["c-no", "—"], "?": ["c-q", "?"] };
    var h = '<div class="card"><div class="mxwrap"><table class="mx"><thead><tr><th></th>' + D.SKIDAYS.map(function (d) { return "<th>" + esc(d.label) + "<br>" + esc(d.mtn) + '<br><span class="pt pt-' + esc(d.pk) + '">' + esc(d.pass) + "</span></th>"; }).join("") + "</tr></thead><tbody>";
    D.PEOPLE.forEach(function (p) {
      h += "<tr><td>" + esc(p.name) + "</td>" + D.PASSES[p.id].map(function (c) { var m = map[c]; return '<td class="' + m[0] + '">' + m[1] + "</td>"; }).join("") + "</tr>";
    });
    h += '</tbody></table></div><div class="legend"><span><b class="c-ok">✓</b>Pass covers it</span><span><b class="c-buy">$</b>Buy a ticket</span><span><b class="c-cat">Cat</b>Big Red Cats</span><span><b class="c-no">—</b>Not with us yet</span><span><b class="c-q">?</b>To confirm</span></div>' +
      '<div class="kicker" style="margin-top:14px">Who has what pass</div><dl class="kv passkv">' + D.PEOPLE.map(function (p) { return "<dt>" + esc(p.name) + "</dt><dd>" + esc(p.pass) + "</dd>"; }).join("") + "</dl>" +
      '<ul class="dots" style="margin-top:8px">' + D.PASS_SOURCE.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" +
      '<div class="kicker" style="margin-top:14px">How the passes work here</div><ul class="dots">' + D.PASS_NOTES.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul></div>";
    return h;
  }
  function renderSnow() {
    var h = '<div class="dayhead fade"><div class="kicker">Snow desk</div><h2>Four mountains and a cat</h2><div class="muted">' + (S.snow ? "Forecast updated " + esc(S.snow.updatedLabel) + " · " + esc(S.snow.source) : "Waiting for the Snow desk's first forecast.") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Vertical face-off</h2></div><div class="card">' + faceSVG(null) + '<p class="note">To scale. Revelstoke has nearly three times Apex\'s vertical.</p></div></div>';
    h += '<div class="section"><div class="sechead"><h2>Snow board</h2></div>' + RES_ORDER.map(function (k) {
      var r = D.RESORTS[k];
      return '<div class="card"><div class="spread"><div><h3>' + esc(r.short) + '</h3><div class="small muted">Our day: ' + esc(r.day) + '</div></div><button class="pill" data-go="res-' + k + '">Guide</button></div>' + nowTiles(k) + '<div class="kicker">Next 6 days (new snow, mid-mountain)</div>' + barsHTML(k) + powderMeter(k) + '<div class="row"><a class="pill" href="https://www.snow-forecast.com/resorts/' + r.sf + '/6day/mid" target="_blank" rel="noopener">' + IC.out + "6-day forecast</a><a class=\"pill\" href=\"https://www.snow-forecast.com/resorts/" + r.sf + '/snow-report" target="_blank" rel="noopener">' + IC.out + "Snow report</a></div></div>";
    }).join("") + '<p class="note">Red bars are our ski days. Forecast snow is in cm at mid-mountain; the resorts\' own reports are the final word.</p></div>';
    h += '<div class="section"><div class="sechead"><h2>Powder odds for our week</h2></div><div class="card"><p>At all four mountains, the snowiest week of the year is week 3 of December: the week before we arrive.</p>' + RES_ORDER.map(function (k) { return '<div><b>' + esc(D.RESORTS[k].short) + "</b>" + climateHTML(k) + "</div>"; }).join("") + '<p class="note">Typical snow per week and snowy days per week (dots, out of 7), from snow-forecast.com\'s 11 years of model history at mid-mountain.</p></div></div>';
    h += '<div class="section"><div class="sechead"><h2>Who needs a ticket</h2></div>' + passMatrix() + "</div>";
    h += '<div class="section"><div class="sechead"><h2>Mountain guides</h2></div><div class="reslist">' + RES_ORDER.map(function (k) {
      var r = D.RESORTS[k]; return '<button class="resbtn" data-go="res-' + k + '"><b>' + esc(r.short) + "</b><span>" + esc(r.line) + " · " + esc(r.day) + '</span><span class="go">Open</span></button>';
    }).join("") + '<button class="resbtn" data-go="brc"><b>Big Red Cats</b><span>Cat skiing · Wed Dec 30 · ' + esc(names(D.CAT)) + '</span><span class="go">Open</span></button></div></div>';
    return h;
  }
  function renderResort(k) {
    var r = D.RESORTS[k]; if (!r) return renderSnow();
    var runs = LS.get("runs", {}), mine = (runs[(S.me || "x") + ":" + k] || []);
    var h = '<div class="dayhead fade"><button class="linkbtn" data-go="snow">← Snow</button><div class="kicker" style="margin-top:8px">' + esc(r.day) + " · " + esc(r.pass) + "</div><h2>" + esc(r.name) + '</h2><div class="muted" style="font-family:var(--display);font-size:22px;font-style:italic">' + esc(r.line) + "</div></div>";
    h += '<div class="section"><div class="card">' + faceSVG(k) + '<div class="stats">' + r.stats.map(function (s) { return '<div class="stat"><b>' + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>"; }).join("") + "</div></div></div>";
    h += '<div class="section"><div class="sechead"><h2>Snow</h2></div><div class="card">' + nowTiles(k) + '<div class="kicker">Next 6 days (new snow, mid-mountain)</div>' + barsHTML(k) + powderMeter(k) + climateHTML(k) + '<div class="row"><a class="pill" href="' + r.site + '" target="_blank" rel="noopener">' + IC.out + "Resort site: lifts, webcams, trail map</a></div></div></div>";
    var cols = RES_COL[k];
    h += '<div class="section"><div class="sechead"><h2>Our day here</h2></div><div class="card"><dl class="kv">' + D.PEOPLE.map(function (p) {
      var c = cols.map(function (i) { return D.PASSES[p.id][i]; }), lab = { ok: "Pass covers it", "$": "Buy a ticket", cat: "Big Red Cats", no: "Not with us yet", "?": "To confirm" };
      var uniq = c.filter(function (v, i) { return c.indexOf(v) === i; });
      return "<dt>" + esc(p.name) + "</dt><dd>" + uniq.map(function (v) { return esc(lab[v]); }).join(", then ") + "</dd>";
    }).join("") + "</dl></div></div>";
    h += '<div class="section"><div class="sechead"><h2>Suggested day</h2></div><div class="card plan">' + r.plan.map(function (p) { return "<div><b>" + esc(p[0]) + "</b><span>" + esc(p[1]) + "</span></div>"; }).join("") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Top 5 for experts</h2><span class="small muted">' + (S.me ? mine.length + " of 5 skied" : "") + '</span></div><div class="card"><ol class="top5">' + r.top.map(function (t, i) {
      var on = mine.indexOf(i) >= 0;
      return "<li><div><b>" + esc(t[0]) + "</b><span>" + esc(t[1]) + "</span></div>" + (S.me ? '<button class="tick" data-act="run" data-res="' + k + '" data-i="' + i + '" aria-pressed="' + on + '" aria-label="Skied it">' + (on ? "✓" : "") + "</button>" : "<i></i>") + "</li>";
    }).join("") + "</ol>" + (mine.length === 5 ? '<p class="kicker">Run hunter: all five. Legend.</p>' : "") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Fun facts</h2></div><div class="card facts">' + r.facts.map(function (f) { return "<p>" + esc(f) + "</p>"; }).join("") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Eat and après</h2></div><div class="card"><ul class="dots">' + r.eat.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul></div></div>";
    return h;
  }
  function renderBRC() {
    var b = D.BRC;
    var h = '<div class="dayhead fade"><button class="linkbtn" data-go="snow">← Snow</button><div class="kicker" style="margin-top:8px">Wed Dec 30 · Rossland</div><h2>Big Red Cats</h2><div class="muted">Cat crew: ' + esc(names(b.crew)) + "</div></div>";
    h += '<div class="section"><div class="card accent"><h3>Booking</h3><p>' + esc(b.status) + '</p><dl class="kv">' + (b.invoices || []).map(function (v) { return "<dt>" + esc(v[0]) + '</dt><dd><button class="copy" data-copy="' + esc(v[1]) + '">' + esc(v[1]) + "</button></dd>"; }).join("") + '<dt>Email</dt><dd>' + esc(b.email) + '</dd></dl><div class="row">' + phonePills(b.phone) + "</div></div></div>";
    h += '<div class="section"><div class="card"><dl class="kv">' + b.facts.map(function (f) { return "<dt>" + esc(f[0]) + "</dt><dd>" + esc(f[1]) + "</dd>"; }).join("") + "</dl></div></div>";
    var crewTodos = []; D.CAT.forEach(function (p) { myTodos(p).forEach(function (x) { if (x.id.indexOf("brc") === 0) crewTodos.push(x); }); });
    h += '<div class="section"><div class="sechead"><h2>Crew paperwork</h2></div>' + todoListHTML(crewTodos, true) + "</div>";
    return h;
  }

  /* ---------- CREW ---------- */
  function renderCrew() {
    var h = '<div class="dayhead fade"><div class="kicker">The crew</div><h2>Seven on the road, nine in Rossland</h2><div class="muted">Three rooms, two dogs. Vicken and Rosemary meet us in Rossland.</div></div>';
    h += '<div class="section"><div class="people">' + D.PEOPLE.map(function (p) {
      return '<button class="person' + (S.me === p.id ? " me" : "") + '" data-act="person" data-id="' + p.id + '"><b>' + esc(p.name) + "</b><span>" + esc(p.pass) + "</span></button>";
    }).join("") + "</div></div>";
    if (S.me) {
      var all = myTodos().sort(function (a, b) { return (isDone(a.key) - isDone(b.key)) || (a.t.due < b.t.due ? -1 : 1); });
      h += '<div class="section"><div class="sechead"><h2>' + esc(nm(S.me)) + "'s to-dos</h2></div>" + (all.length ? todoListHTML(all) : '<div class="card"><p>Nothing assigned.</p></div>') + "</div>";
    } else h += pickerCard();
    h += '<div class="section"><div class="sechead"><h2>Where we sleep</h2></div>' + ["fairfield", "sutton", "josie"].map(function (k) {
      var s = D.STAYS[k];
      return '<div class="card"><div class="spread"><h3>' + esc(s.name) + '</h3></div><div class="small muted">' + esc(s.nights) + "</div><p>" + esc(s.note) + "</p>" + confKV(s.conf) + '<div class="row">' + placePill(s.place) + phonePills(s.phone) + "</div></div>";
    }).join("") + '<div class="card"><p><b>Josie rooms:</b> Room 1 Rami, Susie, Skye + Minnie · Room 2 Jad & Ginny · Room 3 Rebecca & Jake + Aley. In Revelstoke, all seven share one suite. Vicken and Rosemary booked their own stay in Rossland.</p></div></div>';
    h += '<div class="section"><div class="sechead"><h2>Pup plan</h2></div><div class="card">' + D.DOGS.map(function (d) { return '<div><div class="kicker">' + esc(d.where) + "</div><p>" + esc(d.text) + "</p></div>"; }).join("") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Road-trip songs</h2><button class="linkbtn" data-act="song">Add a song</button></div><div class="card">' + (S.songs.length ? '<ul class="dots">' + S.songs.map(function (s) { return "<li><b>" + esc(s.title) + "</b>" + (s.artist ? " · " + esc(s.artist) : "") + ' <span class="muted">(' + esc(nm(s.by)) + ")</span></li>"; }).join("") + "</ul>" : "<p>No songs yet. Add the first one.</p>") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Packing list</h2><span class="small muted">Ticks stay on this phone</span></div><div class="card">' + D.PACKING.map(function (g, gi) {
      var pk = LS.get("pack", {});
      return '<div><div class="kicker">' + esc(g.h) + "</div>" + g.items.map(function (it, ii) { var key = gi + "." + ii, on = !!pk[key]; return '<div class="todo' + (on ? " done" : "") + '"><button class="tick" data-act="pack" data-key="' + key + '" aria-pressed="' + on + '" aria-label="Packed">' + (on ? "✓" : "") + '</button><div class="txt">' + esc(it) + "</div></div>"; }).join("") + "</div>";
    }).join("") + "</div></div>";
    h += '<div class="section"><div class="sechead"><h2>Prediction Pool</h2></div><div class="card"><p>' + (poolLocked() ? "Picks are locked." : "Picks lock Dec 26 at 5:00 AM PT.") + '</p><div class="row"><button class="btn sm" data-act="pool">' + (poolLocked() ? "See the picks" : "Make or change my picks") + "</button></div></div>" + poolBoardCard() + "</div>";
    h += '<div class="section"><div class="sechead"><h2>Trace the snow</h2></div><div class="card plan">' + D.HISTORY.map(function (x) { return "<div><b>" + esc(x[0]) + "</b><span>" + esc(x[1]) + "</span></div>"; }).join("") + "</div></div>";
    h += '<div class="section"><div class="card"><h3>Something wrong or missing?</h3><p>Send Rami a note from here.</p><div class="row"><button class="btn sm ghost" data-act="flagform">Flag something</button>' + (phase() === "post" || S.isOwner ? '<button class="btn sm ghost" data-act="wrapped">Trip Wrapped</button>' : "") + "</div></div></div>";
    return h;
  }
  function personSheet(after) {
    var h = '<div class="people">' + D.PEOPLE.map(function (p) { return '<button class="person' + (S.me === p.id ? " me" : "") + '" data-act="setme" data-id="' + p.id + '"' + (after ? ' data-after="' + after + '"' : "") + "><b>" + esc(p.name) + "</b><span>" + esc(p.room) + "</span></button>"; }).join("") + "</div><p class=\"note\">This only sets your view on this phone.</p>";
    openSheet("Pick your name", "Who are you?", h);
  }
  function personInfo(id) {
    var p = D.PEOPLE.filter(function (x) { return x.id === id; })[0];
    var row = D.PASSES[id], lab = { ok: "✓", "$": "Ticket", cat: "Cat", no: "—", "?": "?" };
    var h = '<dl class="kv"><dt>Pass</dt><dd>' + esc(p.pass) + "</dd><dt>Rossland</dt><dd>" + esc(p.room) + "</dd></dl>";
    h += '<div class="kicker">Ski days</div><dl class="kv">' + D.SKIDAYS.map(function (d, i) { return "<dt>" + esc(d.label) + " · " + esc(d.mtn) + "</dt><dd>" + esc(lab[row[i]]) + "</dd>"; }).join("") + "</dl>";
    var mine = ALL.filter(function (it) { return it.who && it.who.indexOf(id) >= 0; });
    if (mine.length) h += '<div class="kicker">Just for ' + esc(p.name) + '</div><ul class="dots">' + mine.map(function (it) { return "<li>" + esc(fmtD(it.d || it.day.date)) + ", " + (it.tbd ? esc(it.tbd) : fmtT(it.t) + " " + it.z) + ": " + esc(it.title) + "</li>"; }).join("") + "</ul>";
    var td = myTodos(id); if (td.length) h += '<div class="kicker">To-dos</div>' + todoListHTML(td);
    openSheet(p.room, p.name, h);
  }

  /* ---------- sheets ---------- */
  function openSheet(kicker, title, html, mount) {
    var sh = $("sheet");
    sh.innerHTML = '<div class="sheet-top"><div><div class="kicker">' + esc(kicker) + '</div><h2 id="sheet-title">' + esc(title) + '</h2></div><button class="x" data-act="close" aria-label="Close">×</button></div>' + html;
    $("scrim").classList.remove("hidden");
    S.lastFocus = document.activeElement;
    if (mount) mount();
    var x = sh.querySelector(".x"); if (x) x.focus();
  }
  function closeSheet() { $("scrim").classList.add("hidden"); $("sheet").innerHTML = ""; if (S.lastFocus && S.lastFocus.focus) S.lastFocus.focus(); }
  function directions(k) {
    var p = D.PLACES[k]; if (!p) return;
    var q = encodeURIComponent(p.q);
    var h = (p.addr ? '<p><button class="copy" data-copy="' + esc(p.addr) + '">' + esc(p.addr) + "</button></p>" : "") + '<div class="row"><a class="btn" href="https://maps.apple.com/?daddr=' + q + '&dirflg=d" target="_blank" rel="noopener">Apple Maps</a><a class="btn ghost" href="https://www.google.com/maps/dir/?api=1&destination=' + q + '&travelmode=driving" target="_blank" rel="noopener">Google Maps</a></div>';
    openSheet("Directions", p.name, h);
  }
  function glovebox(dayId) {
    var day = D.DAYS.filter(function (d) { return d.id === dayId; })[0]; if (!day) return;
    var h = '<div class="card raise"><div class="kicker">' + esc(fmtD(day.date)) + "</div><h3>" + esc(day.title) + "</h3>";
    if (day.stay) { var s = D.STAYS[day.stay]; h += '<div><div class="kicker">Tonight</div><p><b>' + esc(s.name) + "</b>" + (D.PLACES[s.place].addr ? "<br>" + esc(D.PLACES[s.place].addr) : "") + "</p>" + confKV(s.conf) + (s.phone ? '<p class="small">' + s.phone.map(function (p) { return esc(p[0]) + ": " + esc(p[1]); }).join("<br>") + "</p>" : "") + "</div>"; }
    day.items.filter(function (it) { return it.conf || it.phone; }).forEach(function (it) {
      if (it.title.indexOf("Check in") === 0) return;
      h += '<div><div class="kicker">' + (it.tbd ? esc(it.tbd) : fmtT(it.t) + " " + it.z) + "</div><p><b>" + esc(it.title) + "</b></p>" + confKV(it.conf) + (it.phone ? '<p class="small">' + it.phone.map(function (p) { return esc(p[0]) + ": " + esc(p[1]); }).join("<br>") + "</p>" : "") + "</div>";
    });
    h += '<p class="small"><b>Emergency:</b> 911 in Canada and the US.</p></div><p class="note">Screenshot this card for dead zones on the highway.</p>';
    openSheet("Glovebox card", fmtD(day.date), h);
  }
  function songSheet() {
    if (!S.me) { personSheet("song"); return; }
    var h = '<form id="songform" class="field"><label for="st">Song</label><input id="st" name="title" maxlength="80" required><label for="sa">Artist</label><input id="sa" name="artist" maxlength="80"><div class="row"><button class="btn" type="submit">Add it</button></div><p class="note">' + (S.db ? "Everyone sees the list. Claude turns it into playlists for each drive." : "Next you\'ll send it to " + D.CAPTAIN.name + " so it joins the family list.") + "</p></form>";
    openSheet("Road-trip songs", "Add a song", h, function () {
      $("songform").addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target, title = f.title.value.trim(), artist = f.artist.value.trim(); if (!title) return;
        var row = { title: title, artist: artist, by: S.me, at: Date.now() }; if (!S.db) row.local = true;
        if (S.db) S.db.collection("songs").add(row).then(function () { toast("Added"); closeSheet(); }, function () { toast("Couldn't add it"); });
        else { S.songs.push(row); render(); sendSheet("Road-trip songs", "Send your song", "Added on this phone. Send it to " + D.CAPTAIN.name + " so it joins everyone's list.", "[Powder Highway] Song from " + nm(S.me), title + (artist ? " by " + artist : "") + "\n\nPHSONG " + S.me + " " + JSON.stringify({ title: title, artist: artist })); }
      });
    });
  }
  function flagSheet() {
    var h = '<form id="flagform" class="field"><label for="ft">What\'s wrong or missing?</label><textarea id="ft" name="t" maxlength="500" required></textarea><div class="row"><button class="btn" type="submit">Send to Rami</button></div></form>';
    openSheet("Flag it", "Tell Rami", h, function () { $("flagform").addEventListener("submit", function (e) { e.preventDefault(); var t = e.target.t.value.trim(); if (t) { closeSheet(); flag(t); } }); });
  }
  function captainSheet() {
    var pv = LS.get("preview", "") || "";
    var h = '<div class="card"><h3>Preview the app on another date</h3><p class="small">Times are BC time (PCT). Only this phone sees the preview.</p><div class="field"><input type="datetime-local" id="pv" value="' + esc(pv) + '"></div><div class="row"><button class="btn sm" data-act="setpreview">Preview</button><button class="btn sm ghost" data-act="clearpreview">Back to now</button></div><div class="row">' +
      [["2026-12-10T08:00", "Advent Dec 10"], ["2026-12-27T08:30", "Dec 27 morning"], ["2026-12-29T09:30", "Ferry day"], ["2026-12-31T19:45", "NYE"], ["2027-01-02T21:00", "Wrapped"]].map(function (x) { return '<button class="pill" data-act="preview" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
    h += '<div class="card"><h3>Flags from the family</h3>' + (S.flags.length ? '<ul class="dots">' + S.flags.map(function (f) { return "<li><b>" + esc(nm(f.by)) + ":</b> " + esc(f.text) + "</li>"; }).join("") + "</ul>" : "<p>None yet.</p>") + "</div>";
    var A = S.poolAnswers || {};
    h += '<div class="card"><h3>Prediction Pool answers</h3><form id="ansform">' + D.POOL.questions.map(function (q) {
      var v = A[q.id] == null ? "" : A[q.id], input;
      if (q.type === "person") input = '<select name="' + q.id + '"><option value="">Not yet</option>' + D.PEOPLE.map(function (p) { return '<option value="' + p.id + '"' + (v === p.id ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>";
      else if (q.type === "day") input = daySelect(q.id, v, "Not yet");
      else if (q.type === "mtn") input = mtnSelect(q.id, v, "Not yet");
      else if (q.type === "text") input = '<select name="' + q.id + '" multiple size="4">' + D.PEOPLE.map(function (p) { return '<option value="' + p.id + '"' + (Array.isArray(v) && v.indexOf(p.id) >= 0 ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + '</select><span class="note">Pick the winner(s)</span>';
      else input = '<input type="' + (q.type === "time" ? "time" : "number") + '" name="' + q.id + '" value="' + esc(v) + '">';
      return '<div class="pick"><label>' + esc(q.q) + "</label>" + input + "</div>";
    }).join("") + '<div class="row"><button class="btn sm" type="submit">Save answers</button></div></form></div>';
    var done = 0, tot = 0; D.TODOS.forEach(function (t) { todoKeys(t).forEach(function (p) { tot++; if (isDone(t.id + "-" + p)) done++; }); });
    h += '<div class="card"><h3>Family to-dos</h3><p>' + done + " of " + tot + " done.</p>" + D.PEOPLE.map(function (p) { var l = myTodos(p.id), d = l.filter(function (x) { return isDone(x.key); }).length; return '<div class="spread small"><span>' + esc(p.name) + "</span><span>" + d + " / " + l.length + "</span></div>"; }).join("") + "</div>";
    h += '<div class="card"><h3>Open loops</h3><ul class="dots">' + D.LOOPS.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + '</ul><p class="note">To change the plan, ask Claude in the Xmas 2026-2027 project.</p></div>';
    openSheet("Captain", "Rami's controls", h, function () {
      $("ansform").addEventListener("submit", function (e) {
        e.preventDefault(); var f = e.target, ans = {};
        D.POOL.questions.forEach(function (q) {
          var el = f.elements[q.id];
          if (q.type === "text") { ans[q.id] = Array.prototype.filter.call(el.options, function (o) { return o.selected; }).map(function (o) { return o.value; }); }
          else if (el.value !== "") ans[q.id] = q.type === "num" ? Number(el.value) : el.value;
        });
        S.poolAnswers = ans;
        if (S.db) S.db.doc("poolAnswers/main").set(ans).then(function () { toast("Answers saved"); }, function () { toast("Couldn't save answers"); });
        else toast("Saved on this phone only");
        render();
      });
    });
  }

  /* ---------- WRAPPED ---------- */
  function wrapped() {
    var sc = scores(), champ = sc && sc[0] && sc[0].pts ? nm(sc[0].p) : null;
    var dinners = ALL.filter(function (it) { return it.meal; }).length;
    var total = D.LEGS.reduce(function (a, L) { return a + L.hrs; }, 0);
    var slides = [
      ["Powder Highway 2026–27", "Wrapped", "Eight days, seven of us, two dogs. Tap to play."],
      ["We drove", "~" + Math.round(total) + " h", "One loop: Seattle, Kelowna, SilverStar, Revelstoke, Halcyon, Rossland and home. Two border crossings, one ferry."],
      ["We skied", "4 + 1", "Apex, SilverStar, Revelstoke and RED, plus a day of cat skiing with Big Red Cats."],
      ["The biggest one", "5,620 ft", "Revelstoke's vertical: the most in North America."],
      ["We soaked", "6 + 1", "Six massages and one private yoga class at Halcyon Hot Springs."],
      ["We ate", dinners + " dinners", "From Old Vines in Kelowna to New Year's Eve at The Josie."],
      ["Prediction Pool", champ ? champ : "TBD", champ ? "This year's champion. Bragging rights until next Christmas." : "Rami enters the answers in Captain to crown a winner."],
      ["The soundtrack", S.songs.length + " songs", S.songs.length ? "Picked by " + names(S.songs.map(function (s) { return s.by; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; })) + "." : "Next year, more songs."],
      ["See you next Christmas", "2027", "Same family. New mountains?"]
    ];
    var i = 0, st = $("story");
    function draw() {
      var s = slides[i];
      st.innerHTML = '<div class="bars2">' + slides.map(function (_, j) { return '<i class="' + (j <= i ? "on" : "") + '"></i>'; }).join("") + '</div><div class="slide fade"><div class="kicker" style="color:#E8959A">' + esc(s[0]) + '</div><div class="big">' + esc(s[1]) + "</div><p>" + esc(s[2]) + '</p></div><div class="nav2"><button data-w="prev"' + (i ? "" : " disabled") + '>Back</button><button data-w="close">Close</button><button data-w="next">' + (i === slides.length - 1 ? "Done" : "Next") + "</button></div>";
    }
    st.onclick = function (e) {
      var b = e.target.closest("[data-w]"); var w = b ? b.getAttribute("data-w") : "next";
      if (w === "close" || (w === "next" && i === slides.length - 1)) { st.classList.add("hidden"); st.onclick = null; return; }
      if (w === "prev") i = Math.max(0, i - 1); else i = Math.min(slides.length - 1, i + 1);
      draw();
    };
    draw(); st.classList.remove("hidden");
  }

  /* ---------- RADIO: Powder Highway Radio ----------
     Episodes are MP3s encrypted with the family key (radio/*.bin, added with tools/radio.py).
     "Save for the drive" keeps the encrypted file in the phone's cache (ph-radio-v1) so it plays with no signal.
     The player lives outside #view so playback survives tab changes and the once-a-minute re-render. */
  var RCACHE = "ph-radio-v1";
  var SILENT = "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAABgAAAykAWlpaWlpaWlpaWlpaWlpaWnt7e3t7e3t7e3t7e3t7e3t7nJycnJycnJycnJycnJycnL29vb29vb29vb29vb29vb293t7e3t7e3t7e3t7e3t7e3t7/////////////////////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQCowAAAAAAAAMpso+sIAAAAAAAAAAAAAAAAAD/80DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsRbAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=";
  var EPS = D.RADIO || [];
  var R = { cur: null, url: null, dl: {}, saved: {}, loading: null, unlocked: false };
  var RI = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="3.8" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1" fill="currentColor" stroke="none"/></svg>',
    wait: '<svg viewBox="0 0 24 24" aria-hidden="true" class="spin"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">15</text></svg>',
    fwd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/><text x="12" y="15.2" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">30</text></svg>'
  };
  function epBy(n) { return EPS.filter(function (e) { return e.n === n; })[0]; }
  function hasAudio(e) { return !!(e && e.file); }
  function mbs(b) { return (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB"; }
  function epMin(s) { return Math.max(1, Math.round(s / 60)) + " min"; }
  function mmss(s) { s = Math.max(0, Math.floor(s || 0)); var m = Math.floor(s / 60), x = s % 60; return m + ":" + (x < 10 ? "0" : "") + x; }
  function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function isStandalone() { return navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches); }
  function onRadioView() { var r = route(); return r === "radio" || r === "today"; }
  function paintRadio() { if (onRadioView() && $("scrim").classList.contains("hidden")) render(); }

  function refreshSaved() {
    if (!("caches" in window)) return Promise.resolve();
    return caches.open(RCACHE).then(function (c) {
      return Promise.all(EPS.filter(hasAudio).map(function (e) { return c.match(e.file).then(function (hit) { if (hit) R.saved[e.n] = true; else delete R.saved[e.n]; }); }));
    }).then(paintRadio, function () {});
  }
  function fetchBytes(e, onp) {
    return fetch(e.file).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      var total = e.bytes || Number(r.headers.get("content-length")) || 0;
      if (!r.body || !r.body.getReader) return r.arrayBuffer();
      var rd = r.body.getReader(), parts = [], got = 0;
      function pump() {
        return rd.read().then(function (x) {
          if (x.done) return;
          parts.push(x.value); got += x.value.length;
          if (onp && total) onp(Math.min(0.99, got / total));
          return pump();
        });
      }
      return pump().then(function () { var out = new Uint8Array(got), o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; }); return out.buffer; });
    });
  }
  function paintProg(n) { var el = $("rprog" + n); if (el) el.textContent = "Saving " + Math.round((R.dl[n] || 0) * 100) + "%"; }
  /* Download an episode into the phone's cache; resolves with the encrypted bytes. */
  function saveEp(e) {
    if (!hasAudio(e)) return Promise.reject(new Error("no audio"));
    if (R.dl[e.n] != null) return R.dl["p" + e.n];
    R.dl[e.n] = 0; paintRadio();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (x) {}
    var p = fetchBytes(e, function (f) { R.dl[e.n] = f; paintProg(e.n); }).then(function (buf) {
      if (!("caches" in window)) return buf;
      return caches.open(RCACHE).then(function (c) {
        return c.put(e.file, new Response(buf, { headers: { "Content-Type": "application/octet-stream" } }));
      }).then(function () { R.saved[e.n] = true; return buf; }, function () { toast("Not enough space on this phone to save Episode " + e.n); return buf; });
    }).then(function (buf) { delete R.dl[e.n]; delete R.dl["p" + e.n]; paintRadio(); return buf; }, function (err) {
      delete R.dl[e.n]; delete R.dl["p" + e.n];
      toast(navigator.onLine === false ? "No signal. Episode " + e.n + " isn't saved on this phone yet." : "Couldn't load Episode " + e.n + ". Try again.");
      paintRadio(); throw err;
    });
    R.dl["p" + e.n] = p;
    return p;
  }
  function saveAll() {
    var todo = EPS.filter(function (e) { return hasAudio(e) && !R.saved[e.n]; });
    var chain = Promise.resolve();
    todo.forEach(function (e) { chain = chain.then(function () { return saveEp(e).catch(function () {}); }); });
    chain.then(function () { var left = EPS.filter(function (e) { return hasAudio(e) && !R.saved[e.n]; }).length; toast(left ? left + " episode" + (left === 1 ? "" : "s") + " didn't save. Tap again on Wi-Fi." : "Saved. Radio works with no signal now."); });
  }
  function getBuf(e) {
    var fromCache = "caches" in window ? caches.open(RCACHE).then(function (c) { return c.match(e.file); }).then(function (hit) { return hit ? hit.arrayBuffer() : null; }, function () { return null; }) : Promise.resolve(null);
    return fromCache.then(function (buf) { return buf || saveEp(e); });
  }
  function decryptAudio(buf) {
    var k = window.PH_KEY;
    if (!k || !window.crypto || !crypto.subtle) return Promise.reject(new Error("locked"));
    var u = new Uint8Array(buf);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, k, u.subarray(12)).then(function (pt) { return new Blob([pt], { type: "audio/mpeg" }); });
  }

  /* player bar */
  var PB = document.createElement("div");
  PB.className = "player hidden"; PB.id = "player";
  PB.innerHTML = '<audio id="paudio" preload="auto"></audio><div class="pin">' +
    '<button class="pbtn" type="button" data-pl="back" aria-label="Back 15 seconds">' + RI.back + '</button>' +
    '<button class="pbtn big" type="button" data-pl="toggle" id="ptoggle" aria-label="Play">' + RI.play + '</button>' +
    '<button class="pbtn" type="button" data-pl="fwd" aria-label="Forward 30 seconds">' + RI.fwd + '</button>' +
    '<button class="pmeta" type="button" data-pl="open"><span class="pt" id="ptitle"></span><span class="ptime" id="ptime"></span></button>' +
    '<button class="pbtn sp" type="button" data-pl="speed" id="pspeed" aria-label="Playback speed">1×</button></div>' +
    '<input type="range" class="pseek" id="pseek" min="0" max="1000" value="0" step="1" aria-label="Position in episode">';
  document.body.appendChild(PB);
  var A = $("paudio"), SPEEDS = [1, 1.25, 1.5];
  function speed() { var s = LS.get("rspeed", 1); return SPEEDS.indexOf(s) >= 0 ? s : 1; }
  function showPlayer(e) {
    PB.classList.remove("hidden"); document.body.classList.add("playing");
    $("ptitle").textContent = "Ep " + e.n + " · " + e.title;
    $("pspeed").textContent = speed() + "×";
  }
  function paintPlayer() {
    var playing = !A.paused && !A.ended;
    $("ptoggle").innerHTML = R.loading ? RI.wait : playing ? RI.pause : RI.play;
    $("ptoggle").setAttribute("aria-label", playing ? "Pause" : "Play");
    var d = A.duration, t = A.currentTime;
    $("ptime").textContent = isFinite(d) && d > 0 ? mmss(t) + " / " + mmss(d) : R.loading ? "Loading…" : "";
    if (isFinite(d) && d > 0 && !PB._seeking) $("pseek").value = Math.round(t / d * 1000);
  }
  function savePos(force) {
    if (!R.cur || !isFinite(A.currentTime)) return;
    var now = Date.now(); if (!force && now - (R.lastSave || 0) < 5000) return; R.lastSave = now;
    var p = LS.get("rpos", {}); p[R.cur] = Math.floor(A.currentTime); LS.set("rpos", p);
  }
  function unlockAudio() {
    /* iPhone only lets a page start audio from a tap: play a blip now, inside the tap, so the real episode can start after it loads. */
    if (R.unlocked) return; R.unlocked = true;
    try { if (!A.src) { A.src = SILENT; var pr = A.play(); if (pr && pr.catch) pr.catch(function () {}); } } catch (x) {}
  }
  function setMediaSession(e) {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: "Ep " + e.n + ": " + e.title, artist: "Powder Highway Radio", album: e.leg,
        artwork: [{ src: "icon-512.png", sizes: "512x512", type: "image/png" }, { src: "icon-192.png", sizes: "192x192", type: "image/png" }] });
    } catch (x) {}
    [["play", function () { A.play(); }], ["pause", function () { A.pause(); }], ["seekbackward", function () { skip(-15); }], ["seekforward", function () { skip(30); }],
     ["previoustrack", function () { step(-1); }], ["nexttrack", function () { step(1); }]].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (x) {} });
  }
  function skip(s) { if (isFinite(A.duration)) { A.currentTime = Math.max(0, Math.min(A.duration - 1, A.currentTime + s)); savePos(true); } }
  function step(dir) {
    var list = EPS.filter(hasAudio), i = list.map(function (e) { return e.n; }).indexOf(R.cur), nx = list[i + dir];
    if (nx) playEp(nx.n, 0);
  }
  function playEp(n, from) {
    var e = epBy(n); if (!hasAudio(e)) return;
    if (R.cur === n && A.src && A.src.indexOf("blob:") === 0) { if (A.paused) A.play(); else A.pause(); return; }
    savePos(true);
    R.loading = n; showPlayer(e); paintPlayer(); paintRadio();
    getBuf(e).then(decryptAudio).then(function (blob) {
      if (R.url) URL.revokeObjectURL(R.url);
      R.url = URL.createObjectURL(blob); R.cur = n; R.loading = null; LS.set("rlast", n);
      var pos = from === 0 ? 0 : (LS.get("rpos", {})[n] || 0);
      A.src = R.url; A.defaultPlaybackRate = speed();
      A.addEventListener("loadedmetadata", function once() {
        A.removeEventListener("loadedmetadata", once);
        if (pos > 5 && pos < A.duration - 15) A.currentTime = pos;
        A.playbackRate = speed();
      });
      setMediaSession(e);
      var pr = A.play(); if (pr && pr.catch) pr.catch(function () { paintPlayer(); toast("Tap play to start"); });
      paintPlayer(); paintRadio();
    }).catch(function (err) {
      R.loading = null; paintPlayer(); paintRadio();
      if (err && err.message === "locked") toast("Open the app with the family password first");
      else if (err && err.name === "OperationError") toast("Episode " + n + " didn't unlock. Tell Rami.");
    });
  }
  A.addEventListener("play", function () { paintPlayer(); paintRadio(); });
  A.addEventListener("pause", function () { savePos(true); paintPlayer(); paintRadio(); });
  A.addEventListener("timeupdate", function () { if (A.src.indexOf("blob:") === 0) { paintPlayer(); savePos(false); } });
  A.addEventListener("loadedmetadata", paintPlayer);
  A.addEventListener("ended", function () {
    if (A.src.indexOf("blob:") !== 0 || !R.cur) return;
    var done = LS.get("rdone", {}); done[R.cur] = true; LS.set("rdone", done);
    var p = LS.get("rpos", {}); delete p[R.cur]; LS.set("rpos", p);
    var list = EPS.filter(hasAudio), i = list.map(function (e) { return e.n; }).indexOf(R.cur), nx = list[i + 1];
    if (nx && nx.date === epBy(R.cur).date) playEp(nx.n, 0); else { paintPlayer(); paintRadio(); }
  });
  PB.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-pl]"); if (!b) return;
    var k = b.getAttribute("data-pl");
    if (k === "toggle") { if (R.cur && A.src.indexOf("blob:") === 0) { if (A.paused) A.play(); else A.pause(); } else if (R.cur) playEp(R.cur); }
    else if (k === "back") skip(-15);
    else if (k === "fwd") skip(30);
    else if (k === "open") go("radio");
    else if (k === "speed") { var s = SPEEDS[(SPEEDS.indexOf(speed()) + 1) % SPEEDS.length]; LS.set("rspeed", s); A.playbackRate = s; A.defaultPlaybackRate = s; b.textContent = s + "×"; }
  });
  var seekEl = $("pseek");
  seekEl.addEventListener("input", function () { PB._seeking = true; if (isFinite(A.duration)) $("ptime").textContent = mmss(seekEl.value / 1000 * A.duration) + " / " + mmss(A.duration); });
  seekEl.addEventListener("change", function () { PB._seeking = false; if (isFinite(A.duration)) { A.currentTime = seekEl.value / 1000 * A.duration; savePos(true); } });

  function epCard(e) {
    var on = R.cur === e.n, playing = on && !A.paused && !A.ended, done = LS.get("rdone", {})[e.n], pos = LS.get("rpos", {})[e.n];
    var h = '<div class="card ep' + (on ? " accent" : "") + '"><div class="spread"><div><div class="kicker">Episode ' + e.n + " · " + esc(e.leg) + "</div><h3>" + esc(e.title) + "</h3></div>";
    if (hasAudio(e)) h += '<button class="playbtn" type="button" data-act="rplay" data-n="' + e.n + '" aria-label="' + (playing ? "Pause" : "Play") + " episode " + e.n + '">' + (R.loading === e.n ? RI.wait : playing ? RI.pause : RI.play) + "</button>";
    h += "</div>";
    if (e.blurb) h += "<p>" + esc(e.blurb) + "</p>";
    var meta = "";
    if (hasAudio(e)) {
      if (e.secs) meta += '<span class="tag">' + epMin(e.secs) + "</span>";
      if (R.dl[e.n] != null) meta += '<span class="tag" id="rprog' + e.n + '">Saving ' + Math.round(R.dl[e.n] * 100) + "%</span>";
      else if (R.saved[e.n]) meta += '<span class="tag ok">Saved on this phone</span>';
      else meta += '<button class="pill" type="button" data-act="rsave" data-n="' + e.n + '">Save for the drive' + (e.bytes ? " · " + mbs(e.bytes) : "") + "</button>";
      if (done) meta += '<span class="tag">Played</span>';
      else if (pos > 60) meta += '<span class="tag">' + Math.floor(pos / 60) + " min in</span>";
    } else meta += '<span class="tag">Coming soon</span>';
    return h + '<div class="row">' + meta + "</div></div>";
  }
  function radioSaveNote() {
    var avail = EPS.filter(hasAudio), unsaved = avail.filter(function (e) { return !R.saved[e.n] && R.dl[e.n] == null; });
    var busy = avail.some(function (e) { return R.dl[e.n] != null; });
    if (!avail.length) return '<p class="note">Episodes show up here as Rami adds them.</p>';
    if (!unsaved.length && !busy) return '<p class="note">All ' + avail.length + " episode" + (avail.length === 1 ? " is" : "s are") + " saved on this phone and will play with no signal.</p>";
    var bytes = unsaved.reduce(function (t, e) { return t + (e.bytes || 0); }, 0);
    var h = "";
    if (unsaved.length) h += '<div class="row"><button class="btn" type="button" data-act="rsaveall">Save ' + (unsaved.length === avail.length && avail.length > 1 ? "all " : "") + unsaved.length + " episode" + (unsaved.length === 1 ? "" : "s") + " for the drive" + (bytes ? " · " + mbs(bytes) : "") + "</button></div>";
    else h += '<p class="note">Saving…</p>';
    h += '<p class="note">Do this on Wi-Fi before Dec 26. The drive has long stretches with no signal.</p>';
    if (isIOS() && !isStandalone()) h += '<p class="note"><b>iPhone:</b> save episodes from the app\'s home-screen icon, not from Safari. They keep separate storage.</p>';
    return h;
  }
  function renderRadio() {
    var h = '<div class="section"><div class="sechead"><h2>Powder Highway Radio</h2></div>';
    h += '<div class="card"><p>One episode for each drive, about half an hour each. Penny tells the stories; Grady fact-checks her and grades everything A to F. Each one ends with a car quiz: Skye vs. the adults.</p>' + radioSaveNote() + "</div>";
    var dates = []; EPS.forEach(function (e) { if (dates.indexOf(e.date) < 0) dates.push(e.date); });
    dates.forEach(function (d) {
      h += '<div class="kicker rday">' + esc(fmtD(d)) + "</div>";
      EPS.filter(function (e) { return e.date === d; }).forEach(function (e) { h += epCard(e); });
    });
    return h + "</div>";
  }
  function radioTodayCard() {
    if (!EPS.length) return "";
    var ph = phase(), today = dayKey(nowMs(), "PCT");
    var eps = EPS.filter(function (e) { return e.date === today; });
    if (ph === "trip" && eps.length) {
      return '<div class="section"><div class="sechead"><h2>Radio for today\'s drive</h2><button class="linkbtn" data-go="radio">All episodes</button></div>' + eps.map(epCard).join("") + "</div>";
    }
    if (ph === "pre") {
      var avail = EPS.filter(hasAudio), unsaved = avail.filter(function (e) { return !R.saved[e.n]; });
      if (!avail.length) return "";
      return '<div class="section"><div class="card accent"><h3>Powder Highway Radio</h3><p>' + avail.length + " of " + EPS.length + " episodes are ready" + (unsaved.length ? ". Save them to your phone so they play with no signal." : ", and they're saved on this phone.") + '</p><div class="row"><button class="btn' + (unsaved.length ? "" : " ghost") + '" data-go="radio">Open Radio</button></div></div></div>';
    }
    return "";
  }
  refreshSaved();

  /* ---------- routing + render ---------- */
  function route() {
    var h = location.hash.replace("#", "");
    if (/^(d2[6-9]|d3[01]|j0[1-3])$/.test(h)) { S.dayId = h; return "days"; }
    if (["today", "days", "route", "radio", "snow", "crew", "brc"].indexOf(h) >= 0) return h;
    if (/^res-(apex|silverstar|revelstoke|red)$/.test(h)) return h;
    return "today";
  }
  function render() {
    var r = route(), tab = r.indexOf("res-") === 0 || r === "brc" ? "snow" : r;
    renderChips(); renderNav(tab);
    var v = $("view"), html;
    if (r === "today") html = renderToday();
    else if (r === "days") html = renderDays();
    else if (r === "route") html = renderRoute();
    else if (r === "radio") html = renderRadio();
    else if (r === "snow") html = renderSnow();
    else if (r === "crew") html = renderCrew();
    else if (r === "brc") html = renderBRC();
    else html = renderResort(r.slice(4));
    v.innerHTML = html;
    var aq = $("askform");
    if (aq) {
      aq.addEventListener("submit", function (e) { e.preventDefault(); var q = $("askq").value.trim(); if (q) ask(q); });
      if (S.lastQ) $("askq").value = S.lastQ;
      if (S.askText) $("askout").textContent = S.askText;
      if (S.askDone) $("askflag").classList.remove("hidden");
    }
  }
  function go(h) { if (location.hash === "#" + h) render(); else location.hash = h; window.scrollTo(0, 0); }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-go],[data-place],[data-copy],[data-door],[data-act]"); if (!t) { if (e.target === $("scrim")) closeSheet(); return; }
    if (t.hasAttribute("data-go")) { if (!$("scrim").classList.contains("hidden")) closeSheet(); go(t.getAttribute("data-go")); return; }
    if (t.hasAttribute("data-place")) { directions(t.getAttribute("data-place")); return; }
    if (t.hasAttribute("data-copy")) {
      var txt = t.getAttribute("data-copy");
      try { navigator.clipboard.writeText(txt).then(function () { toast("Copied " + txt); }, function () { toast("Press and hold to copy"); }); } catch (err) { toast("Press and hold to copy"); }
      return;
    }
    if (t.hasAttribute("data-door")) { doorSheet(Number(t.getAttribute("data-door"))); return; }
    var a = t.getAttribute("data-act"), v = t.getAttribute("data-v");
    if (a === "close") closeSheet();
    else if (a === "setme") { S.me = t.getAttribute("data-id"); LS.set("me", S.me); var after = t.getAttribute("data-after"); closeSheet(); render(); if (after === "pool") poolSheet(); if (after === "song") songSheet(); }
    else if (a === "seen") { LS.set("seen", D.CHANGES[D.CHANGES.length - 1].v); render(); }
    else if (a === "mode") { S.mode = v; LS.set("mode", v); render(); }
    else if (a === "town") { S.town = v; LS.set("town", v); render(); }
    else if (a === "pool") poolSheet();
    else if (a === "song") songSheet();
    else if (a === "todo") toggleTodo(t.getAttribute("data-key"));
    else if (a === "pack") { var pk = LS.get("pack", {}), k = t.getAttribute("data-key"); pk[k] = !pk[k]; LS.set("pack", pk); render(); }
    else if (a === "run") { var runs = LS.get("runs", {}), rk = S.me + ":" + t.getAttribute("data-res"), i = Number(t.getAttribute("data-i")), arr = runs[rk] || []; var at = arr.indexOf(i); if (at >= 0) arr.splice(at, 1); else arr.push(i); runs[rk] = arr; LS.set("runs", runs); render(); }
    else if (a === "person") personInfo(t.getAttribute("data-id"));
    else if (a === "reveal") { var an = $("ans"); if (an) an.classList.remove("hidden"); t.remove(); }
    else if (a === "go") { closeSheet(); if (v === "pool") poolSheet(); else if (v === "song") songSheet(); else go(v); }
    else if (a === "glove") glovebox(t.getAttribute("data-day"));
    else if (a === "peek") { S.adventPeek = !S.adventPeek; render(); }
    else if (a === "wrapped") { closeSheet(); wrapped(); }
    else if (a === "flagform") flagSheet();
    else if (a === "flagask") { flag("Ask the trip: \"" + (S.lastQ || "") + "\" → " + ($("askout") ? $("askout").textContent.slice(0, 300) : "")); }
    else if (a === "preview") { LS.set("preview", v); closeSheet(); render(); }
    else if (a === "setpreview") { var pv = $("pv").value; if (pv) { LS.set("preview", pv.slice(0, 16)); closeSheet(); render(); } }
    else if (a === "clearpreview") { LS.del("preview"); closeSheet(); render(); }
    else if (a === "mic") micToggle(t);
    else if (a === "rplay") { unlockAudio(); playEp(Number(t.getAttribute("data-n"))); }
    else if (a === "rsave") saveEp(epBy(Number(t.getAttribute("data-n")))).catch(function () {});
    else if (a === "rsaveall") saveAll();
  });
  $("mebtn").addEventListener("click", function () { personSheet(); });
  $("capbtn").addEventListener("click", captainSheet);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("scrim").classList.contains("hidden")) closeSheet(); });
  window.addEventListener("hashchange", render);

  function micToggle(btn) {
    var d = S.dict; if (!d) return;
    if (S.listening) { d.stop().catch(function () {}); return; }
    d.start().catch(function (e) { if (e && e.code === "not_granted") { S.dict = null; render(); } });
  }

  /* live countdowns */
  setInterval(function () {
    var els = document.querySelectorAll("[data-count]"); if (!els.length) return;
    var n = nowMs(); Array.prototype.forEach.call(els, function (el) { el.textContent = clock(Number(el.getAttribute("data-count")) - n); });
  }, 1000);
  setInterval(function () { if ($("scrim").classList.contains("hidden") && !document.activeElement.matches("input,select,textarea")) render(); }, 60000);

  /* ---------- data: snow + capabilities ---------- */
  function setSnow(s) { if (s && s.resorts && (!S.snow || String(s.updated) > String(S.snow.updated))) { S.snow = s; render(); } }
  /* board.json: the Snow desk's copy of the shared pool picks, answers and songs, for phones without Claude sign-in. */
  function setBoard(b) {
    if (!b || S.db) return;
    var o = {}; Object.keys(b.pool || {}).forEach(function (k) { if (NAMES[k]) o[k] = b.pool[k]; });
    S.pool = o; S.poolAnswers = b.poolAnswers || null;
    var local = S.songs.filter(function (x) { return x.local; });
    S.songs = (b.songs || []).concat(local); render();
  }
  try { fetch("board.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(setBoard, function () {}); } catch (e) {}
  try { fetch("snow.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(setSnow, function () {}); } catch (e) {}

  /* Shared data: Firebase Firestore (Powder Highway's own project), collections prefixed ph_. */
  function loadScript(u) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = u; s.onload = res; s.onerror = function () { rej(new Error(u)); }; document.head.appendChild(s); }); }
  function attachDb(db) {
    S.db = db;
    var timer = setTimeout(function () { toast("Shared data is slow to load"); }, 10000);
    db.collection("pool").onSnapshot(function (snap) { clearTimeout(timer); var o = {}; snap.docs.forEach(function (d) { if (d.exists && NAMES[d.id]) o[d.id] = d.data(); }); S.pool = o; render(); }, function () {});
    db.doc("poolAnswers/main").onSnapshot(function (d) { S.poolAnswers = d.exists ? d.data() : null; render(); }, function () {});
    db.collection("songs").orderBy("at").limit(300).onSnapshot(function (snap) { S.songs = snap.docs.map(function (d) { return d.data(); }); render(); }, function () {});
    db.collection("todos").onSnapshot(function (snap) { snap.docs.forEach(function (d) { S.todos[d.id] = d.data(); }); LS.set("todos", S.todos); render(); }, function () {});
    db.collection("flags").orderBy("at", "desc").limit(50).onSnapshot(function (snap) { S.flags = snap.docs.map(function (d) { return d.data(); }); }, function () {});
    render();
  }
  function initCloud() {
    var cfg = window.PH_FIREBASE; if (!cfg || !cfg.projectId) return;
    var V = "https://www.gstatic.com/firebasejs/10.12.2/";
    loadScript(V + "firebase-app-compat.js").then(function () { return loadScript(V + "firebase-firestore-compat.js"); }).then(function () {
      if (!firebase.apps.length) firebase.initializeApp(cfg);
      var fs = firebase.firestore();
      attachDb({ doc: function (p) { return fs.doc("ph_" + p); }, collection: function (p) { return fs.collection("ph_" + p); } });
    }).catch(function () { toast("Couldn't reach shared data; saving on this phone"); });
  }
  function initCaps() {
    var C = window.claude; if (!C || typeof C.use !== "function") { initCloud(); return; }
    C.use("user").then(function (u) {
      if (!u) return; S.user = u;
      Promise.resolve(u.isOwner()).then(function (o) { if (o) { S.isOwner = true; if (!S.me) { S.me = "rami"; LS.set("me", "rami"); } render(); } }, function () {});
    }, function () {});
    C.use("sample").then(function (s) { if (s) { S.sample = s; render(); } }, function () {});
    C.use("dictation").then(function (d) {
      if (!d) return; S.dict = d;
      d.onPartial(function (e) { var q = $("askq"); if (q) q.value = e.text; });
      d.onFinal(function (e) { var q = $("askq"); if (q) { q.value = e.text; ask(e.text); } });
      d.onState(function (e) { S.listening = e.state === "listening"; });
      render();
    }, function () {});
    C.use("db").then(function (db) {
      if (!db) return; S.db = db;
      var timer = setTimeout(function () { toast("Shared data is slow to load"); }, 10000);
      db.collection("pool").onSnapshot(function (snap) { clearTimeout(timer); var o = {}; snap.docs.forEach(function (d) { if (d.exists && NAMES[d.id]) o[d.id] = d.data(); }); S.pool = o; render(); }, function () {});
      db.doc("poolAnswers/main").onSnapshot(function (d) { S.poolAnswers = d.exists ? d.data() : null; render(); }, function () {});
      db.collection("songs").orderBy("at").limit(300).onSnapshot(function (snap) { S.songs = snap.docs.map(function (d) { return d.data(); }); render(); }, function () {});
      db.collection("todos").onSnapshot(function (snap) { snap.docs.forEach(function (d) { S.todos[d.id] = d.data(); }); LS.set("todos", S.todos); render(); }, function () {});
      db.doc("snow/latest").onSnapshot(function (d) { if (d.exists) setSnow(d.data()); }, function () {});
      db.collection("flags").orderBy("at", "desc").limit(50).onSnapshot(function (snap) { S.flags = snap.docs.map(function (d) { return d.data(); }); }, function () {});
    }, function () {});
  }

  makeFlakes();
  render();
  initCaps();
};
