/* ============================================================================
   «⭐ Зірковість із FIFA» — зірковість клубів із сили складу FIFA 20.

   Файл готує редактор складів (Claude outputs/squad_editor.py → «⭐ Сила клубів» → «Експорт для
   Конструктора»): для кожного клубу OVR найкращих 11 (4-3-3), ATT/MID/DEF і зірки 0,5–5.
   Тут: вкладка «Склад» → кнопка поруч із «🎲 Жеребкування команд для менеджерів».
     1. Обираєш файл «Сила клубів — ….json».
     2. Кожна команда активного турніру зіставляється з клубом FIFA (назва, альтернативні назви з
        club_aliases.csv, нормалізація без діакритики й «FC/CF/…»). Невпізнані — вибір зі списку
        (відповідність запам'ятовується).
     3. «Застосувати» записує зірки в глобальний запис команди (database.teams[].stars) — ті самі,
        що редагуються в Club Draw і що враховує рейтинг Elo («поправка за зірки клубу»).
   ========================================================================== */
(function(){
  const MAP_KEY="fifa_club_stars_map_v1";
  const ST={data:null,map:{},rows:null};
  const NOISE=new Set(["fc","cf","sk","ac","as","sc","afc","fk","ssc","ss","club","cd","ud","sd","rcd","rc","vfl","vfb","fsv","bv","sl","de","calcio","1"]);
  const norm=s=>String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()
    .replace(/&/g," and ").replace(/[^a-z0-9а-яіїєґё]+/g," ").trim().replace(/\s+/g," ");
  const core=s=>norm(s).split(" ").filter(w=>w&&!NOISE.has(w));
  const loadMap=()=>{ try{ return JSON.parse(localStorage.getItem(MAP_KEY)||"{}")||{}; }catch(e){ return {}; } };
  const saveMap=m=>{ try{ localStorage.setItem(MAP_KEY,JSON.stringify(m)); }catch(e){} };
  const fmt=v=>String(v).replace(".",",");
  const curStars=team=>{ try{ return typeof window.clubStars==="function"?window.clubStars(team.id,team.name):null; }catch(e){ return null; } };

  /* пошук клубу FIFA для команди Конструктора */
  function matchClub(team,clubs){
    const n=norm(team.name), c=core(team.name).join(" ");
    const names=cl=>[cl.name,...(cl.aliases||[])];
    let hit=clubs.filter(cl=>names(cl).some(x=>norm(x)===n)); if(hit.length===1) return hit[0];
    if(c){ hit=clubs.filter(cl=>names(cl).some(x=>core(x).join(" ")===c)); if(hit.length===1) return hit[0]; }
    const A=core(team.name); if(!A.length) return null;
    hit=clubs.filter(cl=>names(cl).some(x=>{ const B=core(x); if(!B.length) return false; const [s,l]=A.length<=B.length?[A,B]:[B,A]; return s.every(w=>l.includes(w)); }));
    return hit.length===1?hit[0]:null;
  }

  function buildRows(){
    const t=currentTournament(), clubs=ST.data.clubs, saved=loadMap();
    const byName=new Map(clubs.map(c=>[c.name,c]));
    return [...t.teams].sort(teamNameCompare).map(team=>{
      const k=norm(team.name); let club=null, how="";
      if(Object.prototype.hasOwnProperty.call(ST.map,k)){ club=ST.map[k]?byName.get(ST.map[k])||null:null; how="вручну"; }
      else if(saved[k]&&byName.has(saved[k])){ club=byName.get(saved[k]); how="збережено"; }
      else { club=matchClub(team,clubs); how=club?"авто":""; }
      return {team,key:k,club,how,old:curStars(team)};
    });
  }

  function view(){
    const rows=ST.rows=buildRows(), clubs=ST.data.clubs;
    const opts=sel=>`<option value="">— не змінювати —</option>`+clubs.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>`<option value="${escAttr(c.name)}" ${sel&&sel.name===c.name?"selected":""}>${esc(c.name)} · ${c.ovr} · ★${fmt(c.stars)}</option>`).join("");
    const ok=rows.filter(r=>r.club), changed=ok.filter(r=>r.old!==r.club.stars);
    const body=rows.map(r=>{
      const nw=r.club?r.club.stars:null, diff=nw!=null&&r.old!==nw;
      return `<tr><td>${esc(r.team.name)}</td><td><select class="fs-map" data-key="${escAttr(r.key)}" style="max-width:270px">${opts(r.club)}</select>${r.how?` <span class="small muted">${r.how}</span>`:""}</td>
<td>${r.club?`${r.club.ovr} <span class="small muted">A ${r.club.att??"—"} · M ${r.club.mid??"—"} · D ${r.club.def??"—"}</span>`:"—"}</td>
<td>${r.old!=null?"★"+fmt(r.old):"—"}</td><td>${nw!=null?`<strong class="${diff?"rsb-warn":"rsb-ok"}">★${fmt(nw)}</strong>`:`<span class="rsb-bad">не знайдено</span>`}</td></tr>`;
    }).join("");
    return `<div class="notice">Склад FIFA: <strong>${esc(ST.data.squad||"—")}</strong> (${esc(ST.data.source||"")}), клубів у файлі: ${clubs.length}. ${esc(ST.data.method||"")}.</div>
<div class="notice" style="margin-top:8px">Команд турніру: ${rows.length} · зіставлено: <strong>${ok.length}</strong> · зміниться зірковість: <strong>${changed.length}</strong>${rows.length-ok.length?` · без пари: ${rows.length-ok.length}`:""}</div>
<div class="table-wrap" style="margin-top:10px"><table class="rsb-table"><thead><tr><th>Команда</th><th>Клуб FIFA</th><th>OVR (найкращі 11)</th><th>Зараз</th><th>Нова</th></tr></thead><tbody>${body}</tbody></table></div>
<p class="small muted" style="margin:8px 0">Зірки записуються в базу команд — ті самі, що в Club Draw (⚙ «Клуби») і в рейтингу Elo. Відповідність, обрану вручну, буде запам'ятовано.</p>
<div class="actions"><button type="button" class="btn btn-success" id="fsApply" ${changed.length?"":"disabled"}>⭐ Застосувати (${changed.length})</button></div>`;
  }
  function paint(){
    const b=document.querySelector(".modal-backdrop .modal-body"); if(!b) return;
    b.innerHTML=view();
    b.querySelectorAll(".fs-map").forEach(s=>s.onchange=()=>{ ST.map[s.dataset.key]=s.value; paint(); });
    b.querySelector("#fsApply").onclick=apply;
  }
  async function apply(){
    const saved=loadMap(); let n=0;
    ST.rows.forEach(r=>{
      if(!r.club) return;
      if(r.how==="вручну"||r.how==="збережено") saved[r.key]=r.club.name;
      const g=app.database.teams.find(q=>q.id===r.team.id);
      if(g&&r.old!==r.club.stars){ g.stars=r.club.stars; n++; }
    });
    saveMap(saved);
    await persist();
    document.querySelector(".modal-backdrop")?.remove();
    render();
    toast(`Зірковість оновлено для ${n} клубів (склад FIFA «${ST.data.squad||""}»).`,"success");
  }
  function pickFile(){
    const inp=document.createElement("input"); inp.type="file"; inp.accept=".json,application/json";
    inp.onchange=()=>{
      const f=inp.files&&inp.files[0]; if(!f) return;
      const rd=new FileReader();
      rd.onload=()=>{
        let data; try{ data=JSON.parse(rd.result); }catch(e){ toast("Файл не є JSON.","error"); return; }
        if(data.format!=="fifa-club-strength-v1"||!Array.isArray(data.clubs)){ toast("Це не файл «Сила клубів» з редактора складів.","error"); return; }
        if(!currentTournament()?.teams?.length){ toast("В активному турнірі немає команд.","error"); return; }
        Object.assign(ST,{data,map:{}});
        showModal("⭐ Зірковість із FIFA",`<div></div>`);
        document.querySelector(".modal-backdrop .modal")?.classList.add("rsb-modal");
        window.rsbInternals?.ensureStyles?.();
        paint();
      };
      rd.readAsText(f,"utf-8");
    };
    inp.click();
  }

  /* кнопка поруч із «🎲 Жеребкування команд для менеджерів» */
  const origBtn=window.clubDrawButtonHtml, origHandle=window.clubDrawHandle;
  window.clubDrawButtonHtml=function(){
    return (origBtn?origBtn():"")+` <button type="button" class="btn btn-secondary" data-action="cd-fifa-stars" title="Оновити зірковість клубів за силою складу FIFA 20 (файл із редактора складів)">⭐ Зірковість із FIFA</button>`;
  };
  window.clubDrawHandle=function(el,a){
    if(a==="cd-fifa-stars") return pickFile();
    return origHandle?origHandle(el,a):undefined;
  };
})();
