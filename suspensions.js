/* 🟥 Дискваліфікації за картки (ті самі правила, що в майстрі раунду панелі запуску — suspensions.py):
     • червона — 1 матч (вилучення за дві жовті гра записує як червону);
     • 3 жовті за турнір (накопичуються весь турнір) — 1 матч, лічильник −3;
     • 3-тя жовта + червона в одному матчі — 2 матчі;
     • відбувається в наступному матчі команди; порушення — дискваліфікований має статистику в матчі.
   Рахується з даних Конструктора (playerStats матчів поточного турніру) і нічого в них не змінює.
   Де видно: біля імені футболіста — 🟥 (дискваліфікований) / 🟨2 (на межі); в «Огляді» — блок
   «Дискваліфікації»; у попередньому перегляді автожеребу — хто з команд жеребу пропускає матч. */
(function(){
  const LIMIT=3;
  const PO_LABEL={third:"Матч за 3-тє"};

  function roundsOf(t){
    const list=collectAllMatches(t).filter(x=>x.m.status==="complete");
    let po=[]; try{ po=playoffRoundsFor(t)||[]; }catch(e){}
    const poIdx=k=>{ if(k==="third") k="final"; return po.findIndex(x=>x.key===k); };
    const groups=new Map();
    list.forEach(x=>{
      let key, label;
      if(x.stage==="group"){ key=Number(x.m.tour||0); label=`Тур ${x.m.tour||"?"}`; }
      else if(x.stage==="swiss"){ key=x.order; label=`Раунд ${x.order}`; }
      else{
        const i=poIdx(x.m.roundKey);
        key=i>=0?1000+i:x.order; label=i>=0?(x.m.roundKey==="final"||x.m.roundKey==="third"?"Фінал / за 3-тє":po[i].label):(x.m.roundKey||"Плей-офф");
      }
      if(!groups.has(key)) groups.set(key,{key,label,matches:[]});
      groups.get(key).matches.push(x.m);
    });
    return [...groups.values()].sort((a,b)=>a.key-b.key);
  }

  function compute(t){
    const ban=new Map(), yel=new Map(), team=new Map(), why=new Map(), viol=[];
    if(!t) return {ban,yel,team,why,viol,rounds:0};
    const rounds=roundsOf(t);
    rounds.forEach(r=>{
      const teams=new Set(), onPitch=new Set(), rows=[];
      r.matches.forEach(m=>{
        [1,2].forEach(side=>{
          const tid=m[`team${side}`]; if(tid) teams.add(tid);
          (m[`playerStats${side}`]||[]).forEach(s=>{ if(!s||!s.fid) return; onPitch.add(s.fid); rows.push({fid:s.fid,tid,yc:Number(s.yc||0),rc:Number(s.rc||0)}); });
        });
      });
      // 1) відбуття
      [...ban.keys()].forEach(fid=>{
        if(ban.get(fid)>0&&teams.has(team.get(fid))){
          if(onPitch.has(fid)) viol.push({fid,team:team.get(fid),round:r.label});
          ban.set(fid,ban.get(fid)-1);
          if(!ban.get(fid)){ ban.delete(fid); why.delete(fid); }
        }
      });
      // 2) нові картки
      rows.forEach(x=>{
        team.set(x.fid,x.tid);
        if(x.rc){ ban.set(x.fid,(ban.get(x.fid)||0)+x.rc); (why.get(x.fid)||why.set(x.fid,[]).get(x.fid)).push(`🟥 червона — ${r.label}`); }
        if(x.yc){
          let n=(yel.get(x.fid)||0)+x.yc;
          while(n>=LIMIT){ n-=LIMIT; ban.set(x.fid,(ban.get(x.fid)||0)+1); (why.get(x.fid)||why.set(x.fid,[]).get(x.fid)).push(`🟨 ${LIMIT}-тя жовта — ${r.label}`); }
          yel.set(x.fid,n);
        }
      });
    });
    return {ban,yel,team,why,viol,rounds:rounds.length};
  }

  let cache={sig:null,res:null};
  function state(){
    const t=typeof currentTournament==="function"?currentTournament():null;
    if(!t) return null;
    let n=0, c=0;
    collectAllMatches(t).forEach(({m})=>{ if(m.status!=="complete") return; n++; [1,2].forEach(s=>(m[`playerStats${s}`]||[]).forEach(x=>{ c+=(Number(x.yc||0)+7*Number(x.rc||0))*(1+(x.fid||"").length); })); });
    const sig=`${t.id}|${n}|${c}`;
    if(cache.sig!==sig) cache={sig,res:compute(t),t};
    return cache.res;
  }

  const fbName=fid=>{ try{ return getFootballer(fid)?.name||fid; }catch(e){ return fid; } };
  const tName=tid=>{ const t=currentTournament(); const x=(t?.teams||[]).find(z=>z.id===tid)||app.database.teams.find(z=>z.id===tid); return x?x.name:"—"; };
  const fbLink=fid=>`<span class="team-link" data-action="select-footballer" data-footballer="${esc(fid)}">${esc(fbName(fid))}</span>`;
  const teamLink=tid=>`<span class="team-link" data-action="global-team-details" data-team="${esc(tid)}">${esc(tName(tid))}</span>`;

  /* Команда ще в турнірі? Вилетіла (програла завершений матч плей-офф і більше не має матчів, або не потрапила
     в сітку після групового етапу) — її дискваліфікації згоряють. Турнір завершено — згоріли всі. */
  function aliveFn(){
    const t=currentTournament(); if(!t) return ()=>true;
    if(t.playoffs?.status==="complete") return ()=>false;
    const po=(t.playoffs?.matches||[]).filter(m=>m.team1||m.team2);
    if(!po.length) return ()=>true;
    const pending=new Set(), lost=new Set(), inPo=new Set();
    po.forEach(m=>{ [m.team1,m.team2].forEach(x=>x&&inPo.add(x));
      if(m.status!=="complete"){ [m.team1,m.team2].forEach(x=>x&&pending.add(x)); return; }
      const loser=m.winner?(m.winner===m.team1?m.team2:m.team1):null; if(loser) lost.add(loser); });
    return tid=>pending.has(tid)||(inPo.has(tid)&&!lost.has(tid));
  }

  function listHtml(S, teamFilter){
    const alive=aliveFn();
    const ok=tid=>(!teamFilter||teamFilter.has(tid))&&alive(tid);
    const bans=[...S.ban.entries()].filter(([fid])=>ok(S.team.get(fid))).sort((a,b)=>tName(S.team.get(a[0])).localeCompare(tName(S.team.get(b[0]))));
    const edge=[...S.yel.entries()].filter(([fid,n])=>n===LIMIT-1&&!S.ban.has(fid)&&ok(S.team.get(fid)));
    const b=bans.length?`<table class="susp-table"><tbody>${bans.map(([fid,n])=>`<tr><td>🟥</td><td>${fbLink(fid)}</td><td>${teamLink(S.team.get(fid))}</td><td class="small muted">${esc((S.why.get(fid)||[]).join("; "))}${n>1?` · <strong>ще ${n} матчі</strong>`:""}</td></tr>`).join("")}</tbody></table>`:`<div class="small muted">Дискваліфікованих немає.</div>`;
    const e=edge.length?`<div class="small" style="margin-top:8px">🟨 <strong>На межі (2 жовті):</strong> ${edge.map(([fid])=>`${fbLink(fid)} <span class="muted">(${esc(tName(S.team.get(fid)))})</span>`).join(", ")}</div>`:"";
    return {html:b+e, count:bans.length};
  }

  /* блок для попереднього перегляду жеребу (rounddraw.js): лише команди цього жеребу */
  function drawHtml(teamIds){
    const S=state(); if(!S||!S.rounds) return "";
    const {html,count}=listHtml(S,new Set(teamIds));
    return `<details class="notice ${count?"warn":""}" style="margin-top:8px" ${count?"open":""}><summary><strong>🟥 Дискваліфіковані на цей раунд: ${count}</strong> <span class="small muted">(червона — 1 матч, 3 жовті за турнір — 1 матч)</span></summary><div style="margin-top:6px">${html}</div></details>`;
  }

  function decorateDashboard(view){
    if(app.view!=="dashboard"||view.querySelector("#suspCard")) return;
    const S=state(); if(!S||!S.rounds) return;
    const {html,count}=listHtml(S,null);
    const viol=S.viol.length?`<details class="notice warn" style="margin-top:8px"><summary>⚠ <strong>Порушення: ${S.viol.length}</strong> <span class="small muted">— дискваліфікований має статистику в матчі, який мав пропустити</span></summary><div style="margin-top:6px">${S.viol.map(v=>`${fbLink(v.fid)} (${esc(tName(v.team))}) — ${esc(v.round)}`).join("<br>")}</div></details>`:"";
    const done=currentTournament()?.playoffs?.status==="complete";
    const card=document.createElement("div");
    card.className="section card"; card.id="suspCard"; card.style.marginTop="14px";
    card.innerHTML=`<div class="section-head"><h2>🟥 Дискваліфікації${count?` <span class="small muted">(${count})</span>`:""}</h2><span class="small muted">червона — 1 матч · 3 жовті за турнір — 1 матч · пропуск — у наступному матчі команди</span></div>${done?`<div class="small muted">Турнір завершено — невідбуті дискваліфікації згоріли.</div>`:html}${viol}`;
    const head=view.querySelector(".page-head");
    if(head&&head.nextSibling) head.parentNode.insertBefore(card,head.nextSibling); else view.appendChild(card);
  }

  const NO_BADGE=new Set(["halloffame","ranking","compare","elo","database"]);
  function decorateBadges(root){
    if(NO_BADGE.has(app.view)) return;
    const S=state(); if(!S||!S.rounds) return;
    const alive=aliveFn();
    root.querySelectorAll('.team-link[data-action="select-footballer"][data-footballer]').forEach(link=>{
      if(link.dataset.sp) return; link.dataset.sp="1";
      const fid=link.dataset.footballer;
      if(!alive(S.team.get(fid))) return;
      let b=null;
      if(S.ban.has(fid)){ b=document.createElement("span"); b.className="susp-badge red"; b.textContent="🟥"; b.title="Дискваліфікований: "+(S.why.get(fid)||[]).join("; "); }
      else if(S.yel.get(fid)===LIMIT-1){ b=document.createElement("span"); b.className="susp-badge yellow"; b.textContent="🟨2"; b.title="2 жовті — наступна = пропуск матчу"; }
      if(b) link.after(b);
    });
  }

  function decorate(){
    if(typeof app==="undefined"||!app.database) return;
    const view=document.getElementById("view");
    try{ if(view) decorateDashboard(view); decorateBadges(document.body); }catch(e){ console.warn("suspensions:",e); }
  }
  let queued=false;
  const schedule=()=>{ if(queued) return; queued=true; requestAnimationFrame(()=>{ queued=false; decorate(); }); };
  function start(){
    const st=document.createElement("style");
    st.textContent=`.susp-badge{margin-left:.3em;font-size:.85em;cursor:help}.susp-badge.yellow{font-weight:700;color:#f5c542}
.susp-table{width:auto;border-collapse:collapse}.susp-table td{padding:4px 10px 4px 0;vertical-align:middle}`;
    document.head.appendChild(st);
    decorate();
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
  }
  window.FBSusp={compute,state,drawHtml};
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",start); else start();
})();
