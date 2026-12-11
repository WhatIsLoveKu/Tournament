/* ============================================================================
   Рейтинг Elo v2 — майстерність менеджера, а не просто «бали».

   Проблема старої версії: усі клуби стартували з однаковим рейтингом, а менеджер і клуб були одним цілим —
   тому Elo майже дублював бали/win rate. Тепер сила сторони складається з трьох незалежних частин:

        сила сторони = Elo МЕНЕДЖЕРА  +  ЗІРКИ клубу  +  ВІДХИЛЕННЯ клубу
                       (майстерність)    (апріорна сила)   (як клуб грає краще/гірше за свої зірки)

     A. Майстерність менеджера з поправкою на клуб. Зірковість клубу (та сама, що в жеребкуванні) дає
        апріорну поправку S = (★ − 3) × «очок на зірку» (за замовчуванням 60). Перемога менеджера з 3★-клубом
        над 5★-клубом дає великий приріст Elo, а перемога 5★ над 3★ — майже нічого: рейтинг менеджера показує
        майстерність, а не везіння з жеребкуванням.
     B. Рейтинг клубу = відхилення від очікуваного. D стартує з 0 і змінюється, лише якщо клуб виступає краще
        або гірше, ніж очікувано від його зірок і менеджерів. Рейтинг клубу, що показується, = 1500 + S + D.
        Так видно недооцінені й переоцінені клуби.
     D. Вага стадії: груповий етап / швейцарка ×1, плей-офф ×1,25, півфінал ×1,5, фінал ×2.

   Формула матчу (хронологічно по всіх турнірах, той самий «кадр», що й у рекордах):
        E = 1 / (1 + 10^((сила_Б − сила_А) / 400))            — очікуваний результат
        Δ = K × G × W × (факт − E)                            — факт: 1 / 0,5 / 0; G — множник різниці голів; W — вага стадії
     Δ ділиться: менеджер отримує частку m (за замовчуванням 70%), відхилення клубу — решту (30%).
     Менеджери оновлюються лише в матчах двох РІЗНИХ менеджерів; в інших матчах (є «бот», самограй)
     весь Δ іде у відхилення клубів. Обидві частини нуль-сумні: середній Elo менеджерів завжди 1500,
     сума відхилень клубів — 0.

   Налаштування — в «Налаштування → Рейтинг Elo» (database.settings.elo). Публічне API:
     eloCompute(list) · eloResult() (з кешем) · eloPredict(t, team1, team2) · eloAttach / withElo
     eloCellHtml · eloClubCardHtml · eloMatchCellHtml · eloCompareCardHtml · eloSettingsHtml · eloHandle
   ========================================================================== */
(function () {
  "use strict";

  const DEF = { k: 30, base: 1500, gd: true, useStars: true, starPts: 60, mgrShare: 0.7, wPlayoff: 1.25, wSemi: 1.5, wFinal: 2 };
  const UPSET_DIFF = 120;        // «сенсація»: переможець слабший за суперника принаймні на стільки
  const LEAD_MIN_MATCHES = 5;    // у лідери рейтингу потрапляють лише ті, хто зіграв ≥ N матчів
  const WARM = 3;                // «розігрів» для чесного порівняння з балами: обидві команди зіграли ≥ N матчів
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

  function cfg() {
    const c = (app.database && app.database.settings && app.database.settings.elo) || {};
    return {
      k: num(c.k, 1, 200, DEF.k), base: num(c.base, 100, 5000, DEF.base), gd: c.gd !== false, useStars: c.useStars !== false,
      starPts: num(c.starPts, 0, 300, DEF.starPts), mgrShare: num(c.mgrShare, 0, 1, DEF.mgrShare),
      wPlayoff: num(c.wPlayoff, 0.1, 5, DEF.wPlayoff), wSemi: num(c.wSemi, 0.1, 5, DEF.wSemi), wFinal: num(c.wFinal, 0.1, 5, DEF.wFinal),
    };
  }
  const gMult = (gd, on) => (!on || gd <= 1) ? 1 : gd === 2 ? 1.5 : (11 + gd) / 8;
  const expected = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
  function stageWeight(stage, m, c) {
    if (stage !== "playoff") return 1;
    const k = m.roundKey;
    if (k === "final" || k === "gf" || k === "gf2") return c.wFinal;
    if (k === "sf") return c.wSemi;
    return c.wPlayoff;
  }
  const starsOf = (id, name) => (typeof window.clubStars === "function" ? window.clubStars(id, name) : 3);

  /* ------------------------------------------------------------------ розрахунок */
  function compute(list) {
    const c = cfg();
    const frame = buildRecordsFrame(list || null);
    const teams = new Map(), mgrs = new Map(), events = [], probs = new Map();
    const q = { n: 0, decisive: 0, eloHit: 0, cmp: 0, cmpElo: 0, cmpBase: 0, warm: 0, warmElo: 0, warmBase: 0, brier: 0, brier0: 0 };
    const starCache = new Map();
    const starPtsFor = (id, name) => {
      if (!c.useStars) return 0;
      if (!starCache.has(id)) starCache.set(id, (starsOf(id, name) - 3) * c.starPts);
      return starCache.get(id);
    };
    const getC = (id, t) => {
      if (!teams.has(id)) {
        const nm = t.teams.find((x) => x.id === id)?.name; const s = starPtsFor(id, nm);
        teams.set(id, { id, s, d: 0, r: c.base + s, peak: c.base + s, n: 0, pts: 0, lastT: 0, startOfLast: c.base + s, hist: [] });
      }
      return teams.get(id);
    };
    const getM = (id) => { if (!mgrs.has(id)) mgrs.set(id, { id, r: c.base, peak: c.base, n: 0, lastT: 0, startOfLast: c.base, hist: [] }); return mgrs.get(id); };
    const touch = (s, ti) => { if (s.lastT !== ti) { s.lastT = ti; s.startOfLast = s.r; } };
    const leader = (M, cur) => {
      let best = (cur && M.get(cur) && M.get(cur).n >= LEAD_MIN_MATCHES) ? cur : null;
      let bv = best ? M.get(best).r : -Infinity;
      M.forEach((s, id) => { if (s.n >= LEAD_MIN_MATCHES && s.r > bv) { bv = s.r; best = id; } });
      return best;
    };
    let leadT = null, leadM = null, seq = 0;

    frame.tournaments.forEach((ti) => {
      const t = ti.t;
      ti.items.forEach((it) => {
        const m = it.m, a = m.team1, b = m.team2, s1 = m.score1, s2 = m.score2;
        const out1 = s1 > s2 ? 1 : s1 < s2 ? 0 : 0.5, out2 = 1 - out1;
        const g = gMult(Math.abs(s1 - s2), c.gd), w = stageWeight(it.stage, m, c);
        const base = { seq: seq++, t, m, stage: it.stage, ctx: it.ctx, tournIdx: ti.tournIdx };

        const A = getC(a, t), B = getC(b, t);
        touch(A, ti.tournIdx); touch(B, ti.tournIdx);
        const m1 = recManagerOf(t, a), m2 = recManagerOf(t, b);
        const bothM = !!(m1 && m2 && m1 !== m2);
        const MA = m1 ? getM(m1) : null, MB = m2 ? getM(m2) : null;
        if (bothM) { touch(MA, ti.tournIdx); touch(MB, ti.tournIdx); }
        const mrA = MA ? MA.r : c.base, mrB = MB ? MB.r : c.base;
        const sideA = mrA + A.s + A.d, sideB = mrB + B.s + B.d;
        const E = expected(sideA, sideB);
        probs.set(m.id, { e1: E, s1: sideA, s2: sideB });

        /* якість моделі: Elo проти «простих балів» (бали на матч до цього матчу) */
        q.n++; q.brier += (E - out1) ** 2; q.brier0 += (0.5 - out1) ** 2;
        if (out1 !== 0.5) {
          q.decisive++;
          const eloPred = E === 0.5 ? null : (E > 0.5 ? 1 : 0);
          const pa = A.n ? A.pts / A.n : null, pb = B.n ? B.pts / B.n : null;
          const basePred = (pa == null || pb == null || pa === pb) ? null : (pa > pb ? 1 : 0);
          if (eloPred != null && eloPred === out1) q.eloHit++;
          if (eloPred != null && basePred != null) {
            q.cmp++; if (eloPred === out1) q.cmpElo++; if (basePred === out1) q.cmpBase++;
            if (A.n >= WARM && B.n >= WARM) { q.warm++; if (eloPred === out1) q.warmElo++; if (basePred === out1) q.warmBase++; }
          }
        }

        /* сенсація — за силою сторін ДО матчу */
        if (out1 !== 0.5) {
          const win = out1 === 1 ? a : b, lose = out1 === 1 ? b : a;
          const sw = out1 === 1 ? sideA : sideB, sl = out1 === 1 ? sideB : sideA, nw = out1 === 1 ? A.n : B.n, nl = out1 === 1 ? B.n : A.n;
          if (sl - sw >= UPSET_DIFF && nw >= 3 && nl >= 3) events.push({ ...base, kind: "upset", winId: win, loseId: lose, diff: Math.round(sl - sw) });
        }

        /* оновлення */
        const delta = c.k * g * w * (out1 - E);
        const mShare = bothM ? c.mgrShare : 0, cShare = 1 - mShare;
        const stLabel = it.ctx.stageLabel;
        const clubBefore = [A.r, B.r];
        A.d += delta * cShare; B.d -= delta * cShare;
        A.r = c.base + A.s + A.d; B.r = c.base + B.s + B.d;
        A.n++; B.n++; A.pts += out1 === 1 ? 3 : out1 === 0.5 ? 1 : 0; B.pts += out1 === 0 ? 3 : out1 === 0.5 ? 1 : 0;
        A.peak = Math.max(A.peak, A.r); B.peak = Math.max(B.peak, B.r);
        A.hist.push({ seq: base.seq, ti: ti.tournIdx, tid: t.id, mid: m.id, out: out1, e: E, opp: b, oppEq: sideB - (mrA - c.base), before: clubBefore[0], r: A.r, w, stage: stLabel, up: out1 === 1 && sideA < sideB - UPSET_DIFF });
        B.hist.push({ seq: base.seq, ti: ti.tournIdx, tid: t.id, mid: m.id, out: out2, e: 1 - E, opp: a, oppEq: sideA - (mrB - c.base), before: clubBefore[1], r: B.r, w, stage: stLabel, up: out2 === 1 && sideB < sideA - UPSET_DIFF });
        if (bothM) {
          const bA = MA.r, bB = MB.r;
          MA.r += delta * mShare; MB.r -= delta * mShare; MA.n++; MB.n++;
          MA.peak = Math.max(MA.peak, MA.r); MB.peak = Math.max(MB.peak, MB.r);
          MA.hist.push({ seq: base.seq, ti: ti.tournIdx, tid: t.id, mid: m.id, out: out1, e: E, opp: m2, oppEq: sideB - (A.s + A.d), before: bA, r: MA.r, w, stage: stLabel, up: out1 === 1 && sideA < sideB - UPSET_DIFF });
          MB.hist.push({ seq: base.seq, ti: ti.tournIdx, tid: t.id, mid: m.id, out: out2, e: 1 - E, opp: m1, oppEq: sideA - (B.s + B.d), before: bB, r: MB.r, w, stage: stLabel, up: out2 === 1 && sideB < sideA - UPSET_DIFF });
        }

        const nt = leader(teams, leadT);
        if (nt !== leadT) { if (leadT && nt) events.push({ ...base, kind: "leadTeam", id: nt, prev: leadT, r: Math.round(teams.get(nt).r) }); leadT = nt; }
        const nm = leader(mgrs, leadM);
        if (nm !== leadM) { if (leadM && nm) events.push({ ...base, kind: "leadMgr", id: nm, prev: leadM, r: Math.round(mgrs.get(nm).r) }); leadM = nm; }
      });
    });
    return { teams, mgrs, events, probs, quality: q, cfg: c, frame };
  }

  /* ------------------------------------------------------------------ кеш (матчі можуть малювати сотні рядків) */
  function signature() {
    let h = 7; const mix = (x) => { h = (Math.imul(h, 31) + (x | 0)) | 0; };
    const hs = (s) => { let x = 0; s = String(s || ""); for (let i = 0; i < s.length; i++) x = (Math.imul(x, 31) + s.charCodeAt(i)) | 0; return x; };
    const db = app.database;
    mix(hs(JSON.stringify(cfg())));
    db.teams.forEach((g) => mix(Number.isFinite(g.stars) ? g.stars * 2 : -1));
    db.tournaments.forEach((t) => {
      t.teams.forEach((x) => mix(hs(x.player)));
      collectAllMatches(t).forEach(({ m }) => { if (m.status === "complete") { mix(hs(m.team1)); mix(hs(m.team2)); mix(m.score1 * 7 + m.score2 * 13 + 1); } });
    });
    return h;
  }
  function result() {
    const memo = app._eloMemo, nowT = performance.now();
    if (memo && memo.db === app.database && nowT - memo.t < 100) return memo.res;
    const sg = signature();
    if (memo && memo.db === app.database && memo.sig === sg) { memo.t = nowT; return memo.res; }
    const res = compute(null);
    app._eloMemo = { db: app.database, sig: sg, t: nowT, res };
    return res;
  }

  /* Очікування для довільної пари клубів у турнірі t (менеджери беруться з призначень цього турніру) */
  function predict(t, id1, id2, res) {
    res = res || result(); const c = res.cfg;
    const club = (id) => { const s = res.teams.get(id); if (s) return s.s + s.d; const nm = t.teams.find((x) => x.id === id)?.name; return c.useStars ? (starsOf(id, nm) - 3) * c.starPts : 0; };
    const mgr = (id) => { const mid = recManagerOf(t, id); const s = mid && res.mgrs.get(mid); return s ? s.r : c.base; };
    const s1 = mgr(id1) + club(id1), s2 = mgr(id2) + club(id2);
    return { e1: expected(s1, s2), s1, s2 };
  }

  /* ------------------------------------------------------------------ прив'язка до рядків рейтингу */
  function attach(arr, list) {
    try {
      const r = list ? compute(list) : result();
      arr.forEach((x) => {
        const s = r.teams.get(x.id);
        if (s) { x.elo = s.r; x.eloPeak = s.peak; x.eloDelta = s.r - s.startOfLast; x.eloN = s.n; x.eloStars = s.s; x.eloDev = s.d; }
      });
    } catch (e) { console.error("Elo:", e); }
    return arr;
  }

  /* ------------------------------------------------------------------ HTML */
  function ensureStyles() {
    if (document.getElementById("eloStyles")) return;
    const st = document.createElement("style"); st.id = "eloStyles";
    st.textContent = `
      .elo-d{margin-left:6px;font-size:11.5px;font-weight:700;white-space:nowrap}
      .elo-d.up{color:var(--green,#2fe0a5)} .elo-d.down{color:var(--red,#ff5c72)} .elo-d.flat{color:var(--muted,#a3acd6)}
      .elo-prob{display:inline-flex;gap:4px;align-items:center;white-space:nowrap;font-size:12.5px}
      .elo-prob b{font-weight:700} .elo-prob .fav{color:var(--green,#2fe0a5)} .elo-prob .ups{color:var(--yellow,#ffd166)}
      .elo-form{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end;margin-top:10px}
      .elo-form label{display:grid;gap:4px;font-size:12px;color:var(--muted,#a3acd6)}
      .elo-form input[type=number]{width:104px}
      .elo-form .elo-chk{display:flex;align-items:center;gap:8px;height:40px}
      .elo-grp{border:1px solid var(--border,rgba(255,255,255,.13));border-radius:12px;padding:10px 12px;margin-top:12px}
      .elo-grp>h3{margin:0 0 4px;font-size:13px}`;
    document.head.appendChild(st);
  }
  function deltaHtml(d) {
    if (!Number.isFinite(d)) return "";
    const v = Math.round(d);
    if (v === 0) return `<span class="elo-d flat" title="Зміна за останній турнір">±0</span>`;
    return `<span class="elo-d ${v > 0 ? "up" : "down"}" title="Зміна за останній турнір">${v > 0 ? "▲" : "▼"}${Math.abs(v)}</span>`;
  }
  const sgn = (v) => { const r = Math.round(v); return r === 0 ? "0" : (r > 0 ? "+" : "−") + Math.abs(r); };
  const cellHtml = (x) => Number.isFinite(x.elo)
    ? `<strong title="Зірки: ${sgn(x.eloStars)} • результати: ${sgn(x.eloDev)} • пік ${Math.round(x.eloPeak)} • матчів: ${x.eloN}">${Math.round(x.elo)}</strong>${deltaHtml(x.eloDelta)}` : "—";

  function clubCardHtml(x) {
    if (!x || !Number.isFinite(x.elo)) return "";
    const d = Math.round(x.eloDelta);
    return `<div class="grid grid-4" style="margin-top:14px"><div class="card"><div class="card-title">📈 Рейтинг Elo (сила клубу)</div><div class="metric blue">${Math.round(x.elo)}${deltaHtml(x.eloDelta)}</div><div class="small muted" style="margin-top:6px">зірки ${sgn(x.eloStars)} • результати ${sgn(x.eloDev)}</div></div>
      <div class="card"><div class="card-title">Відхилення від зірок</div><div class="metric ${x.eloDev > 0.5 ? "green" : x.eloDev < -0.5 ? "red" : ""}">${sgn(x.eloDev)}</div><div class="small muted" style="margin-top:6px">${x.eloDev > 0.5 ? "грає краще за свої зірки" : x.eloDev < -0.5 ? "грає гірше за свої зірки" : "відповідає зіркам"}</div></div>
      <div class="card"><div class="card-title">Пік Elo</div><div class="metric">${Math.round(x.eloPeak)}</div></div>
      <div class="card"><div class="card-title">За останній турнір</div><div class="metric ${d > 0 ? "green" : d < 0 ? "red" : ""}">${sgn(d)}</div></div></div>`;
  }

  /* Очікування Elo для рядка таблиці «Матчі»: для зіграних — те, що було ДО матчу */
  function matchCellHtml(t, m) {
    try {
      if (!m.team1 || !m.team2) return "—";
      const res = result(); let e1;
      const done = m.status === "complete" && Number.isFinite(m.score1) && Number.isFinite(m.score2);
      const pr = res.probs.get(m.id);
      e1 = (done && pr) ? pr.e1 : predict(t, m.team1, m.team2, res).e1;
      const p1 = Math.round(e1 * 100), p2 = 100 - p1;
      let mark = "";
      if (done && m.score1 !== m.score2) {
        const favWon = (e1 > 0.5) === (m.score1 > m.score2);
        mark = e1 === 0.5 ? "" : favWon ? ` <span class="fav" title="Фаворит виграв">✓</span>` : ` <span class="ups" title="Сенсація: виграв аутсайдер">⚡</span>`;
      }
      return `<span class="elo-prob" title="Очікуваний результат за Elo${done ? " (до матчу)" : " (за поточними рейтингами)"}"><b>${p1}</b>–<b>${p2}</b>%${mark}</span>`;
    } catch (e) { return "—"; }
  }

  function compareCardHtml(id1, id2) {
    try {
      const res = result(), c = res.cfg;
      const club = (id) => { const s = res.teams.get(id); if (s) return { r: c.base + s.s + s.d, n: s.n }; const nm = app.database.teams.find((x) => x.id === id)?.name; return { r: c.base + (c.useStars ? (starsOf(id, nm) - 3) * c.starPts : 0), n: 0 }; };
      const a = club(id1), b = club(id2), e1 = expected(a.r, b.r), p1 = Math.round(e1 * 100);
      const nameOf = (id) => esc(app.database.teams.find((x) => x.id === id)?.name || "—");
      return `<div class="section card"><div class="section-head"><h2>🎯 Очікування Elo</h2><span class="small muted">сила клубів, без урахування менеджерів</span></div>
        <div class="elo-prob" style="font-size:15px;gap:10px"><span>${nameOf(id1)} <b>${p1}%</b></span><span>—</span><span><b>${100 - p1}%</b> ${nameOf(id2)}</span></div>
        <div class="small muted" style="margin-top:6px">Сила клубів: ${Math.round(a.r)} (${a.n} матчів) проти ${Math.round(b.r)} (${b.n} матчів). У реальному матчі додається майстерність менеджерів — див. сторінку «Elo».</div></div>`;
    } catch (e) { return ""; }
  }

  function settingsHtml() {
    const c = cfg(), n = (id, label, val, min, max, step) => `<label>${label}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
    return `<div class="section card"><div class="section-head"><h2>📈 Рейтинг Elo</h2></div>
      <p class="small muted">Сила сторони = Elo менеджера + поправка за зірки клубу + відхилення клубу від очікуваного. Рейтинг рахується автоматично за всіма завершеними матчами; зміна параметрів перераховує його заднім числом. Докладно — на сторінці «Elo».</p>
      <div class="elo-grp"><h3>Базові параметри</h3><div class="elo-form">
        ${n("eloK", "K-фактор (1–200)", c.k, 1, 200, 1)}${n("eloBase", "Стартовий рейтинг", c.base, 100, 5000, 50)}
        <label class="elo-chk"><input id="eloGd" type="checkbox" ${c.gd ? "checked" : ""}> Враховувати різницю голів</label></div></div>
      <div class="elo-grp"><h3>Зірковість клубів і розподіл заслуги</h3><div class="elo-form">
        <label class="elo-chk"><input id="eloStars" type="checkbox" ${c.useStars ? "checked" : ""}> Враховувати зірковість клубу</label>
        ${n("eloStarPts", "Очок Elo на зірку", c.starPts, 0, 300, 5)}
        ${n("eloShare", "Частка менеджера, %", Math.round(c.mgrShare * 100), 0, 100, 5)}</div>
        <div class="small muted" style="margin-top:6px">Частка менеджера — яка частина результату йде в Elo менеджера (решта — у відхилення клубу). 100% = клуб не змінюється.</div></div>
      <div class="elo-grp"><h3>Вага стадії (множник K)</h3><div class="elo-form">
        ${n("eloWPo", "Плей-офф", c.wPlayoff, 0.1, 5, 0.05)}${n("eloWSf", "Півфінал", c.wSemi, 0.1, 5, 0.05)}${n("eloWFi", "Фінал", c.wFinal, 0.1, 5, 0.05)}</div>
        <div class="small muted" style="margin-top:6px">Груповий етап, ліга та швейцарка завжди ×1.</div></div>
      <div class="elo-form"><button type="button" class="btn btn-success" data-action="elo-save">Зберегти</button>
        <button type="button" class="btn btn-secondary" data-action="elo-reset">Стандартні</button></div></div>`;
  }

  async function handle(el, a) {
    app.database.settings ||= {};
    if (a === "elo-reset") app.database.settings.elo = { ...DEF };
    else if (a === "elo-save") {
      const v = (id) => document.getElementById(id);
      app.database.settings.elo = {
        k: num(v("eloK")?.value, 1, 200, DEF.k), base: num(v("eloBase")?.value, 100, 5000, DEF.base), gd: !!v("eloGd")?.checked,
        useStars: !!v("eloStars")?.checked, starPts: num(v("eloStarPts")?.value, 0, 300, DEF.starPts),
        mgrShare: num(v("eloShare")?.value, 0, 100, DEF.mgrShare * 100) / 100,
        wPlayoff: num(v("eloWPo")?.value, 0.1, 5, DEF.wPlayoff), wSemi: num(v("eloWSf")?.value, 0.1, 5, DEF.wSemi), wFinal: num(v("eloWFi")?.value, 0.1, 5, DEF.wFinal),
      };
    } else return;
    app._eloMemo = null;
    await persist(); render();
    toast("Параметри рейтингу Elo збережено — рейтинг перераховано.", "success");
  }

  /* ------------------------------------------------------------------ публічне API */
  window.eloCompute = compute;
  window.eloResult = result;
  window.eloPredict = predict;
  window.eloAttach = attach;
  window.withElo = attach;
  window.eloCellHtml = cellHtml;
  window.eloDeltaHtml = deltaHtml;
  window.eloClubCardHtml = clubCardHtml;
  window.eloMatchCellHtml = matchCellHtml;
  window.eloCompareCardHtml = compareCardHtml;
  window.eloSettingsHtml = settingsHtml;
  window.eloHandle = handle;
  window.eloSgn = sgn;

  const origSettings = window.renderSettings;
  if (typeof origSettings === "function") {
    window.renderSettings = function () { return origSettings.apply(this, arguments) + settingsHtml(); };
  }
  /* скидаємо кеш після кожного збереження */
  const origPersist = window.persist;
  if (typeof origPersist === "function") window.persist = async function () { app._eloMemo = null; return origPersist.apply(this, arguments); };
  ensureStyles();
})();
