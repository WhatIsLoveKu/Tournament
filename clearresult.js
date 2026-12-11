/* ============================================================================
   «↩ Скинути результат» — повертає зіграний матч до стану «незавершена пара».
   Кнопка з'являється у формі рахунку завершеного матчу (швейцарка, групи/ліга/Єдина Ліга, плей-офф).
   Рахунок, пенальті, картки та статистика гравців матчу очищаються; пара залишається.
   Наслідки (залежні пари наступних раундів / плей-офф) показуються в підтвердженні й видаляються.
   Подвійне вибування не підтримується (там редагування завершених матчів заборонене).
   ========================================================================== */
(function(){
  if(typeof window.renderScoreForm!=="function") return;

  /* ---- кнопка у формі рахунку ---- */
  const orig=window.renderScoreForm;
  window.renderScoreForm=function(match,opts){
    const html=orig.apply(this,arguments);
    if(!match||match.status!=="complete"||!opts||opts.context==="doubleelim") return html;
    const attrs=`data-clear-match="${match.id}" data-context="${opts.context}"${opts.roundNumber!=null?` data-round="${opts.roundNumber}"`:""}${opts.groupKey?` data-group="${escAttr(opts.groupKey)}"`:""}`;
    const btn=`<button type="button" class="btn btn-small btn-danger clear-result-btn" ${attrs} title="Повернути матч до стану незавершеної пари (рахунок і статистика будуть очищені)">↩ Скинути результат</button>`;
    const i=html.lastIndexOf("</div>");
    return i<0?html+btn:html.slice(0,i)+btn+html.slice(i);
  };

  document.addEventListener("click",ev=>{
    const el=ev.target.closest?.("[data-clear-match]"); if(!el) return;
    ev.preventDefault(); ev.stopPropagation();
    clearResult(el.dataset.context,el.dataset.clearMatch,el.dataset.round?Number(el.dataset.round):null,el.dataset.group||null)
      .catch(err=>{ console.error(err); toast(err.message||"Не вдалося скинути результат","error"); });
  },true);

  const blankMatch=m=>{
    m.score1=null; m.score2=null; m.pen1=null; m.pen2=null;
    m.yellow1=0; m.red1=0; m.yellow2=0; m.red2=0;
    m.playerStats1=[]; m.playerStats2=[];
    m.winner=null; if("result" in m) m.result=null;
    m.status="pending"; delete m.completedAt;
  };
  const names=m=>`${getTeam(m.team1)?.name||"—"} ${m.score1}:${m.score2} ${getTeam(m.team2)?.name||"—"}`;
  const hasStats=m=>(m.playerStats1?.length||0)+(m.playerStats2?.length||0)>0;
  const baseMsg=m=>`Скинути результат матчу ${names(m)}?\n\nМатч повернеться до стану «незавершена пара»: рахунок, пенальті, картки${hasStats(m)?" і статистика гравців цього матчу (GLS/AST/AVG…) буде видалена":""}.`;

  async function clearResult(context,matchId,round,groupKey){
    const t=currentTournament();
    if(context==="swiss") return clearSwiss(t,matchId,round);
    if(context==="group") return clearGroup(t,matchId,groupKey);
    if(context==="playoff") return clearPlayoff(t,matchId);
    throw new Error("Для цього формату скидання результату не підтримується.");
  }

  /* ---- швейцарка ---- */
  function planSwissClear(t,n,m){
    const total=tournamentRoundsCount(t), from=new Map([[m.team1,n],[m.team2,n]]), removals=[];
    for(let r=n+1;r<=total;r++){
      t.rounds[r-1].matches.forEach(x=>{
        const a=from.get(x.team1), b=from.get(x.team2);
        if((a!==undefined&&a<r)||(b!==undefined&&b<r)){
          removals.push({round:r,match:x});
          if(!(from.get(x.team1)<=r)) from.set(x.team1,r);
          if(!(from.get(x.team2)<=r)) from.set(x.team2,r);
        }
      });
    }
    const rec=new Map(t.teams.map(x=>[x.id,{w:x.wins,l:x.losses}]));
    const bump=(id,dw,dl)=>{ const e=rec.get(id); if(e){ e.w+=dw; e.l+=dl; } };
    removals.forEach(({match:x})=>{ if(x.status==="complete"&&x.winner){ bump(x.winner,-1,0); bump(x.winner===x.team1?x.team2:x.team1,0,-1); } });
    bump(m.winner,-1,0); bump(m.winner===m.team1?m.team2:m.team1,0,-1);       // сам матч більше не рахується
    const wq=swissWinsToQualify(t);
    const droppedIds=t.teams.filter(x=>x.status==="qualified"&&rec.get(x.id).w<wq).map(x=>x.id);
    const playoffsActive=!!t.playoffs&&(t.playoffs.status!=="locked"||t.playoffs.matches.length>0);
    const fullPlayoffReset=playoffsActive&&removals.length>0;
    let playoffDrop=[];
    if(playoffsActive&&!fullPlayoffReset&&droppedIds.length){
      const seeds=t.playoffs.matches.filter(x=>droppedIds.includes(x.team1)||droppedIds.includes(x.team2));
      playoffDrop=playoffMatchesToInvalidate(t,seeds,true);
    }
    return {removals,droppedIds,qualifiedChanged:droppedIds.length>0,fullPlayoffReset,playoffDrop,playoffsActive};
  }
  async function clearSwiss(t,matchId,n){
    const rd=getRound(n), m=rd?.matches.find(x=>x.id===matchId); if(!m) throw new Error("Матч не знайдено.");
    if(m.status!=="complete") return;
    const plan=planSwissClear(t,n,m), parts=[];
    if(plan.removals.length) parts.push(`буде видалено пар у наступних раундах: ${plan.removals.length}`);
    if(plan.fullPlayoffReset) parts.push("плей-офф буде скинуто");
    else if(plan.playoffDrop.length) parts.push(`у плей-офф буде видалено матчів: ${plan.playoffDrop.length}`);
    if(!confirm(baseMsg(m)+(parts.length?"\n\nНаслідки: "+parts.join("; ")+".":"")+"\n\nПродовжити?")) return;
    applySwissPlan(t,plan);
    if(m.status==="complete") undoMatchResult(m);
    blankMatch(m);
    // раунд знову відкритий, наступні без пар — заблоковані
    if(rd.status==="complete"){ rd.status="open"; rd.completedAt=null; }
    for(let r=n+1;r<=tournamentRoundsCount(t);r++){ const x=t.rounds[r-1]; if(!x.matches.length){ x.status="locked"; x.completedAt=null; } }
    delete t.tournamentFinishedAt;
    await persist(); render(); toast("Результат скинуто — пара знову незавершена","success");
  }

  /* ---- групи / ліга / Єдина Ліга ---- */
  async function clearGroup(t,matchId,groupKey){
    const g=getGroup(groupKey); if(!g) throw new Error("Групу не знайдено.");
    const m=g.matches.find(x=>x.id===matchId); if(!m) throw new Error("Матч не знайдено.");
    if(m.status!=="complete") return;
    let drop=[];
    if(t.playoffs&&t.playoffs.matches.length&&groupIsComplete(g)){
      const set=new Set(g.teams);
      const seeds=t.playoffs.matches.filter(x=>set.has(x.team1)||set.has(x.team2));
      drop=playoffMatchesToInvalidate(t,seeds,true);
    }
    const extra=drop.length?`\n\nГрупа знову стане незавершеною, тому буде видалено пов'язаних матчів плей-офф: ${drop.length} (пари з командами цієї групи та наступні пари, що від них залежали).`:"";
    if(!confirm(baseMsg(m)+extra+"\n\nПродовжити?")) return;
    blankMatch(m);
    finalizeGroupIfComplete(g);
    if(drop.length) removePlayoffMatches(t,drop);
    if(t.playoffs){
      if(t.playoffs.status==="complete") t.playoffs.status="open";
      if(t.playoffs.status==="open"&&!t.playoffs.matches.length&&!(isUL(t)?ulLeagueDone(t):t.groups.every(x=>groupIsComplete(x)))) t.playoffs.status="locked";
    }
    delete t.tournamentFinishedAt;
    await persist(); renderAfterGroupChange(g.key); toast("Результат скинуто — матч знову незавершений","success");
  }

  /* ---- плей-офф (одинарне вибування) ---- */
  async function clearPlayoff(t,matchId){
    const m=findPlayoffMatch(matchId); if(!m) throw new Error("Матч не знайдено.");
    if(m.status!=="complete") return;
    const drop=playoffMatchesToInvalidate(t,[m]);
    const extra=drop.length?`\n\nБуде видалено пов'язаних матчів наступних стадій: ${drop.length} (пари цих двох команд і те, що від них залежало).`:"";
    if(!confirm(baseMsg(m)+extra+"\n\nПродовжити?")) return;
    if(drop.length) removePlayoffMatches(t,drop);
    blankMatch(m);
    t.playoffs.status="open";
    delete t.tournamentFinishedAt;
    await persist(); render(); toast("Результат скинуто — пара знову незавершена","success");
  }
})();
