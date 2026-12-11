/* ============================================================================
   Масове внесення статистики гравців для ВСЬОГО РАУНДУ.

   Вставляється аркуш «Гравці» звіту:
     ID  Гравець  Позиція  Команда  Хвилини  AVG  Гол  Асист  Жовта  Червона  [MVP  OVR]
   Кожен рядок потрапляє в матч раунду тієї команди, що вказана в колонці «Команда».

   «Раунд» залежно від формату:
     • швейцарка            — Round N
     • групи / ліга / Єдина Ліга — Тур N (усі групи разом) або «Без туру» конкретної групи
     • плей-офф / подвійне вибування — стадія (roundKey: prelim, r16, qf, sf, final ...)

   Дані пишуться прямо в match.playerStats1 / playerStats2 — це той самий формат,
   що й у поматчевій панелі «🧑 Статистика гравців».
   ========================================================================== */
(function(){
  const ALIAS_KEY="rsb_club_aliases_v1";
  const ST={kind:null,key:null,group:null,scope:null,text:"",stage:"input",map:{},replace:false,result:null};

  /* ---------- нормалізація ---------- */
  const CHAR_MAP={"ø":"o","ł":"l","đ":"d","ß":"ss","æ":"ae","œ":"oe","ı":"i","ð":"d","þ":"th"};
  function norm(s){
    return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
      .replace(/[øłđßæœıðþ]/g,c=>CHAR_MAP[c]||c).replace(/&/g," and ")
      .replace(/[^a-z0-9а-яіїєґё]+/g," ").trim().replace(/\s+/g," ");
  }
  const NOISE=new Set(["fc","cf","sk","jk","cfp","ac","as","sc","fk","afc","ss","ssc","1","fsv","bv","vfb","vfl","rcd","rc","sl","cd","ud","sd","de","club","calcio","balompie","04","05","09"]);
  const core=s=>norm(s).split(" ").filter(w=>w&&!NOISE.has(w));
  function loadAliases(){ try{return JSON.parse(localStorage.getItem(ALIAS_KEY)||"{}")||{};}catch(e){return {};} }
  function saveAliases(a){ try{localStorage.setItem(ALIAS_KEY,JSON.stringify(a));}catch(e){} }

  /* ---------- пошук команди за назвою клубу ---------- */
  function matchTeam(club,teams){
    const n=norm(club); if(!n) return null;
    let hit=teams.filter(t=>norm(t.name)===n); if(hit.length===1) return hit[0];
    const c=core(club).join(" ");
    if(c){ hit=teams.filter(t=>core(t.name).join(" ")===c); if(hit.length===1) return hit[0]; }
    const A=core(club); if(!A.length) return null;
    hit=teams.filter(t=>{ const B=core(t.name); if(!B.length) return false;
      const [s,l]=A.length<=B.length?[A,B]:[B,A]; return s.every(w=>l.includes(w)); });
    return hit.length===1?hit[0]:null;
  }

  /* ---------- розбір тексту ---------- */
  /* Формат — аркуш «Гравці» звіту (fc26_tournament.py → tournament.xlsx):
       ID  Гравець  Позиція  Команда  Хвилини  AVG  Гол  Асист  Жовта  Червона  [MVP  OVR]
     Якщо вставлено разом із рядком заголовків — колонки беруться за назвами (порядок тоді неважливий),
     інакше — саме в такому порядку. MVP/OVR і будь-які інші зайві колонки ігноруються. */
  const HDR={pid:["id","playerid","player id","fifa id"],name:["гравець","player","ім'я"],pos:["позиція","pos","position"],
    club:["команда","клуб","club","team"],min:["хвилини","хв","min","minutes"],avg:["avg","рейтинг","rating"],
    gls:["гол","голи","gls","goals"],ast:["асист","асисти","ast","assists"],yc:["жовта","жовті","жк","yc"],rc:["червона","червоні","чк","rc"]};
  const FIXED={pid:0,name:1,pos:2,club:3,min:4,avg:5,gls:6,ast:7,yc:8,rc:9};
  /* Таблиці раундів FIFA 20 без заголовка: Клуб, Позиція, Гравець, APP, GLS, AST, CS, ЖК, ЧК, AVG, playerid… */
  const LEGACY={club:0,pos:1,name:2,gls:4,ast:5,yc:7,rc:8,avg:9,pid:10};
  function splitLine(line){
    if(line.includes("\t")) return line.split("\t").map(p=>p.trim());
    const sp=line.split(/\s{2,}/); if(sp.length>=5) return sp.map(p=>p.trim());
    return line.split(",").map(p=>p.trim());
  }
  function detectHeader(parts){
    const low=parts.map(p=>p.toLowerCase());
    if(!low.some(x=>HDR.name.includes(x))) return null;
    const idx={}; Object.keys(HDR).forEach(k=>{ const i=low.findIndex(x=>HDR[k].includes(x)); if(i>=0) idx[k]=i; });
    return idx.name!=null&&idx.club!=null?idx:null;
  }
  function parseText(raw){
    const rows=[],errors=[]; let header=null;
    raw.split(/\r?\n/).map(l=>l.replace(/\u00a0/g," ").trim()).filter(Boolean).forEach(line=>{
      const parts=splitLine(line);
      const h=detectHeader(parts); if(h){ header=h; return; }
      const legacy=!header&&FB_POSITIONS.includes((parts[1]||"").toUpperCase())&&!/^\d+$/.test(parts[0]||"");
      const ix=header||(legacy?LEGACY:FIXED), g=k=>ix[k]!=null?(parts[ix[k]]??"").trim():"";
      const name=g("name"), club=g("club"), pos=g("pos").toUpperCase();
      if(!club||!name){ errors.push(`«${line.slice(0,60)}» — немає гравця або команди (порядок: ID, Гравець, Позиція, Команда, Хвилини, AVG, Гол, Асист, Жовта, Червона)`); return; }
      if(pos&&!FB_POSITIONS.includes(pos)){ errors.push(`${name} — невідома позиція «${pos}»`); return; }
      const num=v=>{ const t=String(v).trim(); if(t==="") return 0; const n=Number(t.replace(",",".")); return Number.isFinite(n)?n:NaN; };
      const minS=g("min"), min=minS===""?null:num(minS);
      const gls=num(g("gls")),ast=num(g("ast")),yc=num(g("yc")),rc=num(g("rc"));
      const avgS=g("avg"); let avg=avgS===""?null:Number(avgS.replace(",","."));
      if(avg!=null&&avg>0&&avg<=10) avg=Math.round(avg*100)/10;   // 6.4 → 64
      if([gls,ast,yc,rc].some(x=>!Number.isFinite(x)||x<0)||(min!=null&&(!Number.isFinite(min)||min<0))||(avg!=null&&(!Number.isFinite(avg)||avg<0||avg>100))){
        errors.push(`${name} (${club}) — некоректні числа (хвилини/голи/асисти/картки ≥ 0, AVG 0–100)`); return;
      }
      const pid=/^\d+$/.test(g("pid"))?g("pid"):null;
      rows.push({club,clubNorm:norm(club),pos:pos||null,name,app:min===0?0:1,min,gls,ast,yc,rc,avg,pid});
    });
    return {rows,errors};
  }

  /* ---------- область (що таке «раунд») ---------- */
  function buildScope(kind,key,group){
    const t=currentTournament(); if(!t) return null;
    let items=[],label="",crossCheck=true;
    if(kind==="swiss"){
      const r=getRound(Number(key)); items=(r?.matches||[]).map(m=>({m})); label=`Round ${key}`;
    } else if(kind==="group"){
      if(key==="none"){
        const g=getGroup(group); items=(g?.matches||[]).filter(m=>!m.tour).map(m=>({m,groupKey:g.key}));
        crossCheck=false; label=`Матчі без туру (група ${group})`;
      } else {
        const n=Number(key);
        t.groups.forEach(g=>g.matches.forEach(m=>{ if(Number(m.tour)===n) items.push({m,groupKey:g.key}); }));
        label=(isLeague(t)||isUL(t)||t.groups.length===1)?`Тур ${n}`:`Тур ${n} (усі групи)`;
      }
    } else if(kind==="playoff"){
      items=t.playoffs.matches.filter(m=>m.roundKey===key).map(m=>({m}));
      let lb=items[0]?.m.label; if(!lb){ try{lb=playoffRoundsFor(t).find(r=>r.key===key)?.label;}catch(e){} }
      label=lb||String(key);
    }
    const byTeam=new Map();
    items.forEach(it=>[1,2].forEach(s=>{ const id=it.m[`team${s}`]; if(id&&!byTeam.has(id)) byTeam.set(id,{m:it.m,side:s,groupKey:it.groupKey}); }));
    const teams=[...byTeam.keys()].map(id=>getTeam(id)).filter(Boolean).sort(teamNameCompare);
    return {kind,key,group,label,items,crossCheck,byTeam,teams};
  }
  const matchLabel=m=>`${getTeam(m.team1)?.name||"—"} — ${getTeam(m.team2)?.name||"—"}`;

  /* ---------- план (без змін даних) ---------- */
  function buildPlan(){
    const t=currentTournament(), sc=ST.scope, parsed=ST.parsed;
    const aliases=loadAliases();
    const allTeams=t.teams;
    const fbLower=new Map(),fbNorm=new Map();
    app.database.footballers.forEach(f=>{ fbLower.set(f.name.toLowerCase(),f); const n=norm(f.name); if(!fbNorm.has(n)) fbNorm.set(n,f); });
    const fbHist=window.fbNames?fbNames.history():null;

    /* групуємо рядки за клубом, зберігаючи порядок */
    const order=[],byClub=new Map();
    parsed.rows.forEach(r=>{ if(!byClub.has(r.clubNorm)){ byClub.set(r.clubNorm,{club:r.club,clubNorm:r.clubNorm,rows:[]}); order.push(r.clubNorm);} byClub.get(r.clubNorm).rows.push(r); });

    const clubs=order.map(k=>{
      const c=byClub.get(k); c.skipped=[]; c.final=[]; c.added=0; c.updated=0;
      let team=null,note="",manual=false;
      if(Object.prototype.hasOwnProperty.call(ST.map,k)){ manual=true; team=ST.map[k]?getTeam(ST.map[k]):null; if(!team) note="пропущено вручну"; }
      else {
        if(aliases[k]) team=sc.teams.find(x=>norm(x.name)===aliases[k])||null;
        if(!team) team=matchTeam(c.club,sc.teams);
        if(!team){ const out=matchTeam(c.club,allTeams); note=out?`команда «${out.name}» не грає в цьому раунді`:"команду не знайдено в турнірі"; }
      }
      c.team=team; c.note=note; c.manual=manual;
      c.target=team?sc.byTeam.get(team.id)||null:null;
      if(team&&!c.target) c.note="команда не грає в цьому раунді";
      return c;
    });

    /* карта «хто вже зайнятий» у раунді для перевірки конфліктів */
    const owner=new Map();
    sc.items.forEach(it=>[1,2].forEach(s=>(it.m[`playerStats${s}`]||[]).forEach(x=>owner.set(x.fid,{m:it.m,s}))));
    if(ST.replace) clubs.forEach(c=>{ if(!c.target) return; (c.target.m[`playerStats${c.target.side}`]||[]).forEach(x=>{ const o=owner.get(x.fid); if(o&&o.m===c.target.m&&o.s===c.target.side) owner.delete(x.fid); }); });

    const claim=new Map();   // футболіст -> FIFA ID, якому він уже відданий у цій вставці
    clubs.forEach(c=>{
      if(!c.target) return;
      const {m,side}=c.target;
      c.linked=[]; c.hints=[];
      const existing=(m[`playerStats${side}`]||[]).map(x=>({...x}));
      c.existingCount=existing.length;
      const list=ST.replace?[]:existing.map(x=>({fid:x.fid,orig:x,keep:true,name:footballerName(x.fid)}));
      const seen=new Set();
      c.rows.forEach(r=>{
        if(r.app===0){ c.skipped.push(`${r.name} — 0 хвилин, пропущено`); return; }
        let f=null,alias=null,hint=null;
        if(window.fbNames){ const res=fbNames.resolve(r.name,c.team&&c.team.name,r.pos,fbHist,r.pid,tournamentTeamType(currentTournament())==="national"); f=res.f; if(res.how==="auto"||res.how==="id") alias=res.alias||null; hint=res.hint;
          if(alias) c.linked.push(`${r.name} → ${f.name}${res.how==="id"?" (за FIFA ID)":res.firstCap?" (перший матч за збірну)":res.transfer?" ⚠ раніше за цю команду не грав — перевір":""}`); }
        else f=fbLower.get(r.name.toLowerCase())||fbNorm.get(norm(r.name))||null;
        if(f&&r.pid){
          const fid0=f.fifaId!=null&&f.fifaId!==""?String(f.fifaId):null, c0=claim.get(f.id);
          if((fid0&&fid0!==r.pid)||(c0&&c0!==r.pid)){ c.hints.push(`${r.name} — інший FIFA ID (${r.pid}), ніж у «${f.name}»: буде окремий футболіст`); f=null; alias=null; }
          else claim.set(f.id,r.pid);
        }
        if(!f&&hint&&hint.length) c.hints.push(`${r.name} (схожі: ${hint.slice(0,3).join(", ")})`);
        const key=f?f.id:"new:"+(r.pid?"id"+r.pid:norm(r.name));
        if(seen.has(key)){ c.skipped.push(`${r.name} — дубль рядка`); return; }
        seen.add(key);
        const o=owner.get(key);
        if(o&&!(o.m===m&&o.s===side)&&(sc.crossCheck||o.m===m)){
          c.skipped.push(`${r.name} — уже в матчі ${matchLabel(o.m)} цього раунду`); return;
        }
        const entry={fid:f?f.id:null,name:f?f.name:r.name,pos:r.pos,isNew:!f,alias,pid:r.pid,min:r.min,gls:r.gls,ast:r.ast,yc:r.yc,rc:r.rc,avg:r.avg};
        const at=list.findIndex(x=>x.fid&&x.fid===key);
        if(at>=0){ list[at]=entry; c.updated++; } else { list.push(entry); c.added++; }
        owner.set(key,{m,s:side});
      });
      c.final=list;
      c.goals=c.rows.filter(r=>r.app!==0&&!c.skipped.some(s=>s.startsWith(r.name+" —"))).reduce((a,r)=>a+r.gls,0);
      c.matchGoals=m.status==="complete"?Number(m[`score${side}`]):null;
    });
    return {clubs};
  }

  /* ---------- застосування ---------- */
  async function applyPlan(){
    const t=currentTournament(); const plan=buildPlan();
    const aliases=loadAliases(); const groupsTouched=new Set(); let teams=0,players=0,created=0,linked=0;
    plan.clubs.forEach(c=>{
      if(!c.target||(!c.final.length&&!ST.replace)) return;
      const {m,side,groupKey}=c.target;
      const out=c.final.map(e=>{
        if(e.keep) return e.orig;
        let fid=e.fid;
        if(!fid&&e.pid){
          const byId=app.database.footballers.find(x=>String(x.fifaId||"")===e.pid);
          if(byId) fid=byId.id;
          else { const nf={id:uid("fb"),name:e.name,pos:e.pos||"ST",aliases:[],fifaId:e.pid}; app.database.footballers.push(nf); fid=nf.id; created++; }
        }
        if(!fid){ fid=(window.fbNames?fbNames.getOrCreate(e.name,e.pos,e.pid):getOrCreateFootballer(e.name,e.pos)).id; created++; }
        if(e.pid){ const f=getFootballer(fid); if(f&&!f.fifaId) f.fifaId=e.pid; }
        if(e.alias&&window.fbNames){ const f=getFootballer(fid); if(f){ fbNames.addAlias(f,e.alias); linked++; } }
        const st={fid,gls:e.gls,ast:e.ast,yc:e.yc,rc:e.rc,avg:e.avg}; if(e.min!=null) st.min=e.min; return st;
      });
      m[`playerStats${side}`]=out; syncCardsFromPlayerStats(m);
      if(groupKey) groupsTouched.add(groupKey);
      teams++; players+=c.added+c.updated;
      if(c.manual&&c.team) aliases[c.clubNorm]=norm(c.team.name);
    });
    if(!teams){ toast("Нічого не додано — перевір відповідність клубів.","error"); return; }
    saveAliases(aliases);
    if(fairPlayEnabled(t)) groupsTouched.forEach(k=>{ const g=getGroup(k); if(g) finalizeGroupIfComplete(g); });
    await persist();
    document.querySelector(".modal-backdrop")?.remove();
    render();
    const skipped=plan.clubs.reduce((a,c)=>a+c.skipped.length,0);
    toast(`${ST.scope.label}: оновлено команд — ${teams}, гравців — ${players}${created?` (нових у базі: ${created})`:""}${linked?`, впізнано за ігровим іменем: ${linked}`:""}${skipped?`, пропущено рядків: ${skipped}`:""}`,"success");
  }

  /* ---------- інтерфейс ---------- */
  function ensureStyles(){
    if(document.getElementById("rsbStyles")) return;
    const s=document.createElement("style"); s.id="rsbStyles";
    s.textContent=`.modal.rsb-modal{width:min(1040px,96vw);max-width:96vw}
.rsb-text{width:100%;min-height:240px;font-family:ui-monospace,Consolas,monospace;font-size:12px;white-space:pre}
.rsb-table{width:100%;border-collapse:collapse;font-size:13px}
.rsb-table th,.rsb-table td{padding:6px 8px;border-bottom:1px solid var(--border,#2a2f3a);text-align:left;vertical-align:top}
.rsb-table select{max-width:230px}
.rsb-ok{color:#2fbf71}.rsb-warn{color:#e0a82e}.rsb-bad{color:#e5534b}
.rsb-skips{margin:8px 0;font-size:12px}.rsb-skips li{margin:2px 0}`;
    document.head.appendChild(s);
  }
  function viewInput(){
    const sc=ST.scope;
    return `<div class="notice">Раунд: <strong>${esc(sc.label)}</strong> · матчів: ${sc.items.length} · команд: ${sc.teams.length}</div>
<p class="small muted" style="margin:8px 0">Встав таблицю (можна копіювати прямо з Excel/Google Таблиць разом із заголовком). Колонки — як аркуш «Гравці» звіту: <strong>ID, Гравець, Позиція, Команда, Хвилини, AVG, Гол, Асист, Жовта, Червона</strong> (MVP і OVR у кінці можна не прибирати — вони ігноруються). Кожен гравець потрапляє в матч тієї команди, що вказана в колонці «Команда». Сухий матч рахується автоматично за рахунком, рядки з 0 хвилин пропускаються. Нових гравців буде створено в базі з позицією з таблиці.</p>
<textarea id="rsbText" class="rsb-text" placeholder="ID&#9;Гравець&#9;Позиція&#9;Команда&#9;Хвилини&#9;AVG&#9;Гол&#9;Асист&#9;Жовта&#9;Червона&#10;256630&#9;Florian Wirtz&#9;CAM&#9;Liverpool&#9;90&#9;100&#9;4&#9;0&#9;0&#9;0">${esc(ST.text)}</textarea>
<div class="actions" style="margin-top:10px"><button type="button" class="btn btn-success" id="rsbParse">Розібрати → попередній перегляд</button></div>`;
  }
  function viewPreview(plan){
    const sc=ST.scope;
    const okClubs=plan.clubs.filter(c=>c.target&&c.final.length);
    const totalPl=okClubs.reduce((a,c)=>a+c.added+c.updated,0);
    const opts=cur=>`<option value="">— пропустити —</option>`+sc.teams.map(x=>`<option value="${x.id}" ${cur&&cur.id===x.id?"selected":""}>${esc(x.name)}</option>`).join("");
    const covered=new Set(okClubs.map(c=>c.team.id));
    const missing=sc.teams.filter(x=>!covered.has(x.id));
    const rows=plan.clubs.map(c=>{
      const cls=!c.target?"rsb-bad":(c.matchGoals!=null&&c.goals!==c.matchGoals?"rsb-warn":"rsb-ok");
      let info;
      if(!c.target) info=`<span class="rsb-bad">${esc(c.note||"не вибрано команду")}</span>`;
      else {
        const parts=[`<span class="${cls}">${c.added+c.updated} гравців</span>`];
        if(c.added&&c.updated) parts.push(`нових у матчі ${c.added}, оновлено ${c.updated}`); else if(c.updated) parts.push("оновлення наявних");
        if(c.matchGoals!=null&&c.goals!==c.matchGoals) parts.push(`<span class="rsb-warn">голи гравців ${c.goals} ≠ рахунок ${c.matchGoals} (автогол/пенальті?)</span>`);
        if(c.matchGoals==null) parts.push(`<span class="muted">матч без рахунку</span>`);
        if(c.existingCount&&ST.replace) parts.push(`<span class="rsb-warn">буде замінено ${c.existingCount} наявних</span>`);
        if(c.skipped.length) parts.push(`<span class="rsb-warn">пропущено ${c.skipped.length}</span>`);
        info=parts.join(" · ");
      }
      return `<tr><td>${esc(c.club)}<div class="small muted">${c.rows.length} рядків</div></td>
<td><select class="rsb-map" data-club="${escAttr(c.clubNorm)}">${opts(c.team&&c.target?c.team:null)}</select></td>
<td>${c.target?esc(matchLabel(c.target.m)):"—"}${c.target&&c.target.groupKey&&sc.kind==="group"&&getCurrentGroupsCount()>1?` <span class="small muted">(гр. ${esc(c.target.groupKey)})</span>`:""}</td><td>${info}</td></tr>`;
    }).join("");
    const skips=plan.clubs.flatMap(c=>c.skipped.map(s=>`${c.club}: ${s}`)).concat(ST.parsed.errors);
    const linkedL=plan.clubs.flatMap(c=>(c.linked||[]).map(s=>`${c.club}: ${s}`));
    const newL=plan.clubs.flatMap(c=>(c.final||[]).filter(e=>e.isNew).map(e=>`${c.club}: ${e.name}`));
    const hintsL=plan.clubs.flatMap(c=>(c.hints||[]).map(s=>`${c.club}: ${s}`));
    const fbInfo=`${linkedL.length?`<details class="rsb-skips"><summary>🔗 Впізнано за ігровим іменем — буде додано псевдонім (${linkedL.length})</summary><ul>${linkedL.map(s=>`<li>${esc(s)}</li>`).join("")}</ul></details>`:""}
${newL.length?`<details class="rsb-skips" ${hintsL.length?"open":""}><summary>🆕 Нові футболісти в базі (${newL.length})</summary><ul>${newL.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>${hintsL.length?`<div class="rsb-warn">Можливі дублі (є схожі імена, але не в цій команді або кілька кандидатів): ${hintsL.map(esc).join("; ")}. Після вставки їх можна об'єднати у «Футболісти → 🔗 Дублі футболістів».</div>`:""}</details>`:""}`;
    return `<div class="notice">Раунд: <strong>${esc(sc.label)}</strong>. Клубів у вставці: ${plan.clubs.length}, буде оновлено команд: <strong>${okClubs.length}</strong>, гравців: <strong>${totalPl}</strong>.</div>
${missing.length?`<div class="notice warn" style="margin-top:8px">Команди раунду без статистики: ${missing.map(x=>esc(x.name)).join(", ")}</div>`:""}
<div class="table-wrap" style="margin-top:10px"><table class="rsb-table"><thead><tr><th>Клуб у таблиці</th><th>Команда в турнірі</th><th>Матч</th><th>Результат</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="small muted" style="margin:8px 0">Невпізнані клуби можна призначити вручну зі списку — відповідність запам'ятається для наступних раундів.</p>
<label class="small" style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" id="rsbReplace" ${ST.replace?"checked":""}> Замінити наявну статистику цих команд повністю (інакше — оновити збігів і доповнити)</label>
${fbInfo}
${skips.length?`<details class="rsb-skips"><summary>Пропущені / з помилками (${skips.length})</summary><ul>${skips.map(s=>`<li>${esc(s)}</li>`).join("")}</ul></details>`:""}
<div class="actions" style="margin-top:10px"><button type="button" class="btn btn-secondary" id="rsbBack">← Назад до тексту</button><button type="button" class="btn btn-success" id="rsbApply" ${okClubs.length?"":"disabled"}>✓ Застосувати (${okClubs.length} команд, ${totalPl} гравців)</button></div>`;
  }
  function getCurrentGroupsCount(){ return currentTournament()?.groups?.length||0; }

  function paint(){
    const back=document.querySelector(".modal-backdrop"); const body=back?.querySelector(".modal-body"); if(!body) return;
    const y=body.scrollTop;
    if(ST.stage==="input"){
      body.innerHTML=viewInput();
      const ta=body.querySelector("#rsbText"); ta.oninput=()=>{ST.text=ta.value;};
      body.querySelector("#rsbParse").onclick=()=>{
        ST.text=ta.value; if(!ST.text.trim()){ toast("Встав таблицю зі статистикою.","error"); return; }
        ST.parsed=parseText(ST.text);
        if(!ST.parsed.rows.length){ toast("Не вдалось розпізнати жодного рядка. "+(ST.parsed.errors[0]||""),"error"); return; }
        ST.map={}; ST.stage="preview"; paint();
      };
    } else {
      const plan=buildPlan();
      body.innerHTML=viewPreview(plan);
      body.querySelectorAll(".rsb-map").forEach(sel=>sel.onchange=()=>{ ST.map[sel.dataset.club]=sel.value; paint(); });
      body.querySelector("#rsbReplace").onchange=e=>{ ST.replace=e.target.checked; paint(); };
      body.querySelector("#rsbBack").onclick=()=>{ ST.stage="input"; paint(); };
      body.querySelector("#rsbApply").onclick=async ev=>{ ev.target.disabled=true; try{ await applyPlan(); }catch(err){ console.error(err); toast(err.message||"Помилка","error"); ev.target.disabled=false; } };
    }
    body.scrollTop=y;
  }

  function open(kind,key,group){
    ensureStyles();
    const sc=buildScope(kind,key,group);
    if(!sc||!sc.items.length){ toast("У цьому раунді ще немає матчів — спочатку створи пари.","error"); return; }
    Object.assign(ST,{kind,key,group,scope:sc,stage:"input",map:{},parsed:null});
    showModal(`📋 Статистика всього раунду — ${esc(sc.label)}`,`<div></div>`);
    document.querySelector(".modal-backdrop .modal")?.classList.add("rsb-modal");
    paint();
  }

  /* ---------- внутрішні утиліти для roundresults.js ---------- */
  window.rsbInternals={norm,matchTeam,buildScope,loadAliases,saveAliases,ensureStyles,parseText};

  /* ---------- публічне API для app.js ---------- */
  window.rsbButtonHtml=function(kind,key,group){
    return `<button type="button" class="btn btn-small btn-secondary" data-action="rsb-open" data-kind="${kind}" data-key="${escAttr(key)}" ${group?`data-group="${escAttr(group)}"`:""} title="Вставити таблицю статистики гравців одразу для всіх матчів раунду">📋 Статистика всього раунду</button>`;
  };
  window.rsbHandle=function(el,a){ if(a==="rsb-open") return open(el.dataset.kind,el.dataset.key,el.dataset.group||null); };
})();
