/* =====================================================================
   ui.js — шар інтерфейсу поверх app.js (тема «Glass»).
   Логіку турніру не змінює: читає дані та малює
   - панель «Деталі матчу» (швидке внесення рахунку, форма, H2H, MVP, бомбардири),
   - таймлайн сітки, підсвітку шляху команди, анімацію ліній, святкування чемпіона,
   - глобальний пошук.
   ===================================================================== */
(function () {
  "use strict";

  const view = document.getElementById("view");
  if (!view) return;

  const state = { matchId: null };
  const flown = new Set();       // лінії, що вже програли анімацію
  const celebrated = new Set();  // чемпіони, яких уже відсвяткували
  const COLORS = ["#4f8cff", "#a07bff", "#2fe0a5", "#ff6b8b", "#ffb347", "#35c9e8", "#d65bff", "#7bd957"];
  const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initials = (name) => {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : String(name || "?").slice(0, 2)).toUpperCase();
  };
  const colorFor = (id) => {
    let h = 0;
    for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return COLORS[h % COLORS.length];
  };
  const tour = () => (typeof currentTournament === "function" ? currentTournament() : null);
  const sel = (id) => (window.CSS && CSS.escape ? CSS.escape(id) : id);

  /* ---------- Дані ---------- */
  function teamSummary(team, t) {
    const list = allMatchesForTeamInTournament(team, t).filter((x) => x.complete);
    let gf = 0, ga = 0, w = 0;
    list.forEach((x) => {
      gf += Number(x.ownGoals || 0);
      ga += Number(x.oppGoals || 0);
      if (x.outcome === "win") w++;
    });
    const last = list
      .slice()
      .sort((a, b) => String(a.completedAt || "").localeCompare(String(b.completedAt || "")))
      .slice(-5)
      .map((x) => ({
        gd: Number(x.ownGoals || 0) - Number(x.oppGoals || 0),
        r: x.outcome === "win" ? "W" : x.outcome === "draw" ? "D" : "L",
        score: `${x.ownGoals}:${x.oppGoals}`,
      }));
    return { gf, ga, played: list.length, winRate: list.length ? Math.round((w / list.length) * 100) : 0, last };
  }

  /* Особисті зустрічі за ВСІ турніри в базі (крім поточного матчу) */
  function headToHead(aId, bId, excludeId) {
    const rows = [];
    (app.database?.tournaments || []).forEach((tt) => {
      collectAllMatches(tt).forEach(({ m, stage, order }) => {
        if (m.id === excludeId || m.status !== "complete") return;
        const ab = m.team1 === aId && m.team2 === bId, ba = m.team1 === bId && m.team2 === aId;
        if (!ab && !ba) return;
        const sa = ab ? m.score1 : m.score2, sb = ab ? m.score2 : m.score1;
        if (!Number.isFinite(sa) || !Number.isFinite(sb)) return;
        let r;
        if (stage === "group") r = m.result === "draw" ? "D" : ((m.result === "team1" && ab) || (m.result === "team2" && ba) ? "W" : "L");
        else r = m.winner === aId ? "W" : "L";
        const label = stage === "group" ? "Група" : stage === "swiss" ? `Swiss R${order}` : m.label || bracketRoundLabel(m.roundKey);
        rows.push({ sa, sb, r, label, tname: tt.name, season: tt.season, date: String(m.completedAt || m.createdAt || "") });
      });
    });
    return rows.sort((x, y) => y.date.localeCompare(x.date));
  }

  /* Гравці матчу: бомбардири та MVP */
  function playerRows(m, a, b) {
    const out = [];
    [1, 2].forEach((side) =>
      (m["playerStats" + side] || []).forEach((s) => {
        if (!s.fid) return;
        const f = typeof getFootballer === "function" ? getFootballer(s.fid) : null;
        if (!f) return;
        const team = side === 1 ? a : b;
        out.push({ name: f.name, pos: f.pos || "", goals: Number(s.gls || 0), ast: Number(s.ast || 0), avg: Number(s.avg), team });
      })
    );
    return out;
  }

  function roundKeys() { return [...document.querySelectorAll("#bracketColumns .bracket-col")].map((c) => c.dataset.round); }
  const roundTitle = (key) => (typeof bracketRoundLabel === "function" ? bracketRoundLabel(key) : key);
  const boxesOf = (key) => [...document.querySelectorAll(`#bracketColumns .bracket-col[data-round="${key}"] .bracket-box[data-match-id]`)];

  /* ---------- Мініграфіки ---------- */
  function formChart(last) {
    if (!last.length) return '<span class="muted small">Немає матчів</span>';
    const W = 92, H = 40, mid = 20, bw = 12, gap = 6;
    const bars = last.map((x, i) => {
      const hgt = x.gd === 0 ? 3 : 6 + Math.min(Math.abs(x.gd), 3) * 4.6;
      const y = x.gd >= 0 ? mid - hgt : mid;
      const fill = x.r === "W" ? "#2fe0a5" : x.r === "L" ? "#ff5c72" : "#ffd166";
      return `<rect x="${i * (bw + gap) + 2}" y="${y}" width="${bw}" height="${hgt}" rx="3" fill="${fill}"><title>${x.score} (${x.gd > 0 ? "+" : ""}${x.gd})</title></rect>`;
    }).join("");
    const rec = ["W", "D", "L"].map((k) => last.filter((x) => x.r === k).length).join("–");
    return `<div class="mp-chart"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Різниця голів в останніх матчах"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="rgba(255,255,255,.2)"/>${bars}</svg><div class="mp-chart-rec">${rec}</div></div>`;
  }

  /* ---------- Панель «Деталі матчу» ---------- */
  function renderPanel() {
    const panel = document.getElementById("matchPanel");
    if (!panel) return;
    const t = tour();
    const m = t && state.matchId ? t.playoffs.matches.find((x) => x.id === state.matchId) : null;
    document.querySelectorAll("#bracketColumns .bracket-box").forEach((b) => b.classList.toggle("is-selected", b.dataset.matchId === state.matchId));

    if (!m) {
      panel.innerHTML = `<div class="mp-head"><h3>Деталі матчу</h3></div>
        <div class="mp-empty"><span class="ico">🏆</span>Натисни на матч у сітці, щоб побачити рахунок, форму команд, особисті зустрічі й гравців.</div>`;
      return;
    }

    const a = getTeam(m.team1), b = getTeam(m.team2);
    const key = document.querySelector(`#bracketColumns [data-match-id="${m.id}"]`)?.dataset.round || m.roundKey;
    const keys = roundKeys(), idx = keys.indexOf(key);
    const done = m.status === "complete";
    const sa = a ? teamSummary(a, t) : null, sb = b ? teamSummary(b, t) : null;
    const maxGf = Math.max(1, sa?.gf || 0, sb?.gf || 0);

    const badge = (team) => `<div class="mp-team"><div class="mp-badge" style="--c:${team ? colorFor(team.id) : "#555"}">${team ? esc(initials(team.name)) : "?"}</div><span class="nm" title="${esc(team?.name || "TBD")}">${esc(team?.name || "TBD")}</span></div>`;

    /* 12. H2H */
    let h2hHtml = "";
    if (a && b) {
      const rows = headToHead(a.id, b.id, m.id);
      if (!rows.length) h2hHtml = `<div class="mp-block"><div class="mp-label">Особисті зустрічі</div><div class="muted small">Ці команди ще не зустрічались.</div></div>`;
      else {
        const w = rows.filter((r) => r.r === "W").length, d = rows.filter((r) => r.r === "D").length, l = rows.filter((r) => r.r === "L").length;
        h2hHtml = `<div class="mp-block"><div class="mp-label">Особисті зустрічі <span class="mp-count">${rows.length}</span></div>
          <div class="mp-h2h-sum"><b>${w}</b><span>${esc(a.name)}</span><i>${d} н.</i><span>${esc(b.name)}</span><b>${l}</b></div>
          <div class="mp-h2h">${rows.slice(0, 5).map((r) => `<div class="mp-h2h-row" title="${esc(r.tname)} ${esc(r.season || "")}"><span class="mp-h2h-st">${esc(r.label)}<small>${esc(r.tname)}</small></span><span class="mp-h2h-sc ${r.r}">${r.sa}:${r.sb}</span></div>`).join("")}</div></div>`;
      }
    }

    /* 13 + 15. Гравці матчу */
    const pr = playerRows(m, a, b);
    const mvp = pr.filter((p) => Number.isFinite(p.avg) && p.avg > 0).sort((x, y) => y.avg - x.avg)[0];
    const scorers = pr.filter((p) => p.goals > 0 || p.ast > 0).sort((x, y) => y.goals - x.goals || y.ast - x.ast).slice(0, 5);
    const av = (p) => `<span class="mp-player" style="--c:${p.team ? colorFor(p.team.id) : "#6a7bff"}">${esc(initials(p.name))}</span>`;
    const mvpHtml = mvp ? `<div class="mp-block"><div class="mp-label">MVP матчу</div>
        <div class="mp-mvp">${av(mvp)}<div class="mp-mvp-info"><b>${esc(mvp.name)}</b><small>${esc(mvp.team?.name || "")}${mvp.pos ? " · " + esc(mvp.pos) : ""}</small></div><span class="mp-rating">${mvp.avg % 1 ? mvp.avg.toFixed(1) : mvp.avg}</span></div></div>` : "";
    const scorersHtml = `<div class="mp-block"><div class="mp-label">Бомбардири та асистенти</div>${
      scorers.length ? `<div class="mp-scorers">${scorers.map((p) => `<div class="mp-scorer">${av(p)}<span class="mp-scorer-name">${esc(p.name)}<small>${esc(p.team?.name || "")}</small></span><span class="mp-ga">${p.goals ? `<b>⚽ ${p.goals}</b>` : ""}${p.ast ? `<b class="a">🅰 ${p.ast}</b>` : ""}</span></div>`).join("")}</div>`
        : `<div class="muted small">${pr.length ? "У цьому матчі ніхто не забив і не віддав асист." : "Статистику гравців не внесено."}</div>`}</div>`;

    /* 14. Швидке внесення */
    let entryHtml = "";
    if (a && b) {
      const tie = done && m.score1 === m.score2;
      entryHtml = `<div class="mp-block"><details class="mp-entry" ${done ? "" : "open"}>
        <summary>${done ? "Змінити рахунок" : "Внести результат"}</summary>
        <div class="mp-entry-row">
          <span class="nm" title="${esc(a.name)}">${esc(initials(a.name))}</span>
          <input class="score-input" id="mpS1" type="number" min="0" inputmode="numeric" value="${done ? m.score1 : ""}" aria-label="Голи ${esc(a.name)}">
          <i>:</i>
          <input class="score-input" id="mpS2" type="number" min="0" inputmode="numeric" value="${done ? m.score2 : ""}" aria-label="Голи ${esc(b.name)}">
          <span class="nm" title="${esc(b.name)}">${esc(initials(b.name))}</span>
        </div>
        <div class="mp-entry-row mp-pen" ${tie ? "" : "hidden"}>
          <span class="small muted">Пенальті</span>
          <input class="score-input" id="mpP1" type="number" min="0" inputmode="numeric" value="${m.pen1 ?? ""}" aria-label="Пенальті ${esc(a.name)}">
          <i>:</i>
          <input class="score-input" id="mpP2" type="number" min="0" inputmode="numeric" value="${m.pen2 ?? ""}" aria-label="Пенальті ${esc(b.name)}">
        </div>
        <button class="btn btn-small mp-save" data-mp-save="${m.id}">${done ? "Оновити" : "Зберегти рахунок"}</button>
      </details></div>`;
    } else {
      entryHtml = `<div class="mp-block"><div class="muted small">Рахунок можна внести, коли визначаться обидві команди.</div></div>`;
    }

    panel.innerHTML = `
      <div class="mp-head"><h3>Деталі матчу</h3><span class="badge ${done ? "badge-qualified" : "badge-pending"}">${done ? "Зіграно" : "Очікується"}</span></div>
      <div class="mp-stage">
        <button class="bt-btn" data-mp-step="-1" aria-label="Попередня стадія" ${idx <= 0 ? "disabled" : ""}>‹</button>
        <span style="flex:1;text-align:center">${esc(roundTitle(key))}</span>
        <button class="bt-btn" data-mp-step="1" aria-label="Наступна стадія" ${idx < 0 || idx >= keys.length - 1 ? "disabled" : ""}>›</button>
      </div>
      <div class="mp-teams">${badge(a)}<div class="mp-vs">VS</div>${badge(b)}</div>
      <div class="mp-block mp-score">
        <div class="mp-label">${done ? "Рахунок" : "Рахунок ще не внесено"}</div>
        <div class="big">${done ? `${m.score1} - ${m.score2}` : "– : –"}</div>
        ${done && m.pen1 != null && m.pen2 != null ? `<div class="mp-sub">Пенальті ${m.pen1}:${m.pen2} — ${esc(getTeam(m.winner)?.name || "")}</div>` : ""}
      </div>
      ${entryHtml}
      ${sa && sb ? `<div class="mp-block">
        <div class="mp-stat"><span>${sa.gf}</span><span class="mp-stat-mid">Забито в турнірі</span><span style="text-align:right">${sb.gf}</span></div>
        <div class="mp-bars"><div class="mp-bar r"><i style="width:${Math.round((sa.gf / maxGf) * 100)}%"></i></div><div class="mp-bar"><i style="width:${Math.round((sb.gf / maxGf) * 100)}%"></i></div></div>
        <div class="mp-pct"><span>${sa.winRate}% перемог</span><span>${sb.winRate}% перемог</span></div>
      </div>
      <div class="mp-block"><div class="mp-label">Форма: різниця голів в останніх матчах</div>
        <div class="mp-form">${formChart(sa.last)}${formChart(sb.last)}</div></div>` : ""}
      ${h2hHtml}
      ${mvpHtml}
      ${scorersHtml}`;
  }

  /* 14. Збереження рахунку з панелі */
  async function saveFromPanel(matchId) {
    const g = (id) => document.getElementById(id);
    const num = (el) => (!el || el.value === "" ? null : Number(el.value));
    const s1 = num(g("mpS1")), s2 = num(g("mpS2"));
    if (s1 === null || s2 === null || !Number.isFinite(s1) || !Number.isFinite(s2) || s1 < 0 || s2 < 0) {
      return toast("Введи коректний рахунок (0 і більше).", "error");
    }
    const tie = s1 === s2;
    const p1 = tie ? num(g("mpP1")) : null, p2 = tie ? num(g("mpP2")) : null;
    try {
      state.matchId = matchId;
      await setPlayoffMatchScore(matchId, s1, s2, p1, p2);
    } catch (e) {
      toast(e && e.message ? e.message : "Не вдалось зберегти рахунок.", "error");
    }
  }

  /* ---------- Таймлайн ---------- */
  function renderTimeline() {
    const host = document.getElementById("bracketTimeline");
    if (!host) return;
    const keys = roundKeys();
    if (!keys.length) { host.innerHTML = ""; return; }
    const t = tour();
    const status = keys.map((k) => {
      const ms = boxesOf(k).map((b) => t.playoffs.matches.find((x) => x.id === b.dataset.matchId)).filter(Boolean);
      return ms.length > 0 && ms.every((x) => x.status === "complete");
    });
    const lastDone = status.lastIndexOf(true);
    const cur = state.matchId ? keys.indexOf(document.querySelector(`#bracketColumns [data-match-id="${state.matchId}"]`)?.dataset.round) : Math.min(lastDone + 1, keys.length - 1);
    const pct = keys.length > 1 ? (Math.max(cur, lastDone) / (keys.length - 1)) * 100 : 0;
    host.innerHTML = `<button class="bt-btn" data-tl-step="-1" aria-label="Назад" ${cur <= 0 ? "disabled" : ""}>‹</button>
      <div class="bt-wrap"><div class="bt-title">Хід турніру</div>
        <div class="bt-track"><div class="bt-fill" style="width:${pct}%"></div>
          ${keys.map((k, i) => `<button class="bt-dot ${status[i] ? "done" : ""} ${i === cur ? "current" : ""}" data-tl-go="${i}" title="${esc(roundTitle(k))}" aria-label="${esc(roundTitle(k))}"></button>`).join("")}
        </div></div>
      <button class="bt-btn" data-tl-step="1" aria-label="Далі" ${cur >= keys.length - 1 ? "disabled" : ""}>›</button>`;
  }

  function goToRound(i) {
    const keys = roundKeys();
    if (i < 0 || i >= keys.length) return;
    const first = boxesOf(keys[i])[0];
    if (!first) return;
    state.matchId = first.dataset.matchId;
    first.scrollIntoView({ block: "nearest", inline: "center", behavior: reduceMotion() ? "auto" : "smooth" });
    renderPanel();
    renderTimeline();
  }
  function currentRoundIndex() {
    const el = state.matchId && document.querySelector(`#bracketColumns [data-match-id="${state.matchId}"]`);
    return el ? roundKeys().indexOf(el.dataset.round) : -1;
  }

  /* ---------- 2. Підсвітка шляху команди ---------- */
  let hlTeam = "";
  function highlightTeam(teamId) {
    const cols = document.getElementById("bracketColumns");
    if (!cols || teamId === hlTeam) return;
    hlTeam = teamId;
    cols.querySelectorAll(".path-hl").forEach((n) => n.classList.remove("path-hl"));
    cols.querySelectorAll(".line-hl").forEach((n) => n.classList.remove("line-hl"));
    cols.classList.toggle("path-focus", !!teamId);
    if (!teamId) return;
    cols.querySelectorAll(`.bracket-team[data-team="${sel(teamId)}"]`).forEach((r) => r.closest(".bracket-box")?.classList.add("path-hl"));
    cols.querySelectorAll(`.bracket-line[data-team="${sel(teamId)}"]`).forEach((p) => p.classList.add("line-hl"));
  }

  /* ---------- 1. Анімація «заливання» ліній ---------- */
  function decorateLines() {
    const t = tour();
    if (!t || reduceMotion()) return;
    const paths = [...document.querySelectorAll("#bracketLines .bracket-line-complete")];
    paths.forEach((p, i) => {
      const k = t.id + "|" + p.getAttribute("data-k");
      if (flown.has(k) || !p.getTotalLength || !p.animate) return;
      flown.add(k);
      const len = Math.ceil(p.getTotalLength());
      p.animate(
        [{ strokeDasharray: len, strokeDashoffset: len }, { strokeDasharray: len, strokeDashoffset: 0 }],
        { duration: 750, delay: Math.min(i, 8) * 110, easing: "cubic-bezier(.3,.7,.2,1)", fill: "backwards" }
      );
    });
  }
  if (typeof window.drawBracketConnectors === "function") {
    const orig = window.drawBracketConnectors;
    window.drawBracketConnectors = function () {
      const r = orig.apply(this, arguments);
      decorateLines();
      return r;
    };
  }

  /* ---------- 7. Золотий ореол і святкування ---------- */
  function markChampion() {
    const t = tour();
    const final = document.querySelector('#bracketColumns .bracket-box[data-round="final"].bracket-complete');
    if (!final || !t) return;
    final.classList.add("is-champion");
    const m = t.playoffs.matches.find((x) => x.id === final.dataset.matchId);
    if (!m || !m.winner) return;
    const key = t.id + "|" + m.winner;
    if (celebrated.has(key) || reduceMotion()) { celebrated.add(key); return; }
    celebrated.add(key);
    const host = document.querySelector(".bracket-main");
    if (!host || !host.animate) return;
    const hr = host.getBoundingClientRect(), fr = final.getBoundingClientRect();
    const cx = fr.left - hr.left + fr.width / 2, cy = fr.top - hr.top + fr.height / 2;
    const layer = document.createElement("div");
    layer.className = "gold-burst";
    host.appendChild(layer);
    const gold = ["#ffd166", "#ffe29a", "#ffb347", "#fff3c4", "#e9a93a"];
    const anims = [];
    for (let i = 0; i < 34; i++) {
      const p = document.createElement("i");
      p.style.cssText = `left:${cx}px;top:${cy}px;background:${gold[i % gold.length]};width:${4 + (i % 3) * 2}px;height:${7 + (i % 4) * 2}px`;
      layer.appendChild(p);
      const ang = (Math.PI * 2 * i) / 34 + (i % 5) * 0.12, dist = 70 + (i * 37) % 120;
      anims.push(p.animate(
        [{ transform: "translate(-50%,-50%) rotate(0)", opacity: 1 },
         { transform: `translate(${Math.cos(ang) * dist - 3}px,${Math.sin(ang) * dist + 40}px) rotate(${(i % 2 ? 1 : -1) * 540}deg)`, opacity: 0 }],
        { duration: 1500 + (i % 6) * 120, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" }
      ).finished);
    }
    Promise.allSettled(anims).then(() => layer.remove());
    setTimeout(() => layer.remove(), 3200);
  }

  /* ---------- Підключення до сітки ---------- */
  function enhanceBracket() {
    const cols = document.getElementById("bracketColumns");
    if (!cols) { state.matchId = null; hlTeam = ""; return; }
    const t = tour();
    if (state.matchId && !t.playoffs.matches.some((x) => x.id === state.matchId)) state.matchId = null;
    if (!state.matchId) {
      const done = t.playoffs.matches.filter((x) => x.status === "complete" && document.getElementById("bbox_" + x.id));
      if (done.length) state.matchId = done[done.length - 1].id;
    }

    if (!cols.dataset.bound) {
      cols.dataset.bound = "1";
      hlTeam = "";
      cols.addEventListener("click", (e) => {
        const box = e.target.closest(".bracket-box[data-match-id]");
        if (!box) return;
        state.matchId = box.dataset.matchId;
        renderPanel();
        renderTimeline();
      });
      cols.addEventListener("mouseover", (e) => {
        const row = e.target.closest(".bracket-team[data-team]");
        highlightTeam(row ? row.dataset.team : "");
      });
      cols.addEventListener("mouseleave", () => highlightTeam(""));

      const panel = document.getElementById("matchPanel");
      panel?.addEventListener("click", (e) => {
        const st = e.target.closest("[data-mp-step]");
        if (st) return goToRound(currentRoundIndex() + Number(st.dataset.mpStep));
        const sv = e.target.closest("[data-mp-save]");
        if (sv) saveFromPanel(sv.dataset.mpSave);
      });
      panel?.addEventListener("input", (e) => {
        if (e.target.id !== "mpS1" && e.target.id !== "mpS2") return;
        const pen = panel.querySelector(".mp-pen");
        if (pen) pen.hidden = panel.querySelector("#mpS1").value === "" || panel.querySelector("#mpS1").value !== panel.querySelector("#mpS2").value;
      });
      panel?.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target.matches(".mp-entry input")) {
          e.preventDefault();
          const id = panel.querySelector("[data-mp-save]")?.dataset.mpSave;
          if (id) saveFromPanel(id);
        }
      });
      document.getElementById("bracketTimeline")?.addEventListener("click", (e) => {
        const go = e.target.closest("[data-tl-go]");
        if (go) return goToRound(Number(go.dataset.tlGo));
        const st = e.target.closest("[data-tl-step]");
        if (st) {
          const i = currentRoundIndex();
          goToRound((i < 0 ? 0 : i) + Number(st.dataset.tlStep));
        }
      });
    }
    renderPanel();
    renderTimeline();
    markChampion();
  }

  /* ---------- Глобальний пошук команд ---------- */
  function initSearch() {
    const input = document.getElementById("globalSearch");
    if (!input) return;
    const go = () => {
      const q = input.value.trim();
      if (!q || typeof app === "undefined") return;
      app.view = "teams";
      render();
      const field = document.getElementById("teamSearch");
      if (field) { field.value = q; field.dispatchEvent(new Event("input", { bubbles: true })); }
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.focus(); input.select(); }
    });
  }


  /* ---------- Емодзі → лінійні SVG-іконки (лише в «хромі» інтерфейсу, не в даних) ---------- */
  const ICON_HOSTS = "h1,h2,h3,h4,.btn,.tab-btn,.round-tab,.badge,.card-title,.notice,summary,.champion-banner,.section-head,.page-head p,.modal-head,.pitch-head,.toast,.empty,.kpi-line span";
  const ICON_SKIP = "table,select,option,textarea,input,.pitch-slot,.timeline,.bracket-box,svg,script,style";
  function iconify(root) {
    if (!root || !window.ICON_EMOJI_RE || typeof window.icon !== "function") return;
    const re = window.ICON_EMOJI_RE, map = window.ICON_EMOJI_MAP;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        re.lastIndex = 0;
        if (!n.nodeValue || !re.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
        const el = n.parentElement;
        if (!el || el.closest(ICON_SKIP) || !el.closest(ICON_HOSTS)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const frag = document.createDocumentFragment();
      const text = n.nodeValue;
      let last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        const name = map[m[1]];
        const tpl = document.createElement("template");
        tpl.innerHTML = name ? window.icon(name) : m[0];
        frag.appendChild(tpl.content.firstChild || document.createTextNode(m[0]));
        last = m.index + m[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      n.parentNode.replaceChild(frag, n);
    });
  }

  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; iconify(view); enhanceBracket(); });
  }).observe(view, { childList: true });

  // модальні вікна та плаваючі елементи монтуються прямо в <body>
  new MutationObserver((muts) => {
    muts.forEach((mu) => mu.addedNodes.forEach((n) => { if (n.nodeType === 1 && n !== view && !n.closest?.("#app")) iconify(n); }));
  }).observe(document.body, { childList: true });

  initSearch();
  iconify(view);
  enhanceBracket();
})();
