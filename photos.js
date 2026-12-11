/* Фото гравців у Конструкторі (варіант А — спільна папка з редактором складів).
   Фото лежать у «Documents/FIFA 20 — дані/Фото гравців/<FIFA ID>.png»; список наявних — index.js у тій самій папці
   (його пише photos.py / кнопка «📷 Фото для Конструктора» в панелі запуску).
   Модуль нічого не змінює в даних: після кожного рендера він лише «прикрашає» DOM —
     • посилання на футболіста → маленьке кругле фото перед іменем (таблиці, топи, Зал слави, модалки);
     • картки нагород (.metric) → більше фото; поле (команда / антикоманда) → обличчя замість футболок,
       найкращий за AVG — у золотій рамці; профіль футболіста → велике фото в шапці;
     • рядки статистики гравців у матчі → маленька іконка.
   Немає фото → кружечок з ініціалами. */
(function(){
  // поза папкою гри (EA app синхронізує settings/ з хмарою перед запуском FIFA): Documents/FIFA 20 — дані/
  const BASE=`../../../${(window.GAME&&GAME.mediaDir)||"FIFA 20 — дані"}/Фото гравців/`;
  let ids=new Set();

  function loadIndex(cb){
    const s=document.createElement("script");
    s.src=encodeURI(BASE+"index.js")+"?t="+Date.now();
    s.onload=()=>{ ids=new Set((window.FIFA_PHOTOS||[]).map(String)); cb(); };
    s.onerror=()=>cb();               // папки/індексу немає — лише ініціали
    document.head.appendChild(s);
  }

  const fb=id=>{ try{ return typeof getFootballer==="function"?getFootballer(id):null; }catch(e){ return null; } };
  const initials=name=>{
    const p=String(name||"").replace(/[.\-]/g," ").trim().split(/\s+/).filter(Boolean);
    if(!p.length) return "?";
    return ((p.length>1?p[0][0]+p[p.length-1][0]:p[0].slice(0,2))||"?").toUpperCase();
  };
  const hue=name=>{ let h=0; for(const c of String(name||"")) h=(h*31+c.charCodeAt(0))%360; return h; };

  /* Створити аватар: <img> або кружечок з ініціалами. size — px, cls — додаткові класи. */
  function avatar(f, size, cls){
    const el=document.createElement("span");
    el.className="fbav"+(cls?" "+cls:"");
    el.style.setProperty("--s",size+"px");
    el.dataset.ph="1";
    const name=f?f.name:"";
    const fid=f&&f.fifaId!=null&&f.fifaId!==""?String(f.fifaId):null;
    const ini=()=>{ el.classList.add("ini"); el.textContent=initials(name); el.style.setProperty("--h",hue(name)); };
    if(fid&&ids.has(fid)){
      const img=document.createElement("img");
      img.alt=""; img.decoding="async";
      img.src=encodeURI(BASE+fid+".png");
      img.onerror=()=>{ img.remove(); ini(); };
      el.appendChild(img);
    } else ini();
    return el;
  }

  function decoratePitch(pitch){
    let best=null, bestV=-1;
    pitch.querySelectorAll(".pitch-slot:not(.is-empty)").forEach(slot=>{
      const link=slot.querySelector(".team-link[data-footballer]");
      const jersey=slot.querySelector(".jersey");
      if(!link||!jersey||jersey.dataset.ph) return;
      jersey.dataset.ph="1";
      const a=avatar(fb(link.dataset.footballer),54,"fbav-pitch");
      a.title=jersey.textContent.trim();
      // колір футболки (позиція) лишається рамкою навколо фото
      a.style.setProperty("--ring",getComputedStyle(jersey).backgroundColor);
      jersey.replaceWith(a);
      slot.classList.add("has-face");
      const r=parseFloat(slot.querySelector(".pitch-slot-rating")?.textContent||"");
      if(r>bestV){ bestV=r; best=a; }
    });
    if(best&&bestV>0) best.classList.add("gold");
  }

  function decorateProfile(view){
    if(typeof app==="undefined"||app.view!=="footballers"||!app.selectedFootballerId) return;
    const head=view.querySelector(".page-head");
    if(!head||head.dataset.ph) return;
    const f=fb(app.selectedFootballerId); if(!f) return;
    head.dataset.ph="1";
    const left=head.firstElementChild; if(!left) return;
    const wrap=document.createElement("div");
    wrap.className="fbav-profile";
    left.replaceWith(wrap);
    wrap.appendChild(avatar(f,112,"gold"));
    wrap.appendChild(left);
  }

  function decorateLinks(root){
    root.querySelectorAll('.team-link[data-action="select-footballer"][data-footballer]').forEach(link=>{
      if(link.dataset.ph) return;
      link.dataset.ph="1";
      if(link.closest(".pitch-slot")) return;          // на полі — окремо
      const prev=link.previousElementSibling;
      if(prev&&prev.classList.contains("fbav")) return;
      const f=fb(link.dataset.footballer);
      if(!f) return;
      let size=24, cls="";
      if(link.closest(".metric")){ size=46; cls="gold"; }
      else if(link.closest(".top5-head")) size=30;
      else if(link.closest(".race-name")) size=20;
      const a=avatar(f,size,cls);
      a.classList.add("fbav-inline");
      link.parentNode.insertBefore(a,link);
    });
  }

  function decoratePstat(root){
    root.querySelectorAll(".pstat-row[data-fid]").forEach(row=>{
      const nm=row.querySelector(".pstat-name");
      if(!nm||nm.dataset.ph) return;
      nm.dataset.ph="1";
      const f=fb(row.dataset.fid); if(!f) return;
      nm.insertBefore(avatar(f,22,"fbav-inline"),nm.firstChild);
    });
  }

  /* ---------- герби клубів / прапори збірних ---------- */
  const CBASE=`../../../${(window.GAME&&GAME.mediaDir)||"FIFA 20 — дані"}/Герби/`;
  let crestIds=new Set(), crestNames={};
  const STOP=new Set("fc cf sk jk afc sc ac cfp sv ssc as rc cd ud club de calcio fk nk bk if ff sl tsg vfb vfl 1 the".split(" "));
  const norm=s=>String(s||"").normalize("NFD").replace(/\p{Mn}/gu,"").toLowerCase().replace(/[^0-9a-zа-яіїєґё]+/g," ").trim();
  const soft=s=>norm(s).split(" ").filter(w=>w&&!STOP.has(w)).join(" ");
  function crestTid(name){
    const n=norm(name); if(!n) return null;
    const t=crestNames[n]||crestNames[soft(name)];
    return t&&crestIds.has(String(t))?String(t):null;
  }
  function crestHtml(name){
    const t=crestTid(name);
    return t?`<img class="crest" src="${encodeURI(CBASE+t+".png")}" alt="" onerror="this.remove()">`:"";
  }
  function crestEl(name){
    const t=crestTid(name); if(!t) return null;
    const img=document.createElement("img");
    img.className="crest"; img.alt=""; img.src=encodeURI(CBASE+t+".png"); img.onerror=()=>img.remove();
    return img;
  }
  function loadCrests(cb){
    const s=document.createElement("script");
    s.src=encodeURI(CBASE+"index.js")+"?t="+Date.now();
    s.onload=()=>{ const c=window.FIFA_CRESTS||{}; crestIds=new Set((c.ids||[]).map(String)); crestNames=c.names||{}; cb(); };
    s.onerror=()=>cb();
    document.head.appendChild(s);
  }
  // назви команд у матчах / групах / сітці / таблицях проходять через teamNameWithAvatar — додаємо герб на початок
  function wrapTeamName(){
    if(typeof window.teamNameWithAvatar!=="function"||window.teamNameWithAvatar.__crest) return;
    const orig=window.teamNameWithAvatar;
    const w=function(name){ const h=orig.apply(this,arguments); return localStorage.getItem("photosOff")==="1"?h:crestHtml(name)+h; };
    w.__crest=true; window.teamNameWithAvatar=w;
  }
  const teamNameById=id=>{
    try{
      const g=app.database.teams.find(x=>x.id===id); if(g) return g.name;
      for(const t of app.database.tournaments){ const x=(t.teams||[]).find(x=>x.id===id); if(x) return x.name; }
    }catch(e){}
    return null;
  };
  function decorateTeams(root){
    root.querySelectorAll(".team-link[data-team]").forEach(link=>{
      if(link.dataset.cr) return; link.dataset.cr="1";
      if(link.querySelector(".crest")) return;
      const img=crestEl(teamNameById(link.dataset.team)||link.textContent.replace(/^[^\p{L}\d]+/u,""));
      if(img) link.insertBefore(img,link.firstChild);
    });
    root.querySelectorAll("[data-crest]").forEach(el=>{
      if(el.dataset.cr) return; el.dataset.cr="1";
      const img=crestEl(el.dataset.crest); if(img) el.insertBefore(img,el.firstChild);
    });
  }

  function decorate(){
    const view=document.getElementById("view");
    if(view) decorateProfile(view);
    document.querySelectorAll(".pitch").forEach(decoratePitch);
    decorateLinks(document.body);
    decoratePstat(document.body);
    decorateTeams(document.body);
  }

  let queued=false;
  const schedule=()=>{ if(queued) return; queued=true; requestAnimationFrame(()=>{ queued=false; decorate(); }); };

  function start(){
    if(localStorage.getItem("photosOff")==="1") return;
    wrapTeamName();
    if(typeof render==="function"&&typeof app!=="undefined"&&app.database) try{ render(); }catch(e){}   // перемалювати вже з гербами
    decorate();
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  }
  const boot=()=>loadIndex(()=>loadCrests(start));
  window.FBPhotos={ reload:()=>loadIndex(()=>loadCrests(()=>{ if(typeof render==="function") render(); decorate(); })), has:id=>ids.has(String(id)), crest:crestTid };
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",boot);
  else boot();
})();
