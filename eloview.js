/* ============================================================================
   Сторінка «Elo» і візуалізації рейтингу (потребує elo.js).

     • Рейтинги менеджерів і клубів: сила, зміна, пік, «результат проти очікування» (скільки очок набрано понад/
       нижче того, що передбачала модель — шкала везіння/майстерності);
     • «Чи працює модель?» — частка правильно вгаданих переможців проти простого підходу «хто має кращі бали на
       матч» (на тих самих матчах) і помилка прогнозу (Brier);
     • Графік рейтингу вибраного менеджера/клубу з позначками: межі турнірів, ⚡ перемога аутсайдера,
       🏅 побитий рекорд, 👑 вихід на 1-ше місце;
     • «Виступ у турнірах»: сила суперників, performance rating, очікувані vs набрані очки, зміна Elo;
     • Компактний графік у профілі менеджера та в картці клубу (eloProfileHtml).

   «Performance rating» = середня сила суперників (з поправкою на власного менеджера/клуб) + 400 × (В − П) / матчів.
   ========================================================================== */
(function () {
  "use strict";

  (function () {
    if (document.getElementById("eloViewStyles")) return;
    const el = document.createElement("style"); el.id = "eloViewStyles";
    el.textContent = ".good{color:var(--green,#2fe0a5)}.bad{color:var(--red,#ff5c72)}details>summary{cursor:pointer}";
    document.head.appendChild(el);
  })();

  const st = () => (app.eloUi || (app.eloUi = { kind: "mgr", id: null, all: false }));
  const clubName = (id) => app.database.teams.find((x) => x.id === id)?.name || "—";
  const tName = (tid) => app.database.tournaments.find((t) => t.id === tid)?.name || "";
  const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace(".", ",");
  const sgn = (v) => (typeof eloSgn === "function" ? eloSgn(v) : String(Math.round(v)));
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const pctTxt = (v) => (v == null ? "—" : String(v).replace(".", ",") + "%");

  const sumOver = (s) => s.hist.reduce((a, h) => a + (h.out - h.e), 0);   // набрано − очікувано
  const entName = (kind, id) => kind === "mgr" ? (getPlayer(id) ? `${getPlayer(id).avatar || "🧑"} ${getPlayer(id).name}` : "—") : clubName(id);

  /* ------------------------------------------------------------------ графік */
  function markersFor(kind, id, res) {
    const mk = new Map();       // matchId → [{ico,txt}]
    const add = (mid, ico, txt) => { if (!mk.has(mid)) mk.set(mid, []); mk.get(mid).push({ ico, txt }); };
    res.events.forEach((e) => {
      if (kind === "club" && e.kind === "leadTeam" && e.id === id) add(e.m.id, "👑", "Очолив рейтинг клубів");
      if (kind === "mgr" && e.kind === "leadMgr" && e.id === id) add(e.m.id, "👑", "Вийшов на 1-ше місце серед менеджерів");
    });
    try {
      const R = getRecordsAll();
      Object.keys(R.T).forEach((key) => {
        let first = true;
        R.T[key].events.forEach((ev) => {
          if (ev.kind !== "new") return;
          if (first) { first = false; return; }
          if ((ev.holders || []).some((h) => (kind === "club" && h.type === "club" && h.id === id) || (kind === "mgr" && h.type === "manager" && h.id === id)))
            add(ev.matchId, "🏅", `Рекорд: ${R.T[key].def.title} — ${ev.value}`);
        });
      });
    } catch (e) { /* ignore */ }
    return mk;
  }

  function chartHtml(kind, id, res, compact) {
    const s = (kind === "mgr" ? res.mgrs : res.teams).get(id);
    if (!s || !s.hist.length) return `<div class="empty">Для цього ${kind === "mgr" ? "менеджера" : "клубу"} ще немає матчів у рейтингу.</div>`;
    const marks = markersFor(kind, id, res);
    const pts = [{ r: s.hist[0].before, label: "Старт" }].concat(s.hist.map((h) => ({ r: h.r, h })));
    const W = 760, H = compact ? 200 : 290, P = { l: 48, r: 16, t: 26, b: 28 };
    const ys = pts.map((p) => p.r); let lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi - lo < 40) { const mid = (hi + lo) / 2; lo = mid - 20; hi = mid + 20; }
    const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    const X = (i) => P.l + (pts.length === 1 ? 0 : (i / (pts.length - 1)) * (W - P.l - P.r));
    const Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    const grid = [0, 1, 2, 3].map((k) => { const v = lo + ((hi - lo) * k) / 3; return `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".12"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".65">${Math.round(v)}</text>`; }).join("");
    const base = Y(res.cfg.base);
    const baseLine = (res.cfg.base > lo && res.cfg.base < hi) ? `<line x1="${P.l}" x2="${W - P.r}" y1="${base}" y2="${base}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="2 4"/>` : "";
    let seps = "", prevTi = null;
    pts.forEach((p, i) => {
      if (!p.h) return;
      if (prevTi !== null && p.h.ti !== prevTi) {
        const x = (X(i - 1) + X(i)) / 2;
        seps += `<line x1="${x}" x2="${x}" y1="${P.t - 6}" y2="${H - P.b}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="4 4"/><text x="${x + 4}" y="${P.t - 10}" font-size="10.5" fill="currentColor" fill-opacity=".7">${esc(tName(p.h.tid).slice(0, 18))}</text>`;
      } else if (prevTi === null) {
        seps += `<text x="${P.l}" y="${P.t - 10}" font-size="10.5" fill="currentColor" fill-opacity=".7">${esc(tName(p.h.tid).slice(0, 18))}</text>`;
      }
      prevTi = p.h.ti;
    });
    const line = pts.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.r).toFixed(1)}`).join(" ");
    const showDots = pts.length <= 70;
    let dots = "", icons = "";
    pts.forEach((p, i) => {
      if (!p.h) return;
      const delta = p.h.r - p.h.before, col = delta >= 0 ? "var(--green,#2fe0a5)" : "var(--red,#ff5c72)";
      const tip = `${p.h.stage || ""}: ${sgn(delta)} → ${Math.round(p.h.r)} (очікування ${Math.round(p.h.e * 100)}%, результат ${p.h.out === 1 ? "перемога" : p.h.out === 0 ? "поразка" : "нічия"}${p.h.w !== 1 ? `, вага ×${p.h.w}` : ""})`;
      if (showDots) dots += `<circle cx="${X(i).toFixed(1)}" cy="${Y(p.r).toFixed(1)}" r="3.2" fill="${col}"><title>${esc(tip)}</title></circle>`;
      const ms = (marks.get(p.h.mid) || []).slice(); if (p.h.up) ms.unshift({ ico: "⚡", txt: "Перемога аутсайдера" });
      if (ms.length) icons += `<text x="${X(i).toFixed(1)}" y="${(Y(p.r) - 8).toFixed(1)}" text-anchor="middle" font-size="13"><title>${esc(ms.map((m) => m.txt).join("; "))}</title>${ms[0].ico}</text>`;
    });
    const first = pts[0].r, last = pts[pts.length - 1].r, peak = Math.max(...ys);
    return `<div style="color:var(--text,#eef1ff);overflow-x:auto"><svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:520px;max-height:${H + 20}px" role="img" aria-label="Графік рейтингу Elo: ${esc(entName(kind, id))}, від ${Math.round(first)} до ${Math.round(last)}, пік ${Math.round(peak)}">
      ${grid}${baseLine}${seps}<path d="${line}" fill="none" stroke="var(--accent,#4f8cff)" stroke-width="2.2" stroke-linejoin="round"/>${dots}${icons}</svg></div>
      <div class="small muted" style="margin-top:6px">Старт ${Math.round(first)} → зараз <b>${Math.round(last)}</b> • пік ${Math.round(peak)} • матчів у рейтингу: ${s.hist.length}.
      Позначки: ⚡ перемога аутсайдера · 🏅 рекорд · 👑 перше місце; вертикальний пунктир — межі турнірів${res.cfg.base > lo && res.cfg.base < hi ? `, крапковий рівень — ${res.cfg.base}` : ""}.</div>`;
  }

  /* ------------------------------------------------------------------ виступ у турнірах */
  function perfTable(kind, id, res) {
    const s = (kind === "mgr" ? res.mgrs : res.teams).get(id);
    if (!s || !s.hist.length) return "";
    const by = new Map();
    s.hist.forEach((h) => { if (!by.has(h.ti)) by.set(h.ti, []); by.get(h.ti).push(h); });
    const rows = [...by.values()].map((hs) => {
      const n = hs.length, W = hs.filter((h) => h.out === 1).length, L = hs.filter((h) => h.out === 0).length, D = n - W - L;
      const opp = hs.reduce((a, h) => a + h.oppEq, 0) / n, perf = opp + (400 * (W - L)) / n;
      const exp = hs.reduce((a, h) => a + h.e, 0), act = hs.reduce((a, h) => a + h.out, 0);
      const d = hs[hs.length - 1].r - hs[0].before;
      return `<tr><td>${esc(tName(hs[0].tid))}</td><td>${n}</td><td>${W}-${D}-${L}</td><td>${Math.round(opp)}</td><td><strong>${Math.round(perf)}</strong></td>
        <td>${fmt1(exp)}</td><td>${fmt1(act)}</td><td class="${act - exp >= 0 ? "good" : "bad"}"><strong>${act - exp >= 0 ? "+" : "−"}${fmt1(Math.abs(act - exp))}</strong></td>
        <td>${eloDeltaHtml(d) || sgn(d)}</td></tr>`;
    }).join("");
    return `<div class="table-wrap"><table><thead><tr><th>Турнір</th><th>Матчів</th><th>В-Н-П</th><th title="Середня сила суперників (з поправкою на власного ${kind === "mgr" ? "клуб" : "менеджера"})">Сила суперників</th>
      <th title="Середня сила суперників + 400 × (В − П) / матчів">Performance</th><th title="Сума очікуваних результатів (В=1, Н=0,5)">Очікувано</th><th>Набрано</th><th title="Набрано − очікувано: понад/нижче того, що передбачала модель">±</th><th>Δ Elo</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  /* ------------------------------------------------------------------ таблиці рейтингів */
  function rankTable(kind, res) {
    const f = st();
    const src = kind === "mgr" ? res.mgrs : res.teams;
    let list = [...src.values()].filter((s) => s.n > 0).sort((a, b) => b.r - a.r);
    const total = list.length; if (!f.all) list = list.slice(0, 15);
    const head = kind === "mgr"
      ? `<th>#</th><th>Менеджер</th><th>Elo</th><th>За останній турнір</th><th>Пік</th><th>Матчів</th><th title="Набрано − очікувано за весь час">± до очікування</th><th></th>`
      : `<th>#</th><th>Клуб</th><th>Сила</th><th title="Апріорна поправка за зірки">★ (поправка)</th><th title="Як клуб грає відносно своїх зірок і менеджерів">Відхилення</th><th>Матчів</th><th title="Набрано − очікувано за весь час">± до очікування</th><th></th>`;
    const body = list.map((s, i) => {
      const over = sumOver(s), overHtml = `<span class="${over >= 0 ? "good" : "bad"}">${over >= 0 ? "+" : "−"}${fmt1(Math.abs(over))}</span>`;
      const pick = `<button type="button" class="btn btn-secondary btn-small" data-action="eloui-pick" data-kind="${kind}" data-id="${escAttr(s.id)}">Графік</button>`;
      if (kind === "mgr") return `<tr><td>${i + 1}</td><td>${esc(entName("mgr", s.id))}</td><td><strong>${Math.round(s.r)}</strong></td><td>${eloDeltaHtml(s.r - s.startOfLast) || "—"}</td><td>${Math.round(s.peak)}</td><td>${s.n}</td><td>${overHtml}</td><td>${pick}</td></tr>`;
      const stars = (typeof clubStars === "function") ? clubStars(s.id, clubName(s.id)) : 3;
      return `<tr><td>${i + 1}</td><td><span class="team-link" data-action="global-team-details" data-team="${escAttr(s.id)}">${esc(clubName(s.id))}</span></td><td><strong>${Math.round(s.r)}</strong>${eloDeltaHtml(s.r - s.startOfLast)}</td>
        <td>${String(stars).replace(".", ",")}★ <span class="muted small">(${sgn(s.s)})</span></td><td><span class="${s.d >= 0 ? "good" : "bad"}">${sgn(s.d)}</span></td><td>${s.n}</td><td>${overHtml}</td><td>${pick}</td></tr>`;
    }).join("") || `<tr><td colspan="8" class="empty">Поки немає зіграних матчів${kind === "mgr" ? " між різними менеджерами" : ""}.</td></tr>`;
    return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
      ${total > 15 ? `<div style="margin-top:10px;text-align:center"><button type="button" class="btn btn-secondary btn-small" data-action="eloui-more">${f.all ? "Згорнути" : `Показати всіх (${total})`}</button></div>` : ""}`;
  }

  /* ------------------------------------------------------------------ якість моделі */
  function qualityHtml(res) {
    const q = res.quality;
    if (q.decisive < 10) return `<div class="empty">Для оцінки моделі потрібно щонайменше 10 матчів із переможцем (зараз ${q.decisive}).</div>`;
    const eAll = pct(q.eloHit, q.decisive), eCmp = pct(q.cmpElo, q.cmp), bCmp = pct(q.cmpBase, q.cmp);
    const eW = pct(q.warmElo, q.warm), bW = pct(q.warmBase, q.warm);
    const br = q.brier / q.n, br0 = q.brier0 / q.n;
    const verdict = (a, b) => a == null || b == null ? "" : a > b + 0.05 ? `<span class="good">Elo точніший на ${fmt1(a - b)} п.п.</span>` : a < b - 0.05 ? `<span class="bad">«Бали» точніші на ${fmt1(b - a)} п.п.</span>` : `<span class="muted">однаково</span>`;
    return `<div class="grid grid-3">
      <div class="card"><div class="card-title">Вгадано переможця (усі матчі без нічиїх)</div><div class="metric blue">${pctTxt(eAll)}</div><div class="small muted" style="margin-top:6px">${q.eloHit} з ${q.decisive}</div></div>
      <div class="card"><div class="card-title">Elo проти «кращих балів на матч»</div><div class="metric">${pctTxt(eCmp)} <span class="muted small">vs</span> ${pctTxt(bCmp)}</div><div class="small muted" style="margin-top:6px">на ${q.cmp} однакових матчах • ${verdict(eCmp, bCmp)}</div></div>
      <div class="card"><div class="card-title">Те саме після «розігріву» (обидві команди ≥ 3 матчі)</div><div class="metric">${pctTxt(eW)} <span class="muted small">vs</span> ${pctTxt(bW)}</div><div class="small muted" style="margin-top:6px">на ${q.warm} матчах • ${verdict(eW, bW)}</div></div></div>
      <div class="small muted" style="margin-top:10px">Помилка прогнозу (Brier, менше — краще): <b>${br.toFixed(3).replace(".", ",")}</b> проти ${br0.toFixed(3).replace(".", ",")} без рейтингу (усім 50/50).
      «Кращі бали» — команда з більшою кількістю очок на матч до цього матчу. Прогноз Elo ставиться ДО матчу, тому перевірка чесна (без «підглядання»); перші матчі команд Elo передбачає лише за зірками й менеджером.</div>`;
  }

  /* ------------------------------------------------------------------ сторінка */
  window.renderElo = function () {
    const f = st(); let res;
    try { res = eloResult(); } catch (e) { console.error(e); return `<div class="empty">Не вдалося порахувати рейтинг Elo: ${esc(e.message)}</div>`; }
    const c = res.cfg;
    const src = f.kind === "mgr" ? res.mgrs : res.teams;
    if (!f.id || !src.get(f.id) || !src.get(f.id).n) { const top = [...src.values()].filter((s) => s.n > 0).sort((a, b) => b.r - a.r)[0]; f.id = top ? top.id : null; }
    const chip = (kind, label) => `<button type="button" class="feed-chip${f.kind === kind ? " on" : ""}" data-action="eloui-kind" data-kind="${kind}" aria-pressed="${f.kind === kind}">${label}</button>`;
    return `<div class="page-head"><div><h1>Рейтинг Elo</h1><p>Майстерність менеджера з поправкою на силу клубу та відхилення клубу від очікуваного. Параметри — в «Налаштуваннях».</p></div>
        <div class="actions"><button type="button" class="btn btn-secondary" data-view-btn="settings">Параметри моделі</button></div></div>
      <div class="section card"><details><summary><strong>Як це рахується</strong></summary>
        <div class="small" style="margin-top:10px;line-height:1.6">
          <p><b>Сила сторони</b> = Elo менеджера + поправка за зірки клубу (★−3)×${c.useStars ? c.starPts : 0} + відхилення клубу.</p>
          <p><b>Очікування</b> E = 1 / (1 + 10^((сила суперника − своя сила)/400)). <b>Зміна</b> Δ = K(${c.k}) × множник різниці голів${c.gd ? "" : " (вимкнено)"} × вага стадії (плей-офф ×${c.wPlayoff}, півфінал ×${c.wSemi}, фінал ×${c.wFinal}) × (факт − E).</p>
          <p>Δ ділиться: менеджер ${Math.round(c.mgrShare * 100)}%, відхилення клубу ${100 - Math.round(c.mgrShare * 100)}%. Менеджери оновлюються лише в матчах двох різних менеджерів.</p>
          <p>Тому перемога з 3★-клубом над 5★-клубом цінніша, ніж навпаки, а клуб, що стабільно грає краще за свої зірки, отримує додатне відхилення.</p></div></details></div>
      <div class="section card"><div class="section-head"><h2>🎯 Чи працює модель?</h2></div>${qualityHtml(res)}</div>
      <div class="section card"><div class="section-head"><h2>Рейтинги</h2><div class="feed-bar" style="margin:0">${chip("mgr", "🧑 Менеджери")}${chip("club", "🛡️ Клуби")}</div></div>${rankTable(f.kind, res)}</div>
      <div class="section card"><div class="section-head"><h2>📈 ${f.id ? esc(entName(f.kind, f.id)) : "Графік"}</h2><span class="muted small">${f.kind === "mgr" ? "менеджер" : "клуб"} — обери «Графік» у таблиці</span></div>
        ${f.id ? chartHtml(f.kind, f.id, res, false) + `<h3 style="margin:18px 0 8px">Виступ у турнірах</h3>` + perfTable(f.kind, f.id, res) : `<div class="empty">Немає даних.</div>`}</div>`;
  };

  /* компактний блок для профілю менеджера / картки клубу */
  window.eloProfileHtml = function (kind, id) {
    try {
      const res = eloResult(), s = (kind === "mgr" ? res.mgrs : res.teams).get(id);
      if (!s || !s.hist.length) return "";
      return `<div class="section card" style="margin-top:14px"><div class="section-head"><h2>📈 Рейтинг Elo</h2><button type="button" class="btn btn-secondary btn-small" data-action="eloui-open" data-kind="${kind}" data-id="${escAttr(id)}">Детальніше →</button></div>${chartHtml(kind, id, res, true)}</div>`;
    } catch (e) { return ""; }
  };

  window.eloUiHandle = function (el, a) {
    const f = st();
    if (a === "eloui-kind") { f.kind = el.dataset.kind === "club" ? "club" : "mgr"; f.id = null; }
    else if (a === "eloui-pick") { f.kind = el.dataset.kind === "club" ? "club" : "mgr"; f.id = el.dataset.id; }
    else if (a === "eloui-more") f.all = !f.all;
    else if (a === "eloui-open") {
      f.kind = el.dataset.kind === "club" ? "club" : "mgr"; f.id = el.dataset.id;
      try { if (typeof closeModals === "function") closeModals(); } catch (e) { /* ignore */ }
      app.view = "elo";
    } else return;
    render();
    if (a === "eloui-pick") { const h = document.querySelector("#view h2 + .muted"); (h || document.querySelector("#view"))?.scrollIntoView?.({ block: "start", behavior: "smooth" }); }
  };
})();
