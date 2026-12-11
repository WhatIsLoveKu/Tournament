/* ============================================================================
   Інтерактивне жеребкування клубів для менеджерів («Club Draw») у конструкторі.

   Де кнопка:  вкладка «Склад» → «🎲 Жеребкування команд для менеджерів».
   Що відбувається:
     1. Відкривається повноекранний «Club Draw» (3D-церемонія, 5 тем оформлення).
     2. Клуби — це команди активного турніру (які ще не мають менеджера), менеджери —
        з бази менеджерів. Усе це підставляється автоматично, без введення вручну.
     3. Вручну можна змінити (⚙ Налаштування у вікні жеребкування):
          • «Клуби»     — склад пулу (видалити / повернути клуб) і ЗІРКОВІСТЬ кожного клубу;
          • «Менеджери» — хто бере участь у жеребкуванні;
          • «Місця»     — скільки клубів отримає кожен менеджер і критерій кожного місця
                          (рівно / не нижче / не вище / будь-яка зірковість).
     4. Після завершення церемонії клуби, що випали, автоматично призначаються менеджерам
        (team.player = id менеджера — це той самий «вибраний клуб», що й у селекті «Менеджер»)
        і позначаються у «Складі» (🎲 + зірковість + підсвітка рядка + зведена панель).

   Що зберігається (усе в базі, входить в експорт/імпорт):
     • глобальний запис команди:  database.teams[i].stars   — зірковість клубу (лише якщо змінена
                                  відносно стандартної);
     • турнір:  tournament.clubDraw = { mgrIds, slots, excluded, assigned, drawnAt }.

   Файли: clubdraw-themes.js (згенеровані теми з мостом), clubdraw.js (цей файл).
   3D потребує three.js r128: береться з vendor/three.min.js, якщо файл є, інакше — з CDN.
   ========================================================================== */
(function () {
  "use strict";

  const THEME_KEY = "clubdraw.theme";
  const SPEED_KEY = "clubdraw.speed";
  const BAL_KEY = "clubdraw.balance";
  const BAL_MODES = ["off", "soft", "hard"];
  const BAL_LABEL = { off: "⚖ Випадково", soft: "⚖ М’яко", hard: "⚖ Жорстко" };
  const BAL_HINT = { off: "Повністю випадкове жеребкування", soft: "М’яко вирівнює силу менеджерів: слабші за Elo отримують трохи сильніші клуби", hard: "Максимально вирівнює силу менеджерів (Elo менеджера + сила клубів)" };
  const SPEEDS = [1, 2, 4, 10, 30];   // множник швидкості церемонії
  const DEFAULT_STARS = 3;            // клуб, якого немає у стандартному списку оцінок
  const THEMES = () => window.CLUBDRAW_THEMES || [];

  /* ---------------------------------------------------------------- допоміжні */
  const NOISE = new Set(["fc", "cf", "sk", "ac", "as", "sc", "afc", "club"]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9а-яіїєґё]+/g, " ").trim().replace(/\s+/g, " ");
  const nameKey = (s) => norm(s).split(" ").filter((w) => w && !NOISE.has(w)).join(" ");
  const fmtStars = (v) => String(v).replace(".", ",");
  const clampStars = (v) => Math.min(5, Math.max(0.5, Math.round((Number(v) || 0.5) * 2) / 2));
  const tour = () => currentTournament();

  let _starLookup = null;
  function starLookup() {
    if (_starLookup) return _starLookup;
    _starLookup = new Map();
    // стандартна зірковість — своя для кожної гри (FC 26: CLUBDRAW_STAR_TABLE_FC26)
    const g = (window.GAME && window.GAME.key) || "fifa20";
    const tbl = (g === "fc26" && window.CLUBDRAW_STAR_TABLE_FC26) || window.CLUBDRAW_STAR_TABLE || {};
    Object.keys(tbl).forEach((tier) => tbl[tier].forEach((n) => _starLookup.set(nameKey(n), Number(tier))));
    return _starLookup;
  }
  /* Стандартна зірковість за назвою (null — клубу немає у списку) */
  const tableStars = (name) => { const v = starLookup().get(nameKey(name)); return v == null ? null : v; };
  /* Поточна зірковість клубу: збережена в базі → стандартна → ★3 */
  function starsFor(teamId, name) {
    const g = app.database.teams.find((x) => x.id === teamId);
    if (g && Number.isFinite(g.stars)) return clampStars(g.stars);
    const d = tableStars(name);
    return d == null ? DEFAULT_STARS : d;
  }

  window.clubStars = starsFor;        // для рейтингу Elo (апріорна сила клубу)

  /* ---------------------------------------------------------------- стан для Club Draw */
  /* Вільні клуби: без менеджера, або такі, що отримали менеджера саме в попередньому жеребкуванні */
  function freeTeams(t) {
    const prev = (t.clubDraw && t.clubDraw.assigned) || {};
    return t.teams.filter((x) => !x.player || (prev[x.id] && prev[x.id].mid === x.player));
  }

  function defaultSlots(pool, nMgr) {
    const n = Math.max(1, nMgr);
    const k = Math.max(1, Math.min(6, Math.floor(pool.length / n)));
    const cnt = new Map();
    pool.forEach((x) => cnt.set(x.t, (cnt.get(x.t) || 0) + 1));
    const tiers = [...cnt.entries()].filter(([, c]) => c >= n).map(([s]) => s).sort((a, b) => b - a).slice(0, Math.min(3, k));
    const slots = tiers.map((v) => ({ m: "eq", v }));
    while (slots.length < k) slots.push({ m: "any", v: 0 });
    return slots;
  }

  function buildInit(t) {
    const saved = t.clubDraw || {};
    const mgrs = app.database.players;
    const free = freeTeams(t);
    const rate = (x) => ({ tid: x.id, n: x.name, t: starsFor(x.id, x.name) });
    const byStarsThenName = (a, b) => b.t - a.t || a.n.localeCompare(b.n, "uk", { sensitivity: "base" });

    const allTeams = free.map(rate).sort(byStarsThenName);
    const excluded = new Set(saved.excluded || []);
    const teams = allTeams.filter((x) => !excluded.has(x.tid));

    const mgrAll = mgrs.map((p) => p.name);
    const savedNames = (saved.mgrIds || []).map((id) => mgrs.find((p) => p.id === id)).filter(Boolean).map((p) => p.name);
    const names = savedNames.length ? savedNames : mgrAll.slice();

    const defTeams = free.map((x) => ({ tid: x.id, n: x.name, t: tableStars(x.name) ?? DEFAULT_STARS })).sort(byStarsThenName);
    const defNames = mgrAll.slice();
    const defSlots = defaultSlots(defTeams, defNames.length);
    const slots = (Array.isArray(saved.slots) && saved.slots.length) ? saved.slots.map((s) => ({ m: s.m, v: s.v })) : defaultSlots(teams, names.length);

    let balance = null;
    try {
      if (typeof eloResult === "function") {
        const r = eloResult(), c = r.cfg;
        balance = { base: c.base, starPts: c.useStars ? c.starPts : 0, mgr: {}, club: {} };
        mgrs.forEach((p) => { const s = r.mgrs.get(p.id); balance.mgr[p.name] = s ? s.r : c.base; });
        r.teams.forEach((s, id) => { balance.club[id] = s.d; });
      }
    } catch (e) { console.error("Elo balance:", e); }
    return {
      teams, names, slots, balance,
      defaults: { teams: defTeams, names: defNames, slots: defSlots },
      allTeams, mgrAll,
      unrated: free.filter((x) => tableStars(x.name) == null && !Number.isFinite(app.database.teams.find((g) => g.id === x.id)?.stars)).length,
    };
  }

  const jsonForScript = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

  /* ---------------------------------------------------------------- збереження налаштувань з вікна жеребкування */
  let flushTimer = null, pending = null;

  function onSave(msg) {
    pending = msg;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushSettings, 500);
  }

  async function flushSettings() {
    clearTimeout(flushTimer); flushTimer = null;
    const msg = pending; pending = null;
    const t = tour();
    if (!msg || !t || !cd || t.id !== cd.tid) return;
    const mgrs = app.database.players;
    /* зірковість клубів → у глобальний запис команди (зберігаємо лише відмінне від стандартної) */
    (msg.teams || []).forEach((x) => {
      if (!x.tid) return;
      const g = app.database.teams.find((q) => q.id === x.tid);
      if (!g) return;
      const want = clampStars(x.t), def = tableStars(g.name) ?? DEFAULT_STARS;
      if (want === def) delete g.stars; else g.stars = want;
    });
    const cds = (t.clubDraw ||= {});
    cds.mgrIds = (msg.names || []).map((n) => mgrs.find((p) => p.name === n)?.id).filter(Boolean);
    cds.slots = (msg.slots || []).map((s) => ({ m: s.m, v: s.v }));
    const inPool = new Set((msg.teams || []).map((x) => x.tid));
    cds.excluded = (cd.init.allTeams || []).map((x) => x.tid).filter((id) => !inPool.has(id));
    await persist();
  }

  /* ---------------------------------------------------------------- застосування результату */
  async function applyResult(picks, balance) {
    const t = tour();
    if (!t || !cd || t.id !== cd.tid) return;
    await flushSettings();
    const mgrs = app.database.players;
    const cds = (t.clubDraw ||= {});
    const prev = cds.assigned || {};
    /* звільняємо клуби попереднього жеребкування (якщо їх менеджера не змінювали вручну) */
    t.teams.forEach((x) => { const p = prev[x.id]; if (p && x.player === p.mid) x.player = null; });

    const assigned = {}; let n = 0, skipped = 0; const who = new Set();
    (picks || []).forEach((pk) => {
      const mid = mgrs.find((p) => p.name === pk.name)?.id;
      (pk.teams || []).forEach((tm) => {
        const team = mid && tm.tid ? t.teams.find((x) => x.id === tm.tid) : null;
        if (!team) { skipped++; return; }
        team.player = mid;
        assigned[team.id] = { mid, slot: (tm.slot || 0) + 1, stars: tm.t };
        who.add(mid); n++;
      });
    });
    cds.assigned = assigned;
    cds.drawnAt = now();
    await persist();
    render();                                   // «Склад» під оверлеєм одразу оновлюється
    cd.applied = { n, m: who.size, skipped, balance: balance && balance.mode !== "off" ? balance : null };
    showChip();
    toast(`🎲 Жеребкування застосовано: ${n} ${n === 1 ? "клуб" : "клубів"} призначено ${who.size} менеджерам${skipped ? ` (пропущено: ${skipped})` : ""}.`, "success");
  }

  async function clearDraw() {
    const t = tour(); const a = t?.clubDraw?.assigned;
    if (!a || !Object.keys(a).length) return;
    if (!confirm("Скасувати результати жеребкування? Усі клуби, що випали менеджерам, залишаться без менеджера.")) return;
    t.teams.forEach((x) => { const p = a[x.id]; if (p && x.player === p.mid) x.player = null; });
    t.clubDraw.assigned = {}; t.clubDraw.drawnAt = null;
    await persist(); render();
    toast("Результати жеребкування скасовано.", "success");
  }

  /* ---------------------------------------------------------------- оверлей */
  let cd = null;       // { tid, init, busy, theme, overlay, frame, applied, opener }

  function ensureStyles() {
    if (document.getElementById("cdStyles")) return;
    const st = document.createElement("style"); st.id = "cdStyles";
    st.textContent = `
      .cd-overlay{position:fixed;inset:0;z-index:70;background:#000}
      .cd-frame{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
      .cd-ctl{position:absolute;left:16px;top:calc(env(safe-area-inset-top,0px) + 68px);z-index:3;display:flex;gap:8px;align-items:center}
      .cd-round{width:40px;height:40px;border-radius:50%;padding:0;display:grid;place-items:center;font-size:17px;cursor:pointer;
        color:#f2f5ff;background:rgba(10,14,40,.78);border:1px solid rgba(255,255,255,.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
      .cd-speed{width:auto;min-width:40px;padding:0 11px;border-radius:999px;font:700 13px/1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums}
      .cd-bal{width:auto;min-width:40px;padding:0 12px;border-radius:999px;font:700 12.5px/1 Inter,system-ui,sans-serif;white-space:nowrap}
      .cd-bal.on{background:rgba(47,224,165,.22);border-color:rgba(47,224,165,.6)}
      .cd-round:hover{background:rgba(40,52,120,.9)}
      .cd-round:focus-visible,.cd-mi:focus-visible,.cd-go:focus-visible{outline:2px solid #8db4ff;outline-offset:2px}
      .cd-chip{display:none;align-items:center;gap:10px;height:40px;padding:0 6px 0 14px;border-radius:999px;font:600 13px/1 Inter,system-ui,sans-serif;white-space:nowrap;
        color:#dfffee;background:rgba(10,40,30,.86);border:1px solid rgba(47,224,165,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
      .cd-chip.on{display:inline-flex}
      .cd-overlay.cd-m .cd-ctl,.cd-overlay.cd-m .cd-menu{display:none}
      .cd-go{height:30px;padding:0 12px;border-radius:999px;border:0;cursor:pointer;font:700 12px/1 Inter,system-ui,sans-serif;color:#05140e;background:#2fe0a5}
      .cd-menu{position:absolute;left:16px;top:calc(env(safe-area-inset-top,0px) + 114px);z-index:4;width:min(270px,calc(100vw - 32px));display:none;padding:6px;border-radius:14px;
        background:rgba(10,14,40,.9);border:1px solid rgba(255,255,255,.22);box-shadow:0 14px 40px rgba(0,0,0,.5);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
      .cd-menu.open{display:block}
      .cd-menu h3{margin:6px 10px 4px;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a3acd6}
      .cd-mi{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:0;border-radius:10px;background:transparent;color:#eef1ff;padding:9px 10px;cursor:pointer;font:600 13px Inter,system-ui,sans-serif}
      .cd-mi:hover{background:rgba(255,255,255,.1)} .cd-mi.on{background:rgba(255,255,255,.14)}
      .cd-mi i{flex:none;width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,.3)}
      .cd-mi.on i{border-color:#2fe0a5;box-shadow:0 0 0 3px rgba(47,224,165,.25)}
      .cd-mi small{display:block;font-weight:400;font-size:11px;color:#a3acd6;margin-top:2px}
      @media (max-width:820px){.cd-chip .cd-txt{display:none}.cd-ctl{flex-wrap:wrap;max-width:calc(100vw - 32px)}.cd-chip{padding-left:8px}}

      /* позначки у «Складі» */
      tr.cd-drawn-row td{background:rgba(47,224,165,.05)}
      tr.cd-drawn-row td:first-child{box-shadow:inset 3px 0 0 var(--green,#2fe0a5)}
      .cd-badge{display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;white-space:nowrap;vertical-align:middle;
        color:#7ff0c6;background:rgba(47,224,165,.14);border:1px solid rgba(47,224,165,.35)}
      .cd-badge b{color:var(--yellow,#ffd166);font-weight:700}
      .cd-panel{margin-bottom:18px}
      .cd-panel-head{display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-bottom:12px}
      .cd-panel-head h2{margin:0;font-size:16px}
      .cd-mgr{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--border,rgba(255,255,255,.13))}
      .cd-mgr>strong{min-width:150px}
      .cd-club{display:inline-flex;gap:6px;align-items:center;padding:3px 10px;border-radius:999px;font-size:12.5px;background:var(--panel-2,rgba(255,255,255,.07));border:1px solid var(--border,rgba(255,255,255,.13))}
      .cd-club b{color:var(--yellow,#ffd166)}
    `;
    document.head.appendChild(st);
  }

  function savedSpeed() { let v = 1; try { v = Number(localStorage.getItem(SPEED_KEY)) || 1; } catch (e) { /* ignore */ } return SPEEDS.includes(v) ? v : 1; }
  function paintSpeed() {
    const b = cd?.overlay?.querySelector(".cd-speed"); if (!b) return;
    b.textContent = "×" + cd.speed; b.setAttribute("aria-label", `Швидкість церемонії: ×${cd.speed}. Натисни, щоб змінити`);
    b.title = cd.speed === 1 ? "Швидкість церемонії (зараз звичайна)" : `Швидкість церемонії ×${cd.speed}`;
  }
  function savedBal() { let v = "off"; try { v = localStorage.getItem(BAL_KEY) || "off"; } catch (e) { /* ignore */ } return BAL_MODES.includes(v) ? v : "off"; }
  function paintBal() {
    const b = cd?.overlay?.querySelector(".cd-bal"); if (!b) return;
    b.textContent = BAL_LABEL[cd.bal]; b.title = BAL_HINT[cd.bal] + ". Натисни, щоб змінити режим";
    b.setAttribute("aria-label", `Режим жеребкування: ${BAL_LABEL[cd.bal]}. ${BAL_HINT[cd.bal]}`);
    b.classList.toggle("on", cd.bal !== "off");
  }
  function cycleBal() {
    if (cd.busy) return;
    cd.bal = BAL_MODES[(BAL_MODES.indexOf(cd.bal) + 1) % BAL_MODES.length];
    try { localStorage.setItem(BAL_KEY, cd.bal); } catch (e) { /* ignore */ }
    paintBal();
    try { cd.frame?.contentWindow?.postMessage({ cd: "balance", v: cd.bal }, "*"); } catch (e) { /* ignore */ }
  }
  function cycleSpeed() {
    cd.speed = SPEEDS[(SPEEDS.indexOf(cd.speed) + 1) % SPEEDS.length];
    try { localStorage.setItem(SPEED_KEY, String(cd.speed)); } catch (e) { /* ignore */ }
    paintSpeed();
    try { cd.frame?.contentWindow?.postMessage({ cd: "speed", v: cd.speed }, "*"); } catch (e) { /* ignore */ }
  }

  function savedTheme() { let id = THEMES()[0]?.id; try { id = localStorage.getItem(THEME_KEY) || id; } catch (e) { /* ignore */ } return id; }

  /* Прапори збірних (flags.js) замість першої літери на емблемі картки. Код теми не змінюється у файлі —
     під час відкриття в ньому малювання літери обгортається умовою: якщо для команди є прапор, малюється
     прапор (обрізаний по колу або щиту емблеми, з обідком кольору теми), інакше — як було. */
  function withFlags(html, t) {
    const F = window.TEAM_FLAGS || {};
    const flags = {};
    (t.teams || []).forEach((x) => { const n = String(x.name || "").trim(); if (F[n]) flags[n] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(F[n]); });
    if (!Object.keys(flags).length) return html;
    const helper = "<script>(function(){var F=" + jsonForScript(flags) + ",I={};for(var k in F){var im=new Image();im.src=F[k];I[k]=im;}" +
      "function path(c,x,y,r,sh){if(sh&&typeof shield==='function'){shield(c,x,y,150,176);}else{c.beginPath();c.arc(x,y,r,0,7);}}" +
      "window.__cdFlag=function(c,o,x,y,r,sh){var im=I[String(o&&o.name||'').trim()];if(!im||!im.complete||!im.naturalWidth)return false;" +
      "var h=sh?176:2*r,w=h*4/3;c.save();path(c,x,y,r,sh);c.clip();c.drawImage(im,x-w/2,y-h/2,w,h);" +
      "var g=c.createRadialGradient(x,y-h*.25,4,x,y,h*.7);g.addColorStop(0,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(0,0,0,.18)');c.fillStyle=g;c.fillRect(x-w/2,y-h/2,w,h);c.restore();" +
      "c.save();c.strokeStyle=o.col||'#fff';c.lineWidth=4;path(c,x,y,r,sh);c.stroke();c.restore();return true;};})();<\/script>";
    let out = html, n = 0;
    out = out.replace(/c\.fillStyle=o\.col;star\(c,W\/2,240,\d+\);[^\n]*?c\.fillText\(o\.name\.trim\(\)\[0\]\|\|'\?',W\/2,260\);/g, (m) => { n++; return "if(!window.__cdFlag||!__cdFlag(c,o,W/2,240,78)){" + m + "}"; });
    const wc = "c.fillStyle='#f3f6fb';c.font=`700 132px ${FD}`;c.fillText((o.name.trim()[0]||'?').toUpperCase(),W/2,283);";
    if (out.includes(wc)) { out = out.split(wc).join("if(!window.__cdFlag||!__cdFlag(c,o,W/2,235,0,1)){" + wc + "}"); n++; }
    return n ? out.replace("<head>", () => "<head>" + helper) : html;
  }
  window.__cdWithFlags = withFlags;   // для перевірки
  function loadTheme(id) {
    const t = tour(); if (!t || !cd) return;
    const th = THEMES().find((x) => x.id === id) || THEMES()[0];
    if (!th) return;
    cd.theme = th.id;
    cd.init = buildInit(t); cd.init.speed = cd.speed; cd.init.balanceMode = cd.bal;   // свіжий стан із бази (з урахуванням збережених налаштувань)
    cd.busy = false;
    if (cd.frame) cd.frame.remove();                 // вивільняє WebGL-контекст попередньої теми
    const f = document.createElement("iframe");
    f.className = "cd-frame"; f.title = th.name; f.setAttribute("allow", "autoplay");
    f.srcdoc = withFlags(th.html, t).replace("<head>", () => "<head><script>window.__CD_INIT__=" + jsonForScript(cd.init) + ";</script>");
    cd.overlay.insertBefore(f, cd.overlay.firstChild);
    cd.frame = f;
    cd.overlay.style.background = th.bg;
    cd.overlay.querySelectorAll(".cd-mi").forEach((b) => { const on = b.dataset.id === th.id; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    try { localStorage.setItem(THEME_KEY, th.id); } catch (e) { /* ignore */ }
  }

  function showChip() {
    const chip = cd?.overlay?.querySelector(".cd-chip"); if (!chip || !cd.applied) return;
    chip.querySelector(".cd-txt").textContent = `Застосовано: ${cd.applied.n} клубів · ${cd.applied.m} менеджерів${cd.applied.balance ? ` · ⚖ розкид сили ${cd.applied.balance.before} → ${cd.applied.balance.after}` : ""}`;
    chip.classList.add("on");
  }

  function setMenu(o) { const m = cd?.overlay?.querySelector(".cd-menu"); if (!m) return; m.classList.toggle("open", o); cd.overlay.querySelector(".cd-theme").setAttribute("aria-expanded", o); }

  async function requestClose(force) {
    if (!cd) return;
    if (!force && cd.busy && !confirm("Жеребкування ще триває. Закрити без застосування результатів?")) return;
    await flushSettings();
    document.removeEventListener("keydown", onKey, true);
    const opener = cd.opener;
    cd.overlay.remove();
    cd = null;
    document.documentElement.classList.remove("cd-open");
    render();
    (document.querySelector('[data-action="cd-open"]') || opener)?.focus?.();
  }

  function onKey(e) {
    if (e.key !== "Escape" || !cd) return;
    const m = cd.overlay.querySelector(".cd-menu");
    if (m.classList.contains("open")) { setMenu(false); return; }
    requestClose();
  }

  function onMessage(e) {
    if (!cd || !cd.frame || e.source !== cd.frame.contentWindow) return;
    const m = e.data; if (!m || typeof m !== "object" || !m.cd) return;
    if (m.cd === "save") onSave(m);
    else if (m.cd === "busy") cd.busy = !!m.busy;
    else if (m.cd === "modal") { cd.overlay.classList.toggle("cd-m", !!m.open); if (m.open) setMenu(false); }
    else if (m.cd === "result") applyResult(m.picks, m.balance).catch((err) => { console.error(err); toast(err.message || "Не вдалось застосувати результат жеребкування.", "error"); });
    else if (m.cd === "esc") onKey({ key: "Escape" });
  }

  function open() {
    const t = tour();
    if (!t) return;
    if (!THEMES().length) { toast("Не завантажено файл clubdraw-themes.js.", "error"); return; }
    if (!t.teams.length) { toast("У турнірі ще немає команд — спочатку сформуй склад (кнопка «Редагувати склад»).", "error"); return; }
    if (!app.database.players.length) { toast("У базі немає менеджерів. Додай їх на сторінці «Менеджери».", "error"); return; }
    if (!freeTeams(t).length) { toast("Усі команди турніру вже мають менеджерів — жеребкувати нічого.", "error"); return; }
    if (cd) return;
    ensureStyles();

    const ov = document.createElement("div");
    ov.className = "cd-overlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Жеребкування команд для менеджерів");
    ov.innerHTML = `
      <div class="cd-ctl">
        <button type="button" class="cd-round cd-close" aria-label="Закрити жеребкування" title="Закрити (Esc)">✕</button>
        <button type="button" class="cd-round cd-speed" aria-label="Швидкість церемонії">×1</button>
        <button type="button" class="cd-round cd-bal" aria-label="Режим жеребкування">⚖ Випадково</button>
        <button type="button" class="cd-round cd-theme" aria-label="Змінити тему оформлення" aria-expanded="false" aria-controls="cdMenu" title="Тема оформлення">🎨</button>
        <span class="cd-chip" role="status"><span class="cd-txt"></span><button type="button" class="cd-go">До складу →</button></span>
      </div>
      <div class="cd-menu" id="cdMenu" role="menu"><h3>Тема оформлення</h3>${THEMES().map((th) =>
        `<button type="button" class="cd-mi" role="menuitemradio" data-id="${escAttr(th.id)}"><i style="background:${escAttr(th.bg)}"></i><span>${esc(th.name)}<small>${esc(th.desc)}</small></span></button>`).join("")}</div>`;
    document.body.appendChild(ov);
    document.documentElement.classList.add("cd-open");
    cd = { bal: savedBal(), speed: savedSpeed(), tid: t.id, init: null, busy: false, theme: null, overlay: ov, frame: null, applied: null, opener: document.activeElement };

    ov.querySelector(".cd-close").onclick = () => requestClose();
    ov.querySelector(".cd-speed").onclick = cycleSpeed; paintSpeed();
    ov.querySelector(".cd-bal").onclick = cycleBal; paintBal();
    ov.querySelector(".cd-go").onclick = () => requestClose(true);
    ov.querySelector(".cd-theme").onclick = (e) => { e.stopPropagation(); setMenu(!ov.querySelector(".cd-menu").classList.contains("open")); };
    ov.querySelectorAll(".cd-mi").forEach((b) => b.onclick = () => {
      if (cd.busy && !confirm("Жеребкування ще триває. Змінити тему й почати спочатку?")) return;
      if (cd.theme !== b.dataset.id) { flushSettings().then(() => loadTheme(b.dataset.id)); }
      setMenu(false);
    });
    ov.addEventListener("click", (e) => { if (!e.target.closest(".cd-menu,.cd-theme")) setMenu(false); });
    document.addEventListener("keydown", onKey, true);
    loadTheme(savedTheme());
    ov.querySelector(".cd-close").focus();
  }

  window.addEventListener("message", onMessage);

  /* ---------------------------------------------------------------- публічне API для app.js */
  window.clubDrawButtonHtml = function () {
    return `<button type="button" class="btn btn-cta" data-action="cd-open" title="Відкрити інтерактивне жеребкування клубів між менеджерами">🎲 Жеребкування команд для менеджерів</button>`;
  };

  /* Призначення, що ще чинні (менеджера клубу не змінювали вручну після жеребкування) */
  function activeAssignments(t) {
    const a = (t && t.clubDraw && t.clubDraw.assigned) || {}; const out = [];
    t.teams.forEach((x) => { const p = a[x.id]; if (p && x.player && x.player === p.mid) out.push({ team: x, ...p }); });
    return out;
  }

  window.clubDrawIsDrawn = function (teamId) {
    const t = tour(); const p = t?.clubDraw?.assigned?.[teamId]; const team = t?.teams.find((x) => x.id === teamId);
    return !!(p && team && team.player === p.mid);
  };

  window.clubDrawBadgeHtml = function (teamId) {
    const t = tour(); if (!window.clubDrawIsDrawn(teamId)) return "";
    const p = t.clubDraw.assigned[teamId];
    return `<span class="cd-badge" title="Випав менеджеру «${escAttr(playerName(p.mid))}» у жеребкуванні (місце ${p.slot})">🎲 <b>★${fmtStars(p.stars)}</b></span>`;
  };

  window.clubDrawPanelHtml = function () {
    const t = tour(); if (!t) return "";
    const list = activeAssignments(t); if (!list.length) return "";
    const byMgr = new Map();
    list.forEach((x) => { if (!byMgr.has(x.mid)) byMgr.set(x.mid, []); byMgr.get(x.mid).push(x); });
    const when = t.clubDraw.drawnAt ? new Date(t.clubDraw.drawnAt).toLocaleString("uk-UA", { dateStyle: "medium", timeStyle: "short" }) : "";
    const rows = [...byMgr.entries()].sort((a, b) => playerName(a[0]).localeCompare(playerName(b[0]), "uk"))
      .map(([mid, arr]) => `<div class="cd-mgr"><strong>${getPlayer(mid)?.avatar || "🧑"} ${esc(playerName(mid))}</strong>${arr.sort((a, b) => a.slot - b.slot)
        .map((x) => `<span class="cd-club">${esc(x.team.name)} <b>★${fmtStars(x.stars)}</b></span>`).join("")}</div>`).join("");
    return `<div class="card cd-panel"><div class="cd-panel-head"><h2>🎲 Результат жеребкування клубів · ${list.length} ${list.length === 1 ? "клуб" : "клубів"} у ${byMgr.size} менеджерів${when ? ` <span class="muted small">(${esc(when)})</span>` : ""}</h2>
      <button type="button" class="btn btn-secondary btn-small" data-action="cd-clear">Скасувати жеребкування</button></div>${rows}</div>`;
  };

  window.clubDrawHandle = function (el, a) {
    if (a === "cd-open") return open();
    if (a === "cd-clear") return clearDraw();
  };

  ensureStyles();
})();
