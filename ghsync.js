/* Спільна база через GitHub: файл data/<гра>/database.json у репозиторії Конструктора.
   ⬇ Отримати — завантажити базу з GitHub (замінює локальну; якщо є ненадіслані зміни — спершу резервна копія JSON).
   ⬆ Надіслати — записати локальну базу на GitHub (новий коміт). Якщо після вашого останнього «Отримати»
               хтось уже надіслав іншу версію — надсилання зупиняється (захист від перезапису).
   Токен GitHub і налаштування — лише в localStorage цього браузера; у базу й репозиторій не потрапляють.
   Читати публічний репозиторій можна й без токена; для «Надіслати» потрібен fine-grained токен
   з доступом Contents: Read and write лише до цього репозиторію. */
(function () {
  "use strict";
  const CFG_KEY = "ghsync_cfg", ST_KEY = "ghsync_state";
  const API = "https://api.github.com";

  const load = (k, d) => { try { return { ...d, ...(JSON.parse(localStorage.getItem(k) || "null") || {}) }; } catch (e) { return { ...d }; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* немає місця — не критично */ } };

  function guessRepo() {      // на GitHub Pages: <owner>.github.io/<repo>/
    const h = location.hostname || "", m = h.match(/^([^.]+)\.github\.io$/i);
    if (!m) return { owner: "", repo: "" };
    return { owner: m[1], repo: (location.pathname.split("/").filter(Boolean)[0] || "") };
  }
  const cfg = () => { const g = guessRepo(); const c = load(CFG_KEY, { owner: g.owner, repo: g.repo, branch: "main", token: "", autoPull: true, autoPush: true }); return c; };
  const state = () => load(ST_KEY, { sha: "", dirty: false, pulledAt: "", pushedAt: "", remoteSha: "", checkedAt: "" });
  const setState = (patch) => { const s = { ...state(), ...patch }; save(ST_KEY, s); paintBadge(); return s; };
  const filePath = () => `data/${(window.GAME && GAME.dataDir) || "fifa20"}/database.json`;
  const configured = (c = cfg()) => !!(c.owner && c.repo);
  const repoUrl = (c = cfg()) => `https://github.com/${c.owner}/${c.repo}`;

  /* ---------------------------------------------------------------- GitHub API */
  async function api(method, path, body) {
    const c = cfg();
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    if (c.token) headers.Authorization = `Bearer ${c.token}`;
    if (body) headers["Content-Type"] = "application/json";
    let r;
    try { r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: "no-store" }); }
    catch (e) { throw new Error("Немає зв'язку з GitHub (перевір інтернет)."); }
    if (r.status === 404) return { status: 404, json: null };
    const json = await r.json().catch(() => null);
    if (!r.ok) {
      const msg = (json && json.message) || r.statusText;
      const err = new Error(r.status === 401 ? "GitHub не прийняв токен (недійсний або прострочений)." :
        r.status === 403 && /rate limit/i.test(msg) ? "Перевищено ліміт запитів GitHub без токена — спробуй пізніше або вкажи токен." :
        r.status === 403 ? "Немає прав на запис у репозиторій (токен без доступу Contents: Read and write?)." : `GitHub: ${msg}`);
      err.status = r.status;
      throw err;
    }
    return { status: r.status, json };
  }
  const enc = encodeURIComponent;
  const contentsPath = (c) => `/repos/${enc(c.owner)}/${enc(c.repo)}/contents/${filePath().split("/").map(enc).join("/")}`;

  async function remoteMeta() {      // {sha, size} або null, якщо файлу ще немає
    const c = cfg();
    const r = await api("GET", `${contentsPath(c)}?ref=${enc(c.branch || "main")}`);
    if (r.status === 404) {
      const repo = await api("GET", `/repos/${enc(c.owner)}/${enc(c.repo)}`);
      if (repo.status === 404) throw new Error(`Репозиторій ${c.owner}/${c.repo} не знайдено (перевір назву; приватний — потрібен токен).`);
      return null;
    }
    return { sha: r.json.sha, size: r.json.size };
  }

  function b64enc(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64dec(b64) {
    const bin = atob(String(b64).replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* Автор коміту — службова адреса GitHub (<id>+<акаунт>@users.noreply.github.com), а не особиста пошта:
     без явного автора GitHub підписує коміт основною поштою власника токена, і в публічному репо її видно всім. */
  let ident = null;
  async function author() {
    if (ident) return ident;
    try {
      const r = await api("GET", "/user");
      const u = r.json || {};
      if (u.login) ident = { name: u.login, email: `${u.id ? u.id + "+" : ""}${u.login}@users.noreply.github.com` };
    } catch (e) { /* токен без доступу до профілю — нижче запасна адреса */ }
    return ident || (ident = { name: "Tournament constructor", email: "constructor-bot@users.noreply.github.com" });
  }

  /* Що НЕ має потрапити в публічний репозиторій. */
  function publicCopy(db) {
    const out = JSON.parse(JSON.stringify(db));
    if (out.settings) { delete out.settings.webhookUrl; delete out.settings.webhookEnabled; }
    return out;
  }

  /* Новий пристрій: базу з GitHub ще не отримували, а локально — жодного зіграного матчу (порожня база,
     створена при першому відкритті). Такі «зміни» нема чого берегти — можна сміливо отримувати. */
  function freshDevice() {
    if (state().sha) return false;
    try { return !/"status":"complete"/.test(JSON.stringify(app.database && app.database.tournaments || [])); } catch (e) { return false; }
  }

  /* ---------------------------------------------------------------- дії */
  let busy = false;
  async function guard(fn) {
    if (busy) return;
    busy = true; paintBadge("…");
    try { await fn(); } catch (e) { toast(e.message || String(e), "error"); }
    finally { busy = false; paintBadge(); }
  }

  async function pull(opts = {}) {
    if (!configured()) throw new Error("Спершу вкажи репозиторій GitHub (Налаштування → GitHub).");
    if (app.sandbox) throw new Error("У пісочниці синхронізація вимкнена.");
    const meta = await remoteMeta();
    if (!meta) throw new Error("На GitHub ще немає бази цієї гри — натисни «⬆ Надіслати», щоб створити її.");
    const st = state();
    if (!opts.auto && st.dirty && !freshDevice()) {
      if (!confirm("На цьому ПК є зміни, які ще НЕ надіслано на GitHub.\n\n«Отримати» замінить їх версією з GitHub. " +
        "Перед цим буде завантажено резервну копію вашої бази (JSON).\n\nПродовжити?")) return false;
      try { exportDatabase(); } catch (e) { /* без резервної копії — користувач уже погодився */ }
    }
    const blob = await api("GET", `/repos/${enc(cfg().owner)}/${enc(cfg().repo)}/git/blobs/${meta.sha}`);
    const data = validateImported(JSON.parse(b64dec(blob.json.content)));
    const keepActive = app.activeTournamentId;
    app.database = data;
    app.activeTournamentId = data.tournaments.some((t) => t.id === keepActive) ? keepActive : data.activeTournamentId || data.tournaments[0]?.id;
    app.database.activeTournamentId = app.activeTournamentId;
    quiet = true;
    try { await persist(); } finally { quiet = false; }
    setState({ sha: meta.sha, remoteSha: meta.sha, dirty: false, pulledAt: new Date().toISOString() });
    render();
    toast(`⬇ Базу ${GAME.name} отримано з GitHub (${data.tournaments.length} турнір(ів))`, "success");
    return true;
  }

  async function push(opts = {}) {
    const c = cfg();
    if (!configured(c)) throw new Error("Спершу вкажи репозиторій GitHub (Налаштування → GitHub).");
    if (!c.token) { if (opts.auto) return false; throw new Error("Для надсилання потрібен токен GitHub (Налаштування → GitHub)."); }
    if (app.sandbox) throw new Error("У пісочниці синхронізація вимкнена.");
    const meta = await remoteMeta();
    const st = state();
    if (meta && meta.sha !== st.sha) {
      setState({ remoteSha: meta.sha });
      if (opts.auto) {        // автонадсилання ніколи не перезаписує чужі зміни — лише попереджає
        toast("⚠ Автонадсилання зупинено: на GitHub є новіша версія бази. Налаштування → ☁ GitHub → «⬇ Отримати» (ваші зміни спершу збережуться у файл JSON).", "error");
        return false;
      }
      if (!confirm("⚠ На GitHub є версія бази, якої на цьому ПК немає (хтось надіслав зміни після вашого останнього «Отримати»" +
        (st.sha ? "" : ", або на цьому ПК базу ще не отримували") + ").\n\nЯкщо надіслати зараз — ТІ зміни буде перезаписано вашими.\n" +
        "Безпечніше: «Скасувати», потім «⬇ Отримати» і повторити свої зміни.\n\nВсе одно перезаписати базу на GitHub?")) return false;
    }
    const t = currentTournament();
    const body = {
      message: `База ${GAME.name}: ${t ? t.name : "оновлення"} — ${new Date().toLocaleString("uk-UA")}`,
      content: b64enc(JSON.stringify(publicCopy(app.database), null, 1) + "\n"),
      branch: c.branch || "main",
    };
    if (meta) body.sha = meta.sha;
    body.author = body.committer = await author();
    let r;
    try { r = await api("PUT", contentsPath(c), body); }
    catch (e) {
      if (e.status === 409 || e.status === 422) throw new Error("Поки ви надсилали, на GitHub з'явилась інша версія — натисни «⬇ Отримати».");
      throw e;
    }
    const sha = r.json && r.json.content && r.json.content.sha;
    setState({ sha, remoteSha: sha, dirty: false, pushedAt: new Date().toISOString() });
    if (!opts.auto) toast("⬆ Базу надіслано на GitHub", "success");
    return true;
  }

  async function check(silent) {
    if (!configured()) return;
    const meta = await remoteMeta();
    const st = setState({ remoteSha: meta ? meta.sha : "", checkedAt: new Date().toISOString() });
    if (!meta) { if (!silent) toast("На GitHub ще немає бази цієї гри — можна «⬆ Надіслати».", "info"); return; }
    const newer = meta.sha !== st.sha;
    if (newer && (!st.dirty || freshDevice()) && cfg().autoPull && silent) return pull({ auto: true });
    if (!silent) toast(newer ? (st.dirty ? "⚠ На GitHub новіша версія, а тут є ненадіслані зміни — див. Налаштування → GitHub." :
      "На GitHub новіша версія — натисни «⬇ Отримати».") : st.dirty ? "Є зміни, які ще не надіслано на GitHub." : "✓ База збігається з GitHub.", newer && st.dirty ? "error" : "info");
    else if (newer) toast("☁ На GitHub новіша версія бази — Налаштування → GitHub → «⬇ Отримати».", "info");
  }

  /* ---------------------------------------------------------------- автонадсилання */
  const AUTO_DELAY = 10000;          // мс після останньої зміни — кілька змін поспіль ідуть одним комітом
  let autoTimer = null;
  function autoReady() {
    const c = cfg(), st = state();
    return c.autoPush && c.token && configured(c) && !app.sandbox && st.dirty && !(st.remoteSha && st.remoteSha !== st.sha);
  }
  function scheduleAutoPush(delay = AUTO_DELAY) {
    clearTimeout(autoTimer);
    if (!autoReady()) return;
    autoTimer = setTimeout(() => {
      if (busy) return scheduleAutoPush(3000);
      if (autoReady()) guard(async () => { await push({ auto: true }); if (app.view === "settings") render(); });
    }, delay);
  }

  /* ---------------------------------------------------------------- позначка у верхній панелі */
  function paintBadge(text) {
    const el = document.getElementById("ghState");
    if (!el) return;
    if (!configured()) { el.style.display = "none"; return; }
    el.style.display = "";
    const st = state(), newer = st.remoteSha && st.remoteSha !== st.sha;
    const [icon, title, cls] = text ? [text, "Зв'язок з GitHub…", ""] :
      newer && st.dirty ? ["☁ ⚠", "На GitHub новіша версія, а тут є ненадіслані зміни", "gh-warn"] :
      newer ? ["☁ ⬇", "На GitHub новіша версія — отримати", "gh-warn"] :
      st.dirty ? ["☁ ●", autoReady() ? "Зміни буде автоматично надіслано на GitHub за кілька секунд" : "Є зміни, не надіслані на GitHub", "gh-dirty"] :
      st.sha ? ["☁ ✓", "База збігається з GitHub", "gh-ok"] : ["☁", "GitHub: базу ще не отримували", ""];
    el.textContent = icon;
    el.title = title;
    el.className = "icon-action gh-badge " + cls;
  }
  function addBadge() {
    const anchor = document.getElementById("saveState");
    if (!anchor || document.getElementById("ghState")) return;
    const b = document.createElement("button");
    b.id = "ghState"; b.type = "button";
    b.onclick = () => { app.view = "settings"; render(); setTimeout(() => document.getElementById("ghCard")?.scrollIntoView({ behavior: "smooth" }), 50); };
    anchor.after(b);
    paintBadge();
  }

  /* ---------------------------------------------------------------- картка в Налаштуваннях */
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const when = (iso) => iso ? new Date(iso).toLocaleString("uk-UA") : "—";
  function cardHtml() {
    const c = cfg(), st = state(), newer = st.remoteSha && st.remoteSha !== st.sha;
    const status = !configured(c) ? "Репозиторій не вказано." :
      newer && st.dirty ? "⚠ На GitHub новіша версія, а тут є ненадіслані зміни." :
      newer ? "На GitHub новіша версія — натисни «⬇ Отримати»." :
      st.dirty ? "● Є зміни, які ще не надіслано." : st.sha ? "✓ База збігається з GitHub." : "Базу з GitHub ще не отримували.";
    return `<div class="section card" id="ghCard"><div class="section-head"><h2>☁ GitHub — спільна база (${esc(GAME.name)})</h2>
      <span class="small">${configured(c) ? `<a href="${esc(repoUrl(c))}" target="_blank" rel="noopener">${esc(c.owner)}/${esc(c.repo)}</a>` : ""}
      ${/^https?:/.test(location.protocol) && window.GAMES ? " · гра: " + Object.entries(GAMES).map(([k, g]) => k === GAME.key ? `<b>${esc(g.name)}</b>` :
        `<a href="?game=${k}">${esc(g.name)}</a>`).join(" / ") : ""}</span></div>
      <div class="notice">База зберігається у файлі <code>${esc(filePath())}</code> репозиторію. «⬇ Отримати» замінює базу на цьому ПК версією з GitHub,
      «⬆ Надіслати» — записує вашу. Порядок роботи: <b>Отримати → змінити → Надіслати</b>. Якщо хтось надіслав зміни після вашого «Отримати»,
      надсилання зупиниться й попередить, щоб не стерти чужі зміни.</div>
      <div class="grid grid-2" style="margin-top:10px">
        <div class="field"><label>Власник (акаунт GitHub)</label><input id="ghOwner" type="text" value="${esc(c.owner)}" placeholder="наприклад, vlad-ua"></div>
        <div class="field"><label>Репозиторій</label><input id="ghRepo" type="text" value="${esc(c.repo)}" placeholder="tournament-constructor"></div>
        <div class="field"><label>Гілка</label><input id="ghBranch" type="text" value="${esc(c.branch || "main")}"></div>
        <div class="field"><label>Токен (лише для «Надіслати»)</label><input id="ghToken" type="password" value="${esc(c.token)}" placeholder="github_pat_…" autocomplete="off"></div>
      </div>
      <label class="check-row" style="margin-top:8px"><input type="checkbox" id="ghAuto" ${c.autoPull ? "checked" : ""}> Під час відкриття автоматично отримувати новішу базу, якщо на цьому ПК немає ненадісланих змін</label>
      <label class="check-row" style="margin-top:4px"><input type="checkbox" id="ghAutoPush" ${c.autoPush ? "checked" : ""}> Автоматично надсилати зміни на GitHub (через ${AUTO_DELAY / 1000} с після останньої зміни; потрібен токен). Якщо на GitHub новіша версія — не надсилає, а попереджає</label>
      <div class="small muted" style="margin-top:6px">Токен зберігається лише в цьому браузері й нікуди, крім GitHub, не надсилається. Створити: GitHub → Settings → Developer settings →
      Fine-grained tokens → доступ лише до цього репозиторію, дозвіл <b>Contents: Read and write</b>.</div>
      <div class="actions" style="margin-top:10px">
        <button class="btn btn-secondary" data-gh="save">Зберегти налаштування</button>
        <button class="btn" data-gh="pull">⬇ Отримати з GitHub</button>
        <button class="btn btn-success" data-gh="push">⬆ Надіслати на GitHub</button>
        <button class="btn btn-secondary" data-gh="check">Перевірити</button>
      </div>
      <div class="kpi-line" style="margin-top:10px"><span>Стан</span><strong>${esc(status)}</strong></div>
      <div class="kpi-line"><span>Останнє отримання</span><strong>${when(st.pulledAt)}</strong></div>
      <div class="kpi-line"><span>Останнє надсилання</span><strong>${when(st.pushedAt)}</strong></div></div>`;
  }
  function saveCfg() {
    const v = (id) => (document.getElementById(id)?.value || "").trim();
    const c = { ...cfg(), owner: v("ghOwner"), repo: v("ghRepo").replace(/\.git$/i, ""), branch: v("ghBranch") || "main",
      token: v("ghToken"), autoPull: !!document.getElementById("ghAuto")?.checked, autoPush: !!document.getElementById("ghAutoPush")?.checked };
    const m = c.owner.match(/github\.com\/([^/]+)\/([^/#?]+)/i);      // вставили повне посилання на репозиторій
    if (m) { c.owner = m[1]; c.repo = m[2].replace(/\.git$/i, ""); }
    save(CFG_KEY, c);
    paintBadge();
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest && e.target.closest("[data-gh]");
    if (!el) return;
    e.preventDefault();
    const a = el.dataset.gh;
    if (a !== "save" && document.getElementById("ghOwner")) saveCfg();      // кнопки беруть щойно введене
    if (a === "save") { saveCfg(); toast("Налаштування GitHub збережено", "success"); render(); return; }
    guard(async () => {
      if (a === "pull") await pull();
      else if (a === "push") await push();
      else if (a === "check") await check(false);
      if (app.view === "settings") render();
    });
  });

  /* ---------------------------------------------------------------- підключення до Конструктора */
  let quiet = false, booted = false;
  setTimeout(() => { booted = true; }, 4000);
  const origPersist = window.persist;
  if (typeof origPersist === "function") {
    window.persist = async function () {
      const r = await origPersist.apply(this, arguments);
      // перше збереження під час завантаження сторінки (нова порожня база) — не зміна користувача
      if (booted && !quiet && !app.sandbox && configured()) {
        if (!state().dirty) setState({ dirty: true });
        scheduleAutoPush();
      }
      return r;
    };
  }
  const origSettings = window.renderSettings;
  if (typeof origSettings === "function") window.renderSettings = function () { return origSettings.apply(this, arguments) + cardHtml(); };

  function ensureStyles() {
    if (document.getElementById("ghsyncCss")) return;
    const s = document.createElement("style");
    s.id = "ghsyncCss";
    s.textContent = ".gh-badge{width:auto;padding:0 10px;font-size:13px;font-weight:600;white-space:nowrap}" +
      ".gh-badge.gh-ok{color:#1f8a3a}.gh-badge.gh-dirty{color:#9a6700}.gh-badge.gh-warn{color:#c62828}";
    document.head.appendChild(s);
  }
  function start() {
    ensureStyles(); addBadge();
    if (!configured()) return;
    const tick = () => { if (!busy && document.visibilityState === "visible" && app.database) guard(() => check(true)); };
    setTimeout(tick, 2500);                     // після завантаження бази
    setInterval(tick, 5 * 60 * 1000);           // і раз на 5 хвилин, поки вкладка відкрита
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") scheduleAutoPush(0); });
    setTimeout(() => scheduleAutoPush(), 6000);  // зміни, не надіслані минулого разу
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();

  window.ghSync = { pull: () => guard(pull), push: () => guard(push), check: () => guard(() => check(false)), state, cfg, filePath };
})();
