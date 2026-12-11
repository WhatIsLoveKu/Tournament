/* Анімації та дрібні деталі інтерфейсу (без змін app.js): вхід екрана, підсвітка нових пар, лічильники.
   Вимкнути: localStorage.setItem("fxOff","1") і оновити сторінку (або кнопка «✨ Анімації» в меню). */
(function(){
  if(typeof window.render!=="function") return;
  const off=()=>localStorage.getItem("fxOff")==="1"||matchMedia("(prefers-reduced-motion: reduce)").matches;
  const applyBody=()=>document.body.classList.toggle("fx-off",off());
  applyBody();
  let lastKey=null, lastCount=0, lastKpi=new Map();
  const ITEM_SEL=".card, .match-card-wrap, .group-card, .tournament-row, .stat-card, .section > .card";

  const orig=window.render;
  window.render=function(...a){
    const r=orig.apply(this,a);
    try{ after(); }catch(e){ console.warn("polish:",e); }
    return r;
  };

  function after(){
    if(off()) return;
    const view=document.getElementById("view"); if(!view) return;
    const key=[window.app&&app.view, window.app&&app.activeTournamentId, window.app&&app.activeRound].join("|");
    const changed=key!==lastKey;
    // 1. Вхід екрана — лише коли змінився екран / турнір / раунд (не при кожному введенні рахунку)
    if(changed){
      let i=0; view.querySelectorAll(ITEM_SEL).forEach(el=>{ if(i<14){ el.classList.add("fx-item"); el.style.setProperty("--fxi",i++); } });
      view.classList.remove("fx-enter"); void view.offsetWidth; view.classList.add("fx-enter");
      setTimeout(()=>view.classList.remove("fx-enter"),1200);
    }
    // 2. Нові картки матчів на тому ж екрані — зелений спалах
    const cards=[...view.querySelectorAll(".match-card")];
    if(!changed && cards.length>lastCount && lastCount>0) cards.slice(lastCount).forEach(c=>c.classList.add("fx-new"));
    lastCount=cards.length;
    // 3. Лічильники KPI, що змінилися — «пульс»
    const cur=new Map();
    view.querySelectorAll(".kpi-line").forEach(line=>{
      const lab=line.firstElementChild?.textContent?.trim(), val=line.querySelector("strong")||line.lastElementChild;
      if(!lab||!val) return; const k=key+"|"+lab; cur.set(k,val.textContent);
      if(!changed&&lastKpi.has(k)&&lastKpi.get(k)!==val.textContent){ val.classList.add("fx-pop"); }
    });
    lastKpi=cur; lastKey=key;
  }

  // перемикач анімацій — іконка в групі кнопок шапки (поруч з експортом / імпортом)
  function mount(){
    if(document.getElementById("fxToggle")) return;
    const host=document.querySelector(".top-actions"); if(!host) return;
    const b=document.createElement("button"); b.id="fxToggle"; b.type="button"; b.className="icon-action";
    b.setAttribute("aria-label","Анімації");
    const paint=()=>{ const on=localStorage.getItem("fxOff")!=="1"; b.textContent="✨"; b.style.opacity=on?"1":".45"; b.title=on?"Анімації увімкнено (натисни, щоб вимкнути)":"Анімації вимкнено (натисни, щоб увімкнути)"; };
    b.onclick=()=>{ localStorage.setItem("fxOff",localStorage.getItem("fxOff")==="1"?"0":"1"); applyBody(); paint(); };
    paint();
    const avatar=host.querySelector(".avatar-chip"); host.insertBefore(b,avatar||null);
  }
  mount(); setTimeout(()=>{ mount(); after(); },0);
})();
