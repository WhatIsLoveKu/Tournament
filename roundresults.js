/* ============================================================================
   Масове внесення РЕЗУЛЬТАТІВ матчів для ВСЬОГО РАУНДУ («📋 Результати всього раунду»).

   Вставляється таблиця (з Excel — разом із заголовком або без):
     Господарі  Рахунок господарів  Рахунок гостей  Гості  [Пен. господарів  Пен. гостей  …решта ігнорується]
   Також підтримується рахунок однією коміркою («2:1», «2-1»).

   «Раунд» визначається так само, як у «Статистика всього раунду» (roundstats.js):
     • швейцарка — Round N;  • групи / ліга / Єдина Ліга — Тур N;  • плей-офф / подвійне вибування — стадія.
   Пару шукаємо серед матчів ЦЬОГО раунду (у будь-якому порядку «господарі/гості»: якщо в таблиці
   команди переставлені, рахунок розвертається). Пари НЕ створюються — вони мають існувати в раунді.
   Рахунок записується тими самими функціями, що й ручне внесення (перерахунок таблиць, плей-офф тощо).

   Порядок роботи: спочатку «Результати», потім «Статистика» — тоді вікно статистики
   звіряє голи гравців із рахунком.
   ========================================================================== */
(function(){
  const I=window.rsbInternals;
  if(!I){ console.warn("roundresults.js: roundstats.js не завантажено"); return; }
  const {norm,matchTeam,buildScope,loadAliases,saveAliases,ensureStyles}=I;
  const ST={kind:null,key:null,group:null,scope:null,text:"",stage:"input",map:{},overwrite:false,parsed:null};

  const isInt=v=>/^\d+$/.test(String(v==null?"":v).trim());
  const decisive=()=>ST.scope.kind!=="group";

  /* ---------- розбір тексту ---------- */
  function splitLine(line){
    if(line.includes("\t")) return line.split("\t").map(p=>p.trim());
    const sp=line.split(/\s{2,}/); if(sp.length>=3) return sp.map(p=>p.trim());
    return line.split(",").map(p=>p.trim());
  }
  function isHeader(parts){
    const low=parts.map(p=>p.toLowerCase());
    return (low.includes("господарі")||low.includes("home"))&&(low.includes("гості")||low.includes("away"));
  }
  function parseText(raw){
    const rows=[],errors=[];
    raw.split(/\r?\n/).map(l=>l.replace(/ /g," ").trim()).filter(Boolean).forEach(line=>{
      const parts=splitLine(line);
      if(isHeader(parts)) return;
      let home,away,s1,s2,rest;
      const single=parts.length>2?/^(\d+)\s*[:\-–]\s*(\d+)$/.exec(parts[1]):null;
      if(single){ home=parts[0]; s1=+single[1]; s2=+single[2]; away=parts[2]; rest=parts.slice(3); }
      else {
        let i=-1; for(let k=1;k<parts.length-1;k++){ if(isInt(parts[k])&&isInt(parts[k+1])){ i=k; break; } }
        if(i<0){ errors.push(`«${line.slice(0,70)}» — не знайдено два числа рахунку після господарів`); return; }
        home=parts.slice(0,i).join(" ").trim(); s1=+parts[i]; s2=+parts[i+1]; away=(parts[i+2]||"").trim(); rest=parts.slice(i+3);
      }
      if(!home||!away){ errors.push(`«${line.slice(0,70)}» — немає назви господарів або гостей`); return; }
      const p1=isInt(rest[0])&&isInt(rest[1])?+rest[0]:null, p2=p1!=null?+rest[1]:null;
      rows.push({home,away,hk:norm(home),ak:norm(away),s1,s2,p1,p2});
    });
    return {rows,errors};
  }

  /* ---------- план (без змін даних) ---------- */
  function buildPlan(){
    const sc=ST.scope, aliases=loadAliases();
    const resolve=club=>{
      const k=norm(club);
      if(Object.prototype.hasOwnProperty.call(ST.map,k)) return ST.map[k]?getTeam(ST.map[k]):null;
      let team=null;
      if(aliases[k]) team=sc.teams.find(x=>norm(x.name)===aliases[k])||null;
      return team||matchTeam(club,sc.teams);
    };
    const used=new Set();
    return ST.parsed.rows.map(r=>{
      const A=resolve(r.home), B=resolve(r.away);
      const row={...r,A,B,item:null,swap:false,status:"new",note:""};
      if(!A||!B){ row.status="club"; row.note=`невпізнаний клуб: ${[!A&&r.home,!B&&r.away].filter(Boolean).join(", ")}`; return row; }
      let items=sc.items.filter(it=>(it.m.team1===A.id&&it.m.team2===B.id)||(it.m.team1===B.id&&it.m.team2===A.id));
      if(!items.length){ row.status="nomatch"; row.note="у цьому раунді немає матчу між цими командами (спочатку створи пару)"; return row; }
      const it=items.find(x=>!used.has(x.m.id))||items[0];
      if(used.has(it.m.id)){ row.status="dup"; row.note="цей матч уже є вище в таблиці"; return row; }
      used.add(it.m.id);
      row.item=it; row.swap=it.m.team1===B.id;
      row.s1m=row.swap?r.s2:r.s1; row.s2m=row.swap?r.s1:r.s2;
      row.p1m=row.swap?r.p2:r.p1; row.p2m=row.swap?r.p1:r.p2;
      if(decisive()&&row.s1m===row.s2m){
        if(row.p1m==null||row.p2m==null||row.p1m===row.p2m){ row.status="draw"; row.note="рівний рахунок — потрібен результат серії пенальті (колонки «Пен.», різні числа)"; return row; }
      }
      const m=it.m;
      if(m.status==="complete"){
        const sameScore=m.score1===row.s1m&&m.score2===row.s2m;
        const samePen=!decisive()||row.s1m!==row.s2m||((m.pen1??null)===row.p1m&&(m.pen2??null)===row.p2m);
        if(sameScore&&samePen){ row.status="same"; row.note="вже внесено — без змін"; }
        else { row.status="change"; row.note=`вже внесено ${m.score1}:${m.score2} — буде змінено`; }
      }
      return row;
    });
  }

  /* ---------- застосування ---------- */
  async function applyPlan(){
    const t=currentTournament(), sc=ST.scope, plan=buildPlan();
    const todo=plan.filter(r=>r.status==="new"||(r.status==="change"&&ST.overwrite));
    if(!todo.length){ toast("Нічого вносити.","error"); return; }
    const aliases=loadAliases();
    document.querySelector(".modal-backdrop")?.remove();
    const origToast=window.toast; window.toast=()=>{};   // без спаму «Рахунок збережено» на кожен матч
    let ok=0; const fails=[];
    try{
      for(const r of todo){
        const m=r.item.m, pens=r.s1m===r.s2m&&decisive();
        const p1=pens?r.p1m:null, p2=pens?r.p2m:null;
        try{
          if(sc.kind==="swiss") await setSwissMatchScore(m.id,Number(sc.key),r.s1m,r.s2m,p1,p2);
          else if(sc.kind==="playoff") await (isDoubleElim(t)?setDoubleElimMatchScore:setPlayoffMatchScore)(m.id,r.s1m,r.s2m,p1,p2);
          else await setGroupMatchScore(m.id,r.item.groupKey,r.s1m,r.s2m);
          ok++;
        }catch(err){ fails.push(`${r.home} — ${r.away}: ${err.message||err}`); }
      }
    } finally { window.toast=origToast; }
    plan.forEach(r=>{ if(r.A&&r.B){ aliases[norm(r.home)]=norm(r.A.name); aliases[norm(r.away)]=norm(r.B.name); } });
    saveAliases(aliases);
    try{ await persist(); render(); }catch(e){}
    if(fails.length){ console.error(fails); toast(`${sc.label}: внесено ${ok} з ${todo.length}. Помилки: ${fails.slice(0,3).join("; ")}`,"error"); }
    else toast(`${sc.label}: внесено результатів — ${ok}`,"success");
  }

  /* ---------- інтерфейс ---------- */
  const STATUS={new:["rsb-ok","новий"],same:["rsb-ok","без змін"],change:["rsb-warn","зміна"],club:["rsb-bad","клуб?"],nomatch:["rsb-bad","немає пари"],draw:["rsb-bad","пенальті?"],dup:["rsb-bad","дубль"]};
  function viewInput(){
    const sc=ST.scope;
    return `<div class="notice">Раунд: <strong>${esc(sc.label)}</strong> · матчів: ${sc.items.length} · команд: ${sc.teams.length}</div>
<p class="small muted" style="margin:8px 0">Встав таблицю результатів (можна копіювати прямо з Excel разом із заголовком). Колонки: <strong>Господарі, Рахунок господарів, Рахунок гостей, Гості</strong>${decisive()?", а при нічиїй — <strong>Пен. господарів, Пен. гостей</strong>":""}; усе праворуч ігнорується. Пари мають уже існувати в раунді. Якщо в таблиці господарі/гості переставлені відносно матчу — рахунок розвернеться автоматично.</p>
<textarea id="rrText" class="rsb-text" placeholder="Господарі&#9;Рахунок господарів&#9;Рахунок гостей&#9;Гості&#10;Реал Мадрид&#9;2&#9;1&#9;Барселона">${esc(ST.text)}</textarea>
<div class="actions" style="margin-top:10px"><button type="button" class="btn btn-success" id="rrParse">Розібрати → попередній перегляд</button></div>`;
  }
  function viewPreview(plan){
    const sc=ST.scope;
    const doable=plan.filter(r=>r.status==="new"||(r.status==="change"&&ST.overwrite));
    const opts=cur=>`<option value="">— пропустити —</option>`+sc.teams.map(x=>`<option value="${x.id}" ${cur&&cur.id===x.id?"selected":""}>${esc(x.name)}</option>`).join("");
    const fix=(club,k,team)=>`<select class="rsb-map" data-club="${escAttr(k)}">${opts(team)}</select>`;
    const rows=plan.map(r=>{
      const [cls,lbl]=STATUS[r.status];
      const score=`${r.s1}:${r.s2}${r.p1!=null?` (пен. ${r.p1}:${r.p2})`:""}`;
      const clubCell=(name,k,team)=>team?esc(team.name)+(norm(team.name)!==k?` <span class="small muted">← ${esc(name)}</span>`:""):`<span class="rsb-bad">${esc(name)}</span><div>${fix(name,k,null)}</div>`;
      return `<tr><td>${clubCell(r.home,r.hk,r.A)}</td><td><strong>${esc(score)}</strong></td><td>${clubCell(r.away,r.ak,r.B)}</td>
<td><span class="${cls}">${lbl}</span>${r.note?`<div class="small muted">${esc(r.note)}${r.swap?" · рахунок розвернуто":""}</div>`:(r.swap?`<div class="small muted">рахунок розвернуто (господарі/гості переставлені)</div>`:"")}</td></tr>`;
    }).join("");
    const covered=new Set(plan.filter(r=>r.item).map(r=>r.item.m.id));
    const missing=sc.items.filter(it=>!covered.has(it.m.id)).map(it=>`${getTeam(it.m.team1)?.name||"—"} — ${getTeam(it.m.team2)?.name||"—"}`);
    const changes=plan.filter(r=>r.status==="change").length;
    return `<div class="notice">Раунд: <strong>${esc(sc.label)}</strong>. Рядків: ${plan.length}, буде внесено: <strong>${doable.length}</strong>${changes&&!ST.overwrite?`, пропущено змін: ${changes}`:""}.</div>
${missing.length?`<div class="notice warn" style="margin-top:8px">Матчі раунду без результату в таблиці (${missing.length}): ${missing.slice(0,8).map(esc).join("; ")}${missing.length>8?"…":""}</div>`:""}
<div class="table-wrap" style="margin-top:10px"><table class="rsb-table"><thead><tr><th>Господарі</th><th>Рахунок</th><th>Гості</th><th>Статус</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="small muted" style="margin:8px 0">Невпізнані клуби можна призначити вручну зі списку — відповідність запам'ятається (спільна зі «Статистикою всього раунду»).</p>
${changes?`<label class="small" style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" id="rrOverwrite" ${ST.overwrite?"checked":""}> Змінювати вже внесені результати (${changes}) — гра може запитати підтвердження для кожного</label>`:""}
<div class="actions" style="margin-top:10px"><button type="button" class="btn btn-secondary" id="rrBack">← Назад до тексту</button><button type="button" class="btn btn-success" id="rrApply" ${doable.length?"":"disabled"}>✓ Внести результати (${doable.length})</button></div>`;
  }
  function paint(){
    const back=document.querySelector(".modal-backdrop"); const body=back?.querySelector(".modal-body"); if(!body) return;
    const y=body.scrollTop;
    if(ST.stage==="input"){
      body.innerHTML=viewInput();
      const ta=body.querySelector("#rrText"); ta.oninput=()=>{ST.text=ta.value;};
      body.querySelector("#rrParse").onclick=()=>{
        ST.text=ta.value; if(!ST.text.trim()){ toast("Встав таблицю з результатами.","error"); return; }
        ST.parsed=parseText(ST.text);
        if(!ST.parsed.rows.length){ toast("Не вдалось розпізнати жодного рядка. "+(ST.parsed.errors[0]||""),"error"); return; }
        ST.map={}; ST.stage="preview"; paint();
      };
    } else {
      const plan=buildPlan();
      body.innerHTML=viewPreview(plan)+(ST.parsed.errors.length?`<details class="rsb-skips"><summary>Не розпізнано рядків: ${ST.parsed.errors.length}</summary><ul>${ST.parsed.errors.map(e=>`<li>${esc(e)}</li>`).join("")}</ul></details>`:"");
      body.querySelectorAll(".rsb-map").forEach(sel=>sel.onchange=()=>{ ST.map[sel.dataset.club]=sel.value; paint(); });
      const ow=body.querySelector("#rrOverwrite"); if(ow) ow.onchange=e=>{ ST.overwrite=e.target.checked; paint(); };
      body.querySelector("#rrBack").onclick=()=>{ ST.stage="input"; paint(); };
      body.querySelector("#rrApply").onclick=async ev=>{ ev.target.disabled=true; try{ await applyPlan(); }catch(err){ console.error(err); toast(err.message||"Помилка","error"); ev.target.disabled=false; } };
    }
    body.scrollTop=y;
  }
  function open(kind,key,group){
    ensureStyles();
    const sc=buildScope(kind,key,group);
    if(!sc||!sc.items.length){ toast("У цьому раунді ще немає матчів — спочатку створи пари.","error"); return; }
    Object.assign(ST,{kind,key,group,scope:sc,stage:"input",map:{},parsed:null,overwrite:false});
    showModal(`📋 Результати всього раунду — ${esc(sc.label)}`,`<div></div>`);
    document.querySelector(".modal-backdrop .modal")?.classList.add("rsb-modal");
    paint();
  }

  /* ---------- підключення: друга кнопка поруч зі «Статистика всього раунду» ---------- */
  const origBtn=window.rsbButtonHtml, origHandle=window.rsbHandle;
  window.rsbButtonHtml=function(kind,key,group){
    const res=`<button type="button" class="btn btn-small btn-secondary" data-action="rsb-res-open" data-kind="${kind}" data-key="${escAttr(key)}" ${group?`data-group="${escAttr(group)}"`:""} title="Вставити таблицю результатів (рахунків) одразу для всіх матчів раунду">📋 Результати всього раунду</button>`;
    return res+" "+(origBtn?origBtn(kind,key,group):"");
  };
  window.rsbHandle=function(el,a){
    if(a==="rsb-res-open") return open(el.dataset.kind,el.dataset.key,el.dataset.group||null);
    return origHandle?origHandle(el,a):undefined;
  };
})();
