/* =====================================================================
   challenges.js — «Гейміфікація: челенджі та ачівки»
   Підключається ПІСЛЯ app.js. Використовує глобальні функції app.js
   (app, collectAllMatches, matchOutcomeForTeam, getFootballer, esc, toast,
   showModal, persist, render, …) і не змінює логіку турніру.

   Челенджі рахуються на МЕНЕДЖЕРА (для всіх його команд у турнірі).
   Матчі, де обидві команди належать одному менеджеру (самограй), не враховуються.

   Два режими:
   • auto   — прогрес береться з бази (рахунок, поматчева статистика гравців, пенальті, картки);
   • manual — менеджер відмічає сам: «+1» за кожен гол/подію (лічильник прогресу),
              «−» скасувати останню відмітку, «✓ Виконано» — закрити одним кліком.

   Область дії (scope): match (за матч) • tournament (за турнір) • alltime (за весь час).

   Збереження: app.database.challenges = {custom, overrides, log, unlocked, baselineAt}
   ===================================================================== */
(function () {
  "use strict";

  const SCOPES = { match: "За матч", tournament: "За турнір", alltime: "За весь час" };
  const ALL_SCOPES = ["match", "tournament", "alltime"];
  const STATUS = {
    done: "✅ Виконано", progress: "⏳ В процесі", todo: "○ Не розпочато",
    failed: "❌ Провалено", na: "— немає команд"
  };
  const SEMI_KEYS = ["sf", "final", "third", "gf", "gf2"];

  /* ---------------------------------------------------------------
     Допоміжне
  --------------------------------------------------------------- */
  const sum = (es, f) => es.reduce((a, e) => a + (Number(f(e)) || 0), 0);
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const posOf = (fid) => (getFootballer(fid) || {}).pos || "";

  function perPlayer(es, f) {
    const map = new Map();
    es.forEach((e) => e.stats.forEach((s) => {
      if (!s.fid) return;
      map.set(s.fid, (map.get(s.fid) || 0) + f(s, e));
    }));
    return map;
  }
  function topOf(map, filter) {
    let best = null;
    map.forEach((v, fid) => { if (filter && !filter(fid)) return; if (!best || v > best.v) best = { v, fid }; });
    return best || { v: 0, fid: null };
  }
  /* Матчі менеджера, згруповані по КОМАНДАХ (окремо в кожному турнірі), у хронологічному порядку */
  function byTeam(es) {
    const m = new Map();
    es.forEach((e) => { const k = e.tid + "|" + e.teamId; if (!m.has(k)) m.set(k, []); m.get(k).push(e); });
    return m;
  }
  function maxStreak(list, pred) {
    let best = 0, cur = 0;
    list.forEach((e) => { if (pred(e)) { cur++; if (cur > best) best = cur; } else cur = 0; });
    return best;
  }
  /* Найдовша серія матчів однієї команди за умовою */
  function teamStreak(es, pred) {
    let best = { v: 0, note: "" };
    byTeam(es).forEach((list) => {
      const v = maxStreak(list, pred);
      if (v > best.v) best = { v, note: `${teamName(list[0].t, list[0].teamId)}: ${v}` };
    });
    return best;
  }
  const topNote = (b) => (b.fid && b.v > 0 ? `${footballerName(b.fid)}: ${b.v}` : "");

  /* Відмінювання: 1 гол / 2 голи / 5 голів */
  const pl = (n, one, few, many) => {
    n = Math.abs(n); const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : (a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many);
  };
  /* Назви, у яких є число-ціль: текст завжди відповідає поточній цілі (після ✎ чи нової версії). */
  const TITLE_FN = {
    2: (t) => `Забити більше ${t} ${pl(t, "гола", "голів", "голів")}`,
    3: (t) => `Пропустити менше ${t} ${pl(t, "гола", "голів", "голів")}`,
    5: (t) => `Забити одним гравцем більше ${t} ${pl(t, "гола", "голів", "голів")}`,
    6: (t) => `Віддати одним гравцем більше ${t} ${pl(t, "асиста", "асистів", "асистів")}`,
    56: (t) => `Зробити гол+пас одним гравцем більше ${t}`,
    7: (t) => `Зіграти ${t} ${pl(t, "матч", "матчі", "матчів")} «на нуль»`,
    8: (t) => `Забити ${t} ${pl(t, "гол", "голи", "голів")} з-за меж штрафного майданчика`,
    10: (t) => `Віддати захисниками ${t} ${pl(t, "передачу", "передачі", "передач")}`,
    13: (t) => `Забити головою ${t} ${pl(t, "м'яч", "м'ячі", "м'ячів")}`,
    14: (t) => `Виграти ${t} ${pl(t, "матч", "матчі", "матчів")} на «світовому класі»`,
    17: (t) => `Зробити ${t} ${pl(t, "дубль", "дублі", "дублів")} (будь-якими гравцями менеджера)`,
    18: (t) => `Забити 4 голи за матч (${t} ${pl(t, "раз", "рази", "разів")})`,
    20: (t) => `Серія з ${t} ${pl(t, "перемоги", "перемог", "перемог")}`,
    37: (t) => `Забивати в кожному матчі турніру (однією командою, мін. ${t} ${pl(t, "матч", "матчі", "матчів")})`,
    40: (t) => `Гравець забиває в ${t} ${pl(t, "матчі", "матчах", "матчах")} поспіль`,
    41: (t) => `Захисники забивають ${t} ${pl(t, "гол", "голи", "голів")}`,
    44: (t) => `Забити в обох таймах у ${t} ${pl(t, "матчі", "матчах", "матчах")}`,
    30: (t) => `Забити ${t} ${pl(t, "гол", "голи", "голів")}, перекинувши воротаря`
  };

  /* ---------------------------------------------------------------
     Каталог челенджів (дані, а не код — список поповнюватиметься).
     kind: agg  — eval(entries,ctx) → {v,note}
           perT — eval(tournament,managerId) → число (за турнір; «за весь час» = сума)
           pred — pred(entry) → скільки разів подія сталась у матчі
     limit — «не більше N» (перевіряється після завершення турніру)
     strict — «більше N» (а не «не менше N»)
  --------------------------------------------------------------- */
  const A = "auto", M = "manual";
  const BUILTIN = [
    { n: 1, icon: "🧩", title: "Кожен матч — різною схемою", mode: M, scope: "tournament", target: 5, unit: "матчів з новою схемою",
      hint: "Відмічай «+1» за кожен матч, зіграний схемою, якої ще не було в цьому турнірі. Ціль (скільки матчів) змінюється через ✎." },
    { n: 2, icon: "🥅", title: "Забити більше 30 голів", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 30, strict: true, unit: "гол.",
      eval: (es) => ({ v: sum(es, (e) => e.gf) }) },
    { n: 3, icon: "🛡️", title: "Пропустити менше 30 голів", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament"], limit: 29, unit: "пропущено",
      hint: "Зараховується після завершення турніру. Якщо пропущено 30 і більше — челендж провалено.",
      eval: (es) => ({ v: sum(es, (e) => e.ga) }) },
    { n: 4, icon: "🎖️", title: "Дійти до півфіналу турніру", mode: A, kind: "perT", scope: "tournament", scopes: ["tournament", "alltime"], target: 1, unit: "турнір(ів)",
      eval: (t, mgr) => {
        const ids = new Set(t.teams.filter((x) => x.player === mgr).map((x) => x.id));
        /* лише фактичні матчі менеджера: рівно одна з команд його, самограй не враховується */
        return (t.playoffs.matches || []).some((m) => SEMI_KEYS.includes(m.roundKey) && ids.has(m.team1) !== ids.has(m.team2)) ? 1 : 0;
      } },
    { n: 5, icon: "🎯", title: "Забити одним гравцем більше 10 голів", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 10, strict: true, unit: "гол. гравця",
      eval: (es) => { const b = topOf(perPlayer(es, (s) => num(s.gls))); return { v: b.v, note: topNote(b) }; } },
    { n: 6, icon: "🅰️", title: "Віддати одним гравцем більше 10 асистів", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 10, strict: true, unit: "ас. гравця",
      eval: (es) => { const b = topOf(perPlayer(es, (s) => num(s.ast))); return { v: b.v, note: topNote(b) }; } },
    { n: 7, icon: "🧤", title: "Зіграти 7 матчів «на нуль»", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 7, unit: "сухих матчів",
      eval: (es) => ({ v: es.filter((e) => e.ga === 0).length }) },
    { n: 8, icon: "🚀", title: "Забити 5 голів з-за меж штрафного майданчика", mode: M, scope: "tournament", target: 5, unit: "гол." },
    { n: 9, icon: "🧱", title: "Забити воротарем", mode: A, kind: "pred", scope: "match", target: 1, unit: "гол. воротаря",
      pred: (e) => sum(e.stats, (s) => (posOf(s.fid) === "GK" ? num(s.gls) : 0)) },
    { n: 10, icon: "🛡", title: "Віддати захисниками 3 передачі", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 3, unit: "ас. захисників",
      hint: "Сумарно передачі всіх захисників (позиції CB, LB, RB) команд менеджера.",
      eval: (es) => {
        const per = perPlayer(es, (s) => num(s.ast));
        let v = 0, best = { v: 0, fid: null };
        per.forEach((c, fid) => { if (!FB_DEFENDER_POS.includes(posOf(fid)) || c <= 0) return; v += c; if (c > best.v) best = { v: c, fid }; });
        return { v, note: best.fid ? `найбільше: ${topNote(best)}` : "" };
      } },
    { n: 11, icon: "🎯", title: "Забити зі штрафного", mode: M, scope: "tournament", target: 1, unit: "гол." },
    { n: 12, icon: "🚩", title: "Забити з подачі з кутового", mode: M, scope: "tournament", target: 1, unit: "гол." },
    { n: 13, icon: "🗣️", title: "Забити головою 3 м'ячі", mode: M, scope: "tournament", target: 3, unit: "гол. головою" },
    { n: 14, icon: "🌟", title: "Виграти 2 матчі на «світовому класі»", mode: M, scope: "tournament", target: 2, unit: "перемог" },
    { n: 15, icon: "🎩", title: "Зробити хет-трик (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "хет-триків",
      hint: "Хет-трик — рівно 3 голи одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.gls) === 3).length },
    { n: 16, icon: "🖐️", title: "Зробити пента-трік (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "пента-тріків",
      hint: "Пента-трик — 5 і більше голів одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.gls) >= 5).length },
    { n: 17, icon: "✌️", title: "Зробити 6 дублів (будь-якими гравцями менеджера)", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 6, unit: "дублів", 
      hint: "Дубль — 2 і більше голи одного гравця в одному матчі. Дублі рахуються сумарно по всіх гравцях команд менеджера.",
      eval: (es) => {
        const per = perPlayer(es, (s) => (num(s.gls) >= 2 ? 1 : 0));
        let v = 0, best = { v: 0, fid: null }; per.forEach((c, fid) => { v += c; if (c > best.v) best = { v: c, fid }; });
        return { v, note: best.fid ? `найбільше: ${topNote(best)}` : "" };
      } },
    { n: 18, icon: "4️⃣", title: "Забити 4 голи за матч (3 рази)", mode: A, kind: "pred", scope: "tournament", scopes: ALL_SCOPES, target: 3, unit: "матчів з 4+ голами",
      pred: (e) => (e.gf >= 4 ? 1 : 0) },
    { n: 19, icon: "5️⃣", title: "Забити 5 голів за один матч (однією командою)", mode: A, kind: "pred", scope: "match", target: 1, unit: "матчів з 5+ голами",
      pred: (e) => (e.gf >= 5 ? 1 : 0) },
    { n: 20, icon: "🔥", title: "Серія з 8 перемог", mode: A, kind: "agg", scope: "alltime", scopes: ["tournament", "alltime"], target: 8, unit: "перемог поспіль",
      hint: "Перемога в серії пенальті теж вважається перемогою. Серія рахується хронологічно, наскрізно по турнірах.",
      eval: (es) => {
        let best = 0, cur = 0;
        es.forEach((e) => { if (e.outcome === "win") { cur++; best = Math.max(best, cur); } else cur = 0; });
        return { v: best, note: cur ? `поточна серія: ${cur}` : "" };
      } },
    { n: 21, icon: "🪑", title: "Виграти матч, не випустивши 4 найсильніших гравців команди", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 22, icon: "💯", title: "Виграти матч з реалізацією ударів 100%", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 23, icon: "💥", title: "Нанести 18 ударів за матч", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 24, icon: "🎛️", title: "Виграти матч з володінням понад 70%", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 25, icon: "📉", title: "Виграти матч з володінням менше 40%", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 26, icon: "😇", title: "Не отримати жодної картки", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament"], limit: 0, unit: "карток",
      hint: "Зараховується після завершення турніру. Будь-яка жовта чи червона картка — челендж провалено.",
      eval: (es) => ({ v: sum(es, (e) => e.yc + e.rc) }) },
    { n: 27, icon: "🥶", title: "Виграти серію пенальті, не пропустивши голу", mode: A, kind: "pred", scope: "match", target: 1, unit: "серій",
      pred: (e) => (e.outcome === "win" && e.penOwn != null && e.penOpp != null && num(e.penOpp) === 0 && num(e.penOwn) > 0 ? 1 : 0) },
    { n: 28, icon: "🎯", title: "Завершити матч з точністю передач 90%", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 29, icon: "⚡", title: "Забити гол до 10-ї хвилини ігрового часу", mode: M, scope: "match", target: 1, unit: "гол" },
    { n: 30, icon: "🪂", title: "Забити 2 голи, перекинувши воротаря", mode: M, scope: "tournament", target: 2, unit: "гол." },
    { n: 31, icon: "⏱️", title: "Забити гол до 5-ї хвилини ігрового часу", mode: M, scope: "match", target: 1, unit: "гол" },
    { n: 32, icon: "👥", title: "Забити 4 м'ячі 4 різними гравцями", mode: A, kind: "pred", scope: "match", target: 1, unit: "матчів",
      pred: (e) => (e.stats.filter((s) => num(s.gls) >= 1).length >= 4 ? 1 : 0) },
    { n: 33, icon: "🃏", title: "Зробити покер (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "покерів",
      hint: "Покер — рівно 4 голи одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.gls) === 4).length },
    { n: 34, icon: "🎁", title: "Зробити хет-трик асистів (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "хет-триків асистів",
      hint: "Рівно 3 асисти одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.ast) === 3).length },
    { n: 35, icon: "♠️", title: "Зробити покер асистів (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "покерів асистів",
      hint: "Рівно 4 асисти одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.ast) === 4).length },
    { n: 36, icon: "🖐", title: "Зробити пента-трік асистів (одним гравцем)", mode: A, kind: "pred", scope: "match", target: 1, unit: "пента-тріків асистів",
      hint: "Пента-трик асистів — 5 і більше асистів одного гравця в одному матчі.",
      pred: (e) => e.stats.filter((s) => num(s.ast) >= 5).length },
    { n: 37, icon: "⚔️", title: "Забивати в кожному матчі турніру (однією командою)", mode: A, kind: "agg", final: true, scope: "tournament", scopes: ["tournament"], target: 5, unit: "матчів", 
      hint: "Рахується окремо по кожній команді менеджера: одна й та сама команда має забити в кожному своєму матчі турніру (мінімум стільки матчів, скільки вказано в цілі). Зараховується після завершення турніру; якщо всі команди хоч раз не забили — провалено.",
      eval: (es, ctx) => {
        let run = 0, ok = false, alive = !es.length, note = "";
        byTeam(es).forEach((list) => {
          const all = list.every((e) => e.gf > 0);
          if (all) alive = true;
          if (all && list.length >= ctx.target) ok = true;
          let r = 0; for (const e of list) { if (e.gf > 0) r++; else break; }
          if (r > run) { run = r; note = `${teamName(list[0].t, list[0].teamId)}: ${r} з ${list.length} матчів із голом${all ? "" : " (серію перервано)"}`; }
        });
        return { v: run, note, ok, alive };
      } },
    { n: 40, icon: "📈", title: "Гравець забиває в 5 матчах поспіль", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 5, unit: "матчів поспіль",
      hint: "Один гравець забиває (хоча б 1 гол) у кожному з матчів своєї команди поспіль.",
      eval: (es) => {
        let best = { v: 0, note: "" };
        byTeam(es).forEach((list) => {
          const fids = new Set(); list.forEach((e) => e.stats.forEach((s) => { if (s.fid && num(s.gls) > 0) fids.add(s.fid); }));
          fids.forEach((fid) => {
            const v = maxStreak(list, (e) => e.stats.some((s) => s.fid === fid && num(s.gls) > 0));
            if (v > best.v) best = { v, note: `${footballerName(fid)} (${teamName(list[0].t, list[0].teamId)}): ${v}` };
          });
        });
        return best;
      } },
    { n: 41, icon: "🏹", title: "Захисники забивають 3 голи", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 3, unit: "гол. захисників",
      hint: "Сумарно голи всіх захисників (позиції CB, LB, RB) команд менеджера.",
      eval: (es) => {
        const per = perPlayer(es, (s) => num(s.gls));
        let v = 0, best = { v: 0, fid: null };
        per.forEach((c, fid) => { if (!FB_DEFENDER_POS.includes(posOf(fid)) || c <= 0) return; v += c; if (c > best.v) best = { v: c, fid }; });
        return { v, note: best.fid ? `найбільше: ${topNote(best)}` : "" };
      } },
    { n: 42, icon: "🤝", title: "Асист воротаря", mode: A, kind: "pred", scope: "match", target: 1, unit: "асистів воротаря",
      pred: (e) => sum(e.stats, (s) => (posOf(s.fid) === "GK" ? num(s.ast) : 0)) },
    { n: 43, icon: "⏰", title: "Забити гол на 90+ хвилині (у компенсований час)", mode: M, scope: "match", target: 1, unit: "гол",
      hint: "Відміть матч, у якому гол забито в компенсований час." },
    { n: 44, icon: "🌗", title: "Забити в обох таймах у 5 матчах", mode: M, scope: "tournament", target: 5, unit: "матчів",
      hint: "Відмічай «+1» за кожен матч, у якому команда забила і в першому, і в другому таймі." },
    { n: 45, icon: "🤸", title: "Забити «ножицями» (ударом через себе)", mode: M, scope: "tournament", target: 1, unit: "гол" },
    { n: 46, icon: "🏅", title: "Забити олімпійський гол (прямо з кутового)", mode: M, scope: "alltime", target: 1, unit: "гол",
      hint: "Гол прямо з подачі кутового, без дотику інших гравців." },
    { n: 47, icon: "🛑", title: "Виграти матч, не дозволивши жодного удару в створ", mode: M, scope: "match", target: 1, unit: "матч" },
    { n: 48, icon: "🧩", title: "Забити гравцями кожної лінії за один матч", mode: A, kind: "pred", scope: "match", target: 1, unit: "матчів",
      hint: "В одному матчі мають забити щонайменше по одному голу гравець захисту (CB, LB, RB), півзахисту (CDM, CM, CAM, LM, RM) і нападу (LW, RW, ST).",
      pred: (e) => {
        const lines = { def: ["CB", "LB", "RB"], mid: ["CDM", "CM", "CAM", "LM", "RM"], att: ["LW", "RW", "ST"] };
        const scored = e.stats.filter((s) => num(s.gls) >= 1).map((s) => posOf(s.fid));
        return Object.values(lines).every((ps) => scored.some((p) => ps.includes(p))) ? 1 : 0;
      } },
    { n: 49, icon: "👠", title: "Забити п'яткою", mode: M, scope: "tournament", target: 1, unit: "гол",
      hint: "Гол, забитий ударом п'яткою." },
    { n: 50, icon: "🔄", title: "Виграти матч після відставання 0:2", mode: M, scope: "match", target: 1, unit: "матч",
      hint: "Перемога в матчі, у якому твоя команда програвала з рахунком 0:2 або гірше." },
    { n: 51, icon: "🥅", title: "Обіграти воротаря і закотити в порожні ворота", mode: M, scope: "tournament", target: 3, unit: "гол",
      hint: "Гравець обводить воротаря й добиває м'яч у порожні ворота." },
    { n: 52, icon: "⚡", title: "Забити 3 голи за 10 хвилин", mode: M, scope: "match", target: 1, unit: "матч",
      hint: "Три голи твоєї команди в межах будь-яких 10 хвилин одного матчу." },
    { n: 53, icon: "🥁", title: "Забити гол від штанги", mode: M, scope: "tournament", target: 1, unit: "гол",
      hint: "М'яч після удару відскакує від штанги і потрапляє у ворота (або гол після добивання відскоку від штанги)." },
    { n: 54, icon: "📏", title: "Забити гол від перекладини", mode: M, scope: "tournament", target: 1, unit: "гол",
      hint: "М'яч після удару відскакує від перекладини і потрапляє у ворота (або гол після добивання відскоку від перекладини)." },
    { n: 55, icon: "🎯", title: "Віддати асисти 3 різними гравцями в одному матчі", mode: A, kind: "pred", scope: "match", target: 1, unit: "матчів",
      hint: "В одному матчі щонайменше 3 різні гравці менеджера віддають по асисту.",
      pred: (e) => (e.stats.filter((s) => num(s.ast) >= 1).length >= 3 ? 1 : 0) },
    { n: 56, icon: "⭐", title: "Зробити гол+пас одним гравцем більше 10", mode: A, kind: "agg", scope: "tournament", scopes: ["tournament", "alltime"], target: 10, strict: true, unit: "Г+П гравця",
      hint: "Сума голів і асистів одного гравця менеджера.",
      eval: (es) => { const b = topOf(perPlayer(es, (s) => num(s.gls) + num(s.ast))); return { v: b.v, note: topNote(b) }; } }
  ].map((c) => ({ ...c, id: "b" + String(c.n).padStart(2, "0"), builtin: true, scopes: c.scopes || ALL_SCOPES, titleFn: TITLE_FN[c.n] }));

  /* ---------------------------------------------------------------
     Сховище
  --------------------------------------------------------------- */
  function store() {
    const d = app.database;
    const c = (d.challenges ||= {});
    c.custom ||= []; c.overrides ||= {}; c.log ||= {}; c.unlocked ||= {};
    return c;
  }
  const catalog = () => BUILTIN.concat(store().custom.map((c) => ({
    mode: M, scope: "tournament", target: 1, unit: "", icon: "⭐", ...c, scopes: ALL_SCOPES, builtin: false
  })));
  function effective(ch) {
    const o = store().overrides[ch.id] || {};
    let scope = ch.scopes.includes(o.scope) ? o.scope : ch.scope;
    let target = Number.isFinite(Number(o.target)) && Number(o.target) >= 1 ? Number(o.target) : (ch.target || 1);
    if (ch.mode === A && scope === "match") target = 1;
    return { scope, target };
  }
  /* Назва з урахуванням актуальної цілі. Для власних челенджів плейсхолдер {n} підставляє ціль. */
  function chTitle(ch) {
    if (!ch) return "—";
    const t = effective(ch).target;
    if (ch.titleFn) return ch.titleFn(ch.limit != null ? ch.limit + 1 : t);
    return String(ch.title || "").replace(/\{n\}/g, t);
  }
  const logsOf = (mgr, chId) => ((store().log[mgr] || {})[chId]) || [];

  /* ---------------------------------------------------------------
     Записи матчів менеджера
  --------------------------------------------------------------- */
  let cache = null;
  const getT = (id) => app.database.tournaments.find((t) => t.id === id) || null;
  const managesIn = (t, mgr) => t.teams.some((x) => x.player === mgr);
  const tidsOf = (mgr) => sortedTournamentsChrono().filter((t) => managesIn(t, mgr)).map((t) => t.id);
  function finishedT(t) { try { return !!(t.tournamentFinishedAt || getChampionOf(t)); } catch (e) { return !!t.tournamentFinishedAt; } }

  function entriesOf(mgr, t) {
    const key = mgr + "|" + t.id;
    if (cache && cache.has(key)) return cache.get(key);
    const ids = new Set(t.teams.filter((x) => x.player === mgr).map((x) => x.id));
    const out = [];
    if (ids.size) {
      const list = collectAllMatches(t).map((x, i) => ({ ...x, i, tk: x.stage === "group" ? (Number(x.m.tour) || 0) : 0 }));
      list.sort((a, b) => (a.order - b.order) || (a.tk - b.tk) || (a.i - b.i));
      list.forEach((x) => {
        const m = x.m;
        if (m.status !== "complete" || m.score1 == null || m.score2 == null) return;
        const o1 = ids.has(m.team1), o2 = ids.has(m.team2);
        if (o1 === o2) return; /* не наша гра або самограй */
        const side = o1 ? 1 : 2, teamId = o1 ? m.team1 : m.team2, oppId = o1 ? m.team2 : m.team1;
        out.push({
          t, tid: t.id, m, mid: m.id, stage: x.stage, order: x.order, side, teamId, oppId,
          gf: num(m["score" + side]), ga: num(m["score" + (3 - side)]),
          outcome: matchOutcomeForTeam(m, teamId, x.stage),
          stats: m["playerStats" + side] || [],
          penOwn: m["pen" + side], penOpp: m["pen" + (3 - side)],
          yc: num(m["yellow" + side]), rc: num(m["red" + side]),
          at: m.completedAt || ""
        });
      });
    }
    if (cache) cache.set(key, out);
    return out;
  }
  const entriesFor = (mgr, tids) => tids.map(getT).filter(Boolean).flatMap((t) => entriesOf(mgr, t));
  const teamName = (t, id) => (t.teams.find((x) => x.id === id) || {}).name || "—";
  function entryLabel(e, withT) {
    return `${withT ? e.t.name + " • " : ""}${recStageLabel(e.stage, e.m, e.order)} • ${teamName(e.t, e.teamId)} ${e.gf}:${e.ga} ${teamName(e.t, e.oppId)}`;
  }
  const fmtDate = (iso) => { if (!iso) return "—"; const d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleDateString("uk-UA"); };

  /* ---------------------------------------------------------------
     Оцінка стану челенджа
  --------------------------------------------------------------- */
  function evalState(ch, mgr, tid, withTotal) {
    const eff = effective(ch);
    const st = { ch, scope: eff.scope, target: eff.target, strict: !!ch.strict, limit: ch.limit, value: 0, status: "todo", done: false, items: [], note: "", total: null, buckets: null };
    return ch.mode === M ? evalManual(st, ch, mgr, tid) : evalAuto(st, ch, mgr, tid, withTotal);
  }

  /* Вигляд «Усі турніри»: матч/весь час — як є (по всій історії); турнірні челенджі — зведення по турнірах. */
  function evalAll(ch, mgr) {
    const eff = effective(ch);
    if (eff.scope !== "tournament") return evalState(ch, mgr, null, false);
    const ts = tidsOf(mgr).map(getT).filter(Boolean);
    const base = { ch, scope: "tournament", target: eff.target, strict: !!ch.strict, limit: ch.limit, value: 0, status: "na", done: false, items: [], note: "", total: null, buckets: null, agg: true, tcount: ts.length, states: [] };
    if (!ts.length) return base;
    base.states = ts.map((t) => ({ t, st: evalState(ch, mgr, t.id) }));
    const sts = base.states.map((x) => x.st);
    base.value = sts.filter((x) => x.done).length;
    const need = base.strict ? base.target + 1 : base.target;
    if (ch.limit == null) {
      base.best = sts.reduce((a, x) => Math.max(a, x.value), 0);
      base.fill = Math.min(1, base.best / need);
    } else base.fill = base.value / ts.length;
    base.status = base.value ? "done" : sts.some((x) => x.status === "progress") ? "progress" : sts.every((x) => x.status === "failed") ? "failed" : "todo";
    base.done = base.status === "done";
    return base;
  }

  function evalAuto(st, ch, mgr, tid, withTotal) {
    const scope = st.scope;
    let tids = scope === "alltime" || (scope === "match" && !tid) ? tidsOf(mgr) : (tid ? [tid] : []);
    tids = tids.filter((id) => { const t = getT(id); return t && managesIn(t, mgr); });
    if (!tids.length) { st.status = "na"; return st; }
    const ts = tids.map(getT);
    const es = entriesFor(mgr, tids);

    if (ch.kind === "perT") {
      st.value = ts.reduce((a, t) => a + ch.eval(t, mgr), 0);
    } else if (ch.kind === "agg") {
      const r = ch.eval(es, { ts, mgr, target: st.target }); st.value = r.v; st.note = r.note || ""; st.ok = r.ok; st.alive = r.alive;
    } else { /* pred */
      const hits = es.map((e) => ({ e, n: ch.pred(e) })).filter((x) => x.n > 0);
      st.items = hits.map((x) => ({ mid: x.e.mid, tid: x.e.tid, at: x.e.at, label: entryLabel(x.e, scope !== "tournament") + (x.n > 1 ? ` (×${x.n})` : "") }));
      st.value = scope === "match" ? hits.length : hits.reduce((a, x) => a + x.n, 0);
    }

    if (ch.final) {
      /* «в кожному матчі»: остаточно підтверджується після завершення турніру */
      const fin = ts.every(finishedT);
      if (fin) st.status = st.ok ? "done" : (es.length ? "failed" : "todo");
      else st.status = !st.alive ? "failed" : (es.length ? "progress" : "todo");
      if (!fin && st.ok) st.note += " • зарахується після завершення турніру";
    } else if (ch.limit != null) {
      const fin = ts.every(finishedT);
      if (st.value > ch.limit) st.status = "failed";
      else if (fin && es.length) st.status = "done";
      else st.status = es.length ? "progress" : "todo";
    } else if (scope === "match") {
      st.status = st.value >= 1 ? "done" : "todo";
    } else {
      const ok = ch.strict ? st.value > st.target : st.value >= st.target;
      st.status = ok ? "done" : (st.value > 0 ? "progress" : "todo");
    }
    st.done = st.status === "done";
    if (withTotal && scope === "match" && tid) st.total = evalAuto({ ...st, items: [] }, ch, mgr, null, false).value;
    return st;
  }

  function evalManual(st, ch, mgr, tid) {
    const scope = st.scope;
    let logs = logsOf(mgr, ch.id);
    if (scope === "tournament") { if (!tid) { st.status = "na"; return st; } logs = logs.filter((l) => l.tid === tid); }
    if (scope === "match" && tid) logs = logs.filter((l) => l.tid === tid);
    logs = logs.filter((l) => !isSelfPlayMid(l.tid, l.mid, mgr)); /* відмітки на самограях не враховуються */
    st.logs = logs;
    if (scope === "match") {
      const b = {};
      logs.forEach((l) => { const k = l.mid || "-"; (b[k] ||= { mid: l.mid || null, tid: l.tid, sum: 0, at: l.at }).sum += num(l.d); b[k].at = l.at; });
      st.buckets = b;
      const arr = Object.values(b);
      st.value = arr.reduce((a, x) => Math.max(a, x.sum), 0);
      const hit = arr.filter((x) => x.sum >= st.target);
      st.items = hit.map((x) => ({ mid: x.mid, tid: x.tid, at: x.at, label: bucketLabel(x) }));
      st.times = hit.length;
      st.status = st.times >= 1 ? "done" : (st.value > 0 ? "progress" : "todo");
      if (tid) st.total = Object.values(buildBuckets(logsOf(mgr, ch.id))).filter((x) => x.sum >= st.target).length;
    } else {
      st.value = sum(logs, (l) => l.d);
      st.status = st.value >= st.target ? "done" : (st.value > 0 ? "progress" : "todo");
    }
    st.done = st.status === "done";
    return st;
  }
  /* Матч, де обидві команди належать одному менеджеру (самограй) */
  function isSelfPlayMid(tid, mid, mgr) {
    if (!mid) return false;
    const t = getT(tid); if (!t) return false;
    const hit = collectAllMatches(t).find((y) => y.m.id === mid); if (!hit) return false;
    const own = (id) => (t.teams.find((x) => x.id === id) || {}).player === mgr;
    return own(hit.m.team1) && own(hit.m.team2);
  }
  function buildBuckets(logs) {
    const b = {};
    logs.forEach((l) => { const k = (l.tid || "") + "|" + (l.mid || "-"); (b[k] ||= { mid: l.mid || null, tid: l.tid, sum: 0 }).sum += num(l.d); });
    return b;
  }
  function bucketLabel(x) {
    if (!x.mid) return "Без прив'язки до матчу";
    const t = getT(x.tid); if (!t) return "Матч";
    const hit = collectAllMatches(t).find((y) => y.m.id === x.mid);
    if (!hit) return "Матч (видалено)";
    const m = hit.m;
    return `${t.name} • ${recStageLabel(hit.stage, m, hit.order)} • ${teamName(t, m.team1)} ${m.score1 ?? "–"}:${m.score2 ?? "–"} ${teamName(t, m.team2)}`;
  }

  /* ---------------------------------------------------------------
     Розблоковані досягнення (дата отримання, сповіщення)
  --------------------------------------------------------------- */
  function enumerateDone(mgr) {
    const out = [];
    catalog().forEach((ch) => {
      const sc = effective(ch).scope;
      if (sc === "tournament") {
        tidsOf(mgr).forEach((tid) => { const st = evalState(ch, mgr, tid); if (st.done) out.push({ key: `${mgr}|${ch.id}|t:${tid}`, ch, tid }); });
      } else if (sc === "alltime") {
        const st = evalState(ch, mgr, null); if (st.done) out.push({ key: `${mgr}|${ch.id}|a`, ch, tid: null });
      } else {
        evalState(ch, mgr, null).items.forEach((it) => out.push({ key: `${mgr}|${ch.id}|m:${it.tid}:${it.mid || "-"}`, ch, tid: it.tid, mid: it.mid, at: it.at }));
      }
    });
    return out;
  }
  function syncUnlocks(notify) {
    if (!app.database || app.sandbox) return false;
    const db = store(), first = !db.baselineAt, seen = new Set(), fresh = [];
    let changed = false;
    cache = new Map();
    try {
      app.database.players.forEach((p) => {
        if (!tidsOf(p.id).length) return;
        enumerateDone(p.id).forEach((d) => {
          seen.add(d.key);
          if (!db.unlocked[d.key]) {
            db.unlocked[d.key] = { at: first ? null : now(), tid: d.tid || null, mid: d.mid || null };
            changed = true;
            if (!first) fresh.push({ p, d });
          }
        });
      });
      Object.keys(db.unlocked).forEach((k) => { if (!seen.has(k)) { delete db.unlocked[k]; changed = true; } });
      if (first) { db.baselineAt = now(); changed = true; }
    } finally { cache = null; }
    if (notify && fresh.length) {
      fresh.slice(0, 4).forEach(({ p, d }) => toast(`🏆 ${p.name}: досягнення «${chTitle(d.ch)}»`, "success"));
      if (fresh.length > 4) toast(`…і ще ${fresh.length - 4}`, "success");
    }
    return changed;
  }

  /* Після кожного збереження перевіряємо нові досягнення (авто — з бази, ручні — з відміток). */
  const origPersist = window.persist;
  if (typeof origPersist === "function") {
    window.persist = async function () {
      const r = await origPersist.apply(this, arguments);
      try { if (syncUnlocks(true)) await origPersist(); } catch (err) { console.warn("challenges sync", err); }
      return r;
    };
  }

  /* Тихий початковий облік уже наявних досягнень одразу після завантаження бази
     (щоб при першому оновленні не з'явилась лавина сповіщень). */
  (function waitForDb(tries) {
    if (typeof app !== "undefined" && app.database) {
      try { if (syncUnlocks(false) && typeof origPersist === "function") origPersist(); } catch (err) { console.warn("challenges init", err); }
    } else if (tries < 60) setTimeout(() => waitForDb(tries + 1), 250);
  })(0);

  /* ---------------------------------------------------------------
     Інтерфейс
  --------------------------------------------------------------- */
  function ensureUi() {
    app.chFilter ||= { scope: "", status: "", mode: "" };
    app._chMatch ||= {};
    const mgrs = app.database.players;
    if (!app.chMgr || !mgrs.some((p) => p.id === app.chMgr)) {
      const t = currentTournament();
      const own = t && mgrs.find((p) => managesIn(t, p.id));
      app.chMgr = (own || mgrs.find((p) => tidsOf(p.id).length) || mgrs[0] || {}).id || null;
    }
    if (app.chTid !== "all" && (!app.chTid || !getT(app.chTid))) app.chTid = app.activeTournamentId;
  }

  function matchOptions(mgr, tid) {
    const t = getT(tid); if (!t) return [];
    return entriesOf(mgr, t).map((e) => ({ mid: e.mid, label: entryLabel(e, false) }));
  }

  function cardHtml(ch, st, mgr, tid) {
    const eff = effective(ch);
    const manual = ch.mode === M;
    let fill = 0, valueTxt = "", barCls = "";
    const isAll = tid === "all";
    if (st.status === "na") { valueTxt = isAll ? "Менеджер ще не керує командами в жодному турнірі" : "У цьому турнірі менеджер не керує командами"; }
    else if (st.agg) {
      fill = st.fill || 0;
      valueTxt = `Виконано в турнірах: <strong>${st.value}</strong> <span class="muted">/ ${st.tcount}${ch.limit == null ? ` • найкращий результат: ${st.best} / ${st.strict ? ">" : ""}${st.target} ${esc(ch.unit || "")}` : ""}</span>`;
    } else if (ch.limit != null) {
      fill = Math.min(1, st.value / (ch.limit + 1)); barCls = st.status === "failed" ? "bad" : (fill > 0.7 ? "warn" : "");
      valueTxt = `<strong>${st.value}</strong> <span class="muted">/ ≤${ch.limit} ${esc(ch.unit || "")}</span>`;
    } else if (st.scope === "match") {
      if (manual && isAll) {
        fill = st.times ? 1 : 0;
        valueTxt = `Виконано в матчах: <strong>${st.times}</strong>`;
      } else if (manual) {
        const chosen = app._chMatch[ch.id] ?? "";
        const cur = st.buckets && st.buckets[chosen || "-"] ? st.buckets[chosen || "-"].sum : 0;
        fill = Math.min(1, cur / st.target) || (st.times ? 1 : 0);
        valueTxt = `У цьому матчі: <strong>${cur}</strong> <span class="muted">/ ${st.target} ${esc(ch.unit || "")}</span> • виконано в матчах: <strong>${st.times}</strong>`;
      } else {
        fill = st.value ? 1 : 0;
        valueTxt = `Виконано разів: <strong>${st.value}</strong>${st.total != null ? ` <span class="muted">• за весь час: ${st.total}</span>` : ""}`;
      }
    } else {
      const need = st.strict ? st.target + 1 : st.target;
      fill = Math.min(1, st.value / need);
      valueTxt = `<strong>${st.value}</strong> <span class="muted">/ ${st.strict ? ">" : ""}${st.target} ${esc(ch.unit || "")}</span>`;
    }
    const pct = Math.round(fill * 100);
    let controls = "";
    if (manual) {
      let sel = "";
      if (isAll && st.scope !== "alltime") {
        controls = `<div class="small muted">Щоб додати відмітку, обери конкретний турнір.</div>`;
      } else {
      if (st.scope === "match") {
        const opts = matchOptions(mgr, tid);
        const chosen = app._chMatch[ch.id] ?? "";
        sel = `<select class="ch-match-sel" data-ch-sel="match" data-ch="${ch.id}" title="До якого матчу відноситься відмітка"><option value="">Без прив'язки до матчу</option>${opts.map((o) => `<option value="${escAttr(o.mid)}" ${chosen === o.mid ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
      }
      controls = `${sel}<div class="ch-ctrl">
        <button class="btn btn-secondary btn-small" data-action="ch-sub" data-ch="${ch.id}" title="Скасувати останню відмітку">−1</button>
        <button class="btn btn-small" data-action="ch-add" data-ch="${ch.id}">＋1</button>
        <button class="btn btn-success btn-small" data-action="ch-complete" data-ch="${ch.id}" title="Закрити челендж одним кліком">✓ Виконано</button></div>`;
      }
    }
    const hint = ch.hint ? `<div class="small muted ch-hint">${esc(ch.hint)}</div>` : "";
    const note = st.note ? `<div class="small ch-note">👤 ${esc(st.note)}</div>` : "";
    return `<div class="card ch-card ${st.status}">
      <div class="ch-top"><span class="ch-icon">${esc(ch.icon || "⭐")}</span>
        <div class="ch-title"><strong>${ch.builtin ? `<span class="muted">№${ch.n}</span> ` : ""}${esc(chTitle(ch))}</strong>
          <div class="ch-pills"><span class="ch-pill">${SCOPES[st.scope]}</span><span class="ch-pill ${manual ? "man" : "auto"}">${manual ? "✍️ вручну" : "⚙️ авто"}</span></div></div>
        <span class="ch-status ${st.status}">${STATUS[st.status]}</span></div>
      <div class="ch-bar ${barCls}"><span style="width:${pct}%"></span></div>
      <div class="ch-value">${valueTxt}</div>${note}${hint}${controls}
      <div class="ch-foot"><button class="btn btn-secondary btn-small" data-action="ch-details" data-ch="${ch.id}">Деталі</button>
        <button class="btn btn-secondary btn-small" data-action="ch-edit" data-ch="${ch.id}" title="Налаштувати ціль / область">✎</button></div></div>`;
  }

  function chip(key, val, label, count) {
    const on = (app.chFilter[key] || "") === val;
    return `<button type="button" class="gchip ${on ? "active" : ""}" data-action="ch-filter" data-key="${key}" data-val="${val}">${label}${count != null ? ` <small>${count}</small>` : ""}</button>`;
  }

  window.renderChallenges = function () {
    ensureUi();
    const players = app.database.players;
    const head = `<div class="page-head"><div><h1>🏅 Челенджі та досягнення</h1>
      <p>Завдання для менеджера: <strong>за матч</strong>, <strong>за турнір</strong> і <strong>за весь час</strong>. ⚙️ <em>Авто</em> — рахується з бази (рахунок, статистика гравців, пенальті, картки). ✍️ <em>Вручну</em> — те, чого база не фіксує (хвилина й спосіб гола, схема, володіння, удари…): тисни «＋1» за кожен гол чи подію — прогрес накопичується.</p></div>
      <div class="actions"><button class="btn btn-success" data-action="ch-new">＋ Новий челендж</button></div></div>`;
    if (!players.length) return head + `<div class="empty">Ще немає жодного менеджера. Додай його у розділі «Менеджери» і признач команди у розділі «Склад» — тоді з'являться челенджі.</div>`;

    cache = new Map();
    try {
      const mgr = app.chMgr, tid = app.chTid;
      const mp = players.find((p) => p.id === mgr);
      const cat = catalog();
      const isAll = tid === "all";
      const all = cat.map((ch) => ({ ch, st: isAll ? evalAll(ch, mgr) : evalState(ch, mgr, tid, true) }));
      const f = app.chFilter;
      const stat = (x) => (x.st.status === "na" ? "todo" : x.st.status);
      const cnt = (fn) => all.filter(fn).length;
      let list = all.filter((x) =>
        (!f.scope || x.st.scope === f.scope) && (!f.status || stat(x) === f.status) &&
        (!f.mode || x.ch.mode === f.mode));
      const inScope = all.filter((x) => x.st.status !== "na");
      const doneNow = inScope.filter((x) => x.st.done).length;
      const unl = Object.entries(store().unlocked).filter(([k]) => k.startsWith(mgr + "|"));
      const chById = new Map(cat.map((c) => [c.id, c]));
      const recent = unl.filter(([, v]) => v.at).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 6)
        .map(([k, v]) => `<span class="ch-recent" title="${escAttr(fmtDate(v.at))}">🏆 ${esc(chTitle(chById.get(k.split("|")[1])))} <small>${fmtDate(v.at)}</small></span>`).join("");

      const mgrSel = `<select data-ch-sel="mgr">${players.map((p) => `<option value="${p.id}" ${p.id === mgr ? "selected" : ""}>${esc(p.avatar || "⚽")} ${esc(p.name)}</option>`).join("")}</select>`;
      const tSel = `<select data-ch-sel="tid"><option value="all" ${isAll ? "selected" : ""}>🌍 Усі турніри (за весь час)</option>${sortedTournamentsChrono().map((t) => `<option value="${t.id}" ${t.id === tid ? "selected" : ""}>${esc(t.name)}${t.season ? " • " + esc(t.season) : ""}</option>`).join("")}</select>`;

      const tOpts = tidsOf(mgr);
      const warn = !tOpts.length ? `<div class="notice warn">Цьому менеджеру ще не призначено жодної команди (розділ «Склад»). Авто-челенджі не рахуватимуться; ручні відмітки доступні.</div>` : "";

      const html = `${head}
      <div class="card ch-toolbar"><div class="ch-sel-row"><label>Менеджер ${mgrSel}</label><label>Турнір ${tSel}</label></div>
        <div class="ch-kpis">
          <div class="kpi-line"><span>Виконано зараз</span><strong>${doneNow} / ${inScope.length}</strong></div>
          <div class="kpi-line"><span>Досягнень за весь час</span><strong>${unl.length}</strong></div></div>
        ${recent ? `<div class="ch-recents"><span class="small muted">Нещодавно:</span> ${recent}</div>` : ""}</div>
      ${warn}
      <div class="gchips"><span class="small muted gchips-label">Область:</span>${chip("scope", "", "Усі")}${chip("scope", "match", "За матч", cnt((x) => x.st.scope === "match"))}${chip("scope", "tournament", "За турнір", cnt((x) => x.st.scope === "tournament"))}${chip("scope", "alltime", "За весь час", cnt((x) => x.st.scope === "alltime"))}</div>
      <div class="gchips"><span class="small muted gchips-label">Статус:</span>${chip("status", "", "Усі")}${chip("status", "done", "Виконані", cnt((x) => stat(x) === "done"))}${chip("status", "progress", "В процесі", cnt((x) => stat(x) === "progress"))}${chip("status", "todo", "Не розпочаті", cnt((x) => stat(x) === "todo"))}${chip("status", "failed", "Провалені", cnt((x) => stat(x) === "failed"))}
        <span class="small muted gchips-label" style="margin-left:12px">Тип:</span>${chip("mode", "", "Усі")}${chip("mode", "auto", "⚙️ Авто", cnt((x) => x.ch.mode === A))}${chip("mode", "manual", "✍️ Вручну", cnt((x) => x.ch.mode === M))}</div>
      <div class="ch-grid">${list.length ? list.map((x) => cardHtml(x.ch, x.st, mgr, tid)).join("") : `<div class="empty">Немає челенджів за цими фільтрами.</div>`}</div>
      <div class="small muted" style="margin-top:12px">Рахуються лише завершені матчі. Рахуються лише фактичні матчі менеджера: матчі, де обидві команди керуються ним самим, не враховуються. Челенджі «менше/жодної» (№3, №26) зараховуються після завершення турніру.</div>`;
      return html;
    } finally { cache = null; }
  };

  window.bindChallengesEvents = function () {
    document.querySelectorAll("[data-ch-sel]").forEach((s) => {
      s.onchange = () => {
        const k = s.dataset.chSel;
        if (k === "mgr") app.chMgr = s.value;
        else if (k === "tid") app.chTid = s.value;
        else if (k === "match") { app._chMatch[s.dataset.ch] = s.value; }
        render();
      };
    });
  };

  /* ---------------------------------------------------------------
     Дії
  --------------------------------------------------------------- */
  const findCh = (id) => catalog().find((c) => c.id === id);
  const closeModals = () => { document.querySelectorAll(".modal-backdrop").forEach((x) => x.remove()); app._modalStack = []; };

  function pushLog(mgr, ch, d, mid) {
    const L = store().log; ((L[mgr] ||= {})[ch.id] ||= []).push({ id: uid("cl"), at: now(), tid: app.chTid === "all" ? app.activeTournamentId : app.chTid, mid: mid || null, d });
  }
  function ctxSum(mgr, ch, scope) {
    let logs = logsOf(mgr, ch.id);
    if (scope === "tournament") logs = logs.filter((l) => l.tid === app.chTid);
    if (scope === "match") { const mid = app._chMatch[ch.id] || null; logs = logs.filter((l) => l.tid === app.chTid && (l.mid || null) === mid); }
    return { logs, total: sum(logs, (l) => l.d) };
  }

  async function afterChange() { await persist(); render(); }

  window.handleChallengesAction = async function (el, a) {
    const mgr = app.chMgr, ch = el.dataset.ch ? findCh(el.dataset.ch) : null;
    if (a === "ch-filter") { app.chFilter[el.dataset.key] = el.dataset.val; return render(); }

    if (a === "ch-add" || a === "ch-sub" || a === "ch-complete") {
      if (!ch || !mgr) return;
      const scope = effective(ch).scope, target = effective(ch).target;
      if ((scope === "match" || scope === "tournament") && (!app.chTid || app.chTid === "all")) return toast("Щоб додати відмітку, обери конкретний турнір", "error");
      const mid = scope === "match" ? (app._chMatch[ch.id] || null) : null;
      const { logs, total } = ctxSum(mgr, ch, scope);
      if (a === "ch-add") pushLog(mgr, ch, 1, mid);
      else if (a === "ch-complete") {
        const need = target - total;
        if (need <= 0) return toast("Цей челендж уже виконано", "info");
        pushLog(mgr, ch, need, mid);
      } else {
        if (!logs.length) return toast("Немає відміток, які можна скасувати", "info");
        /* −1 зменшує лічильник на одиницю: велика відмітка (з «✓ Виконано») зменшується, а не зникає цілком */
        const last = logs[logs.length - 1];
        const arr = store().log[mgr][ch.id], i = arr.findIndex((l) => l.id === last.id);
        if (num(arr[i].d) > 1) arr[i].d = num(arr[i].d) - 1; else arr.splice(i, 1);
      }
      return afterChange();
    }

    if (a === "ch-details") { if (ch) showChallengeDetails(ch); return; }
    if (a === "ch-del-log") {
      const arr = (store().log[mgr] || {})[el.dataset.ch]; if (!arr) return;
      const i = arr.findIndex((l) => l.id === el.dataset.log); if (i >= 0) arr.splice(i, 1);
      await persist(); render(); const c = findCh(el.dataset.ch); if (c) showChallengeDetails(c); return;
    }
    if (a === "ch-edit") return ch && showEditChallenge(ch);
    if (a === "ch-edit-save") return ch && saveEditChallenge(ch);
    if (a === "ch-edit-reset") { if (ch) { delete store().overrides[ch.id]; closeModals(); await afterChange(); toast("Налаштування скинуто", "success"); } return; }
    if (a === "ch-delete") {
      if (!ch || ch.builtin) return;
      if (!confirm(`Видалити челендж «${chTitle(ch)}» разом з усіма відмітками?`)) return;
      const db = store(); db.custom = db.custom.filter((c) => c.id !== ch.id); delete db.overrides[ch.id];
      Object.values(db.log).forEach((byCh) => { delete byCh[ch.id]; });
      closeModals(); await afterChange(); return toast("Челендж видалено", "success");
    }
    if (a === "ch-new") return showNewChallenge();
    if (a === "ch-new-save") return saveNewChallenge();
  };

  function showChallengeDetails(ch) {
    cache = new Map();
    try {
      const mgr = app.chMgr, isAll = app.chTid === "all", eff = effective(ch);
      const tid = isAll ? null : app.chTid;
      const st = isAll ? evalAll(ch, mgr) : evalState(ch, mgr, tid, true);
      let body = `<div class="small muted">${esc(chTitle(ch))} • ${SCOPES[eff.scope]} • ${ch.mode === M ? "ручний" : "авто"} • ${STATUS[st.status]}${isAll ? " • всі турніри" : ""}</div>`;
      if (ch.hint) body += `<div class="notice" style="margin-top:8px">${esc(ch.hint)}</div>`;
      if (st.agg) {
        body += `<h4 style="margin:12px 0 6px">По турнірах</h4>` + (st.states.length ? `<div class="table-wrap"><table><thead><tr><th>Турнір</th><th>Результат</th><th>Статус</th></tr></thead><tbody>${st.states.map((x) => `<tr><td>${esc(x.t.name)}${x.t.season ? " • " + esc(x.t.season) : ""}</td><td>${x.st.value}${ch.limit != null ? ` (≤${ch.limit})` : ` / ${x.st.strict ? ">" : ""}${x.st.target}`}${x.st.note ? ` <span class="muted small">${esc(x.st.note)}</span>` : ""}</td><td>${STATUS[x.st.status]}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Немає турнірів із командами цього менеджера.</div>`);
      }
      if (ch.mode === M) {
        const logs = (st.logs || logsOf(mgr, ch.id)).slice().reverse();
        body += `<h4 style="margin:12px 0 6px">Відмітки (${logs.length})</h4>` + (logs.length ? `<div class="table-wrap"><table><thead><tr><th>Дата</th><th>Турнір</th><th>Матч</th><th>Δ</th><th></th></tr></thead><tbody>${logs.map((l) => `<tr><td>${fmtDate(l.at)}</td><td>${esc((getT(l.tid) || {}).name || "—")}</td><td>${l.mid ? esc(bucketLabel({ mid: l.mid, tid: l.tid })) : "—"}</td><td>${l.d > 0 ? "+" : ""}${l.d}</td><td><button class="btn btn-secondary btn-small" data-action="ch-del-log" data-ch="${ch.id}" data-log="${l.id}" title="Видалити відмітку">✕</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Ще немає відміток у цьому вигляді.</div>`);
      } else if (st.agg) {
        /* таблиця по турнірах уже показана вище */
      } else if (st.items.length) {
        body += `<h4 style="margin:12px 0 6px">Де виконано (${st.items.length})</h4><ul class="ch-list">${st.items.map((it) => `<li>${esc(it.label)} <span class="muted small">${fmtDate(it.at)}</span></li>`).join("")}</ul>`;
      } else {
        body += `<div class="empty" style="margin-top:10px">${st.status === "na" ? "Менеджер не керує командами в цьому турнірі." : st.note ? esc(st.note) : "Поки що немає матчів, які підходять."}</div>`;
        if (st.note) body += `<div class="small">👤 ${esc(st.note)}</div>`;
      }
      if (ch.mode === A && st.items.length === 0 && st.note) body += "";
      showModal(`${esc(ch.icon || "⭐")} Деталі челенджа`, body);
    } finally { cache = null; }
  }

  function scopeSelectHtml(ch, current) {
    return `<select id="chScope">${ch.scopes.map((s) => `<option value="${s}" ${s === current ? "selected" : ""}>${SCOPES[s]}</option>`).join("")}</select>`;
  }

  function showEditChallenge(ch) {
    const eff = effective(ch), lock = ch.limit != null;
    const body = `<div class="ch-form">
      ${ch.builtin ? "" : `<label>Назва<input id="chTitle" type="text" value="${escAttr(ch.title)}"></label><label>Іконка (емодзі)<input id="chIcon" type="text" maxlength="4" value="${escAttr(ch.icon || "⭐")}"></label><label>Одиниця виміру<input id="chUnit" type="text" value="${escAttr(ch.unit || "")}" placeholder="гол., матчів…"></label>`}
      <label>Область дії ${scopeSelectHtml(ch, eff.scope)}</label>
      <label>Ціль ${lock ? `<span class="muted small">(для цього челенджа фіксована)</span>` : (ch.mode === A && eff.scope === "match" ? `<span class="muted small">(для «за матч» = 1 раз)</span>` : "")}<input id="chTarget" type="number" min="1" value="${eff.target}" ${lock || (ch.mode === A && eff.scope === "match") ? "disabled" : ""}></label>
      <div class="small muted">«За матч» — потрібний результат має бути в одному матчі. «За турнір» — лічильник скидається в кожному турнірі. «За весь час» — накопичується.</div></div>`;
    const foot = `<button class="btn" data-action="ch-edit-save" data-ch="${ch.id}">Зберегти</button>${ch.builtin ? `<button class="btn btn-secondary" data-action="ch-edit-reset" data-ch="${ch.id}">Скинути до стандартних</button>` : `<button class="btn btn-secondary" data-action="ch-delete" data-ch="${ch.id}">Видалити челендж</button>`}`;
    showModal(`✎ ${esc(chTitle(ch))}`, body, foot);
  }

  async function saveEditChallenge(ch) {
    const scope = document.getElementById("chScope").value;
    const target = Math.max(1, Math.floor(num(document.getElementById("chTarget").value)) || 1);
    const db = store();
    if (ch.builtin) {
      db.overrides[ch.id] = { scope, target };
    } else {
      const c = db.custom.find((x) => x.id === ch.id); if (!c) return;
      const title = document.getElementById("chTitle").value.trim();
      if (!title) return toast("Вкажи назву челенджа", "error");
      Object.assign(c, { title, icon: document.getElementById("chIcon").value.trim() || "⭐", unit: document.getElementById("chUnit").value.trim(), scope, target });
    }
    closeModals(); await afterChange(); toast("Збережено", "success");
  }

  function showNewChallenge() {
    const body = `<div class="ch-form">
      <label>Назва челенджа<input id="chTitle" type="text" placeholder="Напр.: Забити {n} голи п'ятою"></label>
      <label>Іконка (емодзі)<input id="chIcon" type="text" maxlength="4" value="⭐"></label>
      <label>Область дії <select id="chScope"><option value="tournament">За турнір</option><option value="match">За матч</option><option value="alltime">За весь час</option></select></label>
      <label>Ціль (скільки разів / голів)<input id="chTarget" type="number" min="1" value="1"></label>
      <label>Одиниця виміру<input id="chUnit" type="text" placeholder="гол., матчів…"></label>
      <div class="small muted">У назві можна писати {n} — туди підставиться ціль, і текст завжди збігатиметься з нею. Новий челендж ручний: відмічай «＋1» за кожну подію. Автоматичні челенджі додаються в каталог у коді (challenges.js).</div></div>`;
    showModal("＋ Новий челендж", body, `<button class="btn btn-success" data-action="ch-new-save">Додати</button>`);
  }

  async function saveNewChallenge() {
    const title = document.getElementById("chTitle").value.trim();
    if (!title) return toast("Вкажи назву челенджа", "error");
    store().custom.push({
      id: uid("cu"), title, icon: document.getElementById("chIcon").value.trim() || "⭐",
      scope: document.getElementById("chScope").value, target: Math.max(1, Math.floor(num(document.getElementById("chTarget").value)) || 1),
      unit: document.getElementById("chUnit").value.trim()
    });
    closeModals(); await afterChange(); toast("Челендж додано", "success");
  }

  /* Експорт для тестів / розширень */
  window.__challenges = { BUILTIN, catalog, chTitle, store, evalState, entriesOf, syncUnlocks, enumerateDone, _setCache: (c) => { cache = c; } };
})();
