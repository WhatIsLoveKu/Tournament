/* ============================================================================
   Імена футболістів: повне ім'я + псевдоніми (ігрові короткі імена) і об'єднання дублів.

   Футболіст зберігається з повним ім'ям (footballer.name) і списком псевдонімів
   (footballer.aliases = ["Barrios", "P. Barrios", …]). Пошук за іменем (вставка статистики
   раунду чи матчу, створення футболіста) перевіряє і ім'я, і псевдоніми.

   Нове ім'я з таблиці, якого ще немає в базі, автоматично прив'язується до наявного
   футболіста, якщо:
     • воно є «хвостом» повного імені (Barrios → Pablo Barrios, De Gea → David De Gea)
       або формою з ініціалом (M. Casadó → Marc Casadó), чи навпаки;
     • цей футболіст уже грав за ту саму команду;
     • такий кандидат один (для однофамільців — з урахуванням позиції).
   Тоді коротке ім'я додається в псевдоніми, а в базі лишається повне.

   «🔗 Дублі футболістів» (сторінка «Футболісти»): знайдені пари дублів з об'єднанням
   одним кліком, ручне об'єднання будь-яких двох (напр. Vitinha + Vítor Ferreira) і
   додавання псевдоніма без об'єднання.
   ========================================================================== */
(function(){
  const CHAR_MAP={"ø":"o","ł":"l","đ":"d","ß":"ss","æ":"ae","œ":"oe","ı":"i","ð":"d","þ":"th"};
  const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()
    .replace(/[øłđßæœıðþ]/g,c=>CHAR_MAP[c]||c).replace(/[^a-z0-9а-яіїєґё]+/g," ").trim().replace(/\s+/g," ");
  const fbs=()=>app.database.footballers;
  const namesOf=f=>[f.name,...(f.aliases||[])];

  /* «коротке» ім'я відповідає «довгому»: хвіст слів або ініціал + хвіст */
  function shortOf(shortName,longName){
    const s=norm(shortName).split(" "), l=norm(longName).split(" ");
    if(!s[0]||s.length>=l.length+(s[0].length===1?1:0)) return false;
    if(s[0].length===1){ // «M. Casadó» / «R.Gomes»
      const rest=s.slice(1); if(!rest.length||rest.length>=l.length) return false;
      return l[0][0]===s[0]&&rest.join(" ")===l.slice(l.length-rest.length).join(" ");
    }
    if(s.length>=l.length) return false;
    return s.join(" ")===l.slice(l.length-s.length).join(" ");
  }
  const related=(a,b)=>shortOf(a,b)||shortOf(b,a);

  /* історія: за які команди (нормалізована назва) і в яких матчах грав кожен футболіст */
  function history(){
    const teams=new Map(), matches=new Map(), natTeams=new Map();
    const tn=new Map(); app.database.teams.forEach(t=>tn.set(t.id,t.name));
    app.database.tournaments.forEach(t=>{
      (t.teams||[]).forEach(x=>{ if(!tn.has(x.id)) tn.set(x.id,x.name); });
      const nat=typeof tournamentTeamType==="function"&&tournamentTeamType(t)==="national";
      forEachMatchOfTournament(t,m=>[1,2].forEach(s=>(m[`playerStats${s}`]||[]).forEach(p=>{
        if(!p.fid) return;
        if(!teams.has(p.fid)){ teams.set(p.fid,new Set()); matches.set(p.fid,new Set()); }
        teams.get(p.fid).add(norm(tn.get(m[`team${s}`])||"")); matches.get(p.fid).add(m.id);
        if(nat){ if(!natTeams.has(p.fid)) natTeams.set(p.fid,new Set()); natTeams.get(p.fid).add(norm(tn.get(m[`team${s}`])||"")); }
      })));
      Object.keys(t.groupStats||{}).forEach(tid=>(t.groupStats[tid]||[]).forEach(p=>{
        if(!p||!p.fid) return; if(!teams.has(p.fid)){ teams.set(p.fid,new Set()); matches.set(p.fid,new Set()); }
        teams.get(p.fid).add(norm(tn.get(tid)||""));
      }));
    });
    return {teams,matches,natTeams};
  }

  /* точний пошук: ім'я або псевдонім (без регістру), потім нормалізований (без діакритики) */
  /* pid (FIFA ID), якщо відомий: футболіст з іншим збереженим FIFA ID — інша людина */
  function findFootballerByName(name,pid){
    const n=String(name||"").trim(); if(!n) return null;
    const lo=n.toLowerCase();
    const list=pid?fbs().filter(x=>!(x.fifaId&&String(x.fifaId)!==String(pid))):fbs();
    let f=list.find(x=>x.name.toLowerCase()===lo); if(f) return f;
    f=list.find(x=>(x.aliases||[]).some(a=>a.toLowerCase()===lo)); if(f) return f;
    const nn=norm(n);
    return list.find(x=>namesOf(x).some(a=>norm(a)===nn))||null;
  }
  /* знайти або створити (з урахуванням FIFA ID) */
  function getOrCreate(name,pos,pid){
    const n=String(name||"").trim(); if(!n) throw new Error("Вкажи ім'я футболіста.");
    let f=findFootballerByName(n,pid);
    if(!f){ f={id:uid("fb"),name:n,pos:pos||"ST",aliases:[]}; fbs().push(f); }
    if(pid&&!f.fifaId) f.fifaId=String(pid);
    return f;
  }

  /* пошук для вставки таблиці: точний або автоприв'язка за командою.
     → {f, how:"exact"|"auto", alias, hint:[імена кандидатів, якщо не вдалося однозначно]} */
  let _hist=null;
  /* national — вставка в турнірі збірних: клубна історія не важлива; важливо лише, за яку збірну гравець уже грав. */
  function resolve(name,teamName,pos,hist,pid,national){
    if(pid){ const byId=fbs().find(x=>x.fifaId&&String(x.fifaId)===String(pid)); if(byId) return {f:byId,how:"id",alias:namesOf(byId).some(a=>a.toLowerCase()===String(name).trim().toLowerCase())?null:String(name).trim()}; }
    const f=findFootballerByName(name,pid); if(f) return {f,how:"exact"};
    const h=hist||_hist||(_hist=history());
    const cands=fbs().filter(x=>namesOf(x).some(a=>related(name,a))&&!(pid&&x.fifaId&&String(x.fifaId)!==String(pid)));
    if(!cands.length) return {f:null};
    const tk=norm(teamName||"");
    let pool=tk?cands.filter(x=>h.teams.get(x.id)?.has(tk)):[];
    if(pool.length>1&&pos) pool=pool.filter(x=>x.pos===pos);
    if(pool.length===1) return {f:pool[0],how:"auto",alias:String(name).trim()};
    if(!pool.length&&national){
      /* перший матч за збірну: кандидат, який ще не грав за ІНШУ збірну, — без попередження про «трансфер» */
      const fresh=cands.filter(x=>!(h.natTeams&&h.natTeams.get(x.id)&&[...h.natTeams.get(x.id)].some(n=>n!==tk)));
      const one=fresh.length>1&&pos?fresh.filter(x=>x.pos===pos):fresh;
      if(one.length===1&&(pid||pos&&one[0].pos===pos)) return {f:one[0],how:"auto",alias:String(name).trim(),firstCap:true};
    }
    /* трансфер: за нову команду ще не грав — лише якщо відомий FIFA ID, кандидат один і позиція та сама */
    if(!pool.length&&pid&&pos&&!national){ const one=cands.filter(x=>!x.fifaId&&x.pos===pos); if(one.length===1) return {f:one[0],how:"auto",transfer:true,alias:String(name).trim()}; }
    return {f:null,hint:cands.map(x=>x.name)};
  }
  function resetCache(){ _hist=null; }

  /* додати псевдонім; якщо нове ім'я довше за поточне — воно стає основним */
  function addAlias(f,name){
    const n=String(name||"").trim(); if(!n) return;
    let main=f.name, list=[...(f.aliases||[])];
    if(shortOf(main,n)){ list.push(main); main=n; } else list.push(n);
    const seen=new Set([main.toLowerCase()]);
    f.aliases=list.filter(a=>{ const k=a.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; });
    f.name=main;
  }

  /* об'єднати dup → keep: уся статистика переходить до keep, ім'я dup стає псевдонімом */
  function mergeFootballers(keepId,dupId){
    if(keepId===dupId) return {dropped:0};
    const keep=getFootballer(keepId), dup=getFootballer(dupId); if(!keep||!dup) return {dropped:0};
    let dropped=0;
    const fix=list=>{ if(!list) return list; const has=list.some(s=>s.fid===keepId);
      return list.filter(s=>{ if(s.fid!==dupId) return true; if(has){ dropped++; return false; } s.fid=keepId; return true; }); };
    app.database.tournaments.forEach(t=>{
      forEachMatchOfTournament(t,m=>{ m.playerStats1=fix(m.playerStats1); m.playerStats2=fix(m.playerStats2); });
      Object.keys(t.groupStats||{}).forEach(k=>{ t.groupStats[k]=fix(t.groupStats[k]); });
    });
    [dup.name,...(dup.aliases||[])].forEach(a=>addAlias(keep,a));
    if(dup.pos&&!keep.pos) keep.pos=dup.pos;
    if(dup.fifaId&&!keep.fifaId) keep.fifaId=dup.fifaId;
    app.database.footballers=fbs().filter(f=>f.id!==dupId);
    if(app.selectedFootballerId===dupId) app.selectedFootballerId=keepId;
    resetCache();
    return {dropped};
  }

  /* пари-кандидати в дублі: схожі імена, спільна команда, ніколи не грали в одному матчі */
  function findDuplicatePairs(){
    const h=history(), list=fbs(), out=[];
    const byLast=new Map();
    list.forEach(f=>namesOf(f).forEach(a=>{ const w=norm(a).split(" ").pop(); if(!w) return;
      if(!byLast.has(w)) byLast.set(w,new Set()); byLast.get(w).add(f); }));
    const seen=new Set();
    byLast.forEach(set=>{
      const arr=[...set];
      for(let i=0;i<arr.length;i++) for(let j=i+1;j<arr.length;j++){
        const a=arr[i], b=arr[j], key=[a.id,b.id].sort().join("|"); if(seen.has(key)) continue; seen.add(key);
        if(!namesOf(a).some(x=>namesOf(b).some(y=>related(x,y)))) continue;
        const ta=h.teams.get(a.id)||new Set(), tb=h.teams.get(b.id)||new Set();
        const common=[...ta].filter(x=>tb.has(x)); if(!common.length) continue;
        const ma=h.matches.get(a.id)||new Set(), mb=h.matches.get(b.id)||new Set();
        if([...ma].some(x=>mb.has(x))) continue;
        const [keep,dup]=norm(a.name).length>=norm(b.name).length?[a,b]:[b,a];
        out.push({keep,dup,samePos:a.pos===b.pos,appsKeep:ma.size,appsDup:mb.size});
      }
    });
    /* однаковий FIFA ID — однозначно та сама людина */
    const byFid=new Map();
    list.forEach(f=>{ if(f.fifaId!=null&&f.fifaId!==""){ const k=String(f.fifaId); if(!byFid.has(k)) byFid.set(k,[]); byFid.get(k).push(f); } });
    byFid.forEach(arr=>{ for(let i=1;i<arr.length;i++){ const a=arr[0], b=arr[i], key=[a.id,b.id].sort().join("|"); if(seen.has(key)) continue; seen.add(key);
      const ma=h.matches.get(a.id)||new Set(), mb=h.matches.get(b.id)||new Set();
      const [keep,dup]=norm(a.name).length>=norm(b.name).length?[a,b]:[b,a];
      out.push({keep,dup,samePos:a.pos===b.pos,appsKeep:(keep===a?ma:mb).size,appsDup:(keep===a?mb:ma).size,sameId:true}); } });
    /* коротке ім'я, яке підходить кільком «довгим» з тієї ж команди (Bueno: Hugo/Santiago) — не відмічати */
    const cnt=new Map(); out.forEach(p=>cnt.set(p.dup.id,(cnt.get(p.dup.id)||0)+1));
    out.forEach(p=>{ p.ambiguous=!p.sameId&&cnt.get(p.dup.id)>1; p.checked=p.sameId||(!p.ambiguous&&p.samePos); });
    return out.sort((x,y)=>(y.sameId?1:0)-(x.sameId?1:0)||x.keep.name.localeCompare(y.keep.name));
  }

  /* ---------- FIFA ID з файлу (Claude outputs/«FIFA ID — з таблиць раундів.json») ----------
     Запис: {name, club, fifaId}. Футболіст шукається за ім'ям/псевдонімом; якщо таких кілька — за клубом,
     за який він грав. ID записується лише однозначному футболісту без іншого ID; конфлікти — у звіт. */
  function planFifaIds(entries){
    const h=history(), byId=new Map();
    fbs().forEach(f=>{ if(f.fifaId!=null&&f.fifaId!=="") byId.set(String(f.fifaId),f); });
    const groups=new Map();
    entries.forEach(e=>{ const k=String(e.fifaId); if(!groups.has(k)) groups.set(k,{names:new Set(),clubs:new Set()}); groups.get(k).names.add(e.name); groups.get(k).clubs.add(e.club); });
    const plan=[],already=[],notFound=[],ambiguous=[],conflict=[],clash=[];
    const taken=new Map(), usedF=new Set();
    groups.forEach((g,id)=>{
      let cands=new Set();
      g.names.forEach(n=>{ const nn=norm(n); fbs().forEach(f=>{ if(namesOf(f).some(a=>norm(a)===nn)) cands.add(f); }); });
      cands=[...cands];
      if(cands.length>1){ const cl=[...g.clubs].map(norm); const byClub=cands.filter(f=>cl.some(c=>h.teams.get(f.id)?.has(c))); if(byClub.length) cands=byClub; }
      const label=[...g.names].join(" / ");
      if(!cands.length){ notFound.push(label); return; }
      if(cands.length>1){ ambiguous.push(label+": "+cands.map(f=>f.name).join(", ")); return; }
      const f=cands[0];
      if(f.fifaId!=null&&f.fifaId!==""){ if(String(f.fifaId)===id) already.push(f.name); else conflict.push(f.name+": у базі "+f.fifaId+", у файлі "+id); return; }
      const other=byId.get(id)||taken.get(id);
      if(other&&other.id!==f.id){ clash.push(f.name+" ↔ "+other.name+" (FIFA ID "+id+") — схоже, дубль"); return; }
      if(usedF.has(f.id)){ conflict.push(f.name+": у файлі кілька різних ID"); return; }
      taken.set(id,f); usedF.add(f.id); plan.push({f,id});
    });
    return {plan,already,notFound,ambiguous,conflict,clash};
  }
  function fifaIdImport(){
    const inp=document.createElement("input"); inp.type="file"; inp.accept=".json,application/json";
    inp.onchange=()=>{
      const file=inp.files&&inp.files[0]; if(!file) return;
      const rd=new FileReader();
      rd.onload=()=>{
        let data; try{ data=JSON.parse(rd.result); }catch(e){ toast("Файл не є JSON.","error"); return; }
        if(data.format!=="fifa-player-ids-v1"||!Array.isArray(data.entries)){ toast("Це не файл FIFA ID (fifa-player-ids-v1).","error"); return; }
        UI.idPlan=planFifaIds(data.entries); UI.idSource=data.source||file.name; paint();
      };
      rd.readAsText(file,"utf-8");
    };
    inp.click();
  }
  function listBlock(title,arr,cls){
    if(!arr.length) return "";
    return '<details class="fbn-details"><summary class="'+(cls||"")+'">'+title+' ('+arr.length+')</summary><ul>'+
      arr.slice(0,400).map(x=>'<li>'+esc(x)+'</li>').join("")+(arr.length>400?'<li>… ще '+(arr.length-400)+'</li>':'')+'</ul></details>';
  }
  function idSection(){
    const total=fbs().length, withId=fbs().filter(f=>f.fifaId!=null&&f.fifaId!=="").length;
    const P=UI.idPlan;
    let plan="";
    if(P){
      plan='<div class="notice" style="margin-top:8px">Файл: '+esc(UI.idSource||"")+'. Буде записано ID: <strong>'+P.plan.length+'</strong> · уже мають цей ID: '+P.already.length+
        ' · не знайдено в базі: '+P.notFound.length+' · неоднозначно: '+P.ambiguous.length+' · конфлікти: '+(P.conflict.length+P.clash.length)+'</div>'+
        listBlock("✅ Буде записано",P.plan.map(x=>x.f.name+" → "+x.id))+
        listBlock("⚠ Той самий ID у двох футболістів — ймовірні дублі (ID не записано)",P.clash,"fbn-warn")+
        listBlock("⚠ Конфлікти (ID не записано)",P.conflict,"fbn-warn")+
        listBlock("❔ Кілька футболістів з таким ім'ям (ID не записано)",P.ambiguous)+
        listBlock("— Немає в базі Конструктора",P.notFound)+
        '<label class="small" style="display:flex;gap:6px;align-items:center;margin:8px 0"><input type="checkbox" id="fbnIdBackup" checked> Перед записом завантажити резервну копію бази</label>'+
        '<div class="actions"><button type="button" class="btn btn-success" id="fbnIdApply" '+(P.plan.length?"":"disabled")+'>💾 Записати ID ('+P.plan.length+')</button>'+
        '<button type="button" class="btn btn-secondary" id="fbnIdCancel">Скасувати</button></div>';
    }
    return '<div class="card-title">FIFA ID</div>'+
      '<p class="small muted" style="margin:4px 0">ID гравця у FIFA 20 однозначно впізнає футболіста при вставці статистики (незалежно від імені й клубу). Зараз ID мають <strong>'+withId+'</strong> з '+total+' футболістів.</p>'+
      '<div class="fbn-row"><button type="button" class="btn btn-secondary" id="fbnIdImport">📥 Імпорт FIFA ID…</button><span class="small muted">файл «FIFA ID — з таблиць раундів.json» (Claude outputs → Дані)</span></div>'+plan+
      '<hr style="margin:14px 0;border:0;border-top:1px solid var(--border,#2a2f3a)">';
  }

  /* ---------- вікно «🔗 Дублі футболістів» ---------- */
  const UI={pairs:[]};
  function ensureStyles(){
    if(document.getElementById("fbnStyles")) return;
    const s=document.createElement("style"); s.id="fbnStyles";
    s.textContent=`.modal.fbn-modal{width:min(980px,96vw);max-width:96vw}
.fbn-table{width:100%;border-collapse:collapse;font-size:13px}
.fbn-table th,.fbn-table td{padding:5px 8px;border-bottom:1px solid var(--border,#2a2f3a);text-align:left}
.fbn-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0}
.fbn-row input{min-width:220px}.fbn-warn{color:#e0a82e}
.fbn-details{margin:4px 0;font-size:12.5px}.fbn-details ul{max-height:220px;overflow:auto;margin:4px 0 4px 18px}.fbn-al{color:var(--muted,#8b93a7);font-size:12px}`;
    document.head.appendChild(s);
  }
  function view(){
    const p=UI.pairs;
    const rows=p.map((x,i)=>`<tr><td><input type="checkbox" class="fbn-ck" data-i="${i}" ${x.checked?"checked":""}></td>
<td><strong>${esc(x.keep.name)}</strong> <span class="small muted">${esc(x.keep.pos||"")} · ${x.appsKeep} м.</span></td>
<td>${esc(x.dup.name)} <span class="small muted">${esc(x.dup.pos||"")} · ${x.appsDup} м.</span></td>
<td><button type="button" class="btn btn-secondary fbn-swap" data-i="${i}" title="Залишити інше ім'я основним">⇄</button></td>
<td>${x.sameId?`<span class="fbn-warn">той самий FIFA ID</span> `:""}${x.ambiguous?`<span class="fbn-warn">кілька схожих — перевір</span>`:""}${!x.samePos?` <span class="fbn-warn">різні позиції</span>`:""}</td></tr>`).join("");
    const dl=`<datalist id="fbnList">${fbs().slice().sort((a,b)=>a.name.localeCompare(b.name)).map(f=>`<option value="${escAttr(f.name)}">`).join("")}</datalist>`;
    return `${idSection()}<p class="small muted" style="margin-top:0">Схожі імена (одне — «хвіст» або ініціал іншого), спільна команда й жодного спільного матчу. Ліва колонка — ім'я, яке залишиться; праве стане псевдонімом (за ним футболіста впізнаватиме вставка статистики). Уся статистика переходить до лівого.</p>
${p.length?`<div class="table-wrap"><table class="fbn-table"><thead><tr><th></th><th>Залишити</th><th>Приєднати (дубль)</th><th></th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
<div class="actions" style="margin-top:8px"><button type="button" class="btn btn-success" id="fbnMergeSel">🔗 Об'єднати вибрані (<span id="fbnCnt">${p.filter(x=>x.checked).length}</span>)</button></div>`:`<div class="notice">Автоматично знайдених дублів немає.</div>`}
<hr style="margin:14px 0;border:0;border-top:1px solid var(--border,#2a2f3a)">
<div class="card-title">Об'єднати вручну</div>
<p class="small muted" style="margin:4px 0">Для різних імен однієї людини, напр. «Vítor Ferreira» + «Vitinha».</p>
<div class="fbn-row"><input list="fbnList" id="fbnKeep" placeholder="Залишити (повне ім'я)"><span>←</span><input list="fbnList" id="fbnDup" placeholder="Приєднати (дубль)"><button type="button" class="btn btn-success" id="fbnMergeOne">🔗 Об'єднати</button></div>
<div class="card-title" style="margin-top:12px">Додати псевдонім без об'єднання</div>
<p class="small muted" style="margin:4px 0">Якщо гравець ще не з'являвся під ігровим іменем: наступна вставка одразу запише статистику до нього.</p>
<div class="fbn-row"><input list="fbnList" id="fbnAlTo" placeholder="Футболіст"><input id="fbnAlName" placeholder="Псевдонім (ігрове ім'я)"><button type="button" class="btn btn-secondary" id="fbnAddAl">+ Додати</button></div>
${dl}`;
  }
  function paint(){
    const b=document.querySelector(".modal-backdrop .modal-body"); if(!b) return;
    b.innerHTML=view();
    b.querySelector("#fbnIdImport")?.addEventListener("click",fifaIdImport);
    b.querySelector("#fbnIdCancel")?.addEventListener("click",()=>{ UI.idPlan=null; paint(); });
    b.querySelector("#fbnIdApply")?.addEventListener("click",async()=>{
      const P=UI.idPlan; if(!P||!P.plan.length) return;
      if(b.querySelector("#fbnIdBackup")?.checked&&typeof exportDatabase==="function"){ try{ exportDatabase(); }catch(e){} }
      P.plan.forEach(x=>{ x.f.fifaId=String(x.id); });
      const n=P.plan.length; UI.idPlan=null;
      await done("FIFA ID записано: "+n);
    });
    b.querySelectorAll(".fbn-ck").forEach(c=>c.onchange=()=>{ UI.pairs[+c.dataset.i].checked=c.checked; const n=b.querySelector("#fbnCnt"); if(n) n.textContent=UI.pairs.filter(x=>x.checked).length; });
    b.querySelectorAll(".fbn-swap").forEach(x=>x.onclick=()=>{ const p=UI.pairs[+x.dataset.i]; [p.keep,p.dup]=[p.dup,p.keep]; [p.appsKeep,p.appsDup]=[p.appsDup,p.appsKeep]; paint(); });
    b.querySelector("#fbnMergeSel")?.addEventListener("click",async()=>{
      const sel=UI.pairs.filter(x=>x.checked); if(!sel.length) return;
      let n=0,dropped=0; const gone=new Set();
      sel.forEach(x=>{ if(gone.has(x.keep.id)||gone.has(x.dup.id)) return; dropped+=mergeFootballers(x.keep.id,x.dup.id).dropped; gone.add(x.dup.id); n++; });
      await done(`Об'єднано пар: ${n}${dropped?` (повторних рядків у матчах прибрано: ${dropped})`:""}`);
    });
    b.querySelector("#fbnMergeOne").onclick=async()=>{
      const k=findFootballerByName(b.querySelector("#fbnKeep").value), d=findFootballerByName(b.querySelector("#fbnDup").value);
      if(!k||!d){ toast("Не знайдено футболіста — обери зі списку.","error"); return; }
      if(k.id===d.id){ toast("Це той самий футболіст.","error"); return; }
      if(!confirm(`Об'єднати «${d.name}» → «${k.name}»? Уся статистика перейде до «${k.name}».`)) return;
      const r=mergeFootballers(k.id,d.id);
      await done(`«${d.name}» приєднано до «${k.name}»${r.dropped?` (повторних рядків прибрано: ${r.dropped})`:""}`);
    };
    b.querySelector("#fbnAddAl").onclick=async()=>{
      const f=findFootballerByName(b.querySelector("#fbnAlTo").value), a=b.querySelector("#fbnAlName").value.trim();
      if(!f){ toast("Не знайдено футболіста — обери зі списку.","error"); return; }
      if(!a){ toast("Вкажи псевдонім.","error"); return; }
      const other=findFootballerByName(a);
      if(other&&other.id!==f.id){ toast(`«${a}» уже є окремим футболістом — скористайся об'єднанням.`,"error"); return; }
      addAlias(f,a); await done(`«${f.name}»: додано псевдонім «${a}»`);
    };
  }
  async function done(msg){
    resetCache(); await persist(); render();
    UI.pairs=findDuplicatePairs(); paint(); toast(msg,"success");
  }
  function open(){
    UI.pairs=findDuplicatePairs();
    showModal("🔗 Дублі футболістів","<div></div>");
    document.querySelector(".modal-backdrop .modal")?.classList.add("fbn-modal");
    ensureStyles(); paint();
  }

  /* ---------- вбудовування в інтерфейс ---------- */
  function inject(){
    const search=document.getElementById("fbNameSearch");
    if(search&&!document.getElementById("fbnBtn")){
      const b=document.createElement("button"); b.type="button"; b.id="fbnBtn"; b.className="btn btn-secondary";
      b.textContent="🔗 Дублі футболістів"; b.title="Знайти й об'єднати дублі, керувати псевдонімами (ігровими іменами)";
      b.onclick=open; search.parentElement.appendChild(b);
    }
    const id=app.selectedFootballerId, f=id&&getFootballer(id);
    const head=document.querySelector(".page-head h1");
    if(f&&head&&head.textContent===f.name&&(f.aliases||[]).length&&!document.getElementById("fbnAliases")){
      const p=document.createElement("p"); p.id="fbnAliases"; p.className="fbn-al";
      p.textContent="Також: "+f.aliases.join(", "); head.insertAdjacentElement("afterend",p);
    }
  }
  const origRender=render;
  render=function(){ resetCache(); const r=origRender.apply(this,arguments); try{ inject(); }catch(e){} return r; };

  /* створення/пошук футболіста з урахуванням псевдонімів */
  getOrCreateFootballer=function(name,pos){
    const n=(name||"").trim(); if(!n) throw new Error("Вкажи ім'я футболіста.");
    let f=findFootballerByName(n);
    if(!f){ f={id:uid("fb"),name:n,pos:pos||"ST",aliases:[]}; fbs().push(f); }
    return f;
  };

  window.fbNames={planFifaIds,getOrCreate,norm,shortOf,findFootballerByName,resolve,addAlias,mergeFootballers,findDuplicatePairs,history,resetCache,open};
  window.findFootballerByName=findFootballerByName;
})();
