/* ============================================================================
   Стрічка подій — що сталося в турнірах, у хронологічному порядку (нові зверху).

   Події виводяться з бази (нічого не зберігається окремо, тому редагування результатів
   одразу змінює стрічку):
     ⚽ Матчі        — розгроми (різниця ≥ 4), гольові феєрії (≥ 8 голів), хет-трики/покери/пента-трики;
     🏅 Рекорди      — «Олег побив рекорд …» (з попереднім значенням) — дані «Хронології рекордів»;
     📈 Рейтинг      — «Марія вийшла на 1-ше місце за Elo», «Клуб очолив рейтинг», сенсації
                       (переможець мав Elo нижче принаймні на 120);
     🏆 Досягнення   — розблоковані челенджі менеджерів (дата з журналу розблокувань);
     🏁 Турнір       — створення турніру, жеребкування клубів, чемпіон.

   Де видно: картка «Стрічка подій» на «Огляді» (останні 6 подій поточного турніру) та окрема
   сторінка «Стрічка» (фільтри за типом, поточний турнір / усі турніри, «Показати ще»).
   Потребує elo.js (для рейтингових подій) і challenges.js (для досягнень) — без них ці події просто не показуються.
   ========================================================================== */
(function () {
  "use strict";

  const CATS = [
    { id: "all", label: "Усі" }, { id: "match", label: "⚽ Матчі" }, { id: "record", label: "🏅 Рекорди" },
    { id: "rating", label: "📈 Рейтинг" }, { id: "ach", label: "🏆 Досягнення" }, { id: "tourn", label: "🏁 Турнір" },
  ];
  const PAGE = 30, DASH_N = 6, BIG_WIN = 4, BIG_TOTAL = 8;
  const fs = () => (app.feed || (app.feed = { cat: "all", scope: "cur", n: PAGE }));

  /* ---------------------------------------------------------------- дрібні помічники */
  const tById = (id) => app.database.tournaments.find((t) => t.id === id);
  const clubName = (t, id) => t?.teams.find((x) => x.id === id)?.name || app.database.teams.find((x) => x.id === id)?.name || "—";
  const mgrTag = (t, teamId) => {
    const mid = t ? recManagerOf(t, teamId) : null, p = mid ? getPlayer(mid) : null;
    return p ? ` <span class="feed-mgr" title="Менеджер: ${escAttr(p.name)}">${p.avatar || "🧑"} ${esc(p.name)}</span>` : "";
  };
  const club = (t, id, withMgr = true) =>
    `<span class="team-link" data-action="global-team-details" data-team="${escAttr(id)}">${esc(clubName(t, id))}</span>${withMgr ? mgrTag(t, id) : ""}`;
  const mgrHtml = (id) => { const p = getPlayer(id); return p ? `<b>${p.avatar || "🧑"} ${esc(p.name)}</b>` : "<b>—</b>"; };
  const scoreHtml = (t, m) => `${club(t, m.team1, false)} <b>${m.score1}:${m.score2}</b> ${club(t, m.team2, false)}`;
  function timeOf(t, m, seq) {
    const ms = Date.parse(m && (m.completedAt || m.createdAt));
    if (Number.isFinite(ms)) return ms;
    const tc = Date.parse(t && t.createdAt);
    return (Number.isFinite(tc) ? tc : 0) + seq;
  }
  function fmtTime(ms) {
    const d = new Date(ms), diff = Date.now() - ms;
    if (diff >= 0 && diff < 3600e3) return `${Math.max(1, Math.round(diff / 60e3))} хв тому`;
    if (diff >= 0 && diff < 24 * 3600e3) return `${Math.round(diff / 3600e3)} год тому`;
    return d.toLocaleString("uk-UA", { dateStyle: "medium", timeStyle: "short" });
  }
  const goalsWord = (n) => (n % 10 === 1 && n % 100 !== 11) ? "гол" : (n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14)) ? "голи" : "голів";

  /* ---------------------------------------------------------------- побудова подій */
  function build() {
    const evs = [];
    const add = (e) => evs.push(e);
    let el = null;
    try { if (typeof eloResult === "function") el = eloResult(); } catch (e) { console.error("feed/elo:", e); }
    const frame = el ? el.frame : buildRecordsFrame(null);
    const byMatch = new Map();
    let seq = 0;

    /* ⚽ Матчі */
    frame.tournaments.forEach((ti) => ti.items.forEach((it) => {
      const { m } = it, t = ti.t, my = seq++;
      byMatch.set(m.id, { t, m, seq: my, stage: it.ctx.stageLabel });
      const base = { cat: "match", tid: t.id, tname: t.name, stage: it.ctx.stageLabel, time: timeOf(t, m, my), seq: my };
      const diff = Math.abs(m.score1 - m.score2), total = m.score1 + m.score2;
      if (diff >= BIG_WIN) {
        const w = m.score1 > m.score2 ? m.team1 : m.team2;
        add({ ...base, icon: "💥", html: `Розгром: ${scoreHtml(t, m)} — ${club(t, w)} переміг із різницею ${diff}` });
      } else if (total >= BIG_TOTAL) {
        add({ ...base, icon: "🎆", html: `Гольова феєрія: ${scoreHtml(t, m)} — ${total} ${goalsWord(total)} у матчі` });
      }
      [1, 2].forEach((side) => (m[`playerStats${side}`] || []).forEach((s) => {
        const n = Number(s.gls || 0);
        if (!s.fid || n < 3) return;
        const label = n === 3 ? "Хет-трик" : n === 4 ? "Покер" : "Пента-трик";
        const teamId = side === 1 ? m.team1 : m.team2;
        add({ ...base, icon: "🎩", html: `${label}: <b>${esc(footballerName(s.fid))}</b> (${club(t, teamId)}) — ${n} ${goalsWord(n)}, ${scoreHtml(t, m)}` });
      }));
    }));

    /* 📈 Рейтинг (Elo) */
    if (el) el.events.forEach((e) => {
      const base = { cat: "rating", tid: e.t.id, tname: e.t.name, stage: e.ctx.stageLabel, time: timeOf(e.t, e.m, e.seq), seq: e.seq };
      if (e.kind === "upset") {
        const ws = e.winId === e.m.team1 ? [e.m.score1, e.m.score2] : [e.m.score2, e.m.score1];
        add({ ...base, icon: "😲", html: `Сенсація: ${club(e.t, e.winId)} обіграв ${club(e.t, e.loseId)} ${ws[0]}:${ws[1]} — Elo суперника було вищим на ${e.diff}` });
      } else if (e.kind === "leadTeam") {
        add({ ...base, icon: "📈", html: `${club(e.t, e.id)} очолив рейтинг Elo клубів (${e.r}), обійшовши ${club(e.t, e.prev, false)}` });
      } else if (e.kind === "leadMgr") {
        add({ ...base, icon: "👑", html: `${mgrHtml(e.id)} вийшов на 1-ше місце в рейтингу Elo менеджерів (${e.r}), випередивши ${mgrHtml(e.prev)}` });
      }
    });

    /* 🏅 Рекорди */
    try {
      const R = getRecordsAll();
      Object.keys(R.T).forEach((key) => {
        const tr = R.T[key]; let first = true, prevVal = null;
        tr.events.forEach((ev) => {
          if (ev.kind !== "new") return;
          const hit = byMatch.get(ev.matchId), was = prevVal;
          prevVal = ev.value;
          if (first) { first = false; return; }                 // перший запис — ще не «побитий» рекорд
          if (!hit) return;
          const t = hit.t, hs = (ev.holders || []).filter(Boolean);
          const who = hs.map((h) => h.type === "club" ? club(t, h.id)
            : h.type === "manager" ? mgrHtml(h.id)
            : `<b>${esc(h.name || "—")}</b>`).join(", ") || "—";
          add({ cat: "record", icon: tr.def.icon || "🏅", tid: t.id, tname: t.name, stage: ev.stageLabel, time: timeOf(t, hit.m, hit.seq), seq: hit.seq + 0.5,
            html: `Новий рекорд «${esc(tr.def.title)}»: <b>${esc(ev.value)}</b>${was != null ? ` (було ${esc(was)})` : ""} — ${who}` });
        });
      });
    } catch (e) { console.error("feed/records:", e); }

    /* 🏆 Досягнення */
    try {
      const C = window.__challenges;
      if (C) {
        const cat = new Map(C.catalog().map((c) => [c.id, c]));
        const un = (app.database.challenges && app.database.challenges.unlocked) || {};
        Object.keys(un).forEach((k) => {
          const v = un[k]; if (!v || !v.at) return;
          const [mid, chId] = k.split("|"); const ch = cat.get(chId), p = getPlayer(mid), ms = Date.parse(v.at);
          if (!ch || !p || !Number.isFinite(ms)) return;
          const t = v.tid ? tById(v.tid) : null;
          add({ cat: "ach", icon: ch.icon || "🏆", tid: v.tid || null, tname: t ? t.name : "Усі турніри", stage: "", time: ms, seq: 0,
            html: `${mgrHtml(mid)} отримав досягнення «${esc(C.chTitle(ch))}»` });
        });
      }
    } catch (e) { console.error("feed/ach:", e); }

    /* 🏁 Турнір */
    app.database.tournaments.forEach((t) => {
      const tc = Date.parse(t.createdAt);
      if (Number.isFinite(tc)) add({ cat: "tourn", icon: "🆕", tid: t.id, tname: t.name, stage: "", time: tc, seq: -1, html: `Створено турнір «${esc(t.name)}»${t.season ? ` (сезон ${esc(t.season)})` : ""}` });
      const a = t.clubDraw && t.clubDraw.assigned, dt = Date.parse(t.clubDraw && t.clubDraw.drawnAt);
      if (a && Number.isFinite(dt)) {
        const list = t.teams.filter((x) => a[x.id] && x.player === a[x.id].mid);
        if (list.length) add({ cat: "tourn", icon: "🎲", tid: t.id, tname: t.name, stage: "", time: dt, seq: 0,
          html: `Жеребкування клубів: ${list.length} ${list.length === 1 ? "клуб розподілено" : "клубів розподілено"} між ${new Set(list.map((x) => x.player)).size} менеджерами` });
      }
      let champ = null; try { champ = getChampionOf(t); } catch (e) { /* ignore */ }
      if (champ) {
        let last = 0; collectAllMatches(t).forEach(({ m }) => { const x = Date.parse(m.completedAt); if (m.status === "complete" && x > last) last = x; });
        add({ cat: "tourn", icon: "🏆", tid: t.id, tname: t.name, stage: "", time: last || Date.parse(t.updatedAt) || tc || 0, seq: 1e9,
          html: `Чемпіон турніру «${esc(t.name)}»: ${club(t, champ.id)}` });
      }
    });

    evs.sort((a, b) => b.time - a.time || b.seq - a.seq);
    return evs;
  }

  /* ---------------------------------------------------------------- відображення */
  function ensureStyles() {
    if (document.getElementById("feedStyles")) return;
    const st = document.createElement("style"); st.id = "feedStyles";
    st.textContent = `
      .feed-list{display:grid;gap:2px}
      .feed-item{display:flex;gap:12px;align-items:flex-start;padding:10px 6px;border-top:1px solid var(--border,rgba(255,255,255,.13))}
      .feed-item:first-child{border-top:0}
      .feed-ico{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:17px;background:var(--panel-2,rgba(255,255,255,.07));border:1px solid var(--border,rgba(255,255,255,.13))}
      .feed-body{min-width:0}
      .feed-text{line-height:1.45}
      .feed-meta{margin-top:2px;font-size:12px;color:var(--muted,#a3acd6)}
      .feed-mgr{display:inline-block;padding:0 7px;border-radius:999px;font-size:11.5px;background:var(--panel-2,rgba(255,255,255,.07));border:1px solid var(--border,rgba(255,255,255,.13));white-space:nowrap}
      .feed-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
      .feed-chip{cursor:pointer;padding:6px 12px;border-radius:999px;font-size:12.5px;font-weight:600;color:var(--text,#eef1ff);background:var(--panel-2,rgba(255,255,255,.07));border:1px solid var(--border,rgba(255,255,255,.13))}
      .feed-chip.on{background:var(--grad-cta,#4f8cff);border-color:transparent;color:#fff}
      .feed-chip:focus-visible{outline:2px solid var(--accent-2,#8db4ff);outline-offset:2px}
      .feed-sp{flex:1}`;
    document.head.appendChild(st);
  }

  const item = (e) => `<div class="feed-item"><div class="feed-ico" aria-hidden="true">${e.icon}</div><div class="feed-body"><div class="feed-text">${e.html}</div>
    <div class="feed-meta">${esc(e.tname || "")}${e.stage ? ` · ${esc(e.stage)}` : ""} · ${esc(fmtTime(e.time))}</div></div></div>`;

  function filtered() {
    const f = fs(), cur = app.activeTournamentId;
    return build().filter((e) => (f.cat === "all" || e.cat === f.cat) && (f.scope === "all" || e.tid === cur));
  }

  window.renderFeed = function () {
    ensureStyles();
    const f = fs(), all = filtered(), shown = all.slice(0, f.n);
    const chip = (a, attrs, label, on) => `<button type="button" class="feed-chip${on ? " on" : ""}" data-action="${a}" ${attrs} aria-pressed="${on}">${label}</button>`;
    return `<div class="page-head"><div><h1>Стрічка подій</h1><p>Що відбувається в турнірах: розгроми, хет-трики, побиті рекорди, зміни лідера рейтингу, досягнення менеджерів. Нові події — зверху.</p></div></div>
      <div class="section card"><div class="feed-bar" role="group" aria-label="Фільтр подій">
        ${CATS.map((c) => chip("feed-cat", `data-cat="${c.id}"`, c.label, f.cat === c.id)).join("")}<span class="feed-sp"></span>
        ${chip("feed-scope", `data-scope="cur"`, "Поточний турнір", f.scope === "cur")}${chip("feed-scope", `data-scope="all"`, "Усі турніри", f.scope === "all")}</div>
        ${shown.length ? `<div class="feed-list">${shown.map(item).join("")}</div>` : `<div class="empty">Подій поки немає${f.scope === "cur" ? " — спробуй «Усі турніри»" : ""}.</div>`}
        ${all.length > shown.length ? `<div style="margin-top:12px;text-align:center"><button type="button" class="btn btn-secondary" data-action="feed-more">Показати ще (${all.length - shown.length})</button></div>` : ""}
      </div>`;
  };

  function dashCard() {
    ensureStyles();
    const cur = app.activeTournamentId;
    let list = []; try { list = build().filter((e) => e.tid === cur).slice(0, DASH_N); } catch (e) { console.error("feed:", e); return ""; }
    return `<div class="section card"><div class="section-head"><h2>📰 Стрічка подій</h2><button type="button" class="btn btn-secondary btn-small" data-view-btn="feed">Уся стрічка →</button></div>
      ${list.length ? `<div class="feed-list">${list.map(item).join("")}</div>` : `<div class="empty">Подій поки немає — вони з'являться, щойно будуть зіграні матчі.</div>`}</div>`;
  }

  window.feedHandle = function (el, a) {
    const f = fs();
    if (a === "feed-cat") { f.cat = el.dataset.cat || "all"; f.n = PAGE; }
    else if (a === "feed-scope") { f.scope = el.dataset.scope === "all" ? "all" : "cur"; f.n = PAGE; }
    else if (a === "feed-more") f.n += PAGE;
    else return;
    render();
  };
  window.feedBuild = build;

  /* «Огляд» отримує картку стрічки під будь-яким форматом дашборду */
  const origDash = window.renderDashboard;
  if (typeof origDash === "function") window.renderDashboard = function () { return origDash.apply(this, arguments) + dashCard(); };
  ensureStyles();
})();
