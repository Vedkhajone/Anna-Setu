/* AnnaSetu — Food Waste Command Center */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = (n, d = 0) => Number(n).toLocaleString("en-IN", { maximumFractionDigits: d, minimumFractionDigits: d });
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MEAL_ICON = { breakfast: "🌅", lunch: "☀️", dinner: "🌙" };
const CAT = { plate: "Plate waste", kitchen: "Kitchen leftover", spoiled: "Spoiled" };
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

const api = async (path, opts = {}) => {
  const r = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
  return r.json();
};

function toast(msg, icon = "✅") {
  const t = document.createElement("div");
  t.className = "toast";
  t.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  $("#toasts").appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, 2800);
}

/* Animated number: tweens from the element's last value to the new one */
function countUp(el, to, { dec = 0, prefix = "", suffix = "", dur = 1100 } = {}) {
  if (!el) return;
  const from = el._v ?? 0;
  el._v = to;
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
    el.textContent = prefix + fmt(from + (to - from) * e, dec) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const countAll = (root = document) => $$("[data-count]", root).forEach((el) => countUp(el, +el.dataset.count, { dec: +(el.dataset.dec || 0), prefix: el.dataset.prefix || "", suffix: el.dataset.suffix || "" }));
const fillMeters = (root = document) => requestAnimationFrame(() => requestAnimationFrame(() => $$(".meter i[data-w]", root).forEach((i) => (i.style.width = i.dataset.w + "%"))));

function ringHTML(pct, label, cls = "") {
  const r = 52, c = 2 * Math.PI * r;
  return `<div class="ring ${cls}"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="${r}" fill="none" stroke-width="10"/>
    <circle class="val" cx="60" cy="60" r="${r}" fill="none" stroke-width="10" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-off="${c * (1 - Math.min(pct, 100) / 100)}"/></svg>
    <div class="center"><div><b data-count="${pct}" data-dec="${pct % 1 ? 1 : 0}" data-suffix="%">0%</b><span>${label}</span></div></div></div>`;
}
const spinRings = (root = document) => requestAnimationFrame(() => requestAnimationFrame(() => $$(".ring .val", root).forEach((c) => (c.style.strokeDashoffset = c.dataset.off))));

/* Mouse-follow spotlight on cards */
document.addEventListener("pointermove", (e) => {
  const card = e.target.closest?.(".card");
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty("--mx", e.clientX - r.left + "px");
  card.style.setProperty("--my", e.clientY - r.top + "px");
});

/* ---------------- Charts (theme-aware) ---------------- */
const charts = {};
function draw(id, build) {
  charts[id]?.chart.destroy();
  const T = { text: css("--muted"), grid: css("--border"), a: css("--accent"), b: css("--accent-2"), v: css("--accent-3"), w: css("--warn"), bad: css("--bad"), card: css("--card-solid"), fg: css("--text") };
  Chart.defaults.font.family = "Inter, system-ui, sans-serif";
  Chart.defaults.color = T.text;
  const cfg = build(T);
  cfg.options = cfg.options || {};
  cfg.options.plugins = { ...(cfg.options.plugins || {}), tooltip: { backgroundColor: T.card, titleColor: T.fg, bodyColor: T.fg, borderColor: T.grid, borderWidth: 1, padding: 10, cornerRadius: 10, boxPadding: 4, ...(cfg.options.plugins?.tooltip || {}) } };
  charts[id] = { chart: new Chart($("#" + id), cfg), build };
  return charts[id].chart;
}
const axes = (T, extra = {}) => ({ x: { grid: { display: false }, border: { display: false }, ...extra.x }, y: { grid: { color: T.grid }, border: { display: false }, ...extra.y } });
const vGrad = (ctx, color, h = 300) => { const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, color + "55"); g.addColorStop(1, color + "00"); return g; };
const legend = { position: "bottom", labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16 } };

/* ---------------- Theme ---------------- */
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  store.set("theme", t);
  $("#themeBtn").innerHTML = t === "dark" ? SUN : MOON;
  Object.entries(charts).forEach(([id, c]) => draw(id, c.build));
  setTiles?.();
}
$("#themeBtn").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

/* ---------------- Navigation ---------------- */
let MESSES = [];
const loaded = {};
function moveIndicator() {
  const b = $("#tabs button.active"), ind = $("#tabs .indicator");
  ind.style.width = b.offsetWidth + "px";
  ind.style.transform = `translateX(${b.offsetLeft}px)`;
}
function go(view) {
  $$("#tabs button").forEach((x) => x.classList.toggle("active", x.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === view));
  moveIndicator();
  history.replaceState(null, "", "#/" + view);
  if (!loaded[view]) { loaded[view] = true; VIEWS[view](); }
  else { const v = $("#" + view); countAll(v); spinRings(v); }
  if (view === "surplus") setTimeout(() => map?.invalidateSize(), 50);
}
$$("#tabs button").forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));
window.addEventListener("resize", moveIndicator);
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, select, textarea") || e.ctrlKey || e.metaKey || e.altKey) return;
  const views = ["overview", "forecast", "bins", "surplus", "model"];
  if (e.key >= "1" && e.key <= "5") go(views[+e.key - 1]);
  if (e.key.toLowerCase() === "t") $("#themeBtn").click();
});
setInterval(() => { $("#clock").textContent = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }); }, 1000);
const h = new Date().getHours();
$("#greet").textContent = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";

/* ================= OVERVIEW ================= */
const ICON = {
  rupee: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 4h12M6 9h12M9 4c6 0 6 10 0 10H6l8 7"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 18a5 5 0 1 1 1.5-9.8A6 6 0 0 1 20 11a4 4 0 0 1-1 7H7Z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/></svg>',
  scale: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z"/></svg>',
  bin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  plate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg>',
  alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 2 20h20L12 3Zm0 6v5m0 3v.5"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>',
};
const statCard = ({ icon, tone = "", label, value, dec = 0, prefix = "", unit = "", badge, badgeCls = "up", spark, foot = "", span = 3 }) => `
  <div class="card hover stat span-${span} reveal">
    <div class="top"><div class="ic ${tone}">${ICON[icon]}</div>${badge ? `<span class="badge ${badgeCls}">${badge}</span>` : ""}</div>
    <div class="v"><span data-count="${value}" data-dec="${dec}" data-prefix="${prefix}">0</span><small>${unit}</small></div>
    <div class="sub" style="font-weight:600">${label}</div>
    ${spark ? `<div class="spark"><canvas id="${spark}"></canvas></div>` : foot}
  </div>`;

function spark(id, values, key = "a") {
  draw(id, (T) => ({
    type: "line",
    data: { labels: values.map((_, i) => i), datasets: [{ data: values, borderColor: T[key], borderWidth: 2, tension: .45, pointRadius: 0, fill: true, backgroundColor: (c) => vGrad(c, T[key], 44) }] },
    options: { maintainAspectRatio: false, animation: { duration: 1400 }, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } },
  }));
}

async function loadOverview() {
  const [o, t] = await Promise.all([api("/api/overview"), api("/api/trend?days=45")]);
  const p = o.pilot_saved;
  $("#hero").innerHTML = `
    ${ringHTML(o.reduction_pct, "less waste")}
    <div>
      <span class="badge info">✦ AI pilot · last ${o.pilot_days} days</span>
      <h2>Cooking to the forecast cut waste by <span class="g">${fmt(o.reduction_pct, 1)}%</span></h2>
      <p>Across ${MESSES.length} messes the share of food wasted fell from ${o.waste_pct_before}% to ${o.waste_pct_after}%, saving <b>${fmt(p.kg / 1000, 1)} tonnes</b> of food.</p>
      <div class="compare-bars">
        <div class="row"><span>Before AI</span><div class="meter"><i class="warm" data-w="${o.waste_pct_before * 2.5}"></i></div><b>${o.waste_pct_before}%</b></div>
        <div class="row"><span>With AnnaSetu</span><div class="meter"><i data-w="${o.waste_pct_after * 2.5}"></i></div><b>${o.waste_pct_after}%</b></div>
      </div>
    </div>`;

  $("#stats").innerHTML = [
    statCard({ icon: "scale", label: "Food wasted per day", value: o.waste_per_day_after, unit: "kg", badge: `↓ ${fmt(o.reduction_pct)}%`, spark: "sp1" }),
    statCard({ icon: "rupee", tone: "b", label: `Money saved in ${o.pilot_days} days`, value: p.cost_inr / 100000, dec: 1, prefix: "₹", unit: "lakh", badge: `₹${fmt(o.yearly_projection.cost_inr / 1e7, 2)} Cr / yr`, badgeCls: "info", spark: "sp2" }),
    statCard({ icon: "cloud", tone: "v", label: "CO₂e avoided", value: p.co2e_kg / 1000, dec: 1, unit: "tonnes", badge: `${fmt(p.methane_kg)} kg CH₄`, badgeCls: "info",
      foot: `<div class="meter" style="margin-top:14px"><i data-w="${Math.min(100, p.co2e_kg / 500)}"></i></div><div class="sub" style="margin-top:8px">≈ ${fmt(p.co2e_kg / 21)} trees absorbing CO₂ for a year</div>` }),
    statCard({ icon: "heart", tone: "w", label: "Meals donated to NGOs", value: o.donated.meals, badge: `${fmt(o.donated.kg)} kg`, badgeCls: "warn",
      foot: `<div class="meter" style="margin-top:14px"><i class="warm" data-w="${Math.min(100, o.donated.kg / 2)}"></i></div><div class="sub" style="margin-top:8px">${o.open_surplus_kg ? `${o.open_surplus_kg} kg waiting for pickup` : "No surplus waiting"}</div>` }),
  ].join("");
  spark("sp1", t.map((r) => r.wasted), "a");
  let cum = 0;
  spark("sp2", t.map((r) => (cum += Math.max(0, o.waste_per_day_before - r.wasted))), "b");

  const sel = $("#trendMess");
  sel.innerHTML = `<option value="">All messes</option>` + MESSES.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  sel.onchange = loadTrend;
  $$("#rangeSeg button").forEach((b) => b.onclick = () => { $$("#rangeSeg button").forEach((x) => x.classList.toggle("on", x === b)); loadTrend(); });
  $$("#planSeg button").forEach((b) => b.onclick = () => { $$("#planSeg button").forEach((x) => x.classList.toggle("on", x === b)); renderPlan(); });

  countAll($("#overview")); spinRings($("#overview")); fillMeters($("#overview"));
  loadTrend(); loadPlan(); loadBreakdown();
}

async function loadTrend() {
  const days = +$("#rangeSeg .on").dataset.d, mess = $("#trendMess").value;
  const t = await api(`/api/trend?days=${days}` + (mess ? `&mess_id=${mess}` : ""));
  const weeks = [];
  for (let i = t.length % 7; i < t.length; i += 7) {
    const w = t.slice(i, i + 7), sum = (k) => w.reduce((s, r) => s + r[k], 0);
    weeks.push({ label: new Date(w[0].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), t: sum("wasted") / 1000, pct: (sum("wasted") / sum("prepared")) * 100, ai: w.some((r) => r.used_ai) });
  }
  draw("trendChart", (T) => ({
    data: {
      labels: weeks.map((w) => w.label),
      datasets: [
        { type: "line", label: "% wasted", data: weeks.map((w) => +w.pct.toFixed(1)), yAxisID: "p", borderColor: T.b, backgroundColor: T.b, borderWidth: 2.5, tension: .4, pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: T.card },
        { type: "bar", label: "Tonnes wasted", data: weeks.map((w) => +w.t.toFixed(2)), backgroundColor: weeks.map((w) => (w.ai ? T.a : T.grid)), borderRadius: 8, borderSkipped: false },
      ],
    },
    options: {
      maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, animation: { duration: 900, easing: "easeOutQuart" },
      scales: { ...axes(T, { x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 9 } } }), p: { position: "right", grid: { display: false }, border: { display: false }, min: 0, ticks: { callback: (v) => v + "%" } } },
      plugins: { legend: { ...legend, labels: { ...legend.labels, generateLabels: () => [
        { text: "Before AI", fillStyle: T.grid, strokeStyle: T.grid, pointStyle: "rectRounded", fontColor: T.text },
        { text: "With AI", fillStyle: T.a, strokeStyle: T.a, pointStyle: "rectRounded", fontColor: T.text },
        { text: "% wasted", fillStyle: T.b, strokeStyle: T.b, pointStyle: "circle", fontColor: T.text },
      ] } } },
    },
  }));
}

let PLAN = [];
async function loadPlan() {
  $("#plan").innerHTML = '<div class="skeleton" style="height:60px"></div>'.repeat(4);
  PLAN = await api("/api/forecast/today");
  renderPlan();
}
function renderPlan() {
  const f = $("#planSeg .on").dataset.m, order = { breakfast: 0, lunch: 1, dinner: 2 };
  const rows = PLAN.filter((p) => f === "all" || p.meal === f).sort((a, b) => order[a.meal] - order[b.meal] || a.mess_id - b.mess_id);
  $("#plan").innerHTML = rows.map((p, i) => `
    <div class="it" style="animation:slidein .4s ${i * 0.04}s both">
      <div><b>${MEAL_ICON[p.meal]} ${p.meal} · ${p.mess.replace(" Mess", "")}</b><div class="sub">${fmt(p.predicted_plates)} plates expected</div></div>
      <div class="kg">${fmt(p.recommended_kg)} kg
        ${p.kg_saved > 0 ? `<small style="color:var(--accent)">−${fmt(p.kg_saved)} kg vs usual</small>` : p.shortage_risk_kg > 0 ? `<small style="color:var(--warn)">+${fmt(p.shortage_risk_kg)} kg needed</small>` : `<small class="sub">on target</small>`}</div>
    </div>`).join("");
}

async function loadBreakdown() {
  const b = await api("/api/breakdown");
  const total = b.by_meal.reduce((s, x) => s + x.wasted, 0);
  const center = { id: "center", afterDraw(c) { const { ctx, chartArea: a } = c; ctx.save(); ctx.textAlign = "center"; ctx.fillStyle = css("--text"); ctx.font = "700 24px 'Space Grotesk'"; ctx.fillText(fmt(total / 1000, 1) + " t", (a.left + a.right) / 2, (a.top + a.bottom) / 2 + 4); ctx.fillStyle = css("--muted"); ctx.font = "500 11px Inter"; ctx.fillText("wasted", (a.left + a.right) / 2, (a.top + a.bottom) / 2 + 22); ctx.restore(); } };
  draw("mealChart", (T) => ({
    type: "doughnut", plugins: [center],
    data: { labels: b.by_meal.map((x) => x.meal[0].toUpperCase() + x.meal.slice(1)), datasets: [{ data: b.by_meal.map((x) => x.wasted), backgroundColor: [T.w, T.a, T.b], borderWidth: 0, spacing: 4, borderRadius: 8, hoverOffset: 8 }] },
    options: { maintainAspectRatio: false, cutout: "72%", animation: { animateRotate: true, duration: 1400 }, plugins: { legend: { ...legend, position: "right" } } },
  }));
  const ranked = b.by_mess.map((x) => ({ ...x, pct: (x.wasted / x.prepared) * 100 })).sort((a, z) => a.pct - z.pct);
  const max = Math.max(...ranked.map((x) => x.pct));
  $("#messBars").innerHTML = ranked.map((x, i) => `
    <div><div class="row2"><span>${["🥇", "🥈", "🥉"][i] || ""} ${x.name}</span><b>${x.pct.toFixed(1)}%</b></div>
    <div class="meter"><i class="${i === ranked.length - 1 ? "warm" : ""}" data-w="${(x.pct / max) * 100}"></i></div></div>`).join("") +
    `<div class="sub">${ranked[ranked.length - 1].name} has the most room to improve.</div>`;
  fillMeters($("#messBars"));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  draw("dowChart", (T) => ({
    type: "bar",
    data: { labels: b.by_dow.map((x) => days[x.dow]), datasets: [{ data: b.by_dow.map((x) => x.wasted), backgroundColor: (c) => { const g = c.chart.ctx.createLinearGradient(0, 0, 0, 230); g.addColorStop(0, T.b); g.addColorStop(1, T.a); return g; }, borderRadius: 8, borderSkipped: false }] },
    options: { maintainAspectRatio: false, animation: { duration: 1000, delay: (c) => c.dataIndex * 80 }, scales: axes(T), plugins: { legend: { display: false } } },
  }));
}

/* ---------------- Live activity feed + bin poller ---------------- */
let BINS = [], prevBins = {};
const feedEvents = [];
function pushEvent(icon, color, html) {
  feedEvents.unshift({ icon, color, html, t: new Date() });
  feedEvents.length = Math.min(feedEvents.length, 14);
  $("#feed").innerHTML = feedEvents.map((e, i) => `
    <div class="ev" style="${i ? "animation:none" : ""}"><div class="d" style="background:color-mix(in srgb, ${e.color} 15%, transparent);color:${e.color}">${e.icon}</div>
    <div>${e.html}</div><time>${e.t.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time></div>`).join("");
}
async function pollBins() {
  try { BINS = await api("/api/bins"); } catch { return; }
  const msg = [];
  BINS.forEach((b) => {
    const p = prevBins[b.id];
    if (p != null) {
      const d = b.weight_kg - p.weight_kg, mess = b.mess.replace(" Mess", "");
      if (d < -5) msg.push(["🧹", "var(--accent-2)", `<b>${b.id}</b> emptied · ${mess}`]);
      else if (b.alert && !p.alert) msg.push(["⚠️", "var(--bad)", `<b>${b.id}</b> is ${b.fill_pct}% full: pickup needed`]);
      else if (d > 0.05) msg.push(["⚖️", b.category === "spoiled" ? "var(--warn)" : "var(--accent)", `<b>+${d.toFixed(1)} kg</b> ${CAT[b.category].toLowerCase()} · ${mess}`]);
    }
    prevBins[b.id] = b;
  });
  // keep the feed readable: alerts always, plus two random weigh-ins
  const important = msg.filter((m) => m[0] !== "⚖️"), normal = msg.filter((m) => m[0] === "⚖️").sort(() => Math.random() - 0.5).slice(0, 2);
  [...normal, ...important].forEach((m) => pushEvent(...m));
  if (loaded.bins) renderBins();
}

/* ================= FORECAST ================= */
let fcTimer, fcMeal = "lunch";
const setFill = (r) => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");

function initForecast() {
  const d = new Date(Date.now() + 864e5);
  $("#fcDate").value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  $("#fcMess").innerHTML = MESSES.map((m) => `<option value="${m.id}">${m.name} · ${m.enrolled} enrolled</option>`).join("");
  const att = $("#fcAtt");
  const syncMax = () => { att.max = MESSES.find((m) => m.id === +$("#fcMess").value).enrolled; setFill(att); };
  syncMax();
  $$("#fcMeal button").forEach((b) => b.onclick = () => { $$("#fcMeal button").forEach((x) => x.classList.toggle("on", x === b)); fcMeal = b.dataset.v; schedule(); });
  $("#fcMess").onchange = () => { syncMax(); schedule(); };
  $("#fcAuto").onchange = (e) => { att.disabled = e.target.checked; if (!e.target.checked) $("#attOut").textContent = fmt(att.value); schedule(); };
  att.oninput = () => { setFill(att); $("#attOut").textContent = fmt(att.value); schedule(); };
  const temp = $("#fcTemp");
  temp.oninput = () => { setFill(temp); $("#tempOut").textContent = temp.value + " °C"; schedule(); };
  setFill(temp);
  ["#fcDate", "#fcHoliday", "#fcExam", "#fcSpecial", "#fcRain"].forEach((s) => $(s).addEventListener("change", schedule));

  $("#fcResult").innerHTML = `
    <div class="card-head"><div><h3 id="rTitle">Prep plan</h3><div class="sub" id="rSub"></div></div><span class="badge info" id="rBuf"></span></div>
    <div class="result-grid">
      <div class="rbox"><div class="sub">Plates expected</div><div class="v"><span id="rPlates">0</span></div><div class="sub" id="rAtt"></div></div>
      <div class="rbox"><div class="sub">Food demand</div><div class="v"><span id="rDemand">0</span><small> kg</small></div><div class="sub">taken at the counter</div></div>
      <div class="rbox hl"><div class="sub">Cook this much</div><div class="v"><span id="rCook">0</span><small> kg</small></div><div class="sub">demand + safety buffer</div></div>
    </div>
    <div class="vs">
      <div class="row"><span>AnnaSetu AI</span><div class="meter"><i id="rBarAi"></i></div><b id="rAi"></b></div>
      <div class="row"><span>Rule of thumb</span><div class="meter"><i class="muted" id="rBarRule"></i></div><b id="rRule"></b></div>
    </div>
    <div id="rNote"></div>
    <div class="dishes" id="rDishes"></div>`;

  const wm = $("#weekMess");
  wm.innerHTML = MESSES.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  wm.onchange = () => loadWeek(wm.value);
  loadWeek(1);
  runForecast();
}
function schedule() { clearTimeout(fcTimer); $("#fcResult").classList.add("updating"); fcTimer = setTimeout(runForecast, 220); }

async function runForecast() {
  const auto = $("#fcAuto").checked;
  const body = {
    mess_id: +$("#fcMess").value, meal: fcMeal, date: $("#fcDate").value,
    expected_attendance: auto ? null : +$("#fcAtt").value, temp_c: +$("#fcTemp").value,
    is_holiday: +$("#fcHoliday").checked, is_exam: +$("#fcExam").checked, special_menu: +$("#fcSpecial").checked, rain: +$("#fcRain").checked,
  };
  let r;
  try { r = await api("/api/forecast", { method: "POST", body }); } catch (e) { toast(e.message, "⚠️"); return; }
  finally { $("#fcResult").classList.remove("updating"); }
  if (auto) { $("#fcAtt").value = r.expected_attendance; setFill($("#fcAtt")); $("#attOut").textContent = "auto · " + fmt(r.expected_attendance); }

  $("#rTitle").textContent = `${MEAL_ICON[r.meal]} Prep plan · ${r.meal[0].toUpperCase() + r.meal.slice(1)}`;
  $("#rSub").textContent = `${r.mess} · ${new Date(r.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}`;
  $("#rBuf").textContent = `+${r.safety_buffer_pct}% safety buffer`;
  $("#rAtt").textContent = r.app_opt_outs ? `${r.app_opt_outs} skipped in the app` : `${fmt(r.expected_attendance)} attendance signal`;
  countUp($("#rPlates"), r.predicted_plates, { dur: 600 });
  countUp($("#rDemand"), r.predicted_kg, { dec: 1, dur: 600 });
  countUp($("#rCook"), r.recommended_kg, { dec: 1, dur: 600 });
  const max = Math.max(r.recommended_kg, r.traditional_kg);
  $("#rBarAi").style.width = (r.recommended_kg / max) * 100 + "%";
  $("#rBarRule").style.width = (r.traditional_kg / max) * 100 + "%";
  $("#rAi").textContent = fmt(r.recommended_kg, 1) + " kg";
  $("#rRule").textContent = fmt(r.traditional_kg, 1) + " kg";
  $("#rNote").innerHTML = r.shortage_risk_kg > 0
    ? `<div class="note warn">⚠️ <div>Demand is high. The usual rule would cook <b>${fmt(r.shortage_risk_kg, 1)} kg too little</b> and the counter would run out.</div></div>`
    : r.kg_saved < 1
    ? `<div class="note">✅ <div>Demand is close to the usual amount. The forecast adds a <b>${r.safety_buffer_pct}% buffer</b> so you won't run short.</div></div>`
    : `<div class="note">🌱 <div>This plan avoids <b>${fmt(r.kg_saved, 1)} kg</b> of waste: <b>₹${fmt(r.cost_saved_inr)}</b> saved and <b>${fmt(r.co2e_avoided_kg, 1)} kg CO₂e</b> avoided.</div></div>`;
  const dmax = Math.max(...r.prep_plan.map((p) => p.kg));
  $("#rDishes").innerHTML = r.prep_plan.map((p) => `
    <div class="dish"><div class="sub">${p.dish}</div><b>${fmt(p.kg, 1)} kg</b>
      <div class="sub">${fmt((p.kg / Math.max(r.predicted_plates, 1)) * 1000)} g / plate</div>
      <div class="meter"><i style="width:${(p.kg / dmax) * 100}%"></i></div></div>`).join("");
}

async function loadWeek(messId) {
  const w = await api(`/api/forecast/week?mess_id=${messId}`);
  draw("weekChart", (T) => ({
    data: {
      labels: w.map((r) => [new Date(r.date).toLocaleDateString("en-IN", { weekday: "short" }), MEAL_ICON[r.meal]]),
      datasets: [
        { type: "line", label: "Plates expected", data: w.map((r) => r.predicted_plates), yAxisID: "p", borderColor: T.v, backgroundColor: T.v, tension: .4, pointRadius: 2.5, borderWidth: 2 },
        { type: "bar", label: "AI recommended (kg)", data: w.map((r) => r.recommended_kg), backgroundColor: T.a, borderRadius: 6 },
        { type: "bar", label: "Rule of thumb (kg)", data: w.map((r) => r.traditional_kg), backgroundColor: T.grid, borderRadius: 6 },
      ],
    },
    options: { maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, animation: { delay: (c) => c.dataIndex * 25 },
      scales: { ...axes(T), p: { position: "right", grid: { display: false }, border: { display: false } } }, plugins: { legend } },
  }));
}

/* ================= SMART BINS ================= */
let selBin = null;
const WAVE = '<svg class="wave" viewBox="0 0 200 14" preserveAspectRatio="none"><path d="M0 7 Q 12.5 0 25 7 T 50 7 T 75 7 T 100 7 T 125 7 T 150 7 T 175 7 T 200 7 V14 H0 Z"/></svg>';
function initBins() {
  $("#binGrid").innerHTML = MESSES.map((m) => `
    <div class="card span-4 reveal" data-mess="${m.id}">
      <div class="card-head"><div><h3>${m.name}</h3><div class="sub" data-total>—</div></div><span class="badge up" data-status>Healthy</span></div>
      <div class="tanks">${["kitchen", "plate", "spoiled"].map((c) => `
        <div class="tank-card" data-bin="BIN-${m.id}${c[0].toUpperCase()}">
          <div class="tank"><div class="liquid" style="height:0%">${WAVE}${WAVE.replace('class="wave"', 'class="wave b"')}</div><div class="pct">0%</div></div>
          <b>${CAT[c]}</b><span class="sub" data-kg>—</span>
          <button class="mini-btn" data-empty>Empty</button>
        </div>`).join("")}</div>
    </div>`).join("");
  $$(".tank-card").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.matches("[data-empty]")) return;
      selBin = el.dataset.bin; charts.binChart?.chart.destroy(); delete charts.binChart; renderBins();
    });
    $("[data-empty]", el).addEventListener("click", async () => {
      await api("/api/iot/reading", { method: "POST", body: { bin_id: el.dataset.bin, weight_kg: 0 } });
      toast(`${el.dataset.bin} marked as emptied`, "🧹");
      pollBins();
    });
  });
  selBin = selBin || "BIN-1K";
  renderBins();
}

function renderBins() {
  if (!BINS.length) return;
  const sum = (arr) => arr.reduce((s, b) => s + b.weight_kg, 0);
  const alerts = BINS.filter((b) => b.alert);
  if (!$("#binStats").children.length) {
    $("#binStats").innerHTML = [
      statCard({ icon: "layers", label: `Waste in ${BINS.length} bins`, value: 0, dec: 1, unit: "kg" }),
      statCard({ icon: "plate", tone: "b", label: "Plate waste · portion or taste", value: 0, dec: 1, unit: "kg" }),
      statCard({ icon: "scale", tone: "v", label: "Kitchen leftover · overproduction", value: 0, dec: 1, unit: "kg" }),
      statCard({ icon: "alert", tone: "w", label: "Bins needing pickup", value: 0, unit: "", badge: "live", badgeCls: "info" }),
    ].join("");
  }
  const vals = [sum(BINS), sum(BINS.filter((b) => b.category === "plate")), sum(BINS.filter((b) => b.category === "kitchen")), alerts.length];
  $$("#binStats [data-count]").forEach((el, i) => countUp(el, vals[i], { dec: i < 3 ? 1 : 0, dur: 700 }));
  const lastBadge = $$("#binStats .badge")[0];
  if (lastBadge) { lastBadge.textContent = alerts.length ? alerts.map((a) => a.id).join(", ") : "All clear"; lastBadge.className = "badge " + (alerts.length ? "down" : "up"); }

  MESSES.forEach((m) => {
    const card = $(`#binGrid [data-mess="${m.id}"]`), mine = BINS.filter((b) => b.mess_id === m.id);
    $("[data-total]", card).textContent = `${fmt(sum(mine), 1)} kg collected`;
    const bad = mine.some((b) => b.alert);
    const st = $("[data-status]", card); st.textContent = bad ? "Pickup needed" : "Healthy"; st.className = "badge " + (bad ? "down" : "up");
    mine.forEach((b) => {
      const el = $(`[data-bin="${b.id}"]`, card);
      const c = b.fill_pct >= 85 ? "var(--bad)" : b.fill_pct >= 60 ? "var(--warn)" : b.category === "plate" ? "var(--accent-2)" : "var(--accent)";
      el.style.setProperty("--c", c);
      $(".liquid", el).style.height = b.fill_pct + "%";
      $(".pct", el).textContent = b.fill_pct + "%";
      $("[data-kg]", el).textContent = `${fmt(b.weight_kg, 1)} / ${b.capacity_kg} kg`;
      el.classList.toggle("sel", b.id === selBin);
    });
  });
  loadBinHistory();
}

async function loadBinHistory() {
  const hist = await api(`/api/bins/${selBin}/history?limit=90`);
  $("#binTitle").textContent = selBin;
  const labels = hist.map((r) => r.ts.slice(11)), data = hist.map((r) => r.weight_kg);
  if (charts.binChart) { const c = charts.binChart.chart; c.data.labels = labels; c.data.datasets[0].data = data; c.update("none"); return; }
  draw("binChart", (T) => ({
    type: "line",
    data: { labels, datasets: [{ label: "kg", data, borderColor: T.a, borderWidth: 2, tension: .3, pointRadius: 0, fill: true, backgroundColor: (c) => vGrad(c, T.a) }] },
    options: { maintainAspectRatio: false, animation: false, scales: axes(T, { x: { ticks: { maxTicksLimit: 8 } }, y: { beginAtZero: true } }), plugins: { legend: { display: false } } },
  }));
}

/* ================= SURPLUS ================= */
let NGO = null, map = null, tiles = null, markers = {}, route = null, lastMess = 1;
const pin = (cls, e) => L.divIcon({ className: "", html: `<div class="pin ${cls}">${e}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
// OSM tiles; dark mode is a CSS filter on the tile pane (see style.css), so no tile swap is needed
function setTiles() {
  if (!map || tiles) return;
  tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
}

async function initSurplus() {
  $("#spMess").innerHTML = MESSES.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  const kg = $("#spKg"), hr = $("#spHr");
  kg.oninput = () => { setFill(kg); $("#kgOut").textContent = `${kg.value} kg · ≈${Math.floor(kg.value / 0.45)} meals`; };
  hr.oninput = () => { setFill(hr); $("#hrOut").textContent = hr.value + " h"; };
  kg.oninput(); hr.oninput();
  NGO = await api("/api/ngos");
  if (typeof L !== "undefined") {
    map = L.map("map", { scrollWheelZoom: false, zoomControl: true }).setView(NGO.campus, 13);
    setTiles();
    L.marker(NGO.campus, { icon: pin("campus", "🎓") }).addTo(map).bindPopup("<b>Campus</b><br>3 messes");
    NGO.ngos.forEach((n) => {
      markers[n.id] = L.marker([n.lat, n.lon], { icon: pin("", n.accepts_cooked ? "🤝" : "♻️") }).addTo(map)
        .bindPopup(`<b>${n.name}</b><br>${n.kind} · ${n.distance_km} km<br>${n.daily_capacity_kg} kg/day · ${n.open_from}:00–${n.open_to}:00`);
    });
    map.fitBounds(L.latLngBounds([NGO.campus, ...NGO.ngos.map((n) => [n.lat, n.lon])]).pad(0.12));
  } else {
    $("#map").innerHTML = `<div class="empty" style="padding:30px">Map unavailable offline</div>`;
  }
  $("#spForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(e.target), btn = $("button[type=submit]", e.target);
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Matching…';
    try {
      const body = { mess_id: +f.get("mess_id"), item: f.get("item"), kg: +f.get("kg"), cooked: +f.get("cooked"), hours_safe: +f.get("hours_safe") };
      lastMess = body.mess_id;
      const res = await api("/api/surplus", { method: "POST", body });
      await sleep(350);
      renderMatches(res.id, res.matches);
      loadBoard();
    } finally { btn.disabled = false; btn.textContent = "Find best match →"; }
  });
  loadBoard();
}

function highlight(ngoId) {
  if (!map || !ngoId) return;
  NGO.ngos.forEach((n) => markers[n.id].setIcon(pin(n.id === ngoId ? "hl" : "", n.accepts_cooked ? "🤝" : "♻️")));
  const m = MESSES.find((x) => x.id === lastMess), n = NGO.ngos.find((x) => x.id === ngoId);
  route?.remove();
  route = L.polyline([[m.lat, m.lon], [n.lat, n.lon]], { color: css("--accent"), weight: 4, className: "route" }).addTo(map);
  map.flyToBounds(route.getBounds().pad(0.8), { duration: 0.8 });
  markers[ngoId].openPopup();
}

function renderMatches(sid, list) {
  highlight(list[0]?.ngo_id);
  $("#matches").innerHTML = `<div class="eyebrow">Ranked recipients</div>` + list.slice(0, 4).map((m, i) => `
    <div class="match ${i === 0 ? "best" : ""}" data-hl="${m.ngo_id}" style="animation-delay:${i * 0.07}s">
      <div class="rk">${i + 1}</div>
      <div><b>${m.name}</b> <span class="score">${m.score}</span>
        <div class="meta">${m.kind} · ${m.distance_km} km · ${m.eta_min} min · ${fmt(m.capacity_left_kg)} kg free · ≈${m.meals} meals</div>
        ${m.warnings.length ? `<div class="meta" style="color:var(--bad)">⚠ ${m.warnings.join(", ")}</div>` : ""}</div>
      <button class="btn sm ${i === 0 ? "" : "ghost"}" data-ngo="${m.ngo_id}">Dispatch</button>
    </div>`).join("");
  $$("#matches [data-hl]").forEach((el) => el.addEventListener("click", (e) => { if (!e.target.matches("[data-ngo]")) highlight(+el.dataset.hl); }));
  $$("#matches [data-ngo]").forEach((b) => b.addEventListener("click", async () => {
    await api(`/api/surplus/${sid}/dispatch`, { method: "POST", body: { ngo_id: +b.dataset.ngo } });
    toast("Pickup requested and the NGO notified", "🚚");
    $("#matches").innerHTML = "";
    loadBoard();
  }));
}

async function loadBoard() {
  const s = await api("/api/surplus");
  const cols = [["open", "Open", "var(--warn)"], ["dispatched", "In transit", "var(--accent-2)"], ["delivered", "Delivered", "var(--accent)"]];
  const delivered = s.filter((x) => x.status !== "open").reduce((a, x) => a + x.kg, 0);
  $("#mealsBadge").textContent = `≈ ${fmt(delivered / 0.45)} meals redistributed`;
  $("#board").innerHTML = cols.map(([k, label, color]) => {
    const items = s.filter((x) => x.status === k);
    return `<div class="col"><h4><span style="background:none;border:0;padding:0;font:600 13px Inter"><i class="dot" style="background:${color}"></i>${label}</span><span>${items.length}</span></h4>
      ${items.map((x, i) => `<div class="ticket" style="animation-delay:${i * 0.03}s">
        <div class="t1"><span>${x.item}</span><b>${x.kg} kg</b></div>
        <div class="t2">${x.mess} · ${new Date(x.ts).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${x.ngo ? ` → ${x.ngo}` : ""}</div>
        ${k === "open" ? `<button class="btn sm ghost" data-match="${x.id}" data-mess="${x.mess_id}">Find NGO</button>` : k === "dispatched" ? `<button class="btn sm" data-done="${x.id}">Mark delivered</button>` : ""}
      </div>`).join("") || `<div class="sub" style="padding:8px">Nothing here</div>`}</div>`;
  }).join("");
  $$("[data-done]").forEach((b) => b.addEventListener("click", async () => { await api(`/api/surplus/${b.dataset.done}/delivered`, { method: "POST" }); toast("Delivery confirmed", "🎉"); loadBoard(); }));
  $$("[data-match]").forEach((b) => b.addEventListener("click", async () => { lastMess = +b.dataset.mess; renderMatches(b.dataset.match, await api(`/api/surplus/${b.dataset.match}/match`)); window.scrollTo({ top: 0, behavior: "smooth" }); }));
}

/* ================= MODEL ================= */
const NAMES = { expected_attendance: "Attendance signal", meal_code: "Meal type", lag_kg: "Last 7 days (kg)", lag_plates: "Last 7 days (plates)", special_menu: "Special menu", enrolled: "Enrolment", mess_id: "Mess", temp_c: "Temperature", dow: "Weekday", is_holiday: "Holiday", is_weekend: "Weekend", month: "Month", rain: "Rain", is_exam: "Exams" };
async function loadModel(m) {
  m = m || (await api("/api/model/metrics"));
  $("#modelStats").innerHTML = `
    <div class="card span-3 reveal" style="display:grid;place-items:center">${ringHTML(+(100 - m.mape).toFixed(1), "accuracy", "sm")}<div class="sub" style="margin-top:8px">Held-out last 20% of days</div></div>` +
    statCard({ icon: "alert", tone: "w", label: "Rule-of-thumb error", value: m.baseline_mape, dec: 1, unit: "%", badge: `${(m.baseline_mape / m.mape).toFixed(1)}× worse`, badgeCls: "down" }) +
    statCard({ icon: "target", tone: "b", label: `Mean error · ±${m.mae_plates} plates`, value: m.mae_kg, dec: 1, unit: "kg" }) +
    statCard({ icon: "layers", tone: "v", label: `${m.train_rows} train / ${m.validation_rows} test rows`, value: m.safety_buffer_pct, dec: 1, prefix: "+", unit: "% buffer" });
  const fi = m.feature_importance.slice(0, 8), top = fi[0].importance;
  $("#fi").innerHTML = fi.map((x, i) => `<div><div class="row2"><span>${NAMES[x.feature] || x.feature}</span><b>${(x.importance * 100).toFixed(x.importance < 0.01 ? 2 : 1)}%</b></div>
    <div class="meter"><i class="${i ? "" : "warm"}" data-w="${Math.max(2, Math.sqrt(x.importance / top) * 100)}"></i></div></div>`).join("") +
    `<div class="sub">Bar length uses a square-root scale so smaller factors stay visible.</div>`;
  const v = $("#model"); countAll(v); spinRings(v); fillMeters(v);
}
$("#retrain").addEventListener("click", async (e) => {
  const b = e.currentTarget; b.disabled = true; b.innerHTML = '<span class="spin"></span> Training…';
  try { const m = await api("/api/model/retrain", { method: "POST" }); await loadModel(m); toast("Model retrained on the latest data", "🧠"); }
  finally { b.disabled = false; b.textContent = "↻ Retrain model"; }
});

/* ================= Boot ================= */
const VIEWS = { overview: loadOverview, forecast: initForecast, bins: initBins, surplus: initSurplus, model: loadModel };
(async () => {
  $("#themeBtn").innerHTML = document.documentElement.dataset.theme === "dark" ? SUN : MOON;
  MESSES = await api("/api/messes");
  pushEvent("🔌", "var(--accent-2)", "Connected to <b>9 smart bins</b>");
  await pollBins();
  setInterval(pollBins, 3000);
  const start = location.hash.replace(/^#\/?/, "");
  go(VIEWS[start] ? start : "overview");
  requestAnimationFrame(moveIndicator);
  document.fonts?.ready.then(moveIndicator);
})();
