/* Мобільний режим Конструктора (пара до mobile.css). На ПК (ширше 600 px) нічого не робить.
   - нижня панель: Огляд · етап турніру (Раунди/Групи/Ліга/Сітка) · Плей-офф або Матчі · Статистика · Ще;
   - «Ще» — аркуш з усіма іншими розділами й діями (пошук, експорт/імпорт, новий турнір, анімації);
   - верхня панель: назва турніру, позначка ☁ GitHub, пошук;
   - кнопки − / + біля полів рахунку й пенальті; матчі — картками.
   Розділи перемикаються тими самими кнопками бокового меню (воно лише сховане), тож логіка Конструктора не дублюється. */
(function () {
  "use strict";
  const MQ = window.matchMedia("(max-width: 600px)");
  const isM = () => MQ.matches;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const SEARCH_SVG = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const MORE_SVG = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
  // власний градієнт: градієнт кубка з бокового меню не малюється, коли меню сховане
  const TROPHY_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="mTg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a98bff"/><stop offset="1" stop-color="#4f8cff"/></linearGradient></defs><path fill="url(#mTg)" d="M8 4h16v3h4a1 1 0 0 1 1 1c0 4.2-2.6 7.4-6.4 8.2A8 8 0 0 1 17 21.9V25h4.5a1 1 0 0 1 1 1v2h-13v-2a1 1 0 0 1 1-1H15v-3.1a8 8 0 0 1-5.6-5.7C5.6 15.4 3 12.2 3 8a1 1 0 0 1 1-1h4V4Zm0 5H5.1c.4 2.3 1.7 3.9 3.6 4.7A12 12 0 0 1 8 9Zm16 0c.1 1.6-.1 3.2-.7 4.7 1.9-.8 3.2-2.4 3.6-4.7H24Z"/></svg>';
  const PLAYOFF_SVG = '<svg viewBox="0 0 24 24"><path d="M3 5h5v5H3zM3 14h5v5H3zM16 9.5h5v5h-5z"/><path d="M8 7.5h4v9H8M12 12h4"/></svg>';

  const navBtn = (v) => document.querySelector(`.sidebar .nav-item[data-view="${v}"]`);
  const navVisible = (v) => { const b = navBtn(v); return !!b && b.style.display !== "none"; };
  const navIcon = (v) => { const b = navBtn(v); const s = b && b.querySelector("svg"); return s ? s.outerHTML : ""; };
  const navLabel = (v) => { const b = navBtn(v); return b ? b.textContent.trim() : v; };

  function tabs() {
    const t = typeof currentTournament === "function" ? currentTournament() : null;
    if (!t) return [];
    const out = [{ v: "dashboard", l: "Огляд" }];
    const league = typeof isLeague === "function" && isLeague(t), de = typeof isDoubleElim === "function" && isDoubleElim(t);
    const stage = typeof isGroupLike === "function" && isGroupLike(t) ? "groups" : de ? "doubleelim" : t.format === "swiss" ? "rounds" : null;
    if (stage && navVisible(stage)) out.push({ v: stage, l: stage === "rounds" ? "Раунди" : stage === "groups" ? (league ? "Ліга" : "Групи") : "Сітка" });
    if (!league && !de) out.push({ v: "playoffs", l: "Плей-офф", icon: PLAYOFF_SVG });
    else out.push({ v: "matches", l: "Матчі" });
    out.push({ v: "stats", l: "Статистика" });
    return out;
  }

  function go(v) {
    closeSheet();
    document.body.classList.remove("m-search");
    const b = navBtn(v);
    if (b && b.style.display !== "none") b.click();
    else { app.view = v; render(); }
    window.scrollTo(0, 0);
  }

  /* ---------------------------------------------------------------- нижня панель */
  function paintTabs() {
    let bar = $("#mTabs");
    if (!bar) { bar = document.createElement("nav"); bar.id = "mTabs"; bar.setAttribute("aria-label", "Розділи"); document.body.appendChild(bar); }
    const list = tabs();
    const inTabs = list.some((x) => x.v === app.view);
    bar.innerHTML = list.map((x) => `<button type="button" data-mtab="${x.v}" class="${x.v === app.view ? "on" : ""}">
        <span class="ico">${x.icon || navIcon(x.v)}</span><span class="lbl">${esc(x.l)}</span></button>`).join("") +
      `<button type="button" data-mtab="__more" class="${inTabs ? "" : "on"}"><span class="ico">${MORE_SVG}</span><span class="lbl">${inTabs ? "Ще" : esc(navLabel(app.view))}</span></button>`;
  }

  /* ---------------------------------------------------------------- аркуш «Ще» */
  function openSheet() {
    let sh = $("#mSheet");
    if (!sh) {
      const bd = document.createElement("div"); bd.id = "mSheetBackdrop"; bd.onclick = closeSheet; document.body.appendChild(bd);
      sh = document.createElement("div"); sh.id = "mSheet"; sh.setAttribute("role", "dialog"); document.body.appendChild(sh);
    }
    const inTabs = new Set(tabs().map((x) => x.v));
    const views = [...document.querySelectorAll(".sidebar .nav-item[data-view]")]
      .filter((b) => b.style.display !== "none" && !inTabs.has(b.dataset.view))
      .map((b) => `<button type="button" data-mgo="${b.dataset.view}" class="${b.dataset.view === app.view ? "on" : ""}">${navIcon(b.dataset.view)}<span>${esc(b.textContent.trim())}</span></button>`);
    const fxOn = localStorage.getItem("fxOff") !== "1";
    sh.innerHTML = `<div class="grab"></div>
      <h3>Розділи</h3><div class="m-grid">${views.join("")}</div>
      <h3>Дії</h3><div class="m-grid">
        <button type="button" data-mdo="search"><span class="emo">🔍</span><span>Пошук команди</span></button>
        <button type="button" data-mdo="new"><span class="emo">➕</span><span>Новий турнір</span></button>
        <button type="button" data-mdo="export"><span class="emo">💾</span><span>Експорт бази</span></button>
        <button type="button" data-mdo="import"><span class="emo">📂</span><span>Імпорт бази</span></button>
        <button type="button" data-mdo="fx"><span class="emo">✨</span><span>Анімації: ${fxOn ? "увімк." : "вимк."}</span></button>
        <button type="button" data-mdo="desktop"><span class="emo">🖥</span><span>Версія для ПК</span></button>
      </div>`;
    document.body.classList.add("m-sheet");
  }
  function closeSheet() { document.body.classList.remove("m-sheet"); }

  function doAction(a) {
    closeSheet();
    if (a === "search") return openSearch();
    if (a === "desktop") { localStorage.setItem("mobileOff", "1"); location.reload(); return; }
    if (a === "fx") { localStorage.setItem("fxOff", localStorage.getItem("fxOff") === "1" ? "0" : "1"); location.reload(); return; }
    const sel = { new: ".top-actions [data-action='reset']", export: ".top-actions [data-action='export']", import: ".top-actions [data-action='import']" }[a];
    const b = sel && $(sel);
    if (b) b.click();
  }

  /* ---------------------------------------------------------------- верхня панель */
  function paintTop() {
    const bar = $(".topbar"); if (!bar) return;
    let ttl = $(".m-title", bar);
    if (!ttl) {
      ttl = document.createElement("div"); ttl.className = "m-title";
      bar.insertBefore(ttl, bar.firstChild);
      const acts = $(".top-actions", bar);
      const sb = document.createElement("button"); sb.type = "button"; sb.className = "m-search-btn"; sb.innerHTML = SEARCH_SVG; sb.title = "Пошук команди";
      sb.onclick = () => (document.body.classList.contains("m-search") ? closeSearch() : openSearch());
      acts.appendChild(sb);
    }
    const t = currentTournament();
    ttl.innerHTML = `${TROPHY_SVG}<div style="min-width:0"><span>${esc(t ? t.name : "Конструктор")}</span>${t && t.season ? `<small>Сезон ${esc(t.season)}${window.GAME && GAME.key !== "fifa20" ? " · " + esc(GAME.name) : ""}</small>` : ""}</div>`;
  }
  function openSearch() {
    document.body.classList.add("m-search");
    const i = $("#globalSearch"); if (i) setTimeout(() => i.focus(), 30);
  }
  function closeSearch() { document.body.classList.remove("m-search"); }

  /* ---------------------------------------------------------------- вміст поточного екрана */
  function enhance() {
    const view = $("#view"); if (!view) return;
    // кнопки − / + біля полів рахунку
    view.querySelectorAll(".score-inputs input.score-input:not([data-mstep])").forEach((inp) => {
      inp.setAttribute("data-mstep", "1");
      inp.setAttribute("inputmode", "numeric");
      const w = document.createElement("span"); w.className = "m-stepper";
      inp.parentNode.insertBefore(w, inp);
      w.innerHTML = '<button type="button" class="m-step" data-d="-1" aria-label="Мінус">−</button>';
      w.appendChild(inp);
      w.insertAdjacentHTML("beforeend", '<button type="button" class="m-step" data-d="1" aria-label="Плюс">+</button>');
    });
    view.querySelectorAll(".pstat-input").forEach((i) => i.setAttribute("inputmode", i.dataset.field === "avg" ? "decimal" : "numeric"));
    // матчі — картками: «1:0 ✓ Команда» -> великий рахунок + переможець окремим рядком
    if (app.view === "matches") {
      view.querySelectorAll(".table-wrap table").forEach((tb) => {
        const heads = [...tb.querySelectorAll("thead th")].map((th) => th.textContent.trim());
        if (heads[2] !== "Команда 1" || heads[4] !== "Команда 2") return;
        tb.classList.add("m-match-table");
        tb.querySelectorAll("tbody tr").forEach((tr) => {
          const td = tr.children[3]; if (!td || td.dataset.m) return;
          td.dataset.m = "1";
          const txt = td.textContent.trim(), m = txt.match(/^(\d+\s*:\s*\d+(?:\s*\(\d+\s*:\s*\d+\))?)\s*(?:✓\s*(.*))?$/);
          if (m) td.innerHTML = `<span class="m-sc">${esc(m[1])}</span>${m[2] ? `<span class="m-win">✓ ${esc(m[2])}</span>` : ""}`;
          else if (txt === "—") td.innerHTML = '<span class="m-sc" style="opacity:.5">– : –</span>';
        });
      });
    }
  }

  /* ---------------------------------------------------------------- події */
  document.addEventListener("click", (e) => {
    if (!isM()) return;
    const st = e.target.closest(".m-step");
    if (st) {
      e.preventDefault();
      const inp = st.parentNode.querySelector("input");
      if (!inp || inp.disabled || inp.readOnly) return;
      const v = Math.max(0, (parseInt(inp.value, 10) || 0) + Number(st.dataset.d));
      inp.value = String(v);
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) {}
      return;
    }
    const tb = e.target.closest("[data-mtab]");
    if (tb) { const v = tb.dataset.mtab; if (v === "__more") openSheet(); else go(v); return; }
    const g = e.target.closest("[data-mgo]");
    if (g) { go(g.dataset.mgo); return; }
    const a = e.target.closest("[data-mdo]");
    if (a) { doAction(a.dataset.mdo); return; }
    // вибір команди в результатах пошуку — закрити рядок пошуку
    if (document.body.classList.contains("m-search") && !e.target.closest(".global-search") && !e.target.closest(".m-search-btn")) closeSearch();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeSheet(); closeSearch(); } });

  /* ---------------------------------------------------------------- підключення */
  function after() { if (!isM()) return; paintTop(); paintTabs(); enhance(); }
  if (localStorage.getItem("mobileOff") === "1") {
    // «Версія для ПК» на телефоні: мобільні стилі вимкнено повністю; кнопка 📱 у кутку повертає мобільну версію
    document.querySelectorAll('link[href="mobile.css"]').forEach((l) => { l.disabled = true; });
    const back = () => { localStorage.removeItem("mobileOff"); location.reload(); };
    const add = () => {
      if (!isM() || $("#mBackBtn")) return;
      const b = document.createElement("button"); b.id = "mBackBtn"; b.type = "button"; b.textContent = "📱"; b.title = "Мобільна версія";
      b.style.cssText = "position:fixed;right:12px;bottom:14px;z-index:90;width:48px;height:48px;border-radius:24px;border:1px solid rgba(255,255,255,.3);background:#3d5bff;color:#fff;font-size:22px;box-shadow:0 6px 18px rgba(0,0,0,.4)";
      b.onclick = back; document.body.appendChild(b);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
    window.mobileMode = { on: back };
    return;
  }
  const orig = window.render;
  if (typeof orig === "function") {
    window.render = function () { const r = orig.apply(this, arguments); try { after(); } catch (e) { console.warn("mobile:", e); } return r; };
  }
  // на телефоні плей-офф відкривається списком матчів (сітку видно кнопкою «Сітка плей-офф»)
  try { if (isM() && typeof app === "object" && app.playoffViewMode === "bracket") app.playoffViewMode = "list"; } catch (e) {}
  MQ.addEventListener ? MQ.addEventListener("change", () => render()) : MQ.addListener(() => render());
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(after, 0)); else setTimeout(after, 0);
  window.mobileMode = { after, openSheet, closeSheet };
})();
