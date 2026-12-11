/* ============================================================================
   «🎲 Автоматичне жеребкування» раунду + «📌 Зафіксувати жереб» (файл для FIFA 20).

   Кнопка є в кожному форматі й раунді:
     • швейцарка        — «Створення пар» раунду: пари в кожній корзині, БЕЗ повторних зустрічей
                           (якщо неможливо — мінімум повторів, з попередженням);
     • групи / ліга     — «Внесення по турах»: для туру N у кожній групі обираються матчі так, щоб кожна
                           команда грала один раз і решту турів ще можна було скласти;
     • плей-офф         — стадія: випадкові пари з тих, хто пройшов (Єдина Ліга: поп. раунд 17–32 × 33–48,
                           1/16 — 1–16 × переможці поп. раунду); повторів по можливості уникаємо;
     • подвійне вибування — раунд WB/LB: випадкові пари з кандидатів раунду.
   Перша витягнута команда пари — господар.

   Жереб спершу показується в попередньому перегляді («🎲 Ще раз» — перетягнути).
   «📌 Зафіксувати жереб»: створює пари в Конструкторі (для груп — призначає тур) і завантажує файл
   «Жереб — <раунд>.json». Його застосовує скрипт Claude outputs/fifa20_tournament.py --apply-draw
   до свіжого збереження «плей-офф на 64» → нове збереження гри з цими парами в першому раунді.
   Для раунду, де пари вже є (напр. тури Єдиної Ліги), поруч зі «Статистикою всього раунду»
   є кнопка «📌 Файл жеребу» — лише експорт наявних пар.
   ========================================================================== */
(function(){
  const I=window.rsbInternals;
  if(!I){ console.warn("rounddraw.js: roundstats.js не завантажено"); return; }
  const ST={kind:null,key:null,group:null,draw:null};

  /* ---------- допоміжне ---------- */
  const tn=id=>getTeam(id)?.name||"—";
  const coin=()=>Math.random()<0.5;
  const played=(a,b,t)=>teamsPlayedInTournament(a,b,t);
  /* Паросполучення без повторів (бектрекінг із випадковим порядком), інакше — мінімум повторів */
  function pairUp(ids,t,ok=()=>true){
    /* Захист від зависання: якщо якійсь команді немає з ким грати без повтору — одразу до запасного варіанту;
       ліміт кроків перебору на спробу. */
    const pl=new Map(); const pk=(x,y)=>x<y?x+"|"+y:y+"|"+x;
    const can=(a,b)=>{ const k=pk(a,b); if(!pl.has(k)) pl.set(k,!played(a,b,t)&&ok(a,b)); return pl.get(k); };
    const feasible=!ids.some(a=>ids.every(b=>b===a||!can(a,b)));
    for(let attempt=0;feasible&&attempt<250;attempt++){
      const sh=shuffleArray([...ids]); let steps=0;
      const bt=rest=>{
        if(rest.length<2) return [];
        const a=rest[0],tail=rest.slice(1);
        for(let i=0;i<tail.length;i++){
          const b=tail[i]; if(!can(a,b)) continue;
          if(++steps>20000) return null;
          const sub=bt(tail.slice(0,i).concat(tail.slice(i+1))); if(sub) return [[a,b],...sub];
        }
        return null;
      };
      const r=bt(sh); if(r) return {pairs:r,repeats:0};
    }
    const rem=shuffleArray([...ids]),pairs=[];let repeats=0;
    while(rem.length>1){
      const a=rem.shift(); let i=rem.findIndex(b=>!played(a,b,t)&&ok(a,b)); if(i<0){ i=rem.findIndex(b=>ok(a,b)); if(i<0) i=0; repeats++; }
      pairs.push([a,rem.splice(i,1)[0]]);
    }
    return {pairs,repeats};
  }
  const orient=([a,b])=>coin()?[a,b]:[b,a];            // хто перший витягнутий — господар

  /* ---------- жеребкування за форматами (без змін даних) ---------- */
  function drawSwiss(n){
    const t=currentTournament(), r=getRound(n);
    if(!r||r.status!=="open") throw new Error("Раунд не відкритий.");
    const used=new Set(r.matches.flatMap(m=>[m.team1,m.team2]));
    const pairs=[],warns=[],met=[];
    swissRoundConfigFor(t)[n].filter(c=>c.playable).forEach(c=>{
      const pool=teamsInBasket(c.key).filter(x=>!used.has(x.id)).map(x=>x.id);
      if(pool.length<2) return;
      /* пари команд з однієї корзини, які вже грали між собою (щоб бачити обмеження жеребу) */
      for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++) if(played(pool[i],pool[j],t)) met.push({basket:c.label,a:pool[i],b:pool[j]});
      const res=pairUp(pool,t);
      res.pairs.forEach(p=>{ const [h,a]=orient(p); pairs.push({home:h,away:a,basket:c.key,note:c.label}); });
      if(res.repeats) warns.push(`${c.label}: уникнути повторних зустрічей не вдалося (${res.repeats})`);
      if(pool.length%2) warns.push(`${c.label}: непарна кількість команд — одна без пари`);
    });
    if(!pairs.length) throw new Error("Немає вільних команд для жеребкування в цьому раунді.");
    return {pairs,warns,met,existing:r.matches.length};
  }

  function playoffCandidates(t,key){
    const order=playoffRoundsFor(t).map(x=>x.key), first=order[0];
    const sf=()=>t.playoffs.matches.filter(m=>m.roundKey==="sf"&&m.status==="complete");
    let c;
    if(isUL(t)&&(key==="prelim"||key==="r16")) c=ulPairCandidates(t,key);
    else if(key===first) c=t.teams.filter(x=>x.status==="qualified");
    else if(key==="third") c=sf().map(m=>getTeam(m.winner===m.team1?m.team2:m.team1));
    else if(key==="final"&&order.includes("sf")) c=sf().map(m=>getTeam(m.winner));
    else { const prev=order[order.indexOf(key)-1]; c=t.playoffs.matches.filter(m=>m.roundKey===prev&&m.status==="complete").map(m=>getTeam(m.winner)); }
    const used=new Set(t.playoffs.matches.filter(m=>m.roundKey===key).flatMap(m=>[m.team1,m.team2]));
    return c.filter(Boolean).filter(x=>!used.has(x.id)).map(x=>x.id);
  }
  function drawPlayoff(key){
    const t=currentTournament();
    if(isDoubleElim(t)) return drawDoubleElim(key);
    if(t.playoffs.status!=="open") throw new Error("Плей-офф ще не відкритий.");
    if(!playoffRoundCanOpen(key)) throw new Error("Цю стадію ще не можна проводити — заверши попередню.");
    const existing=t.playoffs.matches.filter(m=>m.roundKey===key).length;
    const need=expectedPlayoffMatches(key)-existing;
    if(need<=0) throw new Error("Усі пари цієї стадії вже створені.");
    const cand=playoffCandidates(t,key), warns=[]; let res;
    let place=null;
    if(isUL(t)&&(key==="prelim"||key==="r16")){
      // Єдина Ліга: поп. раунд 17–32 × 33–48; 1/16 — 1–16 × переможці поп. раунду
      const top=new Set(key==="prelim"?ulPrelimIds(t).slice(0,16):ulDirectIds(t));
      res=pairUp(cand,t,(a,b)=>top.has(a)!==top.has(b));
    } else if(isGroupLike(t)&&!isLeague(t)&&key===playoffRoundsFor(t)[0].key){
      /* Перший раунд після групового етапу: команди з однієї групи не зустрічаються;
         при 2 кваліфікантах з групи — лише 1-ше місце проти 2-го. */
      place=new Map();
      t.groups.forEach(g=>groupStandings(g,t).forEach((row,i)=>place.set(row.id,{group:g.key,pos:i+1})));
      const twoPerGroup=qualifiersPerGroup(t)===2;
      const ok=(a,b)=>{ const pa=place.get(a), pb=place.get(b); if(!pa||!pb) return true;
        return pa.group!==pb.group&&(!twoPerGroup||pa.pos!==pb.pos); };
      res=pairUp(cand,t,ok);
      const bad=res.pairs.filter(([a,b])=>!ok(a,b)).length;
      if(bad) warns.push(`Не вдалося дотриматися правил груп для ${bad} пар(и) — перевір кваліфікантів`);
    } else res=pairUp(cand,t);
    const lbl=id=>{ const x=place&&place.get(id); return x?`${x.pos}${x.group}`:""; };
    const pairs=res.pairs.slice(0,need).map(p=>{ const [h,a]=orient(p); return place?{home:h,away:a,note:`${lbl(h)} — ${lbl(a)}`}:{home:h,away:a}; });
    if(res.repeats) warns.push(`Уникнути повторних зустрічей не вдалося (${res.repeats})`);
    if(pairs.length<need) warns.push(`Кандидатів вистачило лише на ${pairs.length} з ${need} пар`);
    if(!pairs.length) throw new Error("Немає кандидатів для жеребкування.");
    return {pairs,warns,existing};
  }
  function drawDoubleElim(key){
    const t=currentTournament();
    if(!deRoundCanOpen(t,key)) throw new Error("Цей раунд ще не можна проводити.");
    const existing=deMatchesFor(t,key).length, need=deExpectedMatches(t,key)-existing;
    if(need<=0) throw new Error("Усі пари цього раунду вже створені.");
    const used=new Set(deMatchesFor(t,key).flatMap(m=>[m.team1,m.team2]));
    const cand=deCandidatesFor(t,key).filter(x=>!used.has(x.id)).map(x=>x.id);
    const res=pairUp(cand,t), warns=[];
    const pairs=res.pairs.slice(0,need).map(p=>{ const [h,a]=orient(p); return {home:h,away:a}; });
    if(res.repeats) warns.push(`Уникнути повторних зустрічей не вдалося (${res.repeats})`);
    if(!pairs.length) throw new Error("Немає кандидатів для жеребкування.");
    return {pairs,warns,existing};
  }

  /* Групи/ліга: повний розклад усіх нерозподілених матчів по турах (з урахуванням уже призначених),
     щоб гарантувати, що після туру N решту турів ще можна скласти; беремо з нього лише тур N. */
  function scheduleGroup(g,t,n){
    const max=groupMaxTours(g,t);
    const occ=Array.from({length:max+1},()=>new Set());
    g.matches.forEach(m=>{ if(m.tour){ occ[m.tour].add(m.team1); occ[m.tour].add(m.team2); } });
    const U=shuffleArray(g.matches.filter(m=>!m.tour));
    const asg=new Map(); let nodes=0;
    const free=(m,k)=>!(k===n&&m.status==="complete")&&!occ[k].has(m.team1)&&!occ[k].has(m.team2);  // зіграний матч у новий тур не йде
    const bt=()=>{
      if(++nodes>200000) return false;
      let best=null,opts=null;
      for(const m of U){ if(asg.has(m.id)) continue; const o=[]; for(let k=1;k<=max;k++) if(free(m,k)) o.push(k); if(!best||o.length<opts.length){ best=m; opts=o; if(!o.length) break; } }
      if(!best) return true;
      if(!opts.length) return false;
      for(const k of shuffleArray(opts)){
        asg.set(best.id,k); occ[k].add(best.team1); occ[k].add(best.team2);
        if(bt()) return true;
        asg.delete(best.id); occ[k].delete(best.team1); occ[k].delete(best.team2);
      }
      return false;
    };
    for(let attempt=0;attempt<5;attempt++){ nodes=0; asg.clear(); occ.forEach((s,k)=>{ s.clear(); }); g.matches.forEach(m=>{ if(m.tour){ occ[m.tour].add(m.team1); occ[m.tour].add(m.team2); } }); if(bt()) return {ok:true,matches:U.filter(m=>asg.get(m.id)===n)}; }
    // запасний варіант: максимальне паросполучення лише для туру N
    const used=new Set(occ[n]), out=[];
    shuffleArray(U.slice()).forEach(m=>{ if(m.status!=="complete"&&!used.has(m.team1)&&!used.has(m.team2)){ out.push(m); used.add(m.team1); used.add(m.team2); } });
    return {ok:false,matches:out};
  }
  function drawGroupTour(n){
    const t=currentTournament();
    if(isUL(t)) throw new Error("Тури Єдиної Ліги визначає її жеребкування («Корзини та жеребкування»). Для гри скористайся «📌 Файл жеребу».");
    const pairs=[],warns=[]; let existing=0;
    t.groups.forEach(g=>{
      existing+=g.matches.filter(m=>m.tour===n).length;
      const res=scheduleGroup(g,t,n);
      if(!res.ok) warns.push(`${isLeague(t)?"Ліга":`Група ${g.key}`}: повний розклад решти турів скласти не вдалося — тур ${n} заповнено як вийшло`);
      res.matches.forEach(m=>{ const flip=!isDoubleRoundGroups(t)&&coin(); pairs.push({home:flip?m.team2:m.team1,away:flip?m.team1:m.team2,matchId:m.id,groupKey:g.key,note:t.groups.length>1?`Група ${g.key}`:""}); });
    });
    if(!pairs.length) throw new Error(`У турі ${n} немає вільних матчів для жеребкування (усі вже розподілені).`);
    return {pairs,warns,existing};
  }

  function runDraw(){
    const {kind,key}=ST;
    if(kind==="swiss") return drawSwiss(Number(key));
    if(kind==="playoff") return drawPlayoff(key);
    if(kind==="group") return drawGroupTour(Number(key));
    throw new Error("Невідомий тип раунду.");
  }

  /* ---------- фіксація ---------- */
  const blank=()=>({winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});
  async function commit(){
    const t=currentTournament(), {kind,key}=ST, d=ST.draw;
    if(kind==="swiss"){
      const r=getRound(Number(key));
      d.pairs.forEach(p=>r.matches.push({id:uid("m"),basket:p.basket,team1:p.home,team2:p.away,...blank()}));
    } else if(kind==="playoff"&&isDoubleElim(t)){
      const {wb,lb}=doubleElimStructureFor(t); const label=(wb.find(r=>r.key===key)||lb.find(r=>r.key===key))?.label||key;
      d.pairs.forEach(p=>t.playoffs.matches.push({id:uid("dem"),roundKey:key,label,team1:p.home,team2:p.away,...blank()}));
    } else if(kind==="playoff"){
      const label=playoffRoundsFor(t).find(x=>x.key===key)?.label||key;
      d.pairs.forEach(p=>t.playoffs.matches.push({id:uid("pfm"),roundKey:key,label,team1:p.home,team2:p.away,...blank()}));
    } else if(kind==="group"){
      const n=Number(key);
      d.pairs.forEach(p=>{
        const g=getGroup(p.groupKey), m=g?.matches.find(x=>x.id===p.matchId); if(!m) return;
        if(m.team1!==p.home){   // господар — перша витягнута команда (матч ще не зіграний)
          [m.team1,m.team2]=[m.team2,m.team1];
          [m.playerStats1,m.playerStats2]=[m.playerStats2,m.playerStats1];
          [m.yellow1,m.yellow2]=[m.yellow2,m.yellow1]; [m.red1,m.red2]=[m.red2,m.red1];
        }
        m.tour=n;
      });
    }
    await persist();
    document.querySelector(".modal-backdrop")?.remove();
    render();
    const out=exportDraw(kind,key,ST.group);
    toast(`Жереб зафіксовано: пар ${d.pairs.length}. Файл «${out}» завантажено — застосуй його скриптом до шаблону.`,"success");
  }

  /* ---------- файл жеребу ---------- */
  function exportDraw(kind,key,group){
    const t=currentTournament(); const sc=I.buildScope(kind,key,group);
    if(!sc||!sc.items.length){ toast("У цьому раунді ще немає пар.","error"); return null; }
    const pairs=sc.items.map(it=>({home:tn(it.m.team1),away:tn(it.m.team2)}));
    const label=sc.label;
    /* менеджери: «назва команди -> менеджер» для команд цього жеребу (майстер раунду сам позначить керовані команди) */
    const managers={};
    sc.items.forEach(it=>[it.m.team1,it.m.team2].forEach(id=>{ const mg=(typeof teamManagerName==="function")?teamManagerName(id,t):""; if(mg) managers[tn(id)]=mg; }));
    const data={format:"constructor-draw-v1",tournament:t.name||"",round:label,kind,key:String(key),createdAt:new Date().toISOString(),pairs,managers};
    const file=`Жереб — ${label}.json`.replace(/[\\/:*?"<>|]/g,"_");
    try{
      const blob=new Blob([JSON.stringify(data,null,1)],{type:"application/json"});
      const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=file;
      document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },500);
    }catch(e){ console.error(e); toast("Не вдалось завантажити файл жеребу.","error"); }
    return file;
  }

  /* ---------- інтерфейс ---------- */
  /* Пари з однієї корзини, що вже грали між собою (лише для швейцарки) */
  function metHtml(d){
    if(!d.met) return "";
    if(!d.met.length) return `<div class="notice success" style="margin-top:8px">У жодній корзині немає команд, які вже грали між собою.</div>`;
    const by=new Map(); d.met.forEach(x=>{ if(!by.has(x.basket)) by.set(x.basket,[]); by.get(x.basket).push(x); });
    const t=currentTournament();
    const body=[...by.entries()].map(([b,list])=>`<tr><td><strong>${esc(b)}</strong></td><td>${list.map(x=>`${esc(tn(x.a))} — ${esc(tn(x.b))}`).join("<br>")}</td></tr>`).join("");
    return `<details class="notice warn" style="margin-top:8px" open><summary><strong>Вже грали між собою в одній корзині: ${d.met.length}</strong> (жереб їх уникає)</summary><div class="table-wrap" style="margin-top:6px"><table class="rsb-table"><thead><tr><th>Корзина</th><th>Пари</th></tr></thead><tbody>${body}</tbody></table></div></details>`;
  }
  function view(){
    const d=ST.draw;
    const rows=d.pairs.map((p,i)=>`<tr><td class="small muted">${i+1}</td><td><strong data-crest="${escAttr(tn(p.home))}">${esc(tn(p.home))}</strong> <span class="small muted">(господар)</span></td><td>—</td><td data-crest="${escAttr(tn(p.away))}">${esc(tn(p.away))}</td><td class="small muted">${esc(p.note||"")}${played(p.home,p.away,currentTournament())?` <span class="rsb-warn">повтор</span>`:""}</td></tr>`).join("");
    return `<div class="notice">Пар у жеребі: <strong>${d.pairs.length}</strong>${d.existing?` · уже створених пар у раунді: ${d.existing} (залишаться)`:""}. Перша витягнута команда — господар.</div>
${d.warns.length?`<div class="notice warn" style="margin-top:8px">${d.warns.map(esc).join("<br>")}</div>`:""}
${metHtml(d)}
${window.FBSusp?FBSusp.drawHtml(d.pairs.flatMap(p=>[p.home,p.away])):""}
<div class="table-wrap" style="margin-top:10px"><table class="rsb-table"><thead><tr><th>#</th><th>Господарі</th><th></th><th>Гості</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="small muted" style="margin:8px 0">«Зафіксувати жереб» створить ці пари в Конструкторі й завантажить файл жеребу для гри (далі: «▶ Панель запуску» → вкладка «🎲 Сейв гри із жеребу» → «Огляд…» і обрати цей файл).</p>
<div class="actions" style="margin-top:10px"><button type="button" class="btn btn-secondary" id="rdAgain">🎲 Ще раз</button><button type="button" class="btn btn-success" id="rdFix">📌 Зафіксувати жереб</button></div>`;
  }
  function paint(){
    const body=document.querySelector(".modal-backdrop .modal-body"); if(!body) return;
    body.innerHTML=view();
    body.querySelector("#rdAgain").onclick=()=>{ try{ ST.draw=runDraw(); paint(); }catch(err){ toast(err.message,"error"); } };
    body.querySelector("#rdFix").onclick=async ev=>{ ev.target.disabled=true; try{ await commit(); }catch(err){ console.error(err); toast(err.message||"Помилка","error"); ev.target.disabled=false; } };
  }
  function open(kind,key,group){
    Object.assign(ST,{kind,key,group});
    try{ ST.draw=runDraw(); }catch(err){ toast(err.message,"error"); return; }
    I.ensureStyles();
    const t=currentTournament();
    const deLabel=()=>{ const {wb,lb}=doubleElimStructureFor(t); return (wb.find(r=>r.key===key)||lb.find(r=>r.key===key))?.label; };
    const title=kind==="swiss"?`Round ${key}`:kind==="group"?`Тур ${key}`:((isDoubleElim(t)?deLabel():playoffRoundsFor(t).find(x=>x.key===key)?.label)||key);
    showModal(`🎲 Автоматичне жеребкування — ${esc(title)}`,`<div></div>`);
    document.querySelector(".modal-backdrop .modal")?.classList.add("rsb-modal");
    paint();
  }

  const drawBtn=(kind,key,group)=>`<button type="button" class="btn btn-small btn-success" data-action="rsb-draw-open" data-kind="${kind}" data-key="${escAttr(key)}" ${group?`data-group="${escAttr(group)}"`:""} title="Автоматичне жеребкування раунду за правилами формату, з попереднім переглядом і фіксацією для FIFA 20">🎲 Автоматичне жеребкування</button>`;
  const exportBtn=(kind,key,group)=>`<button type="button" class="btn btn-small btn-secondary" data-action="rsb-draw-export" data-kind="${kind}" data-key="${escAttr(key)}" ${group?`data-group="${escAttr(group)}"`:""} title="Завантажити файл жеребу (наявні пари раунду) для створення збереження FIFA 20">📌 Файл жеребу</button>`;

  /* ---------- підключення до існуючих екранів (без змін app.js) ---------- */
  const wrap=(name,fn)=>{ const orig=window[name]; if(typeof orig!=="function") return; window[name]=function(...a){ return fn(orig.apply(this,a),...a); }; };
  // швейцарка: блок «Створення пар»
  wrap("renderPairCreator",(html,n)=>{ const r=getRound(n); return r&&r.status==="open"?`${html}<div class="actions" style="margin-top:10px">${drawBtn("swiss",n)}</div>`:html; });
  // плей-офф: форма додавання пари стадії
  wrap("renderPlayoffPairCreator",(html,key)=>{ const t=currentTournament(); const ok=t.playoffs.status==="open"&&playoffRoundCanOpen(key); return ok?`${html}<div class="actions" style="margin-top:8px">${drawBtn("playoff",key)}</div>`:html; });
  // подвійне вибування
  wrap("renderDoubleElimPairCreator",(html,key)=>`${html}<div class="actions" style="margin-top:8px">${drawBtn("playoff",key)}</div>`);
  // групи / ліга: «Внесення по турах»
  wrap("renderGroupsEntry",(html,t)=>{
    const tour=app.groupsEntryTour; if(isUL(t)||tour==="none"||!Number.isFinite(Number(tour))) return html;
    const n=Number(tour), hasFree=t.groups.some(g=>g.matches.some(m=>!m.tour));
    return hasFree?`<div class="actions" style="margin:0 0 10px">${drawBtn("group",n)}<span class="small muted">тур ${n} для всіх груп</span></div>${html}`:html;
  });
  // «📌 Файл жеребу» поруч зі «Статистикою/Результатами всього раунду» (там, де пари вже є)
  const origBtn=window.rsbButtonHtml, origHandle=window.rsbHandle;
  window.rsbButtonHtml=function(kind,key,group){ return (origBtn?origBtn(kind,key,group):"")+" "+exportBtn(kind,key,kind==="group"?null:group); };
  window.rsbHandle=function(el,a){
    if(a==="rsb-draw-open") return open(el.dataset.kind,el.dataset.key,el.dataset.group||null);
    if(a==="rsb-draw-export"){ exportDraw(el.dataset.kind,el.dataset.key,el.dataset.group||null); return; }
    return origHandle?origHandle(el,a):undefined;
  };
})();
