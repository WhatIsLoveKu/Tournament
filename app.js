/* Swiss 64 — offline multi-tournament manager */
const DB_NAME = "Swiss64TournamentDB";
const DB_VERSION = 2;
const STORE = "state";
const KEY = "database";


const COEFFICIENT_RULES = {
  win: 1,
  swiss30: 5,
  swiss31: 3,
  swiss32: 2,
  groupWin: 2,
  groupDraw: 1,
  groupFirst: 3,
  groupSecond: 1,
  groupThird: 0,
  r16Win: 3,
  r8Win: 3,
  quarterfinalWin: 4,
  semifinalWin: 5,
  thirdPlaceWin: 2,
  runnerUp: 4,
  finalWin: 8,
  ulPos1_8: 5,
  ulPos9_16: 4,
  ulPos17_48: 2,
  ulPrelimWin: 1
};

const SWISS_POINT_RULE_FIELDS = [
  { key: "win", label: "Перемога (будь-яка)" },
  { key: "swiss30", label: "Бонус Swiss 3–0" },
  { key: "swiss31", label: "Бонус Swiss 3–1" },
  { key: "swiss32", label: "Бонус Swiss 3–2" },
  { key: "r16Win", label: "Перемога 1/16" },
  { key: "r8Win", label: "Перемога 1/8" },
  { key: "quarterfinalWin", label: "Перемога 1/4" },
  { key: "semifinalWin", label: "Перемога 1/2" },
  { key: "thirdPlaceWin", label: "Перемога за 3 місце" },
  { key: "runnerUp", label: "Друге місце (фінал)" },
  { key: "finalWin", label: "Перемога у фіналі" }
];
const GROUP_POINT_RULE_FIELDS = [
  { key: "groupWin", label: "Бонусні бали за перемогу у групі" },
  { key: "groupDraw", label: "Бонусні бали за нічию у групі" },
  { key: "groupFirst", label: "Бонус за 1 місце в групі" },
  { key: "groupSecond", label: "Бонус за 2 місце в групі" },
  { key: "groupThird", label: "Бонус за 3 місце в групі" },
  { key: "r16Win", label: "Перемога 1/16" },
  { key: "r8Win", label: "Перемога 1/8" },
  { key: "quarterfinalWin", label: "Перемога 1/4" },
  { key: "semifinalWin", label: "Перемога 1/2" },
  { key: "thirdPlaceWin", label: "Перемога за 3 місце" },
  { key: "runnerUp", label: "Друге місце (фінал)" },
  { key: "finalWin", label: "Перемога у фіналі" }
];
const UL_POINT_RULE_FIELDS = [
  { key: "groupWin", label: "Перемога в лізі" },
  { key: "groupDraw", label: "Нічия в лізі" },
  { key: "ulPos1_8", label: "Вихід з 1–8 місця (напряму в 1/16)" },
  { key: "ulPos9_16", label: "Вихід з 9–16 місця (напряму в 1/16)" },
  { key: "ulPos17_48", label: "Вихід з 17–48 місця (попередній раунд)" },
  { key: "ulPrelimWin", label: "Перемога в попередньому раунді" },
  { key: "r16Win", label: "Перемога 1/16" },
  { key: "r8Win", label: "Перемога 1/8" },
  { key: "quarterfinalWin", label: "Перемога 1/4" },
  { key: "semifinalWin", label: "Перемога 1/2" },
  { key: "thirdPlaceWin", label: "Перемога за 3 місце" },
  { key: "runnerUp", label: "Друге місце (фінал)" },
  { key: "finalWin", label: "Перемога у фіналі" }
];
const POINT_RULE_FIELDS = SWISS_POINT_RULE_FIELDS;
function pointRuleFieldsFor(tournament) { return isUL(tournament) ? UL_POINT_RULE_FIELDS : isGroupLike(tournament) ? GROUP_POINT_RULE_FIELDS : SWISS_POINT_RULE_FIELDS; }

const TOURNAMENT_FORMATS = [
  { key: "swiss", label: "Швейцарська система (конструктор)" },
  { key: "groups", label: "Групи + плей-офф (конструктор)" },
  { key: "league", label: "Ліга (Round Robin, без плей-офф)" },
  { key: "double_elim", label: "Плей-офф з подвійним вибуванням" },
  { key: "ul", label: "Єдина Ліга (64 команди, 4 корзини, попередній раунд)" }
];
const GROUP_TABLE_WIN_PTS = 3;
const GROUP_TABLE_DRAW_PTS = 1;
/* GROUP_LIKE_FORMATS: "groups" і "league" використовують однакову модель даних (t.groups, t.groupsConfig,
   groupStandings, buildGroupsFromAssignment) — "league" це просто окремий формат з groupsCount=1 і без плей-офф. */
const GROUP_LIKE_FORMATS = ["groups", "league", "ul"];
function isGroupLike(t){ return t && GROUP_LIKE_FORMATS.includes(t.format); }
function isLeague(t){ return t && t.format === "league"; }
function isDoubleElim(t){ return t && t.format === "double_elim"; }
function isUL(t){ return !!t && t.format === "ul"; }

/* ==================== V8 КОНСТРУКТОР ТУРНІРІВ ====================
   Цей блок робить формати конфігурованими замість жорстко зашитих на 64/16×4/32.
   Старі турніри без swissConfig/groupsConfig автоматично отримують старі значення через DEFAULT_*. */
const PARTICIPANT_OPTIONS = [8, 16, 32, 64, 128];
const DEFAULT_SWISS_PARTICIPANTS = 64;
const DEFAULT_SWISS_WINS = 3;
const DEFAULT_GROUPS_COUNT = 16;
const DEFAULT_TEAM_SIZE = 4;
const DEFAULT_QUALIFIERS_PER_GROUP = 2;

function swissTotalRounds(w){ return 2*w-1; }
function swissWinsToQualify(t){ return (t && t.swissConfig && t.swissConfig.winsToQualify) || DEFAULT_SWISS_WINS; }
function swissParticipants(t){ return (t && t.swissConfig && t.swissConfig.participants) || DEFAULT_SWISS_PARTICIPANTS; }
function groupsCount(t){ return (t && t.groupsConfig && t.groupsConfig.groupsCount) || DEFAULT_GROUPS_COUNT; }
function teamsPerGroup(t){ return (t && t.groupsConfig && t.groupsConfig.teamSize) || DEFAULT_TEAM_SIZE; }
function qualifiersPerGroup(t){ return (t && t.groupsConfig && Number.isFinite(t.groupsConfig.qualifiers)) ? t.groupsConfig.qualifiers : DEFAULT_QUALIFIERS_PER_GROUP; }
function isDoubleRoundGroups(t){ return !!(t && t.groupsConfig && t.groupsConfig.doubleRound); }
/* groupSizesFor: підтримує групи різного розміру в одному турнірі (groupsConfig.customSizes),
   інакше — рівномірний розмір teamsPerGroup(t) для кожної з groupsCount(t) груп. */
function groupSizesFor(t){
  if(t && t.groupsConfig && Array.isArray(t.groupsConfig.customSizes) && t.groupsConfig.customSizes.length===groupsCount(t)) return t.groupsConfig.customSizes.slice();
  return Array.from({length:groupsCount(t)}, ()=>teamsPerGroup(t));
}
function groupsTotalParticipants(t){ return groupSizesFor(t).reduce((a,b)=>a+b,0); }
function doubleElimParticipants(t){ return (t && t.doubleElimConfig && t.doubleElimConfig.participants) || DEFAULT_SWISS_PARTICIPANTS; }
function tournamentParticipants(t){ if(isGroupLike(t)) return groupsTotalParticipants(t); if(isDoubleElim(t)) return doubleElimParticipants(t); return swissParticipants(t); }
function tournamentRoundsCount(t){ return swissTotalRounds(swissWinsToQualify(t)); }
function playoffSize(t){ if(isUL(t)) return 32; return isGroupLike(t) ? groupsCount(t)*qualifiersPerGroup(t) : swissParticipants(t)/2; }
function groupKeyForIndex(i){ return i<26 ? String.fromCharCode(65+i) : String.fromCharCode(64+Math.floor(i/26))+String.fromCharCode(65+(i%26)); }
function groupKeysFor(t){ const n=groupsCount(t); return Array.from({length:n},(_,i)=>groupKeyForIndex(i)); }

/* Генерує структуру швейцарських раундів (корзин/баскетів) для будь-якої кількості перемог W для кваліфікації.
   W=3 відтворює оригінальну схему V6/V7 дослівно. */
function buildSwissRoundConfig(w){
  const rounds = swissTotalRounds(w), config = {};
  for(let r=1;r<=rounds;r++){
    const sum=r-1, entries=[];
    for(let win=Math.max(0,sum-w); win<=Math.min(sum,w); win++){
      const loss=sum-win, playable = win<w && loss<w;
      entries.push({key:`${win}-${loss}`, label:`${win}–${loss}`, playable, note: playable?undefined:(win>=w?"Qualified":"Eliminated")});
    }
    entries.sort((a,b)=>Number(b.key.split("-")[0])-Number(a.key.split("-")[0]));
    if(r===rounds){
      entries.push({key:`${w}-${w-1}`, label:`${w}–${w-1}`, playable:false, note:"Qualified"});
      entries.push({key:`${w-1}-${w}`, label:`${w-1}–${w}`, playable:false, note:"Eliminated"});
    }
    config[r]=entries;
  }
  return config;
}
function swissRoundConfigFor(t){ return buildSwissRoundConfig(swissWinsToQualify(t)); }
/* \u041f\u0435\u0440\u0435\u0432\u0456\u0440\u044f\u0454, \u0447\u0438 \u043c\u043e\u0436\u043d\u0430 \u0440\u043e\u0437\u0431\u0438\u0442\u0438 \u043a\u043e\u043c\u0430\u043d\u0434\u0438 \u043d\u0430 \u043f\u0430\u0440\u0438 \u043f\u043e\u0440\u0456\u0432\u043d\u0443 \u043d\u0430 \u043a\u043e\u0436\u043d\u043e\u043c\u0443 \u0435\u0442\u0430\u043f\u0456 \u0448\u0432\u0435\u0439\u0446\u0430\u0440\u0441\u044c\u043a\u043e\u0433\u043e \u0435\u0442\u0430\u043f\u0443
   \u0434\u043b\u044f \u0434\u0430\u043d\u043e\u0457 \u043a\u0456\u043b\u044c\u043a\u043e\u0441\u0442\u0456 \u0443\u0447\u0430\u0441\u043d\u0438\u043a\u0456\u0432 \u0456 \u043f\u0435\u0440\u0435\u043c\u043e\u0433 \u0434\u043b\u044f \u043a\u0432\u0430\u043b\u0456\u0444\u0456\u043a\u0430\u0446\u0456\u0457. \u041d\u0435 \u043a\u043e\u0436\u043d\u0430 \u043a\u043e\u043c\u0431\u0456\u043d\u0430\u0446\u0456\u044f N/W \u0434\u043e\u0437\u0432\u043e\u043b\u044f\u0454
   \u0440\u0456\u0432\u043d\u043e \u0440\u043e\u0437\u0431\u0438\u0442\u0438 \u043a\u043e\u043c\u0430\u043d\u0434\u0438 \u0432 \u043a\u043e\u0436\u043d\u0456\u0439 \u043a\u043e\u0440\u0437\u0438\u043d\u0456 \u043d\u0430 \u043a\u043e\u0436\u043d\u043e\u043c\u0443 \u0435\u0442\u0430\u043f\u0456 \u2014 \u0446\u044f \u0444\u0443\u043d\u043a\u0446\u0456\u044f \u0446\u0435 \u043f\u0435\u0440\u0435\u0432\u0456\u0440\u044f\u0454. */
function swissComboIsSafe(N,W){
  let dp=new Map([["0,0",N]]);
  const rounds=swissTotalRounds(W);
  for(let r=1;r<=rounds;r++){
    const next=new Map();
    for(const [key,count] of dp){
      if(count<=0) continue;
      const [w,l]=key.split(",").map(Number);
      const playable=w<W&&l<W;
      if(!playable){ next.set(key,(next.get(key)||0)+count); continue; }
      if(count%2!==0) return false;
      const wk=`${w+1},${l}`,lk=`${w},${l+1}`;
      next.set(wk,(next.get(wk)||0)+count/2);
      next.set(lk,(next.get(lk)||0)+count/2);
    }
    dp=next;
  }
  return true;
}
function maxSafeWinsFor(N){ let best=0; for(let w=1;w<=12;w++){ if(swissComboIsSafe(N,w)) best=w; else break; } return best||1; }

/* Генерує стадії плей-офф для будь-якого розміру сітки (степінь двійки). */
/* Генерує стадії плей-офф для будь-якого розміру сітки (степінь двійки). includeThird=false прибирає
   окремий матч за 3 місце (турнір тоді просто не визначає різницю між 3-м і 4-м місцем). */
function buildPlayoffRounds(size, includeThird=true){
  const list=[];
  for(let m=size/2; m>=1; m/=2){
    if(m===1) list.push({key:"final", label:"Фінал", short:"Фінал"});
    else if(m===2) list.push({key:"sf", label:"1/2", short:"1/2"});
    else if(m===4) list.push({key:"qf", label:"1/4", short:"1/4"});
    else list.push({key:`r${m}`, label:`1/${m}`, short:`1/${m}`});
  }
  const idx=list.findIndex(x=>x.key==="sf");
  if(idx!==-1 && includeThird) list.splice(idx+1,0,{key:"third", label:"Матч за 3 місце", short:"3 місце"});
  return list;
}
function playoffRoundsFor(t){ const list=buildPlayoffRounds(playoffSize(t), t?.playoffs?.thirdPlaceMatch !== false); return isUL(t)?[{key:"prelim",label:"Попередній раунд",short:"Поп."},...list]:list; }
function expectedPlayoffMatches(key){
  if(key==="prelim") return 16;
  if(key==="final"||key==="third") return 1;
  if(key==="sf") return 2;
  if(key==="qf") return 4;
  const mm=/^r(\d+)$/.exec(key); return mm?Number(mm[1]):0;
}
function bracketRoundLabel(key){
  if(key==="prelim") return "Попередній раунд";
  if(key==="final") return "Фінал";
  if(key==="third") return "Матч за 3 місце";
  if(key==="sf") return "1/2";
  if(key==="qf") return "1/4";
  const mm=/^r(\d+)$/.exec(key); if(mm) return `1/${mm[1]}`;
  return key;
}
/* Список етапів у хронологічному порядку прогресу (без матчу за 3 місце, він не є частиною основної сітки). */
function playoffMainOrder(t){ return playoffRoundsFor(t).filter(x=>x.key!=="third").map(x=>x.key); }
/* Шлях команди до фіналу (#26): горизонтальний ланцюжок раундів плей-офф з результатом на кожному етапі.
   Повертає порожній рядок, якщо команда не потрапляла в плей-офф цього турніру, або формат — double_elim (там своя сітка). */
function renderTeamPlayoffPath(teamId,tournament){
  if(!tournament||isDoubleElim(tournament)) return "";
  const keys=playoffMainOrder(tournament);
  const steps=keys.map(key=>{
    const m=tournament.playoffs.matches.find(x=>x.roundKey===key&&(x.team1===teamId||x.team2===teamId));
    const label=bracketRoundLabel(key);
    if(!m) return {label,state:"none"};
    const oppId=m.team1===teamId?m.team2:m.team1, opp=getTeam(oppId);
    const own=m.team1===teamId?m.score1:m.score2, other=m.team1===teamId?m.score2:m.score1;
    const score=(Number.isFinite(own)&&Number.isFinite(other))?`${own}:${other}`:"";
    const state=m.status!=="complete"?"pending":(m.winner===teamId?"win":"loss");
    return {label,state,opp:opp?.name||"—",score};
  });
  if(!steps.some(s=>s.state!=="none")) return "";
  return `<h3>Шлях команди до фіналу</h3><div class="playoff-path">${steps.map((s,i)=>`<div class="path-step path-${s.state}"><div class="path-round">${esc(s.label)}</div>${s.state==="none"?`<div class="path-opp muted">—</div>`:`<div class="path-opp">${s.state==="win"?"✅":s.state==="loss"?"❌":"⏳"} vs ${esc(s.opp)}</div>${s.score?`<div class="path-score">${esc(s.score)}</div>`:""}`}</div>${i<steps.length-1?`<div class="path-arrow">→</div>`:""}`).join("")}</div><hr class="sep">`;
}

/* ==================== Подвійне вибування (double elimination) ====================
   Формат: усі учасники одразу грають у верхній сітці (WB). Програш там не виключає —
   команда переходить у нижню сітку (LB) і вибуває лише після 2-ї поразки.
   Структура LB для K=log2(N) раундів WB: чергування "consolidation" (переможці попереднього
   раунду LB грають між собою, вибуття скорочується вдвічі) і "dropin" (переможці LB грають
   проти нових програних з відповідного раунду WB). Востаннє — гранд-фінал (переможець WB
   має 0 поразок, переможець LB — 1; якщо LB виграє гранд-фінал, грається другий, вирішальний матч). */
function buildDoubleElimStructure(N){
  const k=Math.log2(N);
  const wb=[];
  for(let r=1;r<=k;r++){ wb.push({key:`wb${r}`, label:(r===k?"WB Фінал":`WB Раунд ${r}`), matches:N/Math.pow(2,r), genIndex:r}); }
  const lb=[];
  let survivorSize=N/2, genIdx=2, lbNum=1;
  while(true){
    if(genIdx>k && survivorSize===1) break;
    if(survivorSize>1){ lb.push({key:`lb${lbNum}`, type:"consolidation", matches:survivorSize/2, label:`LB Раунд ${lbNum}`}); survivorSize/=2; lbNum++; }
    if(genIdx<=k){ lb.push({key:`lb${lbNum}`, type:"dropin", genIndex:genIdx, matches:survivorSize, label:`LB Раунд ${lbNum}`}); genIdx++; lbNum++; }
    else break;
  }
  return {wb, lb};
}
function doubleElimStructureFor(t){ return buildDoubleElimStructure(doubleElimParticipants(t)); }
function deMatchesFor(t,key){ return t.playoffs.matches.filter(m=>m.roundKey===key); }
function deRoundComplete(t,key,expected){ const ms=deMatchesFor(t,key); return ms.length===expected && ms.every(m=>m.status==="complete"); }
function deWinnersOf(t,key){ return deMatchesFor(t,key).filter(m=>m.status==="complete").map(m=>getTeam(m.winner)).filter(Boolean); }
function deLosersOf(t,key){ return deMatchesFor(t,key).filter(m=>m.status==="complete").map(m=>getTeam(m.winner===m.team1?m.team2:m.team1)).filter(Boolean); }
function deExpectedMatches(t,key){
  const {wb,lb}=doubleElimStructureFor(t);
  return wb.find(r=>r.key===key)?.matches ?? lb.find(r=>r.key===key)?.matches ?? (key==="gf"||key==="gf2"?1:0);
}
function deRoundCanOpen(t,key){
  const {wb,lb}=doubleElimStructureFor(t);
  const wbIdx=wb.findIndex(r=>r.key===key);
  if(wbIdx===0) return t.playoffs.status==="open"||t.playoffs.status==="complete";
  if(wbIdx>0) return deRoundComplete(t,wb[wbIdx-1].key,wb[wbIdx-1].matches);
  const lbIdx=lb.findIndex(r=>r.key===key);
  if(lbIdx===-1) return false;
  if(lbIdx===0) return deRoundComplete(t,wb[0].key,wb[0].matches);
  const prevOk=deRoundComplete(t,lb[lbIdx-1].key,lb[lbIdx-1].matches);
  if(lb[lbIdx].type==="dropin"){ const genRound=wb[lb[lbIdx].genIndex-1]; return prevOk && deRoundComplete(t,genRound.key,genRound.matches); }
  return prevOk;
}
function deCandidatesFor(t,key){
  const {wb,lb}=doubleElimStructureFor(t);
  const wbIdx=wb.findIndex(r=>r.key===key);
  if(wbIdx===0) return t.teams.slice().sort(teamNameCompare);
  if(wbIdx>0) return deWinnersOf(t,wb[wbIdx-1].key).sort(teamNameCompare);
  const lbIdx=lb.findIndex(r=>r.key===key);
  if(lbIdx===0) return deLosersOf(t,wb[0].key).sort(teamNameCompare);
  if(lb[lbIdx].type==="consolidation") return deWinnersOf(t,lb[lbIdx-1].key).sort(teamNameCompare);
  const genRound=wb[lb[lbIdx].genIndex-1];
  return deWinnersOf(t,lb[lbIdx-1].key).concat(deLosersOf(t,genRound.key)).sort(teamNameCompare);
}
function doubleElimTeamStatus(team){ return team.losses>=2 ? "eliminated" : "active"; }
function maybeAdvanceDoubleElim(t){
  const {wb,lb}=doubleElimStructureFor(t);
  if(!lb.length) return; // N=2, вироджений випадок не підтримується
  const wbFinal=wb[wb.length-1], lbFinal=lb[lb.length-1];
  const wbDone=deRoundComplete(t,wbFinal.key,wbFinal.matches), lbDone=deRoundComplete(t,lbFinal.key,lbFinal.matches);
  if(wbDone && lbDone && !t.playoffs.matches.some(m=>m.roundKey==="gf")){
    const wbChamp=deWinnersOf(t,wbFinal.key)[0], lbChamp=deWinnersOf(t,lbFinal.key)[0];
    if(wbChamp && lbChamp){
      t.playoffs.matches.push({id:uid("dem"),roundKey:"gf",label:"Гранд-фінал",team1:wbChamp.id,team2:lbChamp.id,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now(),wbSide:wbChamp.id});
    }
  }
  const gf=t.playoffs.matches.find(m=>m.roundKey==="gf");
  if(gf && gf.status==="complete"){
    if(gf.winner===gf.wbSide){ t.playoffs.status="complete"; t.tournamentFinishedAt ||= now(); }
    else if(!t.playoffs.matches.some(m=>m.roundKey==="gf2")){
      t.playoffs.matches.push({id:uid("dem"),roundKey:"gf2",label:"Гранд-фінал (реванш)",team1:gf.team1,team2:gf.team2,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});
    }
  }
  const gf2=t.playoffs.matches.find(m=>m.roundKey==="gf2");
  if(gf2 && gf2.status==="complete"){ t.playoffs.status="complete"; t.tournamentFinishedAt ||= now(); }
}
async function addDoubleElimPair(roundKey){
  const t=currentTournament();
  if(!deRoundCanOpen(t,roundKey))throw new Error("Цей раунд ще не можна проводити.");
  const id=`de_${roundKey}`,s1=document.getElementById(`${id}_1`),s2=document.getElementById(`${id}_2`),team1=s1?.value,team2=s2?.value;
  if(!team1||!team2)throw new Error("Недостатньо команд.");
  if(team1===team2)throw new Error("Команда не може грати сама з собою.");
  const existing=deMatchesFor(t,roundKey);
  if(existing.length>=deExpectedMatches(t,roundKey))throw new Error("Усі пари цього раунду вже створені.");
  if(existing.some(m=>[m.team1,m.team2].includes(team1)||[m.team1,m.team2].includes(team2)))throw new Error("Одна з команд уже має пару в цьому раунді.");
  const {wb,lb}=doubleElimStructureFor(t);
  const label=(wb.find(r=>r.key===roundKey)||lb.find(r=>r.key===roundKey))?.label||roundKey;
  t.playoffs.matches.push({id:uid("dem"),roundKey,label,team1,team2,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});
  await persist(); render(); toast(`Пару ${label} додано`,"success");
}
async function deleteDoubleElimMatch(id){ const t=currentTournament(); t.playoffs.matches=t.playoffs.matches.filter(m=>!(m.id===id&&m.status!=="complete")); await persist(); render(); }
async function setDoubleElimMatchScore(matchId,score1,score2,pen1,pen2){
  const t=currentTournament(), m=findPlayoffMatch(matchId); if(!m)throw new Error("Матч не знайдено.");
  const outcome=resolveDecisiveResult(score1,score2,pen1,pen2);
  const winnerId=outcome.side==="team1"?m.team1:m.team2;
  if(m.status==="complete"&&m.winner===winnerId&&m.score1===score1&&m.score2===score2)return;
  if(m.status==="complete"&&m.roundKey!=="gf"&&m.roundKey!=="gf2")throw new Error("Матчі подвійного вибування не можна редагувати після завершення (створи новий турнір при помилці).");
  m.score1=score1;m.score2=score2;m.pen1=outcome.penalties?pen1:null;m.pen2=outcome.penalties?pen2:null;syncCardsFromPlayerStats(m);m.winner=winnerId;m.status="complete";m.completedAt=now();
  const loserId=winnerId===m.team1?m.team2:m.team1, w=getTeam(winnerId), l=getTeam(loserId);
  if(w){ w.wins=(w.wins||0)+1; w.status=doubleElimTeamStatus(w); if(!w.playoffMatchIds.includes(m.id))w.playoffMatchIds.push(m.id); }
  if(l){ l.losses=(l.losses||0)+1; l.status=doubleElimTeamStatus(l); if(!l.playoffMatchIds.includes(m.id))l.playoffMatchIds.push(m.id); }
  maybeAdvanceDoubleElim(t);
  await persist(); render(); toast("Рахунок збережено","success");
}


const app = { db: null, database: null, view: "dashboard", activeRound: 1, activeTournamentId: null, rankingSort: "coefficient", rankingSortDir: "desc", playoffViewMode: "bracket", _confettiFor: null, statsSort: "points", statsSortDir: "desc", selectedPlayerId: null, hthOpponentId: null, fbSort: "avg", fbSortDir: "desc", fbPosFilter: "", fbSearchQuery: "", selectedFootballerId: null, tofRound: "", playersSort: "winRate", playersSortDir: "desc", hofTournamentId: "", pitchScheme: "4-3-3", fbDetailTournamentId: "", excludeSelfPlay: false, hofPeriodMode: "all", hofLastN: 5, hofPosFilter: "", _recCache: null, groupsMode: "tables", groupsFilter: "", groupsResultsTour: "", groupsEntryGroup: "", groupsEntryTour: null, ulMode: "table", ulTour: 0, ulZone: "", ulTeam: "", ulStatus: "all", ulPage: 0 };
const FB_POSITIONS = ["GK","CB","LB","RB","CDM","CM","CAM","LM","RM","LW","RW","ST"];
const FB_DEFENDER_POS = ["CB","LB","RB"];
const PLAYER_AVATARS = ["⚽","🦁","🐯","🦅","🐺","🐉","🔥","⚡","👑","🥷","🤖","🦈","🐻","🎯","💎","🚀","🛡️","🧊","🍀","👽"];
/* Club emblems (emoji) selectable for a team in the global team database */
const CLUB_EMBLEMS = ["🛡️","⚔️","👑","🦁","🐺","🦅","🐉","⭐","🔥","⚡","🌊","⚓","🐎","🦂","🏰","🎖️","☠️","🐴","🦌","🐗"];
/* ---- Formation schemes for Tournament/Round/Prime team pitches ----
   Each slot: group -> pool-matching rule, x/y -> pitch coords (%), jersey -> css badge class. */
const FORMATIONS = {
  "4-3-3": { label:"4-3-3", slots:[
    {id:"GK",code:"GK",group:"GK",jersey:"jersey-gk",x:50,y:91},
    {id:"LB",code:"LB",group:"LB",jersey:"jersey-def",x:12,y:73},
    {id:"CB1",code:"CB",group:"CB",jersey:"jersey-cb",x:37,y:75},
    {id:"CB2",code:"CB",group:"CB",jersey:"jersey-cb",x:63,y:75},
    {id:"RB",code:"RB",group:"RB",jersey:"jersey-def",x:88,y:73},
    {id:"CDM",code:"CDM",group:"CDM",jersey:"jersey-cdm",x:50,y:53},
    {id:"CM",code:"CM",group:"CM",jersey:"jersey-mid",x:25,y:40},
    {id:"CAM",code:"CAM",group:"CAM",jersey:"jersey-mid",x:75,y:40},
    {id:"LW",code:"LW",group:"LW",jersey:"jersey-def",x:18,y:14},
    {id:"RW",code:"RW",group:"RW",jersey:"jersey-def",x:82,y:14},
    {id:"ST",code:"ST",group:"ST",jersey:"jersey-att",x:50,y:14},
  ]},
  "4-4-2": { label:"4-4-2", slots:[
    {id:"GK",code:"GK",group:"GK",jersey:"jersey-gk",x:50,y:91},
    {id:"LB",code:"LB",group:"LB",jersey:"jersey-def",x:12,y:73},
    {id:"CB1",code:"CB",group:"CB",jersey:"jersey-cb",x:37,y:75},
    {id:"CB2",code:"CB",group:"CB",jersey:"jersey-cb",x:63,y:75},
    {id:"RB",code:"RB",group:"RB",jersey:"jersey-def",x:88,y:73},
    {id:"LM",code:"LM",group:"LM",jersey:"jersey-mid",x:12,y:45},
    {id:"CM1",code:"CM",group:"CM",jersey:"jersey-mid",x:38,y:50},
    {id:"CM2",code:"CM",group:"CM",jersey:"jersey-mid",x:62,y:50},
    {id:"RM",code:"RM",group:"RM",jersey:"jersey-mid",x:88,y:45},
    {id:"ST1",code:"ST",group:"ST",jersey:"jersey-att",x:38,y:14},
    {id:"ST2",code:"ST",group:"ST",jersey:"jersey-att",x:62,y:14},
  ]},
  "3-5-2": { label:"3-5-2", slots:[
    {id:"GK",code:"GK",group:"GK",jersey:"jersey-gk",x:50,y:91},
    {id:"CB1",code:"CB",group:"CB",jersey:"jersey-cb",x:26,y:76},
    {id:"CB2",code:"CB",group:"CB",jersey:"jersey-cb",x:50,y:79},
    {id:"CB3",code:"CB",group:"CB",jersey:"jersey-cb",x:74,y:76},
    {id:"LWB",code:"LWB",group:"LWB",jersey:"jersey-def",x:8,y:50},
    {id:"CM1",code:"CM",group:"CM",jersey:"jersey-mid",x:34,y:44},
    {id:"CDM",code:"CDM",group:"CDM",jersey:"jersey-cdm",x:50,y:56},
    {id:"CM2",code:"CM",group:"CM",jersey:"jersey-mid",x:66,y:44},
    {id:"RWB",code:"RWB",group:"RWB",jersey:"jersey-def",x:92,y:50},
    {id:"ST1",code:"ST",group:"ST",jersey:"jersey-att",x:38,y:14},
    {id:"ST2",code:"ST",group:"ST",jersey:"jersey-att",x:62,y:14},
  ]},
  "4-2-3-1": { label:"4-2-3-1", slots:[
    {id:"GK",code:"GK",group:"GK",jersey:"jersey-gk",x:50,y:91},
    {id:"LB",code:"LB",group:"LB",jersey:"jersey-def",x:12,y:73},
    {id:"CB1",code:"CB",group:"CB",jersey:"jersey-cb",x:37,y:75},
    {id:"CB2",code:"CB",group:"CB",jersey:"jersey-cb",x:63,y:75},
    {id:"RB",code:"RB",group:"RB",jersey:"jersey-def",x:88,y:73},
    {id:"CDM1",code:"CDM",group:"CDM",jersey:"jersey-cdm",x:35,y:60},
    {id:"CDM2",code:"CDM",group:"CDM",jersey:"jersey-cdm",x:65,y:60},
    {id:"LAM",code:"LM",group:"LM",jersey:"jersey-mid",x:15,y:33},
    {id:"CAM",code:"CAM",group:"CAM",jersey:"jersey-mid",x:50,y:36},
    {id:"RAM",code:"RM",group:"RM",jersey:"jersey-mid",x:85,y:33},
    {id:"ST",code:"ST",group:"ST",jersey:"jersey-att",x:50,y:14},
  ]},
};
const DEFAULT_FORMATION_SCHEME = "4-3-3";
const FORMATION_SCHEME_KEYS = Object.keys(FORMATIONS);
function formationSchemeLabel(key){ return (FORMATIONS[key]||FORMATIONS[DEFAULT_FORMATION_SCHEME]).label; }
function formationGroupFilter(entry,group){
  const pos=entry.pos;
  switch(group){
    case "GK": return pos==="GK";
    case "CB": return pos==="CB";
    case "LB": return pos==="LB";
    case "RB": return pos==="RB";
    case "CDM": return pos==="CDM";
    case "CM": return pos==="CM";
    case "CAM": return pos==="CAM";
    case "ST": return pos==="ST";
    case "LW": return pos==="LW"||pos==="LM";
    case "RW": return pos==="RW"||pos==="RM";
    case "LM": return pos==="LM"||pos==="LW";
    case "RM": return pos==="RM"||pos==="RW";
    case "LWB": return pos==="LB"||pos==="LM"||pos==="LW";
    case "RWB": return pos==="RB"||pos==="RM"||pos==="RW";
    default: return false;
  }
}

function uid(prefix="id") { return prefix + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
function now() { return new Date().toISOString(); }
/* Вебхук (пункт 50): просте сповіщення про події турніру у зовнішній чат (Discord/Slack/Telegram-сумісний
   POST-запит з {content: text}). Виконується прямо з браузера користувача — це не сервіс Anthropic,
   і жодні дані нікуди не йдуть, доки URL не вказано і не увімкнено. Помилки мережі ніколи не ламають додаток. */
function teamNameCompare(a,b) { return a.name.localeCompare(b.name, "uk", {sensitivity:"base", numeric:true}); }
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c])); }
function escAttr(s) { return esc(s).replace(/\n/g," "); }
function formatRecord(x) { return typeof x === "string" ? x.replace("-","–") : `${x.wins}–${x.losses}`; }
function statusFor(team, w=DEFAULT_SWISS_WINS) { if (team.wins >= w) return "qualified"; if (team.losses >= w) return "eliminated"; return "active"; }
function recordKey(team) { return `${team.wins}-${team.losses}`; }
function statusBadge(status) {
  const map={qualified:["badge-qualified","Qualified"],eliminated:["badge-eliminated","Eliminated"],active:["badge-active","Active"],pending:["badge-pending","Pending"],playoff:["badge-active","Попер. раунд"]};
  const [cls,label]=map[status]||map.active; return `<span class="badge ${cls}">${label}</span>`;
}
function resolveDecisiveResult(score1,score2,pen1,pen2){
  if(!Number.isFinite(score1)||!Number.isFinite(score2)||score1<0||score2<0) throw new Error("Введи коректний рахунок матчу (0 і більше).");
  if(score1!==score2) return {side: score1>score2?"team1":"team2", penalties:false};
  if(pen1==null||pen2==null||!Number.isFinite(pen1)||!Number.isFinite(pen2)) throw new Error("Рахунок рівний — у цьому форматі нічия неможлива. Вкажи результат серії пенальті.");
  if(pen1<0||pen2<0) throw new Error("Рахунок пенальті не може бути від'ємним.");
  if(pen1===pen2) throw new Error("Серія пенальті теж не може завершитись внічию — перевір рахунок.");
  return {side: pen1>pen2?"team1":"team2", penalties:true};
}
function resolveGroupResult(score1,score2){
  if(!Number.isFinite(score1)||!Number.isFinite(score2)||score1<0||score2<0) throw new Error("Введи коректний рахунок матчу (0 і більше).");
  if(score1===score2) return "draw";
  return score1>score2?"team1":"team2";
}
function readScoreInputs(matchId){
  const g=id=>document.getElementById(id);
  const s1raw=g(`s1_${matchId}`)?.value, s2raw=g(`s2_${matchId}`)?.value;
  const p1raw=g(`p1_${matchId}`)?.value, p2raw=g(`p2_${matchId}`)?.value;
  return {
    score1: s1raw===undefined||s1raw===""?NaN:Number(s1raw),
    score2: s2raw===undefined||s2raw===""?NaN:Number(s2raw),
    pen1: p1raw===undefined||p1raw===""?null:Number(p1raw),
    pen2: p2raw===undefined||p2raw===""?null:Number(p2raw)
  };
}
function syncCardsFromPlayerStats(m){
  const sumField=(side,field)=>(m[`playerStats${side}`]||[]).reduce((acc,s)=>acc+Number(s[field]||0),0);
  m.yellow1=sumField(1,"yc"); m.red1=sumField(1,"rc"); m.yellow2=sumField(2,"yc"); m.red2=sumField(2,"rc");
}
function renderScoreForm(match, opts){
  const {context, allowDraw} = opts;
  const complete = match.status==="complete";
  const extraAttrs = `data-context="${context}"${opts.roundNumber!=null?` data-round="${opts.roundNumber}"`:""}${opts.groupKey?` data-group="${escAttr(opts.groupKey)}"`:""}`;
  const hasCards = (match.yellow1||match.red1||match.yellow2||match.red2);
  return `<div class="score-box">
    <div class="score-inputs">
      <input type="number" min="0" inputmode="numeric" class="score-input" id="s1_${match.id}" value="${match.score1??""}" placeholder="0">
      <span class="score-sep">:</span>
      <input type="number" min="0" inputmode="numeric" class="score-input" id="s2_${match.id}" value="${match.score2??""}" placeholder="0">
    </div>
    ${!allowDraw?`<details class="pen-details" ${match.pen1!=null?"open":""}><summary>Пенальті (якщо рівний рахунок)</summary><div class="score-inputs small"><input type="number" min="0" class="score-input small" id="p1_${match.id}" value="${match.pen1??""}" placeholder="0"><span class="score-sep">:</span><input type="number" min="0" class="score-input small" id="p2_${match.id}" value="${match.pen2??""}" placeholder="0"></div></details>`:""}
    ${hasCards?`<div class="cards-readonly" title="Рахується автоматично із суми карток гравців матчу">🟨 ${match.yellow1||0} 🟥 ${match.red1||0} — 🟨 ${match.yellow2||0} 🟥 ${match.red2||0}</div>`:""}
    <button type="button" class="btn btn-small ${complete?"btn-secondary":""}" data-action="submit-score" data-match="${match.id}" ${extraAttrs}>${complete?"Змінити рахунок":"Зберегти рахунок"}</button>
  </div>`;
}

function makeTeam(name, seed, id=null) {
  return { id:id||uid("team"), name:name.trim(), seed, wins:0, losses:0, status:"active", matchIds:[], playoffMatchIds:[], eligible:true, group:null, player:null };
}
function makeTournament(name="Swiss 64 Tournament", season="2026", format="swiss", opts={}) {
  const swissConfig = format==="swiss" ? {participants: opts.participants||DEFAULT_SWISS_PARTICIPANTS, winsToQualify: opts.winsToQualify||DEFAULT_SWISS_WINS, autoPair: !!opts.autoPair} : null;
  const groupsConfig = format==="groups" ? {groupsCount: opts.groupsCount||DEFAULT_GROUPS_COUNT, teamSize: opts.teamSize||DEFAULT_TEAM_SIZE, qualifiers: Number.isFinite(opts.qualifiers)?opts.qualifiers:DEFAULT_QUALIFIERS_PER_GROUP, doubleRound: !!opts.doubleRound, customSizes: Array.isArray(opts.customSizes)?opts.customSizes.slice():null}
    : format==="league" ? {groupsCount:1, teamSize: opts.participants||DEFAULT_SWISS_PARTICIPANTS, qualifiers:0, doubleRound: !!opts.doubleRound, customSizes:null}
    : format==="ul" ? {groupsCount:1, teamSize:UL_TOTAL, qualifiers:UL_DIRECT, doubleRound:false, customSizes:null}
    : null;
  const doubleElimConfig = format==="double_elim" ? {participants: opts.participants||DEFAULT_SWISS_PARTICIPANTS} : null;
  const w = swissConfig ? swissConfig.winsToQualify : DEFAULT_SWISS_WINS;
  const t={id:uid("t"),name,season:String(season||""),format,teamType:(opts.teamType||window.__newTeamType)==="national"?"national":"club",createdAt:now(),updatedAt:now(),status:"active",activeRound:1,teams:[],swissConfig,groupsConfig,doubleElimConfig,ulConfig: format==="ul"?{participants:UL_TOTAL,pots:UL_POTS,direct:UL_DIRECT,prelim:UL_PRELIM_TEAMS}:null,rounds:Array.from({length:swissTotalRounds(w)},(_,i)=>({number:i+1,status:i===0?"open":"locked",matches:[],completedAt:null})),groups:[],playoffs:{status: format==="double_elim"?"open":"locked", matches:[], thirdPlaceMatch: opts.thirdPlaceMatch!==false},pointRules:{...COEFFICIENT_RULES}};
  return t;
}
function roundRobinPairs(ids, doubleRound){const pairs=[];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)pairs.push([ids[i],ids[j]]);if(doubleRound){return pairs.concat(pairs.map(([a,b])=>[b,a]));}return pairs;}
/* Колова система (таблиця Бергера): кожна команда грає рівно раз на тур. → [[господар, гість, тур], …].
   Двоколовий турнір — друге коло дзеркальне (тури n..2n-2, господар і гість міняються). */
function bergerSchedule(ids,doubleRound){
  const arr=shuffleArray([...ids]); if(arr.length%2) arr.push(null);
  const n=arr.length, rounds=n-1, out=[];
  for(let r=0;r<rounds;r++){
    for(let i=0;i<n/2;i++){
      const a=arr[i], b=arr[n-1-i]; if(!a||!b) continue;
      out.push((r+i)%2===0?[a,b,r+1]:[b,a,r+1]);
    }
    arr.splice(1,0,arr.pop());
  }
  if(doubleRound) out.slice().forEach(([a,b,r])=>out.push([b,a,r+rounds]));
  return out;
}
/* Групи без жодного туру й без зіграних матчів (створені до автоматичного розподілу) — розподілити по турах. */
function assignGroupToursIfMissing(t){
  if(!t||isUL(t)||!Array.isArray(t.groups)) return 0;
  let n=0;
  t.groups.forEach(g=>{
    if(!g.matches.length||g.matches.some(m=>m.tour||m.status==="complete")) return;
    const sched=bergerSchedule(g.teams||[],isDoubleRoundGroups(t)), used=new Set();
    sched.forEach(([a,b,r])=>{
      const m=g.matches.find(x=>!used.has(x.id)&&x.team1===a&&x.team2===b)||g.matches.find(x=>!used.has(x.id)&&x.team1===b&&x.team2===a);
      if(m){ m.tour=r; used.add(m.id); n++; }
    });
  });
  return n;
}
function buildGroupsFromAssignment(teams,t){
  const doubleRound=isDoubleRoundGroups(t);
  return groupKeysFor(t).map(key=>{
    const groupTeamIds=teams.filter(x=>x.group===key).map(x=>x.id);
    const matches=bergerSchedule(groupTeamIds,doubleRound).map(([a,b,tour])=>({id:uid("gm"),team1:a,team2:b,tour,result:null,score1:null,score2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now(),completedAt:null}));
    return {key,teams:groupTeamIds,matches,status:"pending",completedAt:null};
  });
}
function shuffleArray(arr){for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
/* Турнір збірних: корзини для жеребкування груп — строго за зірками (1 = найвищі зірки, …;
   у останню корзину — усі решта). Корзини можуть бути різного розміру. */
function fmtStarsLabel(v){ return `${String(v).replace(".",",")}★`; }
function starPots(ids,T){
  const teams=ids.map(id=>app.database.teams.find(x=>x.id===id)).filter(Boolean);
  const tiers=[...new Set(teams.map(t=>Number(t.stars)||0))].sort((a,b)=>b-a);
  const potTiers=tiers.slice(0,T-1).map(v=>[v]); if(tiers.length>=T) potTiers.push(tiers.slice(T-1));
  const pots=potTiers.map(ts=>teams.filter(t=>ts.includes(Number(t.stars)||0)).sort((a,b)=>(a.nationalRank||999)-(b.nationalRank||999)||teamNameCompare(a,b)));
  const labels=potTiers.map(ts=>ts.map(fmtStarsLabel).join(" / "));
  return {pots,labels};
}
/* План жеребкування: для кожної команди (корзина за корзиною) — випадкова група. Команди однієї корзини —
   у різні групи, поки це можливо; «зайві» (корзина більша за кількість груп) — у групи, де бракує команди іншої
   корзини. Місця під наступні корзини резервуються, щоб кожна група закінчилася рівно на T командах. */
function starDrawPlan(pots,G,T){
  for(let attempt=0;attempt<500;attempt++){
    const free=Array(G).fill(T), cnt=Array.from({length:G},()=>Array(pots.length).fill(0)), plan=[]; let ok=true;
    for(let pi=0;pi<pots.length&&ok;pi++){
      const need=Math.max(0,...pots.slice(pi+1).map(p=>Math.min(p.length,G)));
      const cap=Math.ceil(pots[pi].length/G);        // не більше стількох команд цієї корзини в одній групі
      for(const team of shuffleArray([...pots[pi]])){
        const all=[...Array(G).keys()];
        let cand=all.filter(g=>free[g]>0&&cnt[g][pi]===0);
        if(!cand.length) cand=all.filter(g=>free[g]>0&&cnt[g][pi]<cap);
        const withFree=free.filter(f=>f>0).length;
        const safe=cand.filter(g=>free[g]>=2||withFree-1>=need);
        if(safe.length) cand=safe;
        if(!cand.length){ ok=false; break; }
        const g=cand[Math.floor(Math.random()*cand.length)];
        free[g]--; cnt[g][pi]++; plan.push({team,gi:g,pot:pi});
      }
    }
    if(ok&&free.every(f=>f===0)) return plan;
  }
  return null;
}
function autoAssignGroupsByRating(ids,t){
  const G=groupsCount(t),keys=groupKeysFor(t),sizes=groupSizesFor(t);
  const stats=allTeamStats(); const byId=new Map(stats.map(s=>[s.id,s]));
  const ranked=[...ids].sort((a,b)=>{const sa=byId.get(a)||{points:0,coefficient:0},sb=byId.get(b)||{points:0,coefficient:0};return sb.points-sa.points||sb.coefficient-sa.coefficient;});
  const map=new Map();
  const uniform=sizes.every(s=>s===sizes[0]);
  if(uniform){
    const T=sizes[0]||teamsPerGroup(t);
    const pots=Array.from({length:T},(_,p)=>ranked.slice(p*G,(p+1)*G));
    pots.forEach(p=>shuffleArray(p));
    for(let i=0;i<G;i++){const key=keys[i];pots.forEach(pot=>{ if(pot[i]!=null) map.set(pot[i],key); });}
  } else {
    /* Групи різного розміру: "snake"-розподіл за рейтингом — найсильніші рівномірно розходяться по групах,
       кожна група заповнюється до свого власного ліміту розміру. */
    const remaining=sizes.slice();
    let gi=0,dir=1,idx=0;
    while(idx<ranked.length){
      let attempts=0;
      while(remaining[gi]<=0 && attempts<G){ gi=(gi+dir+G)%G; attempts++; }
      if(attempts>=G) break;
      map.set(ranked[idx],keys[gi]); remaining[gi]--; idx++;
      gi+=dir; if(gi>=G){gi=G-1;dir=-1;} else if(gi<0){gi=0;dir=1;}
    }
  }
  return map;
}
function defaultDatabase() { const t=makeTournament(); return {version:2,activeTournamentId:t.id,teams:[],players:[],footballers:[],tournaments:[t]}; }

function migrateOldState(old) {
  const db=defaultDatabase();
  if (!old || !Array.isArray(old.teams) || !Array.isArray(old.rounds)) return db;
  const t=makeTournament(old.tournament?.name||"Swiss 64 Tournament", old.tournament?.season||new Date().getFullYear());
  t.id=old.tournament?.id||t.id; t.createdAt=old.tournament?.createdAt||t.createdAt; t.updatedAt=old.tournament?.updatedAt||t.updatedAt;
  t.teams=old.teams.map(x=>({...makeTeam(x.name,x.seed,x.id),wins:Number(x.wins||0),losses:Number(x.losses||0),status:x.status||statusFor(x),matchIds:x.matchIds||[]}));
  t.rounds=old.rounds;
  t.rounds.forEach(r=>r.matches.forEach(m=>{ if(!m.winner&&m.status==="complete"&&m.score1!=null&&m.score2!=null)m.winner=Number(m.score1)>Number(m.score2)?m.team1:m.team2; delete m.score1; delete m.score2; }));
  t.playoffs={status:"locked",matches:[]};
  db.activeTournamentId=t.id; db.tournaments=[t]; db.teams=t.teams.map(x=>({id:x.id,name:x.name,seed:x.seed,eligible:true}));
  return db;
}

function normalizeDatabase(data) {
  if (!data || !Array.isArray(data.tournaments)) data=migrateOldState(data);
  data.version=2; data.teams ||= []; data.players ||= []; data.footballers ||= []; data.settings ||= {}; delete data.settings.webhookUrl; delete data.settings.webhookEnabled;
  /* Гейміфікація: челенджі та ачівки (challenges.js) */
  data.challenges ||= {}; data.challenges.custom ||= []; data.challenges.overrides ||= {}; data.challenges.log ||= {}; data.challenges.unlocked ||= {};
  data.players.forEach((p,i)=>{p.avatar ||= PLAYER_AVATARS[i%PLAYER_AVATARS.length];});
  data.footballers.forEach(f=>{f.pos ||= "ST";});
  ensureNationalTeams(data);
  data.tournaments.forEach(t=>{ if(t.format==="groups"||t.format==="league") assignGroupToursIfMissing(t); });
  const cardDefaults=m=>{m.playerStats1 ||= []; m.playerStats2 ||= []; syncCardsFromPlayerStats(m);};
  data.tournaments.forEach(t=>{
    t.season=String(t.season??""); t.status ||= "active"; t.format ||= "swiss";
    t.swissConfig ||= (t.format==="swiss" ? {participants:DEFAULT_SWISS_PARTICIPANTS, winsToQualify:DEFAULT_SWISS_WINS, autoPair:false} : null);
    if(t.swissConfig) t.swissConfig.autoPair = !!t.swissConfig.autoPair;
    t.groupsConfig ||= (t.format==="groups" ? {groupsCount:DEFAULT_GROUPS_COUNT, teamSize:DEFAULT_TEAM_SIZE, qualifiers:DEFAULT_QUALIFIERS_PER_GROUP, doubleRound:false, customSizes:null} : t.format==="league" ? {groupsCount:1, teamSize:DEFAULT_SWISS_PARTICIPANTS, qualifiers:0, doubleRound:false, customSizes:null} : t.format==="ul" ? {groupsCount:1, teamSize:UL_TOTAL, qualifiers:UL_DIRECT, doubleRound:false, customSizes:null} : null);
    if(t.groupsConfig){ t.groupsConfig.doubleRound = !!t.groupsConfig.doubleRound; t.groupsConfig.customSizes = Array.isArray(t.groupsConfig.customSizes)?t.groupsConfig.customSizes:null; if(!Number.isFinite(t.groupsConfig.qualifiers)) t.groupsConfig.qualifiers = t.format==="league"?0:DEFAULT_QUALIFIERS_PER_GROUP; }
    if(t.format==="ul"){ t.ulConfig ||= {participants:UL_TOTAL,pots:UL_POTS,direct:UL_DIRECT,prelim:UL_PRELIM_TEAMS}; (t.groups||[]).forEach(g=>(g.matches||[]).forEach(m=>{ if(!m.tour&&Array.isArray(m.pots)) m.tour=ulTourSlot(m.pots[0],m.pots[1])+1; })); }
    t.doubleElimConfig ||= (t.format==="double_elim" ? {participants:DEFAULT_SWISS_PARTICIPANTS} : null);
    t.rounds ||= Array.from({length:tournamentRoundsCount(t)},(_,i)=>({number:i+1,status:i===0?"open":"locked",matches:[],completedAt:null}));
    t.rounds.forEach((r,i)=>{r.number=i+1;r.matches ||= [];r.status ||= i===0?"open":"locked";r.matches.forEach(m=>{m.score1=m.score1??null;m.score2=m.score2??null;m.pen1=m.pen1??null;m.pen2=m.pen2??null;cardDefaults(m);});});
    t.groups ||= []; t.groups.forEach(g=>{g.teams ||= [];g.matches ||= [];g.status ||= "pending";g.matches.forEach(m=>{m.score1=m.score1??null;m.score2=m.score2??null;cardDefaults(m);});});
    t.playoffs ||= {status: t.format==="double_elim"?"open":"locked", matches:[]}; t.playoffs.matches ||= []; if(t.playoffs.thirdPlaceMatch===undefined) t.playoffs.thirdPlaceMatch=true; t.playoffs.matches.forEach(m=>{m.score1=m.score1??null;m.score2=m.score2??null;m.pen1=m.pen1??null;m.pen2=m.pen2??null;cardDefaults(m);});
    t.pointRules = {...COEFFICIENT_RULES, ...(t.pointRules||{})};
    t.teams ||= [];
    t.groupStats ||= {};
    t.teams.forEach(x=>{x.wins=Number(x.wins||0);x.losses=Number(x.losses||0);x.matchIds ||= [];x.playoffMatchIds ||= [];x.group=x.group??null;x.player=x.player??null;if(t.format==="swiss")x.status=statusFor(x,swissWinsToQualify(t));else if(t.format==="double_elim")x.status=x.losses>=2?"eliminated":"active";else x.status ||= "active";x.eligible=x.eligible!==false;});
  });
  data.activeTournamentId ||= data.tournaments[0]?.id;
  return data;
}

function currentTournament() { return app.database?.tournaments.find(t=>t.id===app.activeTournamentId) || null; }
function getTeam(id) { return currentTournament()?.teams.find(t=>t.id===id); }
function getRound(n) { return currentTournament()?.rounds.find(r=>r.number===Number(n)); }
function getGroup(key) { return currentTournament()?.groups.find(g=>g.key===key); }
function teamsInBasket(key) { return currentTournament().teams.filter(t=>recordKey(t)===key && t.status==="active"); }
function groupIsComplete(g){ return g.matches.length>0 && g.matches.every(m=>m.status==="complete"); }
function headToHeadWinner(group,id1,id2){const m=group.matches.find(x=>x.status==="complete"&&((x.team1===id1&&x.team2===id2)||(x.team1===id2&&x.team2===id1)));if(!m||m.result==="draw")return null;return m.result==="team1"?m.team1:m.team2;}
/* ---- Тайбрейки таблиці: підсвітка критерію + фейр-плей ----
   Фейр-плей: ЖК = 1 бал, ЧК = 3 бали (менше — краще). Рахується лише за матчами цього етапу
   (картки з поматчевої статистики гравців або з полів матчу). Увімкнений за замовчуванням;
   вимикається в Налаштуваннях (t.groupsConfig.fairPlay=false). Стоїть ПЕРЕД останнім критерієм
   (рейтинг на старті для Єдиної Ліги / назва для груп). */
const FAIR_PLAY_YELLOW=1, FAIR_PLAY_RED=3;
const TB_LABELS={
  gd:{short:"РГ",full:"різницею голів"},
  h2h:{short:"ОЗ",full:"особистими зустрічами"},
  gf:{short:"ЗГ",full:"кількістю забитих голів"},
  w:{short:"В",full:"кількістю перемог"},
  fp:{short:"ФП",full:"фейр-плей (менше карток)"},
  rank:{short:"Р",full:"місцем у загальному рейтингу за балами"},
  name:{short:"А",full:"назвою (алфавіт)"}
};
function fairPlayEnabled(t){ return !(t&&t.groupsConfig&&t.groupsConfig.fairPlay===false); }
function tiebreakOrderLabels(t){
  const fp=fairPlayEnabled(t)?["фейр-плей (менше карток)"]:[];
  return ["очки","різниця голів","забиті голи","особисті зустрічі",...fp,"місце в загальному рейтингу за балами","алфавіт"];
}
/* Позначає в кожного рядка (tbWin), за яким критерієм він випередив сусіда знизу, коли очки рівні. */
function annotateTiebreaks(table,reasonFn){
  table.forEach((r,i)=>{
    r.tbWin=null; r.tbOver=null; r.tbOverName="";
    const nx=table[i+1]; if(!nx||!r.played||!nx.played) return;
    const k=reasonFn(r,nx);
    if(k&&k!=="pts"){ r.tbWin=k; r.tbOver=nx.id; r.tbOverName=nx.name; }
  });
}
function groupStandings(group, tournament=currentTournament()){
  const table=group.teams.map(id=>{
    const team=tournament.teams.find(t=>t.id===id); if(!team) return null;
    let pts=0,w=0,d=0,l=0,gf=0,ga=0,yc=0,rc=0;
    group.matches.forEach(m=>{
      if(m.status!=="complete") return;
      if(m.team1!==id&&m.team2!==id) return;
      const side=m.team1===id?1:2;
      const own=side===1?m.score1:m.score2, opp=side===1?m.score2:m.score1;
      if(Number.isFinite(own)&&Number.isFinite(opp)){gf+=own;ga+=opp;}
      const cd=recSideCards(m,side); yc+=cd.y; rc+=cd.r;
      if(m.result==="draw"){d++;pts+=GROUP_TABLE_DRAW_PTS;}
      else{const winnerId=m.result==="team1"?m.team1:m.team2;if(winnerId===id){w++;pts+=GROUP_TABLE_WIN_PTS;}else l++;}
    });
    return {id,name:team.name,pts,w,d,l,gf,ga,gd:gf-ga,played:w+d+l,yc,rc,fp:yc*FAIR_PLAY_YELLOW+rc*FAIR_PLAY_RED};
  }).filter(Boolean);
  return tbSortTable(table,group,tournament);
}
function finalizeGroupIfComplete(g){
  if(groupIsComplete(g)){
    g.status="complete"; g.completedAt=now();
    const table=groupStandings(g);
    const tcur=currentTournament(),q=qualifiersPerGroup(tcur);
    table.forEach((row,i)=>{const team=getTeam(row.id);if(team)team.status=isUL(tcur)?(i<UL_DIRECT?"qualified":i<UL_DIRECT+UL_PRELIM_TEAMS?"playoff":"eliminated"):(i<q?"qualified":"eliminated");});
  } else {
    g.status=g.matches.some(m=>m.status==="complete")?"open":"pending";
    g.teams.forEach(id=>{const team=getTeam(id);if(team)team.status="active";});
  }
}
async function setGroupMatchScore(matchId,groupKey,score1,score2){
  const g=getGroup(groupKey); if(!g) throw new Error("Групу не знайдено.");
  const m=g.matches.find(x=>x.id===matchId); if(!m) throw new Error("Матч не знайдено.");
  const result=resolveGroupResult(score1,score2);
  let groupPlayoffPlan=null;
  if(m.status==="complete"){
    if(m.result===result&&m.score1===score1&&m.score2===score2) return;
    const t0=currentTournament();
    groupPlayoffPlan=isLeague(t0)?null:(isUL(t0)?planUlPlayoffImpact(t0,g,m,score1,score2,result):planGroupPlayoffImpact(t0,g,m,score1,score2,result));
    const extra=(groupPlayoffPlan&&groupPlayoffPlan.drop.length)?`\n\nКоманди, що втратять кваліфікацію з групи: ${groupPlayoffPlan.droppedNames}. Буде видалено пов'язаних матчів плей-офф: ${groupPlayoffPlan.drop.length} (їхні пари та наступні пари, що від них залежали).`:"";
    if(!confirm("Змінити рахунок цього матчу?"+extra)) return;
  }
  m.score1=score1; m.score2=score2; syncCardsFromPlayerStats(m); m.result=result; m.status="complete"; m.completedAt=now();
  const wasComplete=g.status==="complete";
  finalizeGroupIfComplete(g);
  if(groupPlayoffPlan&&groupPlayoffPlan.drop.length){ const tp=currentTournament(); removePlayoffMatches(tp,groupPlayoffPlan.drop); if(tp.playoffs.status==="complete") tp.playoffs.status="open"; }
  await persist(); renderAfterGroupChange(g.key); toast("Рахунок збережено","success");
}

async function openDB() {
  if (!("indexedDB" in window)) return null;
  return new Promise(resolve=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);});
}
async function dbGet(){if(!app.db)return null;return new Promise(resolve=>{const tx=app.db.transaction(STORE,"readonly"),req=tx.objectStore(STORE).get(KEY);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>resolve(null);});}
async function dbSet(data){if(!app.db)return false;return new Promise(resolve=>{const tx=app.db.transaction(STORE,"readwrite");tx.objectStore(STORE).put(data,KEY);tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);});}
function localGet(){try{return JSON.parse(localStorage.getItem("swiss64_database")||"null");}catch{return null;}}
function localSet(data){try{localStorage.setItem("swiss64_database",JSON.stringify(data));return true;}catch{return false;}}
async function persist(){app._tbRating=null;app._recMgrIdx=null;if(app.sandbox){app._recCache=null;const el0=document.getElementById("saveState");if(el0)el0.textContent="🧪 Пісочниця — зміни не зберігаються";return;}const t=currentTournament();if(t)t.updatedAt=now();app._recCache=null;const ok=await dbSet(app.database);localSet(app.database);const el=document.getElementById("saveState");if(el)el.textContent=ok?"✓ Локально збережено":"✓ Збережено";}
async function loadState(){app.db=await openDB();let saved=await dbGet()||localGet();app.database=normalizeDatabase(saved||defaultDatabase());app.activeTournamentId=app.database.activeTournamentId||app.database.tournaments[0]?.id;if(!saved)await persist();}

function swissRoundCanOpen(n){if(n===1)return currentTournament().teams.length===swissParticipants(currentTournament());return getRound(n-1)?.status==="complete";}
function currentSwissRound(){const t=currentTournament();const open=t.rounds.find(r=>r.status==="open");return open?open.number:tournamentRoundsCount(t);}
function roundStats(n){const r=getRound(n);if(!r)return{total:0,completed:0};return{total:r.matches.length,completed:r.matches.filter(m=>m.status==="complete").length};}
function qualifiedTeams(){const t=currentTournament();if(isGroupLike(t))return t.teams.filter(x=>x.status==="qualified").sort(teamNameCompare);return t.teams.filter(x=>x.wins>=swissWinsToQualify(t)).sort(teamNameCompare);}

/* Правила турніру мерджаться поверх стандартних (а не повністю замінюють їх), щоб у турнірів,
   збережених до появи нового бонусного поля, це поле просто бралось зі стандартного значення,
   а не було undefined/NaN. Окремо мігрується старе поле "playoffWin" (єдиний бонус за 1/16 і 1/8
   одразу) у нові "r16Win"/"r8Win" — якщо їх ще не задано явно, обидва успадковують стару величину. */
function pointRulesFor(tournament){
  const saved=tournament?.pointRules||{};
  const merged={...COEFFICIENT_RULES,...saved};
  if(saved.playoffWin!=null){
    if(saved.r16Win==null) merged.r16Win=saved.playoffWin;
    if(saved.r8Win==null) merged.r8Win=saved.playoffWin;
  }
  return merged;
}
function swissPointsForRecord(record,rules=COEFFICIENT_RULES){ if(record==="3-0")return rules.win*3+rules.swiss30; if(record==="3-1")return rules.win*3+rules.swiss31; if(record==="3-2")return rules.win*3+rules.swiss32; return 0; }
function playoffWinPoints(roundKey,rules){
  if(roundKey==="prelim") return Number(rules.ulPrelimWin)||0;
  if(roundKey==="qf") return rules.quarterfinalWin;
  if(roundKey==="sf") return rules.semifinalWin;
  if(roundKey==="third") return rules.thirdPlaceWin;
  if(roundKey==="final") return rules.finalWin;
  if(roundKey==="r8") return rules.r8Win;
  /* 1/16 і будь-що ще раніше (1/32, 1/64 — для найбільших сіток) ділять один бонус "Перемога 1/16". */
  return rules.r16Win;
}
function tournamentStatsForTeam(team,tournament=currentTournament()){
  const rules=pointRulesFor(tournament);
  if(isGroupLike(tournament)){
    let wins=0,losses=0,draws=0,points=0;
    const group=tournament.groups.find(g=>g.teams.includes(team.id));
    if(group){
      group.matches.forEach(m=>{
        if(m.status!=="complete") return;
        if(m.team1!==team.id&&m.team2!==team.id) return;
        if(m.result==="draw"){draws++;points+=rules.groupDraw;}
        else{const winnerId=m.result==="team1"?m.team1:m.team2;if(winnerId===team.id){wins++;points+=rules.groupWin;}else losses++;}
      });
      if(groupIsComplete(group)){
        const table=groupStandings(group,tournament);
        const rank=table.findIndex(x=>x.id===team.id);
        if(isUL(tournament)){points+=ulBonusForPos(rank,rules);} else if(rank===0)points+=rules.groupFirst; else if(rank===1)points+=rules.groupSecond; else if(rank===2)points+=rules.groupThird;
      }
    }
    tournament.playoffs.matches.filter(m=>m.status==="complete"&&(m.team1===team.id||m.team2===team.id)).forEach(m=>{
      if(m.winner===team.id){wins++;points+=playoffWinPoints(m.roundKey,rules);}
      else if(m.winner){losses++;}
    });
    const final=tournament.playoffs.matches.find(m=>m.roundKey==="final"&&m.status==="complete"); if(final&&final.winner&&final.winner!==team.id&&(final.team1===team.id||final.team2===team.id))points+=rules.runnerUp;
    const matchesCount=wins+losses+draws;
    return {matches:matchesCount,wins,losses,draws,points,coefficient:matchesCount?points/matchesCount:0};
  }
  const matches=[]; tournament.rounds.forEach(r=>r.matches.forEach(m=>{if(m.team1===team.id||m.team2===team.id)matches.push({...m,stage:"swiss",round:r.number});}));
  tournament.playoffs.matches.forEach(m=>{if(m.team1===team.id||m.team2===team.id)matches.push({...m,stage:"playoff",round:m.roundKey});});
  const wins=matches.filter(m=>m.status==="complete"&&m.winner===team.id).length;
  const losses=matches.filter(m=>m.status==="complete"&&m.winner&&m.winner!==team.id).length;
  let points=0;
  points+=wins*rules.win;
  const swissW=swissWinsToQualify(tournament); if(tournament.format==="swiss" && team.wins>=swissW){if(team.losses===0)points+=rules.swiss30;else if(team.losses===1)points+=rules.swiss31;else if(team.losses===2)points+=rules.swiss32;}
  tournament.playoffs.matches.filter(m=>m.status==="complete"&&m.winner===team.id).forEach(m=>{points+=playoffWinPoints(m.roundKey,rules);});
  const final=tournament.playoffs.matches.find(m=>m.roundKey==="final"&&m.status==="complete"); if(final&&final.winner&&final.winner!==team.id&&(final.team1===team.id||final.team2===team.id))points+=rules.runnerUp;
  return {matches:wins+losses,wins,losses,points,coefficient:(wins+losses)?points/(wins+losses):0};
}
/* Груповий підсумок статистики гравців: t.groupStats[teamId] = [{fid,apps,gls,ast,cs,yc,rc,avg}].
   Використовується ЛИШЕ в груповому етапі / лізі. apps — скільки матчів групи зіграв гравець;
   avg — його середня оцінка за ці матчі (тому в загальному AVG враховується з вагою apps). */
function forEachGroupSummary(t,cb){ const gs=t&&t.groupStats; if(!gs) return; Object.keys(gs).forEach(teamId=>(gs[teamId]||[]).forEach(s=>{ if(s&&s.fid) cb(teamId,s); })); }
/* Зіграні хвилини. Для старих записів без хвилин рахуємо 90 за матч (груповий підсумок — 90 × МЧ). */
function pstatMinutes(s){ const v=Number(s&&s.min); return s&&s.min!=null&&s.min!==""&&Number.isFinite(v)?v:90; }
function summaryMinutes(s){ const v=Number(s.min); return s.min!=null&&s.min!==""&&Number.isFinite(v)?v:90*Number(s.apps||0); }
/* 65 → «1 год. 5 хв.», 120 → «2 год.», 45 → «45 хв.» */
function fmtMinutes(m){ m=Math.round(Number(m)||0); const h=Math.floor(m/60),r=m%60; if(!h) return `${r} хв.`; return r?`${h} год. ${r} хв.`:`${h} год.`; }
function summaryHasAvg(s){ return s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg)); }
function addGroupSummaryToFootballerMap(map,t,teamFilter){
  forEachGroupSummary(t,(teamId,s)=>{
    if(!teamFilter(teamId)) return; const f=getFootballer(s.fid); if(!f) return;
    if(!map.has(s.fid)) map.set(s.fid,{id:f.id,name:f.name,pos:f.pos,apps:0,min:0,gls:0,ast:0,cs:0,yc:0,rc:0,avgSum:0,avgCount:0});
    const e=map.get(s.fid), n=Number(s.apps||0);
    e.apps+=n; e.min+=summaryMinutes(s); e.gls+=Number(s.gls||0); e.ast+=Number(s.ast||0); e.cs+=Number(s.cs||0); e.yc+=Number(s.yc||0); e.rc+=Number(s.rc||0);
    if(summaryHasAvg(s)){e.avgSum+=Number(s.avg)*n;e.avgCount+=n;}
  });
}
function forEachMatchOfTournament(t,cb){ t.rounds.forEach(r=>r.matches.forEach(cb)); t.groups.forEach(g=>g.matches.forEach(cb)); t.playoffs.matches.forEach(cb); }
function allTeamStats(tournamentsList=null){
  const map=new Map();
  app.database.teams.forEach(base=>map.set(base.id,{...base,tournaments:0,matches:0,wins:0,draws:0,losses:0,points:0,coefficient:0,gf:0,ga:0,gd:0,cleanSheets:0,yellow:0,red:0,seasonStats:[]}));
  (tournamentsList||app.database.tournaments).forEach(t=>t.teams.forEach(team=>{if(!map.has(team.id))map.set(team.id,{id:team.id,name:team.name,seed:team.seed,tournaments:0,matches:0,wins:0,draws:0,losses:0,points:0,coefficient:0,gf:0,ga:0,gd:0,cleanSheets:0,yellow:0,red:0,seasonStats:[]});const x=map.get(team.id);const s=tournamentStatsForTeam(team,t);if(s.matches||team.wins||team.losses){const gstats=tournamentGoalStatsForTeam(team,t);x.tournaments++;x.matches+=s.matches;x.wins+=s.wins;x.draws+=s.draws||0;x.losses+=s.losses;x.points+=s.points;x.gf+=gstats.gf;x.ga+=gstats.ga;x.cleanSheets+=gstats.cleanSheets;x.yellow+=gstats.yellow;x.red+=gstats.red;x.seasonStats.push({tournamentId:t.id,name:t.name,season:t.season,...s,record:isGroupLike(t)?`${s.wins}-${s.draws||0}-${s.losses}`:`${team.wins}-${team.losses}`});}}));
  map.forEach(x=>{x.coefficient=x.matches?x.points/x.matches:0;x.gd=x.gf-x.ga;});return [...map.values()];
}

/* ==================== ЄДИНА ЛІГА (формат "ul") ====================
   64 команди → 4 корзини по 16 (за балами «Загального рейтингу» на момент створення турніру).
   Кожна команда грає 4 матчі: по одному проти команди з кожної корзини (включно зі своєю).
   Єдина таблиця: 1–16 → одразу в 1/16; 17–48 → попередній раунд (1 матч); 49–64 вибувають.
   Дані: t.groups[0] (ключ "A") — єдина група з усіма матчами ліги, тому статистика футболістів,
   рекорди тощо працюють так само, як для групового етапу. t.teams[i].pot / .ulRank — корзина і
   стартове місце в рейтингу (останнє — це останній тайбрейк таблиці). */
const UL_TOTAL=64, UL_POTS=4, UL_DIRECT=16, UL_PRELIM_TEAMS=32;
const UL_ZONE_LABEL={top8:"1–8 · напряму в 1/16 (+5)",top16:"9–16 · напряму в 1/16 (+4)",po:"17–48 · попередній раунд (+2)",out:"49–64 · вибувають"};
function ulLeagueGroup(t){ return (t&&t.groups&&t.groups[0])||null; }
function ulLeagueDone(t){ const g=ulLeagueGroup(t); return !!g&&groupIsComplete(g); }
function ulZoneOf(pos){ return pos<8?"top8":pos<16?"top16":pos<UL_DIRECT+UL_PRELIM_TEAMS?"po":"out"; }
function ulBonusForPos(pos,rules){ if(pos<0) return 0; if(pos<8) return Number(rules.ulPos1_8)||0; if(pos<16) return Number(rules.ulPos9_16)||0; if(pos<UL_DIRECT+UL_PRELIM_TEAMS) return Number(rules.ulPos17_48)||0; return 0; }
/* Сортування єдиної таблиці: Очки > Різниця голів > Особисті зустрічі > Забиті голи > Фейр-плей (якщо увімкнено) > Місце в загальному рейтингу.
   «Особисті зустрічі» рахуються як міні-таблиця серед команд, що поділили однакові очки й різницю голів
   (очки, потім різниця голів у цих матчах). Кожна пара грає максимум один раз. */
/* Єдиний порядок для груп, ліги й Єдиної Ліги:
   Очки > Різниця голів > Забиті голи > Особисті зустрічі > Фейр-плей > Місце в загальному рейтингу за балами > Алфавіт.
   «Особисті зустрічі» — міні-таблиця серед команд, що рівні за очками, різницею й забитими голами
   (очки, потім різниця голів у їхніх взаємних матчах). */
function tbRatingMap(t){
  if(isUL(t)){ const m=new Map(); t.teams.forEach(x=>m.set(x.id,x.ulRank||9999)); return m; }
  /* Кеш — окремо для кожного турніру (скидається в persist). Захист від взаємної рекурсії: рейтинг «за іншими
     турнірами» рахує бонуси за місця в їхніх групах → їхні таблиці знову питають рейтинг (у т. ч. цього турніру).
     Повторний вхід для того самого турніру отримує порожню мапу (цей тайбрейк просто не застосовується). */
  const c=app._tbRating; if(c&&c.byId&&c.byId[t.id]) return c.byId[t.id];
  if(!app._tbBusy) app._tbBusy=new Set();
  if(app._tbBusy.has(t.id)) return new Map();
  app._tbBusy.add(t.id);
  try{
    const others=app.database.tournaments.filter(x=>x.id!==t.id);
    const ranked=allTeamStats(others).filter(x=>t.teams.some(y=>y.id===x.id)).sort((a,b)=>b.points-a.points||b.coefficient-a.coefficient||((a.seed||0)-(b.seed||0)));
    const map=new Map(); ranked.forEach((x,i)=>map.set(x.id,i+1));
    if(!app._tbRating||!app._tbRating.byId) app._tbRating={byId:{}};
    app._tbRating.byId[t.id]=map; return map;
  } finally { app._tbBusy.delete(t.id); }
}
function tbSortTable(table,group,t){
  const useFp=fairPlayEnabled(t), rating=tbRatingMap(t);
  table.forEach(r=>{ r.rating=rating.get(r.id)||9999; });
  if(isUL(t)){ const info=new Map(t.teams.map(x=>[x.id,x])); table.forEach(r=>{ const x=info.get(r.id); r.ulRank=(x&&x.ulRank)||9999; r.pot=(x&&x.pot)||null; }); }
  table.sort((a,b)=>b.pts-a.pts||b.gd-a.gd||b.gf-a.gf);
  const out=[]; let i=0;
  while(i<table.length){
    let j=i+1; while(j<table.length&&table[j].pts===table[i].pts&&table[j].gd===table[i].gd&&table[j].gf===table[i].gf) j++;
    const cluster=table.slice(i,j);
    if(cluster.length>1) tbBreakTies(cluster,group,useFp);
    out.push(...cluster); i=j;
  }
  annotateTiebreaks(out,(a,b)=>{
    if(a.pts!==b.pts) return "pts"; if(a.gd!==b.gd) return "gd"; if(a.gf!==b.gf) return "gf";
    if(a._h2hPts!==b._h2hPts||a._h2hGd!==b._h2hGd) return "h2h";
    if(useFp&&a.fp!==b.fp) return "fp";
    if(a.rating!==b.rating) return "rank";
    return "name";
  });
  return out;
}
function tbBreakTies(cluster,group,useFp){
  const ids=new Set(cluster.map(r=>r.id)), h={};
  cluster.forEach(r=>{ h[r.id]={pts:0,gd:0}; });
  group.matches.forEach(m=>{
    if(m.status!=="complete"||!ids.has(m.team1)||!ids.has(m.team2)) return;
    const d=(Number(m.score1)||0)-(Number(m.score2)||0);
    h[m.team1].gd+=d; h[m.team2].gd-=d;
    if(m.result==="draw"){ h[m.team1].pts+=GROUP_TABLE_DRAW_PTS; h[m.team2].pts+=GROUP_TABLE_DRAW_PTS; }
    else if(m.result==="team1") h[m.team1].pts+=GROUP_TABLE_WIN_PTS; else h[m.team2].pts+=GROUP_TABLE_WIN_PTS;
  });
  cluster.forEach(r=>{ r._h2hPts=h[r.id].pts; r._h2hGd=h[r.id].gd; });
  cluster.sort((a,b)=>h[b.id].pts-h[a.id].pts||h[b.id].gd-h[a.id].gd||(useFp?a.fp-b.fp:0)||a.rating-b.rating||teamNameCompare(a,b));
}
function ulStandingIds(t){ const g=ulLeagueGroup(t); return g?groupStandings(g,t).map(r=>r.id):[]; }
function ulDirectIds(t){ return ulLeagueDone(t)?ulStandingIds(t).slice(0,UL_DIRECT):[]; }
function ulPrelimIds(t){ return ulLeagueDone(t)?ulStandingIds(t).slice(UL_DIRECT,UL_DIRECT+UL_PRELIM_TEAMS):[]; }
function ulPairCandidates(t,key){
  if(key==="prelim") return ulPrelimIds(t).map(id=>getTeam(id)).filter(Boolean);
  const winners=t.playoffs.matches.filter(m=>m.roundKey==="prelim"&&m.status==="complete").map(m=>getTeam(m.winner)).filter(Boolean);
  return [...ulDirectIds(t).map(id=>getTeam(id)).filter(Boolean),...winners];
}
function ulDisplayStatus(x,t){
  if(!ulLeagueDone(t)) return "active";
  const pos=ulStandingIds(t).indexOf(x.id);
  if(pos>=UL_DIRECT+UL_PRELIM_TEAMS) return "eliminated";
  if(t.playoffs.matches.some(m=>m.status==="complete"&&m.winner&&m.winner!==x.id&&(m.team1===x.id||m.team2===x.id))) return "eliminated";
  if(pos<UL_DIRECT) return "qualified";
  return t.playoffs.matches.some(m=>m.roundKey==="prelim"&&m.status==="complete"&&m.winner===x.id)?"qualified":"playoff";
}
/* Турнір збірних: порядок сили — місце в топ-64 (зірки, далі рейтинг основи у FIFA), а не бали рейтингу. */
function ulStrengthOrder(t){
  const g=id=>app.database.teams.find(x=>x.id===id)||{};
  return [...t.teams].sort((a,b)=>(g(a.id).nationalRank||999)-(g(b.id).nationalRank||999)||(g(b.id).stars||0)-(g(a.id).stars||0)||(a.seed-b.seed));
}
function ulAssignPots(ranked){
  const per=Math.ceil(ranked.length/UL_POTS);
  ranked.forEach((x,i)=>{ x.ulRank=i+1; x.pot=Math.floor(i/per)+1; x.group="A"; });
}
function ulInitTeams(t){
  const stats=new Map(allTeamStats().map(s=>[s.id,s]));
  const ranked=tournamentTeamType(t)==="national"?ulStrengthOrder(t):[...t.teams].sort((a,b)=>{
    const sa=stats.get(a.id)||{points:0,coefficient:0}, sb=stats.get(b.id)||{points:0,coefficient:0};
    return sb.points-sa.points||sb.coefficient-sa.coefficient||(a.seed-b.seed);
  });
  ulAssignPots(ranked);
  t.groups=[{key:"A",teams:t.teams.map(x=>x.id),matches:[],status:"pending",completedAt:null}];
}
/* Жеребкування ліги: для кожної пари корзин (i<j) — випадкове досконале парування 16×16;
   усередині корзини — випадкові пари. Так кожна команда отримує рівно по одному суперникові з кожної корзини,
   а повторних пар бути не може (кожна пара корзин використовується один раз). */
/* Тури: кожна пара корзин (або внутрішньо-корзинна пара) — це окреме «паросполучення» (кожна команда в ньому грає рівно раз).
   Групуємо їх у 4 тури так, щоб кожна команда грала рівно один матч у кожному турі:
   внутрішньо-корзинні | К1–К2 і К3–К4 | К1–К3 і К2–К4 | К1–К4 і К2–К3. */
function ulTourSlot(pa,pb){
  if(pa===pb) return 0;
  const lo=Math.min(pa,pb), hi=Math.max(pa,pb);
  if((lo===1&&hi===2)||(lo===3&&hi===4)) return 1;
  if((lo===1&&hi===3)||(lo===2&&hi===4)) return 2;
  return 3;
}
function ulGenerateMatches(t){
  const pots=Array.from({length:UL_POTS},(_,p)=>t.teams.filter(x=>x.pot===p+1).sort((a,b)=>a.ulRank-b.ulRank).map(x=>x.id));
  const pairs=[];
  for(let i=0;i<UL_POTS;i++){
    const same=shuffleArray([...pots[i]]);
    for(let k=0;k+1<same.length;k+=2) pairs.push([same[k],same[k+1],i+1,i+1]);
    for(let j=i+1;j<UL_POTS;j++){
      const other=shuffleArray([...pots[j]]);
      pots[i].forEach((id,k)=>{ if(other[k]) pairs.push([id,other[k],i+1,j+1]); });
    }
  }
  shuffleArray(pairs);
  const tourNums=shuffleArray([1,2,3,4]);
  return pairs.map(([a,b,pa,pb])=>{ const flip=Math.random()<0.5; return {id:uid("gm"),team1:flip?b:a,team2:flip?a:b,tour:tourNums[ulTourSlot(pa,pb)],pots:[pa,pb],result:null,score1:null,score2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now(),completedAt:null}; });
}
/* Справедливе жеребкування (турнір збірних): структура та сама — кожна команда грає по одному матчу проти
   команди з кожної корзини, пари обираються випадково, — але серед випадкових варіантів шукається такий,
   де в межах кожної корзини сумарна сила суперників (сума місць суперників у рейтингу сили) якомога рівніша:
   хто отримав сильного суперника з однієї корзини, тому дістається слабший з іншої.
   Алгоритм: кілька випадкових стартів + локальний пошук (обмін суперниками з однієї корзини між двома командами). */
function ulFairness(t,matches){
  const rank=new Map(t.teams.map(x=>[x.id,x.ulRank])), pot=new Map(t.teams.map(x=>[x.id,x.pot]));
  const sum=new Map(t.teams.map(x=>[x.id,0]));
  matches.forEach(m=>{ sum.set(m.team1,sum.get(m.team1)+rank.get(m.team2)); sum.set(m.team2,sum.get(m.team2)+rank.get(m.team1)); });
  return Array.from({length:UL_POTS},(_,p)=>{
    const v=t.teams.filter(x=>x.pot===p+1).map(x=>sum.get(x.id)/(UL_POTS));
    return {pot:p+1,min:Math.min(...v),max:Math.max(...v)};
  });
}
function ulGenerateMatchesFair(t){
  const pots=Array.from({length:UL_POTS},(_,p)=>t.teams.filter(x=>x.pot===p+1).map(x=>x.id));
  const rank=new Map(t.teams.map(x=>[x.id,x.ulRank])), potOf=new Map(t.teams.map(x=>[x.id,x.pot-1]));
  const ids=t.teams.map(x=>x.id);
  const blocks=[];   // кожен блок — список пар [a,b] з корзин (pi,pj)
  const build=()=>{
    blocks.length=0;
    for(let i=0;i<UL_POTS;i++){
      const same=shuffleArray([...pots[i]]), b=[];
      for(let k=0;k+1<same.length;k+=2) b.push([same[k],same[k+1]]);
      blocks.push({pi:i,pj:i,pairs:b});
      for(let j=i+1;j<UL_POTS;j++){
        const other=shuffleArray([...pots[j]]);
        blocks.push({pi:i,pj:j,pairs:pots[i].map((id,k)=>[id,other[k]]).filter(p=>p[1])});
      }
    }
  };
  const sums=()=>{ const s=new Map(ids.map(id=>[id,0])); blocks.forEach(b=>b.pairs.forEach(([a,c])=>{ s.set(a,s.get(a)+rank.get(c)); s.set(c,s.get(c)+rank.get(a)); })); return s; };
  const cost=s=>{ let c=0; pots.forEach(p=>{ const v=p.map(id=>s.get(id)), m=v.reduce((x,y)=>x+y,0)/v.length; v.forEach(x=>c+=(x-m)*(x-m)); }); return c; };
  let best=null,bestCost=Infinity;
  for(let restart=0;restart<6;restart++){
    build(); let s=sums(), c=cost(s);
    for(let it=0;it<6000;it++){
      const b=blocks[Math.floor(Math.random()*blocks.length)]; if(b.pairs.length<2) continue;
      const x=Math.floor(Math.random()*b.pairs.length); let y=Math.floor(Math.random()*b.pairs.length); if(x===y) continue;
      const P=b.pairs[x], Q=b.pairs[y];
      // обмін другими учасниками пар (для внутрішньо-корзинного блоку — так само: [a,b],[c,d] → [a,d],[c,b])
      const old=[P[1],Q[1]]; [P[1],Q[1]]=[Q[1],P[1]];
      const s2=sums(), c2=cost(s2);
      if(c2<=c){ s=s2; c=c2; } else { [P[1],Q[1]]=old; }
    }
    if(c<bestCost){ bestCost=c; best=blocks.map(b=>({pi:b.pi,pj:b.pj,pairs:b.pairs.map(p=>[...p])})); }
  }
  const tourNums=shuffleArray([1,2,3,4]);
  const out=[];
  best.forEach(b=>b.pairs.forEach(([a,c])=>{ const flip=Math.random()<0.5; const pa=b.pi+1,pb=b.pj+1;
    out.push({id:uid("gm"),team1:flip?c:a,team2:flip?a:c,tour:tourNums[ulTourSlot(pa,pb)],pots:[pa,pb],result:null,score1:null,score2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now(),completedAt:null}); }));
  return shuffleArray(out);
}
async function ulDrawLeague(){
  const t=currentTournament(), g=ulLeagueGroup(t); if(!g) throw new Error("Лігу не знайдено.");
  if(g.matches.some(m=>m.status==="complete")) throw new Error("Повторне жеребкування неможливе: вже є зіграні матчі.");
  if(g.matches.length&&!confirm("Провести жеребкування заново? Поточні пари (без результатів) буде замінено.")) return;
  const national=tournamentTeamType(t)==="national";
  if(national) ulAssignPots(ulStrengthOrder(t));          // корзини — завжди за силою збірних
  g.matches=national?ulGenerateMatchesFair(t):ulGenerateMatches(t); g.status="pending";
  await persist(); app.ulMode="pots"; render(); ulOpenDrawReveal(t);
}
function ulOpenDrawReveal(t){
  const g=ulLeagueGroup(t); if(!g||!g.matches.length) return;
  const fair=tournamentTeamType(t)==="national"?ulFairness(t,g.matches):null;
  const fairHtml=fair?`<div class="notice success" style="margin-top:8px">⚖️ Справедливе жеребкування: корзини — за силою збірних (топ-64). Середнє місце суперників у рейтингу сили: ${fair.map(f=>`К${f.pot}: ${f.min.toFixed(1)}–${f.max.toFixed(1)}`).join(" · ")} (чим вужчий діапазон — тим рівніші шанси команд однієї корзини).</div>`:"";
  showModal("🎲 Жеребкування Єдиної Ліги",`<div class="notice">Кожна команда грає по одному матчу проти команди з кожної з ${UL_POTS} корзин, по одному матчу в кожному з 4 турів. Усього матчів: <strong>${g.matches.length}</strong>.</div>${fairHtml}<div id="ulRevealList" class="ul-reveal"></div>`,`<button class="btn btn-secondary" id="ulRevealSkip">Показати все</button>`);
  const modal=document.querySelector(".modal-backdrop"); if(!modal) return;
  const list=modal.querySelector("#ulRevealList"); let i=0, timer=null;
  const add=m=>{ const a=getTeam(m.team1),b=getTeam(m.team2); const d=document.createElement("div"); d.className="ul-reveal-row"; d.innerHTML=`<span class="muted small">#${i}</span><span>${esc(a?.name||"—")}</span><span class="muted">—</span><span>${esc(b?.name||"—")}</span><small class="muted">Тур ${m.tour||"?"} · К${m.pots?m.pots[0]:"?"}×К${m.pots?m.pots[1]:"?"}</small>`; list.appendChild(d); list.scrollTop=list.scrollHeight; };
  const stop=()=>{ if(timer){ clearInterval(timer); timer=null; } };
  timer=setInterval(()=>{ if(!document.body.contains(modal)||i>=g.matches.length){ stop(); return; } i++; add(g.matches[i-1]); },80);
  modal.querySelector("#ulRevealSkip").onclick=()=>{ stop(); while(i<g.matches.length){ i++; add(g.matches[i-1]); } };
}
/* Жеребкування плей-офф: попередній раунд (17–32 «сіяні» проти 33–48) і 1/16 (команди 1–16 проти переможців). */
async function ulDrawPlayoff(key){
  const t=currentTournament();
  if(t.playoffs.status!=="open") throw new Error("Плей-офф ще не відкрито.");
  if(!playoffRoundCanOpen(key)) throw new Error("Цей раунд ще не можна проводити.");
  const r=playoffRoundsFor(t).find(x=>x.key===key); if(!r) throw new Error("Невідомий раунд.");
  const used=new Set(t.playoffs.matches.filter(m=>m.roundKey===key).flatMap(m=>[m.team1,m.team2]));
  const pairs=[];
  if(key==="prelim"){
    const all=ulPrelimIds(t), seededSet=new Set(all.slice(0,UL_PRELIM_TEAMS/2));
    const free=all.filter(id=>!used.has(id));
    const seeded=shuffleArray(free.filter(id=>seededSet.has(id))), unseeded=shuffleArray(free.filter(id=>!seededSet.has(id)));
    while(seeded.length&&unseeded.length) pairs.push([seeded.pop(),unseeded.pop()]);
    const rest=shuffleArray([...seeded,...unseeded]); while(rest.length>1) pairs.push([rest.pop(),rest.pop()]);
  } else if(key==="r16"){
    const directAll=ulDirectIds(t), dset=new Set(directAll);
    const direct=shuffleArray(directAll.filter(id=>!used.has(id)));
    const winners=shuffleArray(ulPairCandidates(t,"r16").map(x=>x.id).filter(id=>!dset.has(id)&&!used.has(id)));
    if(direct.length!==winners.length) throw new Error("Кількість вільних команд напряму не збігається з переможцями попереднього раунду. Додай решту пар вручну.");
    direct.forEach((id,i)=>pairs.push([id,winners[i]]));
  } else throw new Error("Автожеребкування доступне лише для попереднього раунду та 1/16.");
  if(!pairs.length) throw new Error("Немає вільних команд для жеребкування.");
  pairs.forEach(([a,b])=>{ const flip=Math.random()<0.5; t.playoffs.matches.push({id:uid("pfm"),roundKey:key,label:r.label,team1:flip?b:a,team2:flip?a:b,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()}); });
  await persist(); render(); toast(`Жеребкування «${r.label}»: створено пар — ${pairs.length}`,"success");
}
/* Вплив зміни результату матчу ліги на плей-офф: якщо команда змінює зону (напряму / попередній / вибула),
   її пари в плей-офф та всі наступні пари, що від них залежали, видаляються. */
function ulZoneMap(t){ const mp=new Map(); ulStandingIds(t).forEach((id,i)=>mp.set(id,i<UL_DIRECT?"d":i<UL_DIRECT+UL_PRELIM_TEAMS?"p":"x")); return mp; }
function planUlPlayoffImpact(t,g,m,score1,score2,result){
  const none={drop:[],droppedNames:""};
  if(!t.playoffs||(t.playoffs.status==="locked"&&!t.playoffs.matches.length)||!groupIsComplete(g)) return none;
  const before=ulZoneMap(t);
  const old={score1:m.score1,score2:m.score2,result:m.result};
  m.score1=score1; m.score2=score2; m.result=result;
  const after=ulZoneMap(t);
  m.score1=old.score1; m.score2=old.score2; m.result=old.result;
  const changed=[...before.keys()].filter(id=>before.get(id)!==after.get(id));
  if(!changed.length) return none;
  const seeds=t.playoffs.matches.filter(x=>changed.includes(x.team1)||changed.includes(x.team2));
  return {drop:playoffMatchesToInvalidate(t,seeds,true),droppedNames:changed.map(id=>t.teams.find(x=>x.id===id)?.name||"?").join(", ")+" (змінять зону кваліфікації)"};
}

/* ---------- Сторінка «Єдина Ліга» ---------- */
const UL_MODES=[{key:"table",icon:"📊",label:"Єдина таблиця"},{key:"pots",icon:"🎲",label:"Корзини та жеребкування"},{key:"matches",icon:"✍️",label:"Матчі та внесення"}];
function ulMatchCounts(t){ const g=ulLeagueGroup(t); const total=g?g.matches.length:0; return {total,done:g?g.matches.filter(m=>m.status==="complete").length:0}; }
function renderUL(t){
  if(!UL_MODES.some(m=>m.key===app.ulMode)) app.ulMode="table";
  const {total,done}=ulMatchCounts(t), champion=getChampionOf(t);
  const tabs=`<div class="groups-tabs">${UL_MODES.map(m=>`<button type="button" class="groups-tab ${app.ulMode===m.key?"active":""}" data-action="ul-mode" data-mode="${m.key}"><span>${m.icon}</span> ${m.label}</button>`).join("")}</div>`;
  const body=app.ulMode==="pots"?ulPotsView(t):app.ulMode==="matches"?ulMatchesView(t):ulTableView(t);
  return `<div class="page-head"><div><h1>Єдина Ліга</h1><p>${t.teams.length} команд • ${UL_POTS} корзини по ${UL_DIRECT} • кожна команда грає 4 матчі (по одному проти кожної корзини). 1–16 → одразу в 1/16, 17–48 → попередній раунд, 49–64 вибувають.</p></div><div class="actions"><span class="badge ${total&&done===total?"badge-qualified":"badge-active"}">${done}/${total||"?"} матчів</span><button class="btn btn-secondary btn-small" data-action="go-playoffs">Плей-офф →</button></div></div>${champion?`<div class="notice success">🏆 Чемпіон: <strong>${esc(champion.name)}</strong></div>`:""}<div class="small muted groups-rule-note">Очки в таблиці: <strong>перемога = 3, нічия = 1</strong>. Порядок: ${tiebreakOrderLabels(t).join(" → ")}. Бонусні бали для рейтингу — окремо, в Налаштуваннях.</div>${tabs}<div class="groups-root" data-groups-root>${body}</div>`;
}
function ulTableView(t){
  const g=ulLeagueGroup(t); if(!g) return `<div class="empty">Лігу не знайдено.</div>`;
  const table=groupStandings(g,t), zoneKey=app.ulZone||"", fpOn=fairPlayEnabled(t); const dmapUL=groupPosDelta(g,t);
  const chip=(z,label)=>`<button type="button" class="gchip ${zoneKey===z?"active":""}" data-action="ul-zone" data-zone="${z}">${label}</button>`;
  const rows=table.map((r,i)=>({r,i,z:ulZoneOf(i)})).filter(x=>!zoneKey||x.z===zoneKey);
  const noMatches=!g.matches.length;
  return `${noMatches?`<div class="notice warn">Жеребкування ще не проведено — таблиця показує стартовий порядок за рейтингом. Перейди у вкладку «Корзини та жеребкування».</div>`:""}<div class="gchips"><span class="small muted gchips-label">Зона:</span>${chip("","Усі")}${chip("top8","1–8")}${chip("top16","9–16")}${chip("po","17–48")}${chip("out","49–64")}</div><div class="ul-legend small muted"><span class="ul-dot ul-z-top8"></span>${UL_ZONE_LABEL.top8} <span class="ul-dot ul-z-top16"></span>${UL_ZONE_LABEL.top16} <span class="ul-dot ul-z-po"></span>${UL_ZONE_LABEL.po} <span class="ul-dot ul-z-out"></span>${UL_ZONE_LABEL.out}</div><div class="card"><div class="table-wrap"><table class="group-table ul-table"><thead><tr><th>#</th><th>Команда</th><th>Кошик</th><th>І</th><th>В</th><th>Н</th><th>П</th><th>Голи</th><th>РГ</th><th>Очки</th>${fpOn?`<th title="Фейр-плей: ЖК=${FAIR_PLAY_YELLOW}, ЧК=${FAIR_PLAY_RED}">ФП</th>`:""}</tr></thead><tbody>${rows.map(({r,i,z})=>`<tr class="ul-row ul-z-${z}${(i===7||i===15||i===47)?" ul-cut":""}"><td>${i+1}${posDeltaHtml(dmapUL.get(r.id))}</td><td><span class="team-link" data-action="ul-goto-team" data-team="${r.id}">${teamNameWithAvatar(r.name,r.id,t)}</span>${tbBadgeHtml(r)}</td><td>К${r.pot||"?"}</td><td>${r.played}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}:${r.ga}</td><td>${r.gd>0?"+":""}${r.gd}</td><td><strong>${r.pts}</strong></td>${fpOn?`<td class="muted" title="🟨 ${r.yc} · 🟥 ${r.rc}">${r.fp}</td>`:""}</tr>`).join("")||`<tr><td colspan="11" class="empty">Немає команд.</td></tr>`}</tbody></table></div></div>${tbLegendHtml(t,table)}${fairPlayTableHtml(g,t,table)}`;
}
function ulPotsView(t){
  const g=ulLeagueGroup(t), has=g&&g.matches.length, started=g&&g.matches.some(m=>m.status==="complete");
  const stats=new Map(allTeamStats().map(s=>[s.id,s]));
  const pots=Array.from({length:UL_POTS},(_,p)=>t.teams.filter(x=>x.pot===p+1).sort((a,b)=>a.ulRank-b.ulRank));
  const potGrid=`<div class="pots-grid ul-pots">${pots.map((pot,pi)=>`<div class="pot-card"><h4>Корзина ${pi+1} <span class="muted small">(${pot.length})</span></h4><ol>${pot.map(x=>`<li>${teamNameWithAvatar(x.name,x.id,t)} <span class="muted small">#${x.ulRank} · ${(stats.get(x.id)||{points:0}).points} б.</span></li>`).join("")}</ol></div>`).join("")}</div>`;
  const drawBtn=started?`<span class="small muted">Жеребкування зафіксовано — є зіграні матчі.</span>`:`<button class="btn btn-success" data-action="ul-draw">🎲 ${has?"Провести жеребкування заново":"Провести жеребкування"}</button>`;
  const showBtn=has?`<button class="btn btn-secondary" data-action="ul-show-draw">▶ Переглянути жеребкування</button>`:"";
  let matrix="";
  if(has){
    const potOf=id=>t.teams.find(x=>x.id===id)?.pot;
    const order=[...t.teams].sort((a,b)=>a.ulRank-b.ulRank);
    matrix=`<div class="card" style="margin-top:14px"><div class="section-head"><h2>Суперники по корзинах</h2><span class="small muted">Кожна команда — по одному суперникові з кожної корзини</span></div><div class="table-wrap"><table class="group-table"><thead><tr><th>#</th><th>Команда</th>${Array.from({length:UL_POTS},(_,p)=>`<th>З корзини ${p+1}</th>`).join("")}</tr></thead><tbody>${order.map(x=>`<tr><td>${x.ulRank}</td><td>${teamNameWithAvatar(x.name,x.id,t)} <span class="muted small">К${x.pot}</span></td>${Array.from({length:UL_POTS},(_,p)=>{ const m=g.matches.find(mm=>(mm.team1===x.id||mm.team2===x.id)&&potOf(mm.team1===x.id?mm.team2:mm.team1)===p+1); if(!m) return `<td class="muted">—</td>`; const opp=getTeam(m.team1===x.id?m.team2:m.team1); const sc=m.status==="complete"?` <strong>${m.team1===x.id?m.score1:m.score2}:${m.team1===x.id?m.score2:m.score1}</strong>`:""; return `<td>${opp?teamNameWithAvatar(opp.name,opp.id,t):"—"}${sc} <span class="muted small">(т.${m.tour||"?"})</span></td>`; }).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  }
  return `<div class="card"><div class="section-head"><h2>Корзини за «Загальним рейтингом»</h2><div class="actions">${showBtn}${drawBtn}</div></div><div class="small muted" style="margin-bottom:10px">Корзини сформовано на момент створення турніру за балами «Загального рейтингу» (при рівності — за коефіцієнтом). Корзина 1 — найсильніші 16 команд.</div>${potGrid}</div>${matrix}`;
}
function ulMatchesView(t){
  const g=ulLeagueGroup(t);
  if(!g||!g.matches.length) return `<div class="empty">Жеребкування ще не проведено. Перейди у вкладку «Корзини та жеребкування».</div>`;
  const PAGE=16, tours=[1,2,3,4];
  const sorted=g.matches.slice().sort((x,y)=>(x.tour||99)-(y.tour||99));
  const tourChip=(n,label,ms)=>{ const dn=ms.filter(m=>m.status==="complete").length; const cls=ms.length&&dn===ms.length?"done":dn?"part":""; return `<button type="button" class="gchip ${cls} ${Number(app.ulTour||0)===n?"active":""}" data-action="ul-tour" data-tour="${n}">${label} <small>${dn}/${ms.length}</small></button>`; };
  let list=sorted;
  if(app.ulTour) list=list.filter(m=>m.tour===Number(app.ulTour));
  if(app.ulTeam) list=list.filter(m=>m.team1===app.ulTeam||m.team2===app.ulTeam);
  if(app.ulStatus==="todo") list=list.filter(m=>m.status!=="complete"); else if(app.ulStatus==="done") list=list.filter(m=>m.status==="complete");
  const pages=Math.max(1,Math.ceil(list.length/PAGE)); if(app.ulPage>=pages) app.ulPage=pages-1; if(app.ulPage<0) app.ulPage=0;
  const slice=list.slice(app.ulPage*PAGE,(app.ulPage+1)*PAGE);
  const sChip=(s,l)=>`<button type="button" class="gchip ${app.ulStatus===s?"active":""}" data-action="ul-status" data-status="${s}">${l}</button>`;
  const teamOpts=[...t.teams].sort(teamNameCompare).map(x=>`<option value="${x.id}" ${app.ulTeam===x.id?"selected":""}>${esc(x.name)}</option>`).join("");
  const pager=pages>1?`<div class="entry-nav"><div class="actions"><button type="button" class="btn btn-secondary btn-small" data-action="ul-page" data-page="${app.ulPage-1}" ${app.ulPage<=0?"disabled":""}>← Назад</button><span class="small muted">Сторінка ${app.ulPage+1} з ${pages}</span><button type="button" class="btn btn-secondary btn-small" data-action="ul-page" data-page="${app.ulPage+1}" ${app.ulPage>=pages-1?"disabled":""}>Далі →</button></div></div>`:"";
  let lastTour=null;
  const cards=slice.map(m=>{ const head=m.tour!==lastTour?`<div class="ul-tour-head">Тур ${m.tour||"—"}</div>`:""; lastTour=m.tour; return `${head}<div class="entry-match"><div class="entry-match-no">Тур ${m.tour||"—"} · корзини ${m.pots?m.pots[0]+" × "+m.pots[1]:""}</div>${renderGroupMatchCard(m,g.key)}</div>`; }).join("");
  return `<div class="gchips"><span class="small muted gchips-label">Тур:</span>${tourChip(0,"Усі",g.matches)}${tours.map(n=>tourChip(n,"Тур "+n,g.matches.filter(m=>m.tour===n))).join("")}</div><div class="gchips"><span class="small muted gchips-label">Показати:</span>${sChip("all","Усі")}${sChip("todo","Без результату")}${sChip("done","Зіграні")}<select id="ulTeamFilter" class="ul-team-select"><option value="">Усі команди</option>${teamOpts}</select><span class="small muted">${list.length} матчів</span>${Number(app.ulTour||0)>0?(typeof rsbButtonHtml==="function"?rsbButtonHtml("group",Number(app.ulTour),g.key):""):`<span class="small muted">Обери тур, щоб внести статистику всього туру</span>`}</div>${pager}<div class="card entry-card"><div class="entry-list">${cards||`<div class="empty">Матчів за обраним фільтром немає.</div>`}</div></div>${pager}`;
}
function renderDashboardUL(t){
  const g=ulLeagueGroup(t), {total,done}=ulMatchCounts(t), champion=getChampionOf(t), p=t.playoffs;
  const stage=!total?"Очікує жеребкування":!ulLeagueDone(t)?"Етап ліги":p.status==="locked"?"Ліга завершена":champion?"Турнір завершено":"Плей-офф";
  const top=g?groupStandings(g,t).slice(0,8):[];
  return `<div class="page-head"><div><h1>${esc(t.name)}</h1><p>Сезон ${esc(t.season||"—")} • Єдина Ліга • ${t.teams.length} команд, ${UL_POTS} корзини</p></div><div class="actions"><button class="btn" data-view-btn="groups">Єдина таблиця</button><button class="btn btn-secondary" data-action="go-playoffs">Плей-офф</button></div></div><div class="grid grid-4">${metricCard("Учасники",t.teams.length,{tone:"blue",total:UL_TOTAL})}${metricCard("Матчів ліги",done,{tone:"green",total:total||0,totalLabel:total||"—",frac:total?done/total:0})}${metricCard("Стадія",stage,{small:true,ico:"flag"})}${metricCard("Чемпіон",champion?esc(champion.name):"—",{small:true,ico:"trophy"})}</div>${!total?`<div class="notice warn" style="margin-top:14px">Корзини сформовано. Проведи жеребкування у вкладці «Єдина таблиця» → «Корзини та жеребкування».</div>`:""}<div class="section card"><div class="section-head"><h2>Топ-8 таблиці</h2><button class="btn btn-secondary btn-small" data-view-btn="groups">Вся таблиця</button></div><div class="table-wrap"><table class="group-table"><thead><tr><th>#</th><th>Команда</th><th>І</th><th>РГ</th><th>Очки</th></tr></thead><tbody>${top.map((r,i)=>`<tr class="ul-z-top8"><td>${i+1}</td><td>${teamNameWithAvatar(r.name,r.id,t)}</td><td>${r.played}</td><td>${r.gd>0?"+":""}${r.gd}</td><td><strong>${r.pts}</strong></td></tr>`).join("")}</tbody></table></div></div>`;
}
function renderPlayoffsUL(t){
  const p=t.playoffs, mode=app.playoffViewMode||"bracket", done=ulLeagueDone(t), {total,done:dn}=ulMatchCounts(t);
  const canOpen=(k)=>p.status==="open"&&playoffRoundCanOpen(k)&&p.matches.filter(m=>m.roundKey===k).length<expectedPlayoffMatches(k);
  const prelimBtn=canOpen("prelim")?`<button class="btn btn-secondary" data-action="ul-draw-prelim">🎲 Жеребкування попереднього раунду (17–32 vs 33–48)</button>`:"";
  const r16Btn=canOpen("r16")?`<button class="btn btn-secondary" data-action="ul-draw-r16">🎲 Жеребкування 1/16 (1–16 vs переможці)</button>`:"";
  return `<div class="page-head"><div><h1>Плей-офф</h1><p>Команди 1–16 єдиної таблиці потрапляють одразу в 1/16. Команди 17–48 грають одноматчевий попередній раунд; 16 переможців зустрічаються у 1/16 з командами, що вийшли напряму.</p></div><div class="actions"><span class="badge ${p.status==="complete"?"badge-qualified":p.status==="open"?"badge-active":"badge-pending"}">${p.status==="complete"?"ЗАВЕРШЕНО":p.status==="open"?"ВІДКРИТО":"ЗАБЛОКОВАНО"}</span></div></div><div class="notice ${done?"success":"warn"}">${done?`Етап ліги завершено. Напряму в 1/16: <strong>16</strong> команд, у попередньому раунді: <strong>32</strong>, вибули: <strong>16</strong>.`:`Плей-офф відкриється після завершення всіх матчів Єдиної Ліги (${dn}/${total||"?"}).`}</div>${done&&p.status==="locked"?`<div class="section card"><div class="actions"><button class="btn btn-success" data-action="open-playoffs">Відкрити плей-офф</button></div></div>`:""}${(prelimBtn||r16Btn)?`<div class="section card"><div class="actions">${prelimBtn}${r16Btn}</div><div class="small muted" style="margin-top:6px">Пари можна також додати вручну в режимі «Введення результатів».</div></div>`:""}<div class="tabs" style="margin:14px 0"><button class="tab-btn ${mode==="bracket"?"active":""}" data-view-mode="bracket">🏆 Сітка плей-офф</button><button class="tab-btn ${mode==="list"?"active":""}" data-view-mode="list">📋 Введення результатів</button></div>${mode==="bracket"?renderPlayoffBracket():`<div class="section">${renderPlayoffSections()}</div>`}`;
}
async function handleUlAction(el,a){
  const t=currentTournament(); if(!t) return;
  if(a==="ul-mode"){ app.ulMode=el.dataset.mode; return render(); }
  if(a==="ul-zone"){ app.ulZone=el.dataset.zone||""; return render(); }
  if(a==="ul-tour"){ app.ulTour=Number(el.dataset.tour)||0; app.ulPage=0; return render(); }
  if(a==="ul-status"){ app.ulStatus=el.dataset.status||"all"; app.ulPage=0; return render(); }
  if(a==="ul-page"){ app.ulPage=Number(el.dataset.page)||0; render(); return window.scrollTo(0,0); }
  if(a==="ul-draw") return ulDrawLeague();
  if(a==="ul-show-draw") return ulOpenDrawReveal(t);
  if(a==="ul-draw-prelim") return ulDrawPlayoff("prelim");
  if(a==="ul-draw-r16") return ulDrawPlayoff("r16");
  if(a==="ul-goto-team"){ app.ulMode="matches"; app.ulTeam=el.dataset.team; app.ulStatus="all"; app.ulTour=0; app.ulPage=0; return render(); }
}


function render(){
  const view=document.getElementById("view");if(!app.database||!currentTournament())return;
  const t=currentTournament();
  document.querySelectorAll(".nav-item").forEach(b=>{
    const v=b.dataset.view,swissOnly=v==="rounds"||v==="brackets",groupOnly=v==="groups",deOnly=v==="doubleelim";
    b.style.display=(swissOnly&&t.format!=="swiss")||(groupOnly&&!isGroupLike(t))||(deOnly&&!isDoubleElim(t))?"none":"";
    b.classList.toggle("active",v===app.view);
  });
  if((app.view==="rounds"||app.view==="brackets")&&t.format!=="swiss")app.view=isGroupLike(t)?"groups":isDoubleElim(t)?"doubleelim":"dashboard";
  if(app.view==="groups"&&!isGroupLike(t))app.view="dashboard";
  if(app.view==="playoffs"&&(isLeague(t)||isDoubleElim(t)))app.view=isDoubleElim(t)?"doubleelim":"dashboard";
  if(app.view==="doubleelim"&&!isDoubleElim(t))app.view="dashboard";
  const rs={dashboard:renderDashboard,rounds:renderRounds,brackets:renderBrackets,groups:renderGroups,teams:renderTeams,matches:renderMatches,stats:renderTournamentStats,ranking:renderRanking,halloffame:renderHallOfFame,challenges:(typeof renderChallenges==="function"?renderChallenges:()=>""),feed:(typeof renderFeed==="function"?renderFeed:()=>""),elo:(typeof renderElo==="function"?renderElo:()=>""),compare:renderCompare,players:renderPlayers,footballers:renderFootballers,playoffs:renderPlayoffs,doubleelim:renderDoubleElim,database:renderTeamDatabase,settings:renderSettings};
  document.body.classList.toggle("sandbox-on",!!app.sandbox);view.innerHTML=sandboxBarHtml()+rs[app.view]();bindViewEvents();
}

/* ---------- Картки метрик з кільцевою діаграмою ---------- */
function ringSvg(frac){
  const r=22,c=2*Math.PI*r,f=Math.max(0,Math.min(1,Number.isFinite(frac)?frac:0));
  return `<svg class="ring" viewBox="0 0 56 56" role="img" aria-label="${Math.round(f*100)}%"><circle class="ring-bg" cx="28" cy="28" r="${r}"/><circle class="ring-fg${f<=0?" is-zero":""}" cx="28" cy="28" r="${r}" stroke-dasharray="${(f*c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 28 28)"/><text class="ring-pct" x="28" y="31.5" text-anchor="middle">${Math.round(f*100)}%</text></svg>`;
}
/* o: {tone:"blue|green|red|gold|""}, total, totalLabel, frac, sub, small, ico } */
function metricCard(title,value,o={}){
  const tone=o.tone||"";
  const frac=o.frac!=null?o.frac:(o.total!=null?(o.total?Number(value)/o.total:0):null);
  const viz=frac!=null?ringSvg(frac):(o.ico?icon(o.ico,"mc-ico"):"");
  const tot=(o.total!=null||o.totalLabel!=null)?`<span class="metric-sub"> / ${o.totalLabel!=null?o.totalLabel:o.total}</span>`:"";
  return `<div class="card metric-card tone-${tone||"plain"}"><div class="mc-body"><div class="card-title">${title}</div><div class="metric ${tone}"${o.small?' style="font-size:18px"':""}>${value}${tot}</div>${o.sub?`<div class="metric-sub">${o.sub}</div>`:""}</div>${viz?`<div class="mc-viz">${viz}</div>`:""}</div>`;
}
/* Картка «Поточний раунд»: прогрес, мініграфік по раундах, найближчі матчі */
function swissRoundCardHtml(t,r,stats){
  const rd=getRound(r),pct=stats.total?Math.round(stats.completed/stats.total*100):0;
  const per=t.rounds.map(x=>({n:x.number,done:x.matches.filter(m=>m.status==="complete").length,total:x.matches.length}));
  const pending=rd.matches.filter(m=>m.status!=="complete").slice(0,4);
  const nm=id=>{const tm=getTeam(id);return tm?teamNameWithAvatar(tm.name,tm.id,t):"—";};
  const bars=per.length?`<div class="rc-bars" aria-label="Матчі по раундах">${per.map(x=>`<div class="rc-bar ${x.n===r?"is-current":""}" title="Раунд ${x.n}: ${x.done}/${x.total}"><i style="height:${x.total?Math.max(6,Math.round(x.done/x.total*100)):6}%"></i><span>R${x.n}</span></div>`).join("")}</div>`:"";
  const next=!stats.total?`<div class="rc-empty">${icon("clipboard")}<div>Раунд ще не відкрито.</div><button class="btn btn-small" data-action="go-round" data-round="${r}">Відкрити Round ${r}</button></div>`
    :pending.length?`<div class="rc-next-title">Найближчі матчі</div><div class="rc-next">${pending.map(m=>`<button class="rc-match" data-action="go-round" data-round="${r}"><span>${nm(m.team1)}</span><em>vs</em><span>${nm(m.team2)}</span></button>`).join("")}${rd.matches.filter(m=>m.status!=="complete").length>pending.length?`<div class="small muted" style="padding:2px 4px">…ще ${rd.matches.filter(m=>m.status!=="complete").length-pending.length}</div>`:""}</div>`
    :`<div class="rc-done">${icon("check")}Усі матчі раунду зіграно</div>`;
  return `<div class="card round-card"><div class="section-head"><h2>Поточний раунд</h2><span class="badge badge-active">R${r}</span></div>
    <div class="rc-progress"><div class="rc-progress-top"><span>Матчів зіграно</span><strong>${stats.completed}/${stats.total}</strong></div><div class="rc-track"><i style="width:${pct}%"></i></div></div>
    ${bars}${next}
    <div class="rc-kpis"><div class="kpi-line"><span>Стан</span><strong>${rd.status==="complete"?"Завершено":"Відкрито"}</strong></div><div class="kpi-line"><span>Плей-офф</span><strong>${t.playoffs.status==="complete"?"Завершено":t.playoffs.status==="open"?"Відкрито":"Заблоковано"}</strong></div></div></div>`;
}
function renderDashboard(){const t=currentTournament();if(isUL(t))return renderDashboardUL(t);if(isGroupLike(t))return renderDashboardGroups(t);if(isDoubleElim(t))return renderDashboardDoubleElim(t);const total=t.teams.length,qualified=t.teams.filter(x=>x.status==="qualified").length,eliminated=t.teams.filter(x=>x.status==="eliminated").length,active=t.teams.filter(x=>x.status==="active").length,r=currentSwissRound(),stats=roundStats(r);const recent=[...t.rounds].flatMap(x=>x.matches.map(m=>({...m,round:x.number}))).filter(m=>m.status==="complete").slice(-6).reverse();return `<div class="page-head"><div><h1>${esc(t.name)}</h1><p>Сезон ${esc(t.season||"—")} • Швейцарський етап • ${swissParticipants(t)} команд (${swissWinsToQualify(t)} перемоги для кваліфікації)</p></div><div class="actions"><button class="btn" data-action="go-round" data-round="${r}">Відкрити Round ${r}</button><button class="btn btn-secondary" data-action="go-playoffs">Плей-офф</button></div></div><div class="grid grid-4">${metricCard("Учасники",total,{tone:"blue",total:swissParticipants(t)})}${metricCard("Qualified",qualified,{tone:"green",total:total||1,sub:"до плей-офф",frac:total?qualified/total:0})}${metricCard("Active",active,{total:total||1,sub:"ще грають",frac:total?active/total:0})}${metricCard("Eliminated",eliminated,{tone:"red",total:total||1,sub:swissWinsToQualify(t)+" поразки",frac:total?eliminated/total:0})}</div><div class="section grid grid-2">${swissRoundCardHtml(t,r,stats)}<div class="card"><div class="section-head"><h2>Коротко по record</h2></div>${renderQuickRecords()}</div></div><div class="section card"><div class="section-head"><h2>Останні результати</h2><button class="btn btn-secondary btn-small" data-view-btn="matches">Всі матчі</button></div>${recent.length?`<div class="timeline">${recent.map(m=>renderTimeline(m)).join("")}</div>`:`<div class="empty">Матчів із результатами поки немає.</div>`}</div>`;}
function renderDashboardDoubleElim(t){
  const champion=getChampion(),{wb,lb}=doubleElimStructureFor(t);
  const totalMatches=wb.reduce((a,r)=>a+r.matches,0)+lb.reduce((a,r)=>a+r.matches,0)+1;
  const played=t.playoffs.matches.filter(m=>m.status==="complete").length;
  const alive=t.teams.filter(x=>x.status==="active").length,eliminated=t.teams.filter(x=>x.status==="eliminated").length;
  return `<div class="page-head"><div><h1>${esc(t.name)}</h1><p>Сезон ${esc(t.season||"—")} • Подвійне вибування • ${doubleElimParticipants(t)} команд</p></div><div class="actions"><button class="btn" data-view-btn="doubleelim">Відкрити сітку</button></div></div><div class="grid grid-4">${metricCard("Учасники",t.teams.length,{tone:"blue",total:doubleElimParticipants(t)})}${metricCard("Ще в турнірі",alive,{tone:"green",total:t.teams.length||1,frac:t.teams.length?alive/t.teams.length:0})}${metricCard("Вибули",eliminated,{tone:"red",total:t.teams.length||1,sub:"2 поразки",frac:t.teams.length?eliminated/t.teams.length:0})}${metricCard("Матчів зіграно",played,{total:totalMatches,totalLabel:"~"+totalMatches})}</div>${champion?`<div class="notice success" style="margin-top:14px">🏆 Чемпіон турніру: <strong>${esc(champion.name)}</strong></div>`:""}`;
}
function renderQuickRecords(){const keys=["3-0","3-1","3-2","2-0","2-1","2-2","1-0","1-1","1-2","0-1","0-2","0-3","1-3","2-3"];return `<div class="grid grid-2">${keys.map(k=>`<div class="kpi-line"><span>${formatRecord(k)}</span><strong>${currentTournament().teams.filter(t=>recordKey(t)===k).length}</strong></div>`).join("")}</div>`;}

function renderDashboardGroups(t){
  const totalGroups=t.groups.length,completedGroups=t.groups.filter(g=>groupIsComplete(g)).length;
  const qualified=t.teams.filter(x=>x.status==="qualified").length,eliminated=t.teams.filter(x=>x.status==="eliminated").length,active=t.teams.filter(x=>x.status==="active").length;
  const recent=t.groups.flatMap(g=>g.matches.filter(m=>m.status==="complete").map(m=>({...m,groupKey:g.key}))).slice(-6).reverse();
  const league=isLeague(t),champion=league?getChampionOf(t):null;
  const subtitle=league?`Ліга (${isDoubleRoundGroups(t)?"2 кола":"1 коло"}) • ${t.teams.length} команд`:`Груповий етап + плей-офф • ${t.teams.length} команд, ${groupsCount(t)} груп`;
  return `<div class="page-head"><div><h1>${esc(t.name)}</h1><p>Сезон ${esc(t.season||"—")} • ${subtitle}</p></div><div class="actions">${league?`<button class="btn" data-view-btn="groups">Таблиця</button>`:`<button class="btn" data-view-btn="groups">Групи</button><button class="btn btn-secondary" data-action="go-playoffs">Плей-офф</button>`}</div></div><div class="grid grid-4">${metricCard("Учасники",t.teams.length,{tone:"blue",total:groupsTotalParticipants(t)})}${metricCard(league?"Матчів завершено":"Групи завершено",league?(t.groups[0]?.matches.filter(m=>m.status==="complete").length||0):completedGroups,{tone:"green",total:league?(t.groups[0]?.matches.length||0):totalGroups})}${metricCard("Active",active,{total:t.teams.length||1,frac:t.teams.length?active/t.teams.length:0})}${league?metricCard("Чемпіон",champion?esc(champion.name):"—",{small:true,ico:"trophy"}):metricCard("Qualified",qualified,{tone:"green",total:playoffSize(t),sub:eliminated+" eliminated"})}</div><div class="section card"><div class="section-head"><h2>Останні результати</h2><button class="btn btn-secondary btn-small" data-view-btn="matches">Всі матчі</button></div>${recent.length?`<div class="timeline">${recent.map(m=>renderGroupTimeline(m)).join("")}</div>`:`<div class="empty">Матчів із результатами поки немає.</div>`}</div>`;
}
function renderGroupTimeline(m){const a=getTeam(m.team1),b=getTeam(m.team2);const draw=m.result==="draw";const winner=draw?null:getTeam(m.result==="team1"?m.team1:m.team2);return `<div class="timeline-item"><div class="muted">Група ${esc(m.groupKey)}</div><div>${(()=>{const nm=x=>x?teamNameWithAvatar(x.name,x.id):"—";return draw?`<span class="dot draw"></span>Нічия: ${nm(a)} — ${nm(b)}`:`<span class="dot win"></span>${nm(winner)} переміг у матчі проти ${nm(winner?.id===a?.id?b:a)}`;})()}</div></div>`;}

/* ===================== Вкладка «Групи» v2 =====================
   Три режими, щоб нічого не змішувалось на одній сторінці:
   • «Таблиці»   — лише турнірні таблиці груп (компактна сітка, фільтр по групі);
   • «Результати» — лише підсумки матчів по турах (без форм і статистики гравців);
   • «Внесення»  — робоче місце: одна група + один тур за раз → рахунок і статистика гравців.
   Стан: app.groupsMode, app.groupsFilter (група для таблиць/результатів, "" = усі),
   app.groupsResultsTour (фільтр туру в результатах), app.groupsEntryGroup / app.groupsEntryTour. */
const GROUPS_MODES=[{key:"tables",icon:"📊",label:"Таблиці"},{key:"results",icon:"📋",label:"Результати"},{key:"entry",icon:"✍️",label:"Внесення по турах"}];
function groupMatchesOfTour(g,tour){ return tour==="none"?g.matches.filter(m=>!m.tour):g.matches.filter(m=>m.tour===tour); }
function groupTourNumbers(g,t){
  const nums=new Set(Array.from({length:groupMaxTours(g,t)},(_,i)=>i+1));
  g.matches.forEach(m=>{ if(m.tour) nums.add(m.tour); });
  return [...nums].sort((x,y)=>x-y);
}
function groupTourStatus(ms){
  if(!ms.length) return "empty";
  const done=ms.filter(m=>m.status==="complete").length;
  return done===ms.length?"done":done>0?"part":"todo";
}
function groupsFilterChips(t,current,action){
  if(t.groups.length<2) return "";
  const chip=(key,label,g)=>{ const st=g?(groupIsComplete(g)?"done":g.matches.some(m=>m.status==="complete")?"part":"todo"):""; return `<button type="button" class="gchip ${current===key?"active":""} ${st}" data-action="${action}" data-group="${escAttr(key)}">${esc(label)}${st==="done"?" ✓":""}</button>`; };
  return `<div class="gchips">${chip("","Усі групи",null)}${t.groups.map(g=>chip(g.key,g.key,g)).join("")}</div>`;
}
function groupsVisible(t){ return app.groupsFilter?t.groups.filter(g=>g.key===app.groupsFilter):t.groups; }
function tbBadgeHtml(r){
  if(!r||!r.tbWin) return "";
  const L=TB_LABELS[r.tbWin]; if(!L) return "";
  return ` <span class="tb-badge tb-${r.tbWin}" title="${escAttr(`Випередила «${r.tbOverName}» за: ${L.full}`)}">${L.short}</span>`;
}
function tbLegendHtml(t,table){
  const used=new Set((table||[]).map(r=>r.tbWin).filter(Boolean));
  const order=["gd","gf","h2h","fp","rank","name"];
  const items=order.filter(k=>k!=="fp"||fairPlayEnabled(t)).map(k=>`<span class="tb-badge tb-${k}${used.has(k)?"":" tb-dim"}">${TB_LABELS[k].short}</span> ${TB_LABELS[k].full}`);
  return `<div class="tb-legend small muted">Позначка біля команди — за яким критерієм вона випередила сусіда знизу при рівності очок: ${items.join(" · ")}. Наведи курсор на позначку, щоб побачити, кого саме.</div>`;
}
function fairPlayTableHtml(g,t,table){
  if(!fairPlayEnabled(t)) return "";
  const st=table||groupStandings(g,t);
  if(!st.some(r=>r.played>0)) return "";
  const rows=st.map((r,i)=>({r,pos:i+1})).sort((a,b)=>a.r.fp-b.r.fp||a.r.rc-b.r.rc||a.r.yc-b.r.yc||a.pos-b.pos);
  const rank=x=>1+rows.filter(y=>y.r.fp<x.r.fp).length;
  return `<details class="fp-details"><summary>🕊️ Таблиця фейр-плей (менше балів — краще)</summary><div class="small muted" style="margin:6px 0 8px">🟨 = ${FAIR_PLAY_YELLOW} бал, 🟥 = ${FAIR_PLAY_RED} бали. Враховуються лише матчі цього етапу. Фейр-плей розв'язує рівність лише після очок, різниці голів, забитих голів і особистих зустрічей, але перед місцем у загальному рейтингу.</div><div class="table-wrap"><table class="group-table"><thead><tr><th>#</th><th>Команда</th><th>🟨</th><th>🟥</th><th>ФП</th><th>Місце в таблиці</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${rank(x)}</td><td>${teamNameWithAvatar(x.r.name,x.r.id,t)}</td><td>${x.r.yc}</td><td>${x.r.rc}</td><td><strong>${x.r.fp}</strong></td><td class="muted">${x.pos}</td></tr>`).join("")}</tbody></table></div></details>`;
}
/* ▲▼ Зміна позиції після останнього зіграного туру: порівнюємо з таблицею без матчів цього туру. */
function groupPosDelta(g,t){
  const done=g.matches.filter(m=>m.status==="complete"&&Number.isFinite(Number(m.tour))&&m.tour!=null);
  const tours=[...new Set(done.map(m=>Number(m.tour)))].sort((a,b)=>a-b);
  const map=new Map(); if(tours.length<2) return map;
  const last=tours[tours.length-1];
  const prevGroup={...g,matches:g.matches.filter(m=>!(m.status==="complete"&&Number(m.tour)===last))};
  let prev; try{prev=groupStandings(prevGroup,t);}catch(e){return map;}
  const prevPos=new Map(prev.map((r,i)=>[r.id,i]));
  groupStandings(g,t).forEach((r,i)=>{ if(prevPos.has(r.id)) map.set(r.id,prevPos.get(r.id)-i); });
  return map;
}
function posDeltaHtml(d){
  if(d===undefined) return "";
  if(d>0) return `<span class="pos-delta up" title="Піднявся на ${d} після останнього туру">▲${d}</span>`;
  if(d<0) return `<span class="pos-delta down" title="Опустився на ${-d} після останнього туру">▼${-d}</span>`;
  return `<span class="pos-delta same" title="Без змін">–</span>`;
}
function groupStandingsTableHtml(g,t,league,opts){
  const table=groupStandings(g,t), fpOn=fairPlayEnabled(t), full=!!(opts&&opts.full), dmap=groupPosDelta(g,t), qn=league?0:qualifiersPerGroup(t);
  const zoneOf=i=>league?(i===0?"zone-champ":""):(i<qn?"zone-q":"zone-out");
  const zoneLegend=league?`<span class="zone-dot zone-champ"></span>Лідер`:`<span class="zone-dot zone-q"></span>Виходять у плей-офф <span class="zone-dot zone-out"></span>Вибувають`;
  return `<div class="table-wrap"><table class="group-table"><thead><tr><th>#</th><th>Команда</th><th>І</th><th>В</th><th>Н</th><th>П</th><th>Голи</th><th>РГ</th><th>Очки</th>${fpOn?`<th title="Фейр-плей: ЖК=${FAIR_PLAY_YELLOW}, ЧК=${FAIR_PLAY_RED}">ФП</th>`:""}</tr></thead><tbody>${table.map((r,i)=>`<tr class="${!league&&i<qualifiersPerGroup(t)?"group-qualified-row ":""}${zoneOf(i)}"><td>${i+1}${posDeltaHtml(dmap.get(r.id))}</td><td>${teamNameWithAvatar(r.name,r.id,t)}${tbBadgeHtml(r)}</td><td>${r.played}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}:${r.ga}</td><td>${r.gd>0?"+":""}${r.gd}</td><td><strong>${r.pts}</strong></td>${fpOn?`<td class="muted" title="🟨 ${r.yc} · 🟥 ${r.rc}">${r.fp}</td>`:""}</tr>`).join("")}</tbody></table></div><div class="zone-legend small muted">${zoneLegend}</div>${full?tbLegendHtml(t,table)+fairPlayTableHtml(g,t,table):""}`;
}
function groupStatusBadge(g){ const done=g.matches.filter(m=>m.status==="complete").length; return `<span class="small muted">${done}/${g.matches.length} матчів</span>${groupIsComplete(g)?`<span class="badge badge-qualified">Завершено</span>`:`<span class="badge badge-active">У процесі</span>`}`; }

function renderGroups(){
  { const _t0=currentTournament(); if(isUL(_t0)) return renderUL(_t0); }
  const t=currentTournament(),totalGroups=t.groups.length,completed=t.groups.filter(g=>groupIsComplete(g)).length,league=isLeague(t);
  const dr=isDoubleRoundGroups(t);
  const title=league?"Турнірна таблиця":"Груповий етап";
  const desc=league
    ? `${t.teams.length} команд, ${dr?"двоколовий":"одноколовий"} Round Robin (кожна команда грає з кожною ${dr?"двічі":"один раз"}). Плей-офф немає — переможець визначається за таблицею.`
    : `${groupsCount(t)} груп${(t.groupsConfig?.customSizes?" різного розміру":` по ${teamsPerGroup(t)} команди`)}, ${dr?"двоколовий":"одноматчевий"} коловий турнір. Топ-${qualifiersPerGroup(t)} з кожної групи виходять у плей-офф.`;
  const champion=league?getChampionOf(t):null;
  if(!GROUPS_MODES.some(m=>m.key===app.groupsMode)) app.groupsMode="tables";
  if(app.groupsFilter&&!t.groups.some(g=>g.key===app.groupsFilter)) app.groupsFilter="";
  const tabs=`<div class="groups-tabs">${GROUPS_MODES.map(m=>`<button type="button" class="groups-tab ${app.groupsMode===m.key?"active":""}" data-action="groups-mode" data-gmode="${m.key}"><span>${m.icon}</span> ${m.label}</button>`).join("")}</div>`;
  const body=app.groupsMode==="results"?renderGroupsResults(t):app.groupsMode==="entry"?renderGroupsEntry(t):renderGroupsTables(t);
  return `<div class="page-head"><div><h1>${title}</h1><p>${desc}</p></div><span class="badge ${completed===totalGroups?"badge-qualified":"badge-active"}">${completed}/${totalGroups} завершено</span></div>${champion?`<div class="notice success">🏆 Чемпіон ліги: <strong>${esc(champion.name)}</strong></div>`:""}<div class="small muted groups-rule-note">Очки в таблиці: <strong>перемога = 3, нічия = 1</strong> (визначає місце). Бонусні очки для рейтингу/коефіцієнта — окремо, в Налаштуваннях.</div>${tabs}<div class="groups-root" data-groups-root>${body}</div>`;
}

/* ---- Режим 1: Таблиці ---- */
function renderGroupsTables(t){
  const league=isLeague(t),list=groupsVisible(t);
  const cards=list.map(g=>`<div class="card group-card" data-group-card="${escAttr(g.key)}"><div class="section-head"><h2>${league?"Загальна таблиця":`Група ${esc(g.key)}`}</h2><div class="actions">${groupStatusBadge(g)}</div></div>${groupStandingsTableHtml(g,t,league,{full:true})}<div class="actions group-card-foot"><button type="button" class="btn btn-secondary btn-small" data-action="groups-goto" data-gmode="results" data-group="${escAttr(g.key)}">📋 Результати</button><button type="button" class="btn btn-small" data-action="groups-goto" data-gmode="entry" data-group="${escAttr(g.key)}">✍️ Внести</button></div></div>`).join("");
  return `${groupsFilterChips(t,app.groupsFilter||"","groups-filter")}${league?"":`<div class="small muted" style="margin:0 0 10px"><span class="legend-dot"></span> Зелена смуга зліва — команди, що виходять у плей-офф (топ-${qualifiersPerGroup(t)}).</div>`}<div class="groups-grid">${cards||`<div class="empty">Груп немає.</div>`}</div>`;
}

/* ---- Режим 2: Результати (лише перегляд) ---- */
function groupScorersLine(m){
  const parts=[];
  [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>{ const n=Number(s.gls||0); if(s.fid&&n>0) parts.push(`${esc(footballerName(s.fid))}${n>1?` ×${n}`:""}`); }));
  return parts.length?`<div class="gres-scorers">⚽ ${parts.join(", ")}</div>`:"";
}
function renderGroupResultRow(m,g){
  const a=getTeam(m.team1),b=getTeam(m.team2); if(!a||!b) return "";
  const complete=m.status==="complete",wa=complete&&m.result==="team1",wb=complete&&m.result==="team2";
  return `<div class="gres-row ${complete?"":"pending"}"><div class="gres-team right ${wa?"win":""}">${teamNameWithAvatar(a.name,a.id)}</div><div class="gres-score">${complete?`${m.score1}<span>:</span>${m.score2}`:`–<span>:</span>–`}</div><div class="gres-team ${wb?"win":""}">${teamNameWithAvatar(b.name,b.id)}</div><button type="button" class="gres-edit" title="Відкрити у режимі внесення" data-action="groups-goto" data-gmode="entry" data-group="${escAttr(g.key)}" data-tour="${m.tour||"none"}">✎</button>${complete?groupScorersLine(m):""}</div>`;
}
function renderGroupsResults(t){
  const league=isLeague(t),list=groupsVisible(t);
  const tourSet=new Set(); list.forEach(g=>groupTourNumbers(g,t).forEach(n=>tourSet.add(n)));
  const tours=[...tourSet].sort((x,y)=>x-y);
  const hasNone=list.some(g=>g.matches.some(m=>!m.tour));
  let rt=app.groupsResultsTour||""; if(rt&&rt!=="none"&&!tours.includes(Number(rt))) rt=""; if(rt==="none"&&!hasNone) rt="";
  app.groupsResultsTour=rt;
  const tourChip=(val,label)=>`<button type="button" class="gchip ${String(rt)===String(val)?"active":""}" data-action="groups-results-tour" data-tour="${val}">${label}</button>`;
  const tourBar=`<div class="gchips"><span class="small muted gchips-label">Тур:</span>${tourChip("","Усі")}${tours.map(n=>tourChip(n,`Тур ${n}`)).join("")}${hasNone?tourChip("none","Без туру"):""}</div>`;
  const cards=list.map(g=>{
    const show=[...groupTourNumbers(g,t),"none"].filter(n=>rt===""||String(n)===String(rt));
    const blocks=show.map(n=>{ const ms=groupMatchesOfTour(g,n); if(!ms.length) return ""; const st=groupTourStatus(ms);
      return `<div class="gres-tour"><div class="gres-tour-title ${n==="none"?"muted":""}">${n==="none"?"Без туру":`Тур ${n}`}<span class="gres-tour-st ${st}">${ms.filter(m=>m.status==="complete").length}/${ms.length}</span></div>${ms.map(m=>renderGroupResultRow(m,g)).join("")}</div>`; }).join("");
    if(!blocks) return "";
    return `<div class="card group-card" data-group-card="${escAttr(g.key)}"><div class="section-head"><h2>${league?"Усі матчі":`Група ${esc(g.key)}`}</h2><div class="actions">${groupStatusBadge(g)}</div></div><div class="gres-grid">${blocks}</div></div>`;
  }).join("");
  return `${groupsFilterChips(t,app.groupsFilter||"","groups-filter")}${tourBar}<div class="groups-grid groups-grid-results">${cards||`<div class="empty">Для обраного фільтра матчів немає.</div>`}</div>`;
}

/* ---- Режим 3: Внесення по турах ---- */
function groupsEntryResolve(t){
  let g=t.groups.find(x=>x.key===app.groupsEntryGroup);
  if(!g){ g=t.groups.find(x=>!groupIsComplete(x))||t.groups[0]; app.groupsEntryGroup=g?g.key:""; }
  if(!g) return {g:null,tour:null};
  let tour=app.groupsEntryTour;
  const nums=groupTourNumbers(g,t), hasNone=g.matches.some(m=>!m.tour);
  const valid=tour==="none"?hasNone:(Number.isFinite(Number(tour))&&tour!=null&&nums.includes(Number(tour)));
  if(!valid){
    const open=g.matches.filter(m=>m.tour&&m.status!=="complete").map(m=>m.tour);
    tour=open.length?Math.min(...open):(hasNone?"none":(nums[nums.length-1]||1));
  } else if(tour!=="none") tour=Number(tour);
  app.groupsEntryTour=tour;
  return {g,tour};
}
function renderGroupsEntry(t){
  const league=isLeague(t);
  const {g,tour}=groupsEntryResolve(t);
  if(!g) return `<div class="empty">Груп немає.</div>`;
  const nums=groupTourNumbers(g,t), hasNone=g.matches.some(m=>!m.tour);
  const groupBar=t.groups.length>1?`<div class="gchips"><span class="small muted gchips-label">Група:</span>${t.groups.map(x=>{ const st=groupTourStatus(groupMatchesOfTour(x,tour)); return `<button type="button" class="gchip ${x.key===g.key?"active":""} ${st}" data-action="groups-entry-group" data-group="${escAttr(x.key)}" title="${tour==="none"?"Без туру":`Тур ${tour}`}: ${st==="done"?"усі матчі внесено":st==="part"?"внесено частково":st==="todo"?"ще не внесено":"матчів немає"}">${esc(x.key)}${st==="done"?" ✓":""}</button>`; }).join("")}</div>`:"";
  const tourBar=`<div class="gchips"><span class="small muted gchips-label">Тур:</span>${nums.map(n=>{ const ms=groupMatchesOfTour(g,n),st=groupTourStatus(ms); return `<button type="button" class="gchip ${tour===n?"active":""} ${st}" data-action="groups-entry-tour" data-tour="${n}">Тур ${n}${ms.length?` <small>${ms.filter(m=>m.status==="complete").length}/${ms.length}</small>`:""}${st==="done"?" ✓":""}</button>`; }).join("")}${hasNone?`<button type="button" class="gchip ${tour==="none"?"active":""} warn" data-action="groups-entry-tour" data-tour="none">Без туру <small>${g.matches.filter(m=>!m.tour).length}</small></button>`:""}</div>`;
  const ms=groupMatchesOfTour(g,tour);
  const st=groupTourStatus(ms), doneN=ms.filter(m=>m.status==="complete").length;
  const tourLabel=tour==="none"?"Матчі без туру":`Тур ${tour}`;
  const idx=nums.indexOf(tour), prevTour=tour!=="none"&&idx>0?nums[idx-1]:null, nextTour=tour!=="none"&&idx>=0&&idx<nums.length-1?nums[idx+1]:null;
  const gi=t.groups.findIndex(x=>x.key===g.key), nextGroup=t.groups.length>1?t.groups[(gi+1)%t.groups.length]:null;
  const nav=`<div class="entry-nav"><div class="actions">${prevTour?`<button type="button" class="btn btn-secondary btn-small" data-action="groups-entry-tour" data-tour="${prevTour}">← Тур ${prevTour}</button>`:""}${nextTour?`<button type="button" class="btn btn-secondary btn-small" data-action="groups-entry-tour" data-tour="${nextTour}">Тур ${nextTour} →</button>`:""}</div><div class="actions">${nextGroup?`<button type="button" class="btn btn-small" data-action="groups-entry-group" data-group="${escAttr(nextGroup.key)}">Група ${esc(nextGroup.key)} (${tour==="none"?"без туру":`тур ${tour}`}) →</button>`:""}</div></div>`;
  const hint=tour==="none"
    ? `<div class="notice warn">Ці матчі ще не віднесені до жодного туру. Обери тур у випадаючому списку праворуч від матчу — він перейде у відповідну вкладку.</div>`
    : (!ms.length?`<div class="notice">У групі ${esc(g.key)} у турі ${tour} поки немає матчів. ${hasNone?"Призначити тур можна у вкладці «Без туру».":"Обери інший тур."}</div>`:"");
  const matchesHtml=ms.map((m,i)=>`<div class="entry-match"><div class="entry-match-no">Матч ${i+1}</div>${renderGroupMatchCard(m,g.key)}</div>`).join("");
  const resetBtn=g.matches.some(m=>m.tour)?`<button type="button" class="btn btn-secondary btn-small" data-action="reset-group-tours" data-group="${escAttr(g.key)}" title="Прибрати розподіл по турах для всіх матчів цієї групи">↺ Скинути тури</button>`:"";
  return `${groupBar}${tourBar}<div class="card entry-card" data-group-card="${escAttr(g.key)}"><div class="section-head"><h2>${league?"Ліга":`Група ${esc(g.key)}`} • ${tourLabel}</h2><div class="actions">${ms.length?(typeof rsbButtonHtml==="function"?rsbButtonHtml("group",tour,g.key):""):""}<span class="small muted">${doneN}/${ms.length} матчів</span>${ms.length?`<span class="badge ${st==="done"?"badge-qualified":"badge-active"}">${st==="done"?"Тур завершено":"У процесі"}</span>`:""}${resetBtn}</div></div>${hint}<div class="entry-list">${matchesHtml}</div><details class="entry-standings"><summary>📊 Таблиця групи</summary>${groupStandingsTableHtml(g,t,league)}</details>${nav}</div>`;
}

/* Дії інтерфейсу вкладки «Групи» (перемикання режимів, груп і турів) */
function rerenderGroups(scrollTop){ const y=window.scrollY; render(); window.scrollTo(0,scrollTop?0:y); }
function handleGroupsUiAction(el,a){
  const t=currentTournament(); if(!t) return;
  if(a==="groups-mode"){ app.groupsMode=el.dataset.gmode; return rerenderGroups(true); }
  if(a==="groups-filter"){ app.groupsFilter=el.dataset.group||""; return rerenderGroups(); }
  if(a==="groups-results-tour"){ app.groupsResultsTour=el.dataset.tour||""; return rerenderGroups(); }
  if(a==="groups-entry-group"){ app.groupsEntryGroup=el.dataset.group; return rerenderGroups(); }
  if(a==="groups-entry-tour"){ app.groupsEntryTour=el.dataset.tour==="none"?"none":Number(el.dataset.tour); return rerenderGroups(); }
  if(a==="groups-goto"){
    const mode=el.dataset.gmode; app.groupsMode=mode;
    if(mode==="entry"){ app.groupsEntryGroup=el.dataset.group; app.groupsEntryTour=el.dataset.tour?(el.dataset.tour==="none"?"none":Number(el.dataset.tour)):null; }
    else app.groupsFilter=el.dataset.group||"";
    return rerenderGroups(true);
  }
}
/* Після будь-якої зміни матчу групи (рахунок, статистика, тур) перемальовуємо вкладку, зберігаючи прокрутку.
   Зараз на екрані лише одна група й один тур, тому повний render() дешевий. */
function renderAfterGroupChange(groupKey){
  if(app.view==="groups") rerenderGroups(); else render();
}
/* Скидає призначені тури для ВСІХ матчів групи одразу (сам результат матчу не чіпає) — рятівна кнопка
   на випадок, коли в тур поставили не той матч, а авто-підтягування (метод виключення) вже
   "розтягнуло" неправильний розподіл на решту матчів і вручну виправити одну комірку не вдається. */
async function resetGroupTours(groupKey){
  const g=getGroup(groupKey); if(!g) return;
  if(!g.matches.some(m=>m.tour)) return;
  if(!confirm("Скинути розподіл по турах для всіх матчів цієї групи? Рахунок і статистика гравців не постраждають — лише прив'язка «який матч у якому турі».")) return;
  g.matches.forEach(m=>{ m.tour=null; });
  await persist(); renderAfterGroupChange(groupKey); toast("Тури групи скинуто","success");
}
/* ===== Груповий етап: тури ===== Матчі групи можна вручну розподілити по турах (1, 2, 3...),
   щоб вони показувались упорядковано і щоб «Команда туру» могла зібрати склад по кожному туру
   окремо — так само, як «Команда раунду» для швейцарського етапу. */
function groupMaxTours(g,t=currentTournament()){
  const n=(g.teams||[]).length; if(n<2) return 1;
  const base=n%2===0?n-1:n;
  return isDoubleRoundGroups(t)?base*2:base;
}
/* Тури, вже зайняті для будь-якої з двох команд матчу m — тобто в які ця команда (або обидві)
   вже грає в іншому матчі групи. Використовується і для фільтрації випадаючого списку, і для
   перевірки при виборі туру, щоб та сама команда не могла грати двічі в одному турі. */
function groupOccupiedToursForMatch(g,m){
  const occupied=new Set();
  g.matches.forEach(other=>{
    if(other.id===m.id||!other.tour) return;
    if(other.team1===m.team1||other.team2===m.team1||other.team1===m.team2||other.team2===m.team2) occupied.add(other.tour);
  });
  return occupied;
}
/* Якщо після виключення зайнятих турів у матчу лишається рівно один вільний варіант — призначає
   його автоматично. Також «замикає» тур: якщо в турі вже зайняті всі команди, крім рівно двох, і
   є лише один ще не розподілений матч саме між цими двома командами — призначає його в цей тур
   (метод виключення: якщо в турі 1 з 4 команд зіграли дві, лишається лише одна пара для другої гри
   цього туру). Все повторюється циклом, бо кожне нове призначення може відкрити ще одне «останнє
   місце» — і для матчу, і для туру. */
function autoAssignGroupTours(g){
  const max=groupMaxTours(g);
  const allTeams=g.teams||[];
  let changed=true;
  while(changed){
    changed=false;
    g.matches.forEach(m=>{
      if(m.tour) return;
      const occupied=groupOccupiedToursForMatch(g,m);
      const available=[];
      for(let n=1;n<=max;n++){ if(!occupied.has(n)) available.push(n); }
      if(available.length===1){ m.tour=available[0]; changed=true; }
    });
    for(let n=1;n<=max;n++){
      const usedTeams=new Set();
      g.matches.forEach(m=>{ if(m.tour===n){ usedTeams.add(m.team1); usedTeams.add(m.team2); } });
      const freeTeams=allTeams.filter(id=>!usedTeams.has(id));
      if(freeTeams.length===2){
        const [x,y]=freeTeams;
        const candidates=g.matches.filter(m=>!m.tour && ((m.team1===x&&m.team2===y)||(m.team1===y&&m.team2===x)));
        if(candidates.length===1){ candidates[0].tour=n; changed=true; }
      }
    }
  }
}
function groupTourOptionsHtml(m,g){
  const max=groupMaxTours(g);
  const occupied=groupOccupiedToursForMatch(g,m);
  const opts=Array.from({length:max},(_,i)=>i+1).filter(n=>n===m.tour||!occupied.has(n));
  return `<select class="group-tour-select" data-match="${m.id}" data-group="${escAttr(g.key)}" title="У якому турі групи проходить цей матч — доступні лише тури, вільні для обох команд">
    <option value="">Без туру</option>
    ${opts.map(n=>`<option value="${n}" ${m.tour===n?"selected":""}>Тур ${n}</option>`).join("")}
  </select>`;
}
async function setGroupMatchTour(matchId,groupKey,tourValue){
  const g=getGroup(groupKey); if(!g) return;
  const m=g.matches.find(x=>x.id===matchId); if(!m) return;
  const tourNum=tourValue?Number(tourValue):null;
  if(tourNum!=null && groupOccupiedToursForMatch(g,m).has(tourNum)){
    toast(`У турі ${tourNum} одна з команд цього матчу вже грає — обери інший тур.`,"error");
    renderAfterGroupChange(groupKey);
    return;
  }
  m.tour=tourNum;
  autoAssignGroupTours(g);
  await persist(); renderAfterGroupChange(groupKey);
}
function renderGroupMatchCard(m,groupKey){
  const a=getTeam(m.team1),b=getTeam(m.team2); if(!a||!b) return "";
  const complete=m.status==="complete",wa=complete&&m.result==="team1",wb=complete&&m.result==="team2",isDraw=complete&&m.result==="draw";
  return `<div class="match-card-wrap"><div class="match-card group-match score-match ${complete?"completed":""}"><div class="match-team ${wa?"match-winner":""}"><div>${teamNameWithAvatar(a.name,a.id)}</div></div>${renderScoreForm(m,{context:"group",groupKey,allowDraw:true})}<div class="match-team right ${wb?"match-winner":""}"><div>${teamNameWithAvatar(b.name,b.id)}</div></div><div class="actions">${isUL(currentTournament())?"":groupTourOptionsHtml(m,getGroup(groupKey))}</div></div>${complete?`<div class="score-result-line">${isDraw?"Нічия":`Переміг ${wa?teamNameWithAvatar(a.name,a.id):teamNameWithAvatar(b.name,b.id)}`} — ${m.score1}:${m.score2}</div>`:""}${renderPlayerStatsPanel(m,{context:"group",groupKey,roundNumber:m.tour||null})}</div>`;
}

function renderRounds(){const r=app.activeRound,round=getRound(r),stats=roundStats(r),t=currentTournament(),roundNums=Array.from({length:tournamentRoundsCount(t)},(_,i)=>i+1);return `<div class="page-head"><div><h1>Раунди</h1><p>Пари вводяться вручну. Переможець обирається однією кнопкою.</p></div></div><div class="round-tabs">${roundNums.map(n=>{const s=getRound(n).status;return `<button class="round-tab ${n===r?"active":""} ${s==="complete"?"complete":""} ${s==="locked"?"locked":""}" data-action="select-round" data-round="${n}">R${n}${s==="complete"?" ✓":""}</button>`}).join("")}</div>${renderRoundEditor(round)}`;}
function renderRoundEditor(round){const configs=swissRoundConfigFor(currentTournament())[round.number],stats=roundStats(round.number),locked=round.status==="locked",complete=round.status==="complete";return `<div class="notice ${swissRoundCanOpen(round.number)?"success":"warn"}"><strong>Round ${round.number}:</strong> ${locked?"цей раунд ще не відкритий.":complete?"раунд завершено. Результати можна переглянути або редагувати.":"введи пари та результати."}</div><div class="section setup-grid"><div class="card"><div class="section-head"><h2>Створення пар</h2><span class="score-summary">${stats.total} матчів</span></div>${locked?`<div class="empty">Спочатку заверши попередній раунд.</div>`:renderPairCreator(round.number)}</div><div class="card"><div class="section-head"><h2>Контроль раунду</h2></div><div class="kpi-line"><span>Створено матчів</span><strong>${stats.total}</strong></div><div class="kpi-line"><span>Результатів</span><strong>${stats.completed}/${stats.total}</strong></div>${locked||!stats.total?"":`<div class="actions" style="margin:8px 0">${typeof rsbButtonHtml==="function"?rsbButtonHtml("swiss",round.number):""}</div>`}${renderRoundActions(round)}</div></div><div class="section">${configs.map(c=>renderRoundBasket(round,c)).join("")}</div>`;}
function renderRoundActions(round){if(round.status==="locked")return `<button class="btn" disabled>Раунд заблоковано</button>`;if(round.status==="open"){const all=roundStats(round.number).total>0&&roundStats(round.number).total===roundStats(round.number).completed;return `<div class="notice ${all?"success":"warn"}">${all?"Усі матчі мають результат.":"Для завершення всі створені матчі повинні мати результат."}</div><div class="actions" style="margin-top:10px"><button class="btn btn-success" data-action="complete-round" data-round="${round.number}" ${all?"":"disabled"}>✓ Завершити Round ${round.number}</button><button class="btn btn-secondary" data-action="clear-round" data-round="${round.number}">Очистити незавершені пари</button></div>`;}return `<div class="notice success">Раунд завершено ${round.completedAt?new Date(round.completedAt).toLocaleString("uk-UA"):""}.</div><button class="btn btn-secondary" style="margin-top:10px" data-action="reopen-round" data-round="${round.number}">Редагувати / відкрити раунд</button>`;}
function renderPairCreator(roundNumber){const t=currentTournament(),playable=swissRoundConfigFor(t)[roundNumber].filter(c=>c.playable);if(!playable.length)return `<div class="empty">У цьому раунді немає активних матчів.</div>`;const createdIds=new Set(getRound(roundNumber).matches.flatMap(m=>[m.team1,m.team2]));const autoPairOn=!!t.swissConfig?.autoPair;return `<div class="notice">Вибери корзину та дві команди. Списки автоматично сортуються за алфавітом.</div><div id="pairCreator" style="margin-top:12px"><div class="form-row"><div class="field"><label>Корзина</label><select id="pairBasket">${playable.map(c=>`<option value="${c.key}">${c.label} (${teamsInBasket(c.key).length})</option>`).join("")}</select></div><div class="field"><label>Швидкий контроль</label><div class="notice" id="pairAvailability">—</div></div></div><div class="pair-row" style="margin-top:12px"><div class="field"><label>Команда 1</label><select id="pairTeam1"></select></div><div class="pair-vs">VS</div><div class="field"><label>Команда 2</label><select id="pairTeam2"></select></div><button class="btn btn-small" data-action="add-pair" ${createdIds.size>=swissParticipants(t)?"disabled":""}>Додати</button></div><div id="pairRepeatWarning"></div></div>`;}
async function autoPairBasket(basketKey){
  const t=currentTournament();
  if(!basketKey) throw new Error("Спочатку обери корзину.");
  const r=getRound(app.activeRound); if(!r||r.status!=="open")throw new Error("Раунд не відкритий.");
  const cfg=swissRoundConfigFor(t)[app.activeRound]?.find(c=>c.key===basketKey);
  if(!cfg?.playable)throw new Error("Ця корзина не грає в цьому раунді.");
  const createdIds=new Set(r.matches.flatMap(m=>[m.team1,m.team2]));
  const pool=teamsInBasket(basketKey).filter(x=>!createdIds.has(x.id));
  if(pool.length<2){ toast("У цій корзині немає вільних пар для авто-розподілу","warn"); return; }
  /* Пошук паросполучення без повторів методом бектрекінгу з випадковим порядком (кілька спроб) */
  const findNoRepeatPairing=teams=>{
    /* Захист від зависання: якщо якась команда вже грала з усіма іншими в корзині, пари без повторів не існує — одразу повертаємо null.
       Також ліміт кроків перебору на спробу (інакше при 16+ командах без розв'язку перебір не завершується). */
    const played=new Map(); const pk=(x,y)=>x.id<y.id?x.id+"|"+y.id:y.id+"|"+x.id;
    for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++)if(teamsPlayedInTournament(teams[i].id,teams[j].id,t))played.set(pk(teams[i],teams[j]),true);
    if(teams.some(a=>teams.every(b=>b===a||played.has(pk(a,b))))) return null;
    for(let attempt=0;attempt<250;attempt++){
      const shuffled=shuffleArray([...teams]);
      let steps=0;
      const backtrack=remaining=>{
        if(remaining.length===0) return [];
        const a=remaining[0],rest=remaining.slice(1);
        for(let i=0;i<rest.length;i++){
          const b=rest[i];
          if(played.has(pk(a,b))) continue;
          if(++steps>20000) return null;
          const next=rest.slice(0,i).concat(rest.slice(i+1));
          const sub=backtrack(next);
          if(sub) return [[a,b],...sub];
        }
        return null;
      };
      const result=backtrack(shuffled);
      if(result) return result;
    }
    return null;
  };
  const greedyMinimizeRepeats=teams=>{
    const remaining=shuffleArray([...teams]),pairs=[];
    while(remaining.length>1){
      const a=remaining.shift();
      let idx=remaining.findIndex(b=>!teamsPlayedInTournament(a.id,b.id,t));
      if(idx===-1) idx=0;
      pairs.push([a,remaining.splice(idx,1)[0]]);
    }
    return pairs;
  };
  let pairs=findNoRepeatPairing(pool);
  let hadRepeat=false;
  if(!pairs){ pairs=greedyMinimizeRepeats(pool); hadRepeat=pairs.some(([a,b])=>teamsPlayedInTournament(a.id,b.id,t)); }
  let created=0;
  pairs.forEach(([a,b])=>{
    r.matches.push({id:uid("m"),basket:basketKey,team1:a.id,team2:b.id,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});
    created++;
  });
  if(pool.length%2===1) toast(`${pool.length} команд у корзині — 1 залишилась без пари (непарна кількість), додай пару вручну`,"warn");
  await persist(); render();
  toast(hadRepeat?`Пар створено: ${created}. Увага: повторної пари уникнути не вдалося (замало команд без спільної історії).`:`Автоматично створено пар: ${created} (без повторних зустрічей)`, hadRepeat?"warn":"success");
}
function renderRoundBasket(round,config){const matches=round.matches.filter(m=>m.basket===config.key),teams=currentTournament().teams.filter(t=>recordKey(t)===config.key);return `<div class="round-section"><div class="round-section-head"><h3>${config.label} ${config.playable?`<span class="badge badge-active">ACTIVE</span>`:`<span class="badge ${config.note==="Qualified"?"badge-qualified":"badge-eliminated"}">${config.note}</span>`}</h3><span class="muted small">${config.playable?`${matches.length} матчів`:`${teams.length} команд`}</span></div>${config.playable?`<div class="match-list">${matches.length?matches.map(m=>renderMatchCard(m,round.number)).join(""):`<div class="card empty">Пари ще не створені.</div>`}</div>`:`<div class="card"><div class="team-row"><span class="team-meta">${teams.length} команд у корзині</span><span>${teams.length?teams.sort(teamNameCompare).map(t=>`<span class="badge ${t.status==="qualified"?"badge-qualified":"badge-eliminated"}">${teamNameWithAvatar(t.name,t.id)}</span>`).join(" "):"—"}</span></div></div>`}</div>`;}
function renderMatchCard(match,roundNumber){const a=getTeam(match.team1),b=getTeam(match.team2);if(!a||!b)return"";const complete=match.status==="complete",winnerA=complete&&match.winner===a.id,winnerB=complete&&match.winner===b.id;return `<div class="match-card-wrap"><div class="match-card score-match ${complete?"completed":""}"><div class="match-team ${winnerA?"match-winner":""}"><div>${teamNameWithAvatar(a.name,a.id)}</div><div class="small muted">${formatRecord(a)}</div></div>${renderScoreForm(match,{context:"swiss",roundNumber,allowDraw:false})}<div class="match-team right ${winnerB?"match-winner":""}"><div>${teamNameWithAvatar(b.name,b.id)}</div><div class="small muted">${formatRecord(b)}</div></div><div class="actions"><button class="btn btn-small btn-danger" data-action="delete-match" data-match="${match.id}" data-round="${roundNumber}" ${complete?"disabled":""}>×</button></div></div>${renderPlayerStatsPanel(match,{context:"swiss",roundNumber})}</div>`;}

function renderBrackets(){
  const t=currentTournament(),cfgAll=swissRoundConfigFor(t);
  const keys=[...new Set(Object.values(cfgAll).flatMap(list=>list.map(c=>c.key)))];
  keys.sort((a,b)=>{const [aw,al]=a.split("-").map(Number),[bw,bl]=b.split("-").map(Number);return (aw+al)-(bw+bl)||bw-aw;});
  const round=currentSwissRound();
  const activeKeys=new Set((cfgAll[round]||[]).map(c=>c.key));
  const teamsByKey=k=>t.teams.filter(x=>recordKey(x)===k);
  const visible=keys.filter(k=>activeKeys.has(k)||teamsByKey(k).length>0);
  return `<div class="page-head"><div><h1>Корзини</h1><p>Автоматичний розподіл за record. Показані лише корзини поточного раунду та ті, у яких вже є команди.</p></div><span class="badge badge-active">Round ${round}</span></div><div class="section basket-grid">${visible.length?visible.map(k=>renderBasket(k,teamsByKey(k))).join(""):`<div class="empty">Немає активних корзин.</div>`}</div>`;
}
function renderBasket(key,teams){const w=swissWinsToQualify(currentTournament());const [win,loss]=key.split("-").map(Number);let cls="badge-active",title="ACTIVE";if(win>=w){cls="badge-qualified";title="QUALIFIED";}if(loss>=w){cls="badge-eliminated";title="ELIMINATED";}return `<div class="basket"><div class="basket-head"><strong>${formatRecord(key)}</strong><span class="badge ${cls}">${title}</span></div><div class="basket-body">${teams.length?teams.sort(teamNameCompare).map(t=>`<div class="team-row"><span class="team-name">${teamNameWithAvatar(t.name,t.id)}</span><span class="team-meta">${t.wins}W / ${t.losses}L</span></div>`).join(""):`<div class="empty">Немає команд</div>`}</div></div>`;}

function renderTeams(){const t=currentTournament(),isGroups=isGroupLike(t);return `<div class="page-head"><div><h1>Команди турніру</h1><p>${t.teams.length}/${tournamentParticipants(t)}. ${isGroups?"Група та статус у цьому сезоні.":"Поточний record і доступність у цьому сезоні."} Призначай менеджера, який керує командою.</p></div><div class="actions"><input id="teamSearch" class="search" type="text" placeholder="Пошук команди...">${typeof clubDrawButtonHtml==="function"?clubDrawButtonHtml():""}<button class="btn" data-action="edit-teams">Редагувати склад</button></div></div>${typeof clubDrawPanelHtml==="function"?clubDrawPanelHtml():""}<div class="card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Команда</th><th>${isGroups?(isUL(t)?"Корзина":"Група"):"Record"}</th><th>Статус</th><th>Матчів</th><th>Менеджер</th><th></th></tr></thead><tbody id="teamsTable">${renderTeamRows()}</tbody></table></div></div>`;}
function renderTeamRows(filter=""){const t=currentTournament(),isGroups=isGroupLike(t);const f=filter.toLowerCase().trim();return t.teams.filter(x=>!f||x.name.toLowerCase().includes(f)).sort(teamNameCompare).map(x=>{const stats=tournamentStatsForTeam(x,t);const cdDrawn=typeof clubDrawIsDrawn==="function"&&clubDrawIsDrawn(x.id);return `<tr${cdDrawn?' class="cd-drawn-row"':""}><td>${x.seed}</td><td><span class="team-link" data-action="team-details" data-team="${x.id}">${esc(x.name)}</span>${cdDrawn?clubDrawBadgeHtml(x.id):""}</td><td><strong>${isGroups?(isUL(t)?(x.pot?`Корзина ${x.pot}`:"—"):(x.group?`Група ${esc(x.group)}`:"—")):formatRecord(x)}</strong></td><td>${statusBadge(isUL(t)?ulDisplayStatus(x,t):x.status)}</td><td>${stats.matches}</td><td><select class="playerAssignSelect" data-team-id="${x.id}"><option value="">—</option>${app.database.players.map(p=>`<option value="${p.id}" ${x.player===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></td><td><button class="btn btn-secondary btn-small" data-action="team-details" data-team="${x.id}">Деталі</button></td></tr>`;}).join("")||`<tr><td colspan="7" class="empty">Нічого не знайдено.</td></tr>`;}
function renderMatches(){
  const all=[];const t=currentTournament();
  if(isGroupLike(t)){t.groups.forEach(g=>g.matches.forEach(m=>all.push({...m,stage:isUL(t)?"Єдина Ліга":`Група ${g.key}`,group:g.key})));}
  else{t.rounds.forEach(r=>r.matches.forEach(m=>all.push({...m,stage:`R${r.number}`})));}
  t.playoffs.matches.forEach(m=>all.push({...m,stage:m.label||m.roundKey}));
  return `<div class="page-head"><div><h1>Матчі</h1><p>Історія ${isGroupLike(t)?"групового етапу":isDoubleElim(t)?"сітки":"швейцарського етапу"} та плей-офф.</p></div></div><div class="card"><div class="table-wrap"><table><thead><tr><th>Етап</th><th>Корзина</th><th>Команда 1</th><th>Результат</th><th>Команда 2</th><th title="Очікуваний результат за Elo (для зіграних — до матчу)">🎯 Elo</th><th>Статус</th></tr></thead><tbody>${all.length?all.map(m=>{
    const a=getTeam(m.team1),b=getTeam(m.team2);let resultLabel="—";
    const scoreStr=(Number.isFinite(m.score1)&&Number.isFinite(m.score2))?`${m.score1}:${m.score2}${(m.pen1!=null&&m.pen2!=null)?` (пен ${m.pen1}:${m.pen2})`:""}`:"";
    if(m.status==="complete"){
      if(m.group){resultLabel=m.result==="draw"?`${scoreStr} • Нічия`:`${scoreStr} ✓ ${esc(getTeam(m.result==="team1"?m.team1:m.team2)?.name||"—")}`;}
      else{const winner=getTeam(m.winner);resultLabel=winner?`${scoreStr} ✓ ${esc(winner.name)}`:"—";}
    }
    return `<tr><td>${esc(m.stage)}</td><td>${m.group?`${isUL(t)?"Ліга":`Група ${esc(m.group)}`}${m.tour?` • Тур ${m.tour}`:""}`:(m.basket?formatRecord(m.basket):"Плей-офф")}</td><td>${m.group&&a?teamNameWithAvatar(a.name,a.id):esc(a?.name||"—")}</td><td><strong>${resultLabel}</strong></td><td>${m.group&&b?teamNameWithAvatar(b.name,b.id):esc(b?.name||"—")}</td><td>${typeof eloMatchCellHtml==="function"?eloMatchCellHtml(t,m):"—"}</td><td>${statusBadge(m.status)}</td></tr>`;
  }).join(""):`<tr><td colspan="7" class="empty">Матчів ще немає.</td></tr>`}</tbody></table></div></div>`;
}

function rankingSortIndicator(key){if(app.rankingSort!==key)return"";return app.rankingSortDir==="asc"?" ▲":" ▼";}
function renderRanking(){
  const sortKey=app.rankingSort||"coefficient",dir=app.rankingSortDir||"desc";
  const sortStats=list=>list.slice().sort((a,b)=>{let diff;if(sortKey==="name")diff=a.name.localeCompare(b.name,"uk",{sensitivity:"base"});else diff=(b[sortKey]??0)-(a[sortKey]??0);return dir==="asc"?-diff:diff;});
  const rType=rankingTeamType(),rList=tournamentsOfType(rType);
  const _we=typeof withElo==="function"?withElo:(a=>a);const stats=sortStats(_we(allTeamStats(rList).filter(x=>x.matches>0||x.tournaments>0)));
  /* Індикатор зміни позиції (▲/▼/–/🆕) — місце команди за тим самим сортуванням/колонкою до
     останнього доданого турніру. Якщо порівнювати нема з чим (лише один турнір у базі) або
     сортування за назвою (алфавіт — не рейтингова метрика) — індикатор не показується. */
  const prevTournaments=previousTournamentsOfType(rType);
  const hasPrev=prevTournaments!==null&&sortKey!=="name";
  const prevRankMap=hasPrev?new Map(sortStats(_we(allTeamStats(prevTournaments).filter(x=>x.matches>0||x.tournaments>0),prevTournaments)).map((x,i)=>[x.id,i+1])):undefined;
  return `<div class="page-head"><div><h1>Загальний рейтинг ${rType==="national"?"збірних":"клубів"}</h1><p>Зведення за всі ${rType==="national"?"турніри збірних":"клубні турніри"} (${rList.length}). Клікни на заголовок колонки, щоб відсортувати. Коефіцієнт = <strong>сума балів / кількість зіграних матчів</strong>.</p></div></div>${teamTypeSwitchHtml(rType)}<div class="notice success">Бали за перемоги + бонуси за Swiss 3–0/3–1/3–2, груповий етап і плей-офф. Кожен турнір може мати власні бонусні очки (Налаштування → «Бонусні очки цього турніру»).</div><div class="section card"><div class="table-wrap"><table class="ranking-table"><thead><tr><th>#</th><th>Команда</th><th class="sortable" data-sort-key="tournaments" data-sort-scope="ranking">Турніри${rankingSortIndicator("tournaments")}</th><th class="sortable" data-sort-key="matches" data-sort-scope="ranking">Матчі${rankingSortIndicator("matches")}</th><th class="sortable" data-sort-key="wins" data-sort-scope="ranking">В${rankingSortIndicator("wins")}</th><th class="sortable" data-sort-key="draws" data-sort-scope="ranking">Н${rankingSortIndicator("draws")}</th><th class="sortable" data-sort-key="losses" data-sort-scope="ranking">П${rankingSortIndicator("losses")}</th><th class="sortable" data-sort-key="gf" data-sort-scope="ranking">Голи+${rankingSortIndicator("gf")}</th><th class="sortable" data-sort-key="ga" data-sort-scope="ranking">Голи-${rankingSortIndicator("ga")}</th><th class="sortable" data-sort-key="gd" data-sort-scope="ranking">РГ${rankingSortIndicator("gd")}</th><th class="sortable" data-sort-key="cleanSheets" data-sort-scope="ranking">Сухі${rankingSortIndicator("cleanSheets")}</th><th class="sortable" data-sort-key="yellow" data-sort-scope="ranking">🟨${rankingSortIndicator("yellow")}</th><th class="sortable" data-sort-key="red" data-sort-scope="ranking">🟥${rankingSortIndicator("red")}</th><th class="sortable" data-sort-key="points" data-sort-scope="ranking">Бали${rankingSortIndicator("points")}</th><th class="sortable" data-sort-key="coefficient" data-sort-scope="ranking">Коефіцієнт${rankingSortIndicator("coefficient")}</th><th class="sortable" data-sort-key="elo" data-sort-scope="ranking" title="Рейтинг Elo (Налаштування → Рейтинг Elo)">Elo${rankingSortIndicator("elo")}</th><th></th></tr></thead><tbody>${stats.map((x,i)=>`<tr><td><strong>${i+1}</strong>${hasPrev?rankChangeHtml(i+1,prevRankMap.has(x.id)?prevRankMap.get(x.id):null):""}</td><td><span class="team-link" data-action="global-team-details" data-team="${x.id}">${teamNameWithAvatar(x.name,x.id)}</span></td><td>${x.tournaments}</td><td>${x.matches}</td><td>${x.wins}</td><td>${x.draws}</td><td>${x.losses}</td><td>${x.gf}</td><td>${x.ga}</td><td>${x.gd>0?"+":""}${x.gd}</td><td>${x.cleanSheets}</td><td>${x.yellow}</td><td>${x.red}</td><td><strong>${x.points}</strong></td><td><strong>${x.coefficient.toFixed(3)}</strong></td><td>${typeof eloCellHtml==="function"?eloCellHtml(x):"—"}</td><td><button class="btn btn-secondary btn-small" data-action="global-team-details" data-team="${x.id}">Деталі</button></td></tr>`).join("")||`<tr><td colspan="16" class="empty">Поки немає зіграних турнірів.</td></tr>`}</tbody></table></div>${hasPrev?`<div class="small muted" style="margin-top:8px">Позначки ▲/▼/–/🆕 біля місця показують зміну порівняно зі станом до останнього турніру (за поточним сортуванням).</div>`:``}</div>`;
}

function headToHeadMatches(id1,id2){
  const results=[];
  app.database.tournaments.forEach(t=>{
    t.rounds.forEach(r=>r.matches.forEach(m=>{if(m.status==="complete"&&((m.team1===id1&&m.team2===id2)||(m.team1===id2&&m.team2===id1)))results.push({tournamentName:t.name,season:t.season,stage:`Swiss R${r.number}`,winner:m.winner,createdAt:m.completedAt||m.createdAt});}));
    t.playoffs.matches.forEach(m=>{if(m.status==="complete"&&((m.team1===id1&&m.team2===id2)||(m.team1===id2&&m.team2===id1)))results.push({tournamentName:t.name,season:t.season,stage:m.label||m.roundKey,winner:m.winner,createdAt:m.completedAt||m.createdAt});});
  });
  return results.sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt));
}
function collectAllMatches(t){
  const list=[];
  /* order — хронологічна позиція всередині турніру: швейцарські раунди (1..N) → груповий етап (0) → плей-офф (1000+) */
  if(isGroupLike(t)) t.groups.forEach(g=>g.matches.forEach(m=>list.push({m,stage:"group",order:0})));
  else t.rounds.forEach(r=>r.matches.forEach(m=>list.push({m,stage:"swiss",order:r.number})));
  t.playoffs.matches.forEach((m,i)=>list.push({m,stage:"playoff",order:1000+i}));
  return list;
}
/* Чи вже грали ці дві команди одна проти одної в цьому турнірі (будь-де: швейцарка/плей-офф, включно з незавершеними парами) — для #23 */
function teamsPlayedInTournament(id1,id2,tournament=currentTournament()){
  if(!tournament) return false;
  return collectAllMatches(tournament).some(({m})=>(m.team1===id1&&m.team2===id2)||(m.team1===id2&&m.team2===id1));
}
function matchOutcomeForTeam(m,teamId,stage){
  if(m.status!=="complete") return null;
  if(stage==="group"){
    if(m.result==="draw") return "draw";
    const winnerId=m.result==="team1"?m.team1:m.team2;
    return winnerId===teamId?"win":"loss";
  }
  return m.winner===teamId?"win":"loss";
}
function getPlayer(id){return app.database.players.find(p=>p.id===id)||null;}
function playerName(id){return getPlayer(id)?.name||"—";}
function teamManagerAvatar(teamId,tournament=currentTournament()){
  if(!teamId||!tournament) return "";
  const t=tournament.teams.find(x=>x.id===teamId);
  if(!t||!t.player) return "";
  const p=getPlayer(t.player);
  return (p&&p.avatar)?p.avatar:"";
}
function teamManagerName(teamId,tournament=currentTournament()){
  const t=tournament?.teams.find(x=>x.id===teamId);
  return t&&t.player?playerName(t.player):"";
}
function teamNameWithAvatar(name,teamId,tournament=currentTournament()){
  const avatar=teamManagerAvatar(teamId,tournament);
  const mgr=teamManagerName(teamId,tournament);
  const emblem=clubEmblemFor(teamId);
  const nameHtml=`${emblem?`${emblem} `:""}${esc(name)}`;
  return avatar?`${nameHtml} <span class="team-manager-tag" title="${escAttr(mgr?"Менеджер: "+mgr:"Менеджер команди")}">${avatar}</span>`:nameHtml;
}
async function addPlayer(name,avatar){
  const n=(name||"").trim(); if(!n) throw new Error("Введи ім'я гравця.");
  if(app.database.players.some(p=>p.name.toLowerCase()===n.toLowerCase())) throw new Error("Гравець із таким іменем уже існує.");
  const p={id:uid("player"),name:n,avatar:avatar&&PLAYER_AVATARS.includes(avatar)?avatar:PLAYER_AVATARS[app.database.players.length%PLAYER_AVATARS.length],createdAt:now()};
  app.database.players.push(p);
  await persist(); render(); toast("Гравця додано","success");
  return p;
}
async function renamePlayer(id,name){
  const p=getPlayer(id); if(!p) throw new Error("Гравця не знайдено.");
  const n=(name||"").trim(); if(!n) throw new Error("Введи ім'я гравця.");
  p.name=n; await persist(); render(); toast("Ім'я оновлено","success");
}
async function setPlayerAvatar(id,avatar){
  const p=getPlayer(id); if(!p) throw new Error("Гравця не знайдено.");
  if(!PLAYER_AVATARS.includes(avatar)) throw new Error("Некоректний аватар.");
  p.avatar=avatar; await persist(); render();
}
/* Клубна емблема (#35): зберігається на глобальному записі команди в базі команд і показується скрізь, де використовується назва клубу. */
async function setClubEmblem(id,emblem){
  const g=app.database.teams.find(x=>x.id===id); if(!g) throw new Error("Команду не знайдено в базі.");
  if(emblem&&!CLUB_EMBLEMS.includes(emblem)) throw new Error("Некоректна емблема.");
  g.emblem=emblem||null; await persist(); render();
}
function clubEmblemFor(id){ return app.database.teams.find(x=>x.id===id)?.emblem||""; }
async function setClubColor(id,color){
  const g=app.database.teams.find(x=>x.id===id); if(!g) throw new Error("Команду не знайдено в базі.");
  g.color=color||null; await persist(); render();
}
function clubColorFor(id){ return app.database.teams.find(x=>x.id===id)?.color||""; }
async function deletePlayer(id){
  if(!confirm("Видалити гравця? Прив'язки до команд у всіх турнірах буде знято.")) return;
  app.database.players=app.database.players.filter(p=>p.id!==id);
  app.database.tournaments.forEach(t=>t.teams.forEach(team=>{if(team.player===id)team.player=null;}));
  if(app.selectedPlayerId===id) app.selectedPlayerId=null;
  await persist(); render(); toast("Гравця видалено","success");
}
async function assignPlayerToTeam(teamId,playerId){
  const team=getTeam(teamId); if(!team) throw new Error("Команду не знайдено.");
  team.player=playerId||null;
  await persist(); render();
}

/* ---- Футболісти (віртуальні гравці в матчах) ---- */
function getFootballer(id){return app.database.footballers.find(f=>f.id===id)||null;}
function footballerName(id){return getFootballer(id)?.name||"—";}
async function addFootballer(name,pos){
  const f=getOrCreateFootballer(name,pos);
  await persist(); render(); toast("Футболіста додано","success");
  return f;
}
function getOrCreateFootballer(name,pos){
  const n=(name||"").trim(); if(!n) throw new Error("Вкажи ім'я футболіста.");
  let f=app.database.footballers.find(x=>x.name.toLowerCase()===n.toLowerCase());
  if(!f){ f={id:uid("fb"),name:n,pos:pos||"ST"}; app.database.footballers.push(f); }
  return f;
}
async function deleteFootballer(id){
  if(!confirm("Видалити футболіста? Його статистику буде прибрано з усіх матчів і турнірів.")) return;
  app.database.footballers=app.database.footballers.filter(f=>f.id!==id);
  app.database.tournaments.forEach(t=>{
    forEachMatchOfTournament(t,m=>{
      m.playerStats1=(m.playerStats1||[]).filter(s=>s.fid!==id);
      m.playerStats2=(m.playerStats2||[]).filter(s=>s.fid!==id);
    });
    if(t.groupStats) Object.keys(t.groupStats).forEach(k=>{t.groupStats[k]=(t.groupStats[k]||[]).filter(s=>s.fid!==id);});
  });
  await persist(); render(); toast("Футболіста видалено","success");
}
function recentFootballerIdsForTeam(teamId,limit=18){
  const t=currentTournament(); if(!t) return [];
  const items=[];
  forEachMatchOfTournament(t,m=>{
    if(m.status!=="complete") return;
    const side=m.team1===teamId?1:(m.team2===teamId?2:null); if(!side) return;
    items.push({completedAt:m.completedAt||"",fids:(m[`playerStats${side}`]||[]).map(s=>s.fid)});
  });
  forEachGroupSummary(t,(tid,s)=>{ if(tid===teamId) items.push({completedAt:"",fids:[s.fid]}); });
  items.sort((a,b)=>(b.completedAt||"").localeCompare(a.completedAt||""));
  const seen=new Set(),out=[];
  items.forEach(x=>x.fids.forEach(fid=>{if(!seen.has(fid)&&getFootballer(fid)){seen.add(fid);out.push(fid);}}));
  return out.slice(0,limit);
}
function footballerMatchStats(fid,tournament=currentTournament()){
  let apps=0,gls=0,ast=0,cs=0,yc=0,rc=0,avgSum=0,avgCount=0; const teams=new Set();
  if(!tournament) return {apps,gls,ast,cs,yc,rc,avg:0,teams:[]};
  forEachMatchOfTournament(tournament,m=>{
    [1,2].forEach(side=>{
      const s=(m[`playerStats${side}`]||[]).find(x=>x.fid===fid); if(!s) return;
      apps++; gls+=Number(s.gls||0); ast+=Number(s.ast||0); if(matchCleanSheetForSide(m,side)) cs++; yc+=Number(s.yc||0); rc+=Number(s.rc||0);
      if(s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg))){avgSum+=Number(s.avg);avgCount++;}
      const teamId=side===1?m.team1:m.team2, team=tournament.teams.find(x=>x.id===teamId); if(team) teams.add(team.name);
    });
  });
  forEachGroupSummary(tournament,(teamId,s)=>{
    if(s.fid!==fid) return;
    const n=Number(s.apps||0);
    apps+=n; gls+=Number(s.gls||0); ast+=Number(s.ast||0); cs+=Number(s.cs||0); yc+=Number(s.yc||0); rc+=Number(s.rc||0);
    if(summaryHasAvg(s)){avgSum+=Number(s.avg)*n;avgCount+=n;}
    const team=tournament.teams.find(x=>x.id===teamId); if(team) teams.add(team.name);
  });
  return {apps,gls,ast,cs,yc,rc,avg:avgCount?avgSum/avgCount:0,teams:[...teams]};
}
function allFootballerStats(tournament=currentTournament()){
  return app.database.footballers.map(f=>({id:f.id,name:f.name,pos:f.pos,...footballerMatchStats(f.id,tournament)}));
}
function computeFootballerStats(fid,tournamentId=null,tournamentsList=null){
  const f=getFootballer(fid);
  let apps=0,min=0,gls=0,ast=0,cs=0,yc=0,rc=0,avgSum=0,avgCount=0,wins=0,draws=0,losses=0;
  const clubStats=new Map(),oppClubCount=new Map(),oppClubWinCount=new Map(),oppClubLossCount=new Map(),oppFbCount=new Map();
  const clubEntry=name=>{ if(!clubStats.has(name)) clubStats.set(name,{name,first:Infinity,apps:0,gls:0,ast:0,cs:0,yc:0,rc:0,avgSum:0,avgCount:0,wins:0,draws:0,losses:0}); return clubStats.get(name); };
  sortedTournamentsChrono(tournamentsList).forEach((t,ti)=>{
    if(tournamentId&&t.id!==tournamentId) return;
    collectAllMatches(t).forEach(({m,stage,order})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        const s=(m[`playerStats${side}`]||[]).find(x=>x.fid===fid); if(!s) return;
        apps++; min+=pstatMinutes(s); gls+=Number(s.gls||0); ast+=Number(s.ast||0); if(matchCleanSheetForSide(m,side)) cs++; yc+=Number(s.yc||0); rc+=Number(s.rc||0);
        const hasAvg=s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg));
        if(hasAvg){avgSum+=Number(s.avg);avgCount++;}
        const ownTeamId=side===1?m.team1:m.team2, oppTeamId=side===1?m.team2:m.team1, oppSide=side===1?2:1;
        const ownName=t.teams.find(x=>x.id===ownTeamId)?.name||"—", oppName=t.teams.find(x=>x.id===oppTeamId)?.name||"—";
        const ce=clubEntry(ownName);
        ce.first=Math.min(ce.first,ti*100000+(order||0)); /* коли гравець вперше зʼявився в цьому клубі */
        ce.apps++; ce.gls+=Number(s.gls||0); ce.ast+=Number(s.ast||0); if(matchCleanSheetForSide(m,side)) ce.cs++; ce.yc+=Number(s.yc||0); ce.rc+=Number(s.rc||0);
        if(hasAvg){ce.avgSum+=Number(s.avg);ce.avgCount++;}
        oppClubCount.set(oppName,(oppClubCount.get(oppName)||0)+1);
        const outcome=matchOutcomeForTeam(m,ownTeamId,stage);
        if(outcome==="win"){wins++;ce.wins++;oppClubWinCount.set(oppName,(oppClubWinCount.get(oppName)||0)+1);}
        else if(outcome==="draw"){draws++;ce.draws++;}
        else if(outcome==="loss"){losses++;ce.losses++;oppClubLossCount.set(oppName,(oppClubLossCount.get(oppName)||0)+1);}
        (m[`playerStats${oppSide}`]||[]).forEach(o=>{if(o.fid===fid)return;oppFbCount.set(o.fid,(oppFbCount.get(o.fid)||0)+1);});
      });
    });
    forEachGroupSummary(t,(teamId,s)=>{
      if(s.fid!==fid) return;
      const n=Number(s.apps||0), ownName=t.teams.find(x=>x.id===teamId)?.name||"—";
      apps+=n; min+=summaryMinutes(s); gls+=Number(s.gls||0); ast+=Number(s.ast||0); cs+=Number(s.cs||0); yc+=Number(s.yc||0); rc+=Number(s.rc||0);
      const ce=clubEntry(ownName);
      ce.first=Math.min(ce.first,ti*100000); /* груповий етап — на початку турніру, до плей-офф */
      ce.apps+=n; ce.gls+=Number(s.gls||0); ce.ast+=Number(s.ast||0); ce.cs+=Number(s.cs||0); ce.yc+=Number(s.yc||0); ce.rc+=Number(s.rc||0);
      if(summaryHasAvg(s)){avgSum+=Number(s.avg)*n;avgCount+=n;ce.avgSum+=Number(s.avg)*n;ce.avgCount+=n;}
    });
  });
  const top=map=>{const arr=[...map.entries()].sort((a,b)=>b[1]-a[1]);return arr[0]?{name:arr[0][0],count:arr[0][1]}:null;};
  const topFb=map=>{const arr=[...map.entries()].sort((a,b)=>b[1]-a[1]);return arr[0]?{id:arr[0][0],name:footballerName(arr[0][0]),count:arr[0][1]}:null;};
  const decisive=wins+draws+losses,winRate=decisive?wins/decisive*100:0;
  const clubs=[...clubStats.values()].map(c=>({name:c.name,first:c.first,count:c.apps,apps:c.apps,gls:c.gls,ast:c.ast,cs:c.cs,yc:c.yc,rc:c.rc,avg:c.avgCount?c.avgSum/c.avgCount:0,wins:c.wins,draws:c.draws,losses:c.losses})).sort((a,b)=>a.first-b.first||b.apps-a.apps); /* клуби — у порядку переходів (хто раніше — той вище) */
  const natNames=nationalTeamNameSet();
  clubs.forEach(c=>{ c.national=natNames.has(c.name); });
  /* «Клуб з найбільшою кількістю матчів» — лише клуби; збірна — окремо */
  const topNational=clubs.filter(c=>c.national).sort((a,b)=>b.apps-a.apps)[0]||null;
  const topClub=clubs.filter(c=>!c.national).sort((a,b)=>b.apps-a.apps)[0]||null; /* «Клуб з найбільшою кількістю матчів» лишається за кількістю матчів */
  return {footballer:f,apps,min,gls,ast,cs,yc,rc,avg:avgCount?avgSum/avgCount:0,wins,draws,losses,winRate,
    avgGoalsPerMatch:apps?gls/apps:0,avgAssistsPerMatch:apps?ast/apps:0,
    clubs,topClub,topNational,topOppClub:top(oppClubCount),topWinClub:top(oppClubWinCount),topLossClub:top(oppClubLossCount),topOppFootballer:topFb(oppFbCount)};
}
/* Трансфери футболіста: хронологічна послідовність його виступів (швейцарські раунди → груповий етап → плей-офф
   у кожному турнірі) ділиться на «періоди» — безперервні відрізки в одному клубі. Кожна зміна клубу — трансфер.
   Для кожного періоду: перший/останній матч, кількість матчів, голи, асисти, середня оцінка.
   Зведена групова статистика (без поматчевої деталізації) ставиться на початок турніру як один запис. */
/* Назви збірних: команди турнірів збірних і команди з позначкою «збірна» в базі. */
function nationalTeamNameSet(){
  const s=new Set();
  app.database.teams.forEach(x=>{ if(isNationalTeam(x)) s.add(x.name); });
  app.database.tournaments.forEach(t=>{ if(tournamentTeamType(t)==="national") (t.teams||[]).forEach(x=>s.add(x.name)); });
  return s;
}
/* Усі виступи футболіста в хронологічному порядку з типом турніру (club / national). */
function footballerAppearances(fid,tournamentId=null,tournamentsList=null){
  const apps=[]; let seq=0;
  sortedTournamentsChrono(tournamentsList).forEach((t,ti)=>{
    if(tournamentId&&t.id!==tournamentId) return;
    const where=stage=>`${t.name}${t.season?` (${t.season})`:""} • ${stage}`;
    collectAllMatches(t).forEach(({m,stage,order})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        const st=(m[`playerStats${side}`]||[]).find(x=>x.fid===fid); if(!st) return;
        const teamId=side===1?m.team1:m.team2, team=t.teams.find(x=>x.id===teamId);
        const hasAvg=st.avg!=null&&st.avg!==""&&!Number.isNaN(Number(st.avg));
        apps.push({ti,type:tournamentTeamType(t),tid:t.id,order:order||0,tour:stage==="group"?Number(m.tour||0):0,seq:seq++,clubId:teamId,clubName:team?.name||"—",
          label:where(recStageLabel(stage,m,order)),n:1,gls:Number(st.gls||0),ast:Number(st.ast||0),avgSum:hasAvg?Number(st.avg):0,avgCount:hasAvg?1:0});
      });
    });
    forEachGroupSummary(t,(teamId,st)=>{
      if(st.fid!==fid) return;
      const team=t.teams.find(x=>x.id===teamId), n=Number(st.apps||0);
      apps.push({ti,type:tournamentTeamType(t),tid:t.id,order:-1,tour:0,seq:seq++,clubId:teamId,clubName:team?.name||"—",label:where("Груповий етап (зведена статистика)"),
        n,gls:Number(st.gls||0),ast:Number(st.ast||0),avgSum:summaryHasAvg(st)?Number(st.avg)*n:0,avgCount:summaryHasAvg(st)?n:0});
    });
  });
  apps.sort((a,b)=>a.ti-b.ti||a.order-b.order||a.tour-b.tour||a.seq-b.seq);
  return apps;
}
/* Трансфери — лише між клубами: виступи за збірну (турніри збірних) клубну історію не переривають
   (Bayern → England → Bayern = без трансферу). Кар'єра у збірній — окремо (footballerNationalCareer). */
function footballerTransfers(fid,tournamentId=null,tournamentsList=null){
  const apps=footballerAppearances(fid,tournamentId,tournamentsList).filter(a=>a.type!=="national");
  const stints=[]; let cur=null;
  apps.forEach(a=>{
    if(!cur||cur.clubId!==a.clubId){
      cur={clubId:a.clubId,clubName:a.clubName,firstLabel:a.label,lastLabel:a.label,apps:0,gls:0,ast:0,avgSum:0,avgCount:0};
      stints.push(cur);
    }
    cur.lastLabel=a.label; cur.apps+=a.n; cur.gls+=a.gls; cur.ast+=a.ast; cur.avgSum+=a.avgSum; cur.avgCount+=a.avgCount;
  });
  return stints.map((x,i)=>({...x,avg:x.avgCount?x.avgSum/x.avgCount:0,
    from:i>0?stints[i-1].clubName:null, afterLabel:i>0?stints[i-1].lastLabel:null}));
}
/* Кар'єра у збірній: виступи в турнірах збірних, згруповані за збірною (зазвичай одна). */
function footballerNationalCareer(fid,tournamentId=null){
  const apps=footballerAppearances(fid,tournamentId).filter(a=>a.type==="national");
  const by=new Map();
  apps.forEach(a=>{
    const k=a.clubName;
    if(!by.has(k)) by.set(k,{name:k,first:a.label,last:a.label,apps:0,gls:0,ast:0,avgSum:0,avgCount:0,tours:new Set()});
    const x=by.get(k); x.last=a.label; x.apps+=a.n; x.gls+=a.gls; x.ast+=a.ast; x.avgSum+=a.avgSum; x.avgCount+=a.avgCount; x.tours.add(a.tid);
  });
  return [...by.values()].map(x=>({...x,avg:x.avgCount?x.avgSum/x.avgCount:0,
    tournaments:[...x.tours].map(id=>app.database.tournaments.find(t=>t.id===id)).filter(Boolean).map(t=>`${t.name}${t.season?` (${t.season})`:""}`)}));
}
function renderFootballerNational(fid,tournamentId=null){
  const list=footballerNationalCareer(fid,tournamentId);
  if(!list.length) return "";
  const rows=list.map(x=>`<tr><td><strong>🏳️ ${esc(x.name)}</strong>
      <div class="small muted" style="margin-top:3px">Дебют: ${esc(x.first)}</div>
      <div class="small muted">Турніри: ${x.tournaments.map(esc).join(", ")}</div></td>
    <td>${x.apps}</td><td>${x.gls}</td><td>${x.ast}</td><td>${x.avg?x.avg.toFixed(1):"—"}</td></tr>`).join("");
  return `<div class="section card" style="margin-top:14px"><div class="card-title">🏳️ Кар'єра у збірній</div>
    <div class="small muted" style="margin-top:4px">Матчі в турнірах збірних — окремо від клубної кар'єри й трансферів.${list.length>1?` <span style="color:#e0a82e">⚠ Грав за ${list.length} різні збірні — перевір, чи це не помилка вставки.</span>`:""}</div>
    <div class="table-wrap" style="margin-top:8px"><table class="ranking-table"><thead><tr><th>Збірна</th><th>Матчів</th><th>Голи</th><th>Асисти</th><th>AVG</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}
/* Список турнірів, у яких футболіст фактично зіграв хоча б один матч — для фільтра на сторінці профілю (#8) */
function footballerTournamentIds(fid){
  const ids=[];
  app.database.tournaments.forEach(t=>{
    if(footballerMatchStats(fid,t).apps>0) ids.push(t.id);
  });
  return ids;
}
/* Хронологічна динаміка AVG футболіста по матчах (для графіка форми #2). Використовує лише поматчеві дані
   (не зведену групову статистику без деталізації) — тому охоплює швейцарку, плей-офф і поматчеві групові записи. */
function footballerMatchTimeline(fid,tournamentId=null){
  const list=[];
  sortedTournamentsChrono().forEach((t,ti)=>{
    if(tournamentId&&t.id!==tournamentId) return;
    collectAllMatches(t).forEach(({m,order})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        const s=(m[`playerStats${side}`]||[]).find(x=>x.fid===fid); if(!s) return;
        if(s.avg==null||s.avg==="") return;
        const avgNum=Number(s.avg); if(Number.isNaN(avgNum)) return;
        const ownTeamId=side===1?m.team1:m.team2, oppTeamId=side===1?m.team2:m.team1;
        const club=t.teams.find(x=>x.id===ownTeamId)?.name||"—", opp=t.teams.find(x=>x.id===oppTeamId)?.name||"—";
        list.push({tIndex:ti,order:order||0,avg:avgNum,club,opp,tournament:t.name});
      });
    });
  });
  list.sort((a,b)=>a.tIndex-b.tIndex||a.order-b.order);
  return list;
}
/* SVG-спарклайн динаміки AVG (#2, інтерактивний zoom/tooltip — #38) */
function renderAvgTimelineChart(timeline,zoom=false){
  if(timeline.length<2) return `<div class="empty">Динаміка з'явиться після щонайменше 2 матчів зі статистикою.</div>`;
  const vals=timeline.map(x=>x.avg);
  const w=Math.max(320,timeline.length*(zoom?46:34)),h=zoom?220:160,pad=18,min=Math.min(4,...vals),max=Math.max(10,...vals),range=max-min||1;
  const pts=vals.map((v,i)=>{const x=pad+i*(w-pad*2)/(vals.length-1||1),y=h-pad-(v-min)*(h-pad*2)/range;return [x,y];});
  const poly=pts.map(p=>p.join(",")).join(" ");
  const dots=pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="${zoom?4.5:3.5}" fill="currentColor" data-tip="${escAttr(`${timeline[i].tournament} — ${timeline[i].club} vs ${timeline[i].opp}: AVG ${timeline[i].avg.toFixed(1)}`)}"></circle>`).join("");
  const svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Динаміка AVG"><polyline points="${poly}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>${dots}</svg>`;
  if(zoom) return `<div class="sparkline-wrap sparkline-zoom-scroll" style="color:var(--accent-2)">${svg.replace("<svg ",`<svg style="width:${w}px;height:${h}px" `)}</div><div class="small muted" style="margin-top:6px">Наведи курсор на точку, щоб побачити матч. Показано ${timeline.length} матч(ів) з оцінкою.</div>`;
  return `<div class="sparkline-wrap">${svg}</div><div class="small muted" style="margin-top:6px">Наведи курсор на точку, щоб побачити матч. Показано ${timeline.length} матч(ів) з оцінкою. ${zoomChartButton("avg",timeline)}</div>`;
}
/* #38: кнопка «Розширити» під спарклайном — вбудовує сирі дані графіка в data-атрибут (JSON), щоб
   модалка могла перемалювати той самий графік у збільшеному, горизонтально прокручуваному вигляді
   без повторного запиту стану. kind визначає, яку з двох функцій рендеру викликати при кліку. */
function zoomChartButton(kind,dataObj){
  return `<button type="button" class="btn btn-secondary btn-small" data-action="zoom-chart" data-chart-kind="${kind}" data-chart-payload="${escAttr(JSON.stringify(dataObj))}" style="margin-left:6px">🔍 Розширити</button>`;
}
function openZoomedChart(kind,payloadJson){
  let data; try{ data=JSON.parse(payloadJson); }catch(e){ return; }
  if(kind==="avg") showModal("📈 Динаміка форми (AVG)",renderAvgTimelineChart(data,true));
  else if(kind==="points") showModal("📈 Динаміка балів",renderPointsSparkline(data,true));
  else return;
  document.querySelector(".modal-backdrop .modal")?.classList.add("modal-wide");
}
function footballerTitles(fid){
  const titles=[];
  app.database.tournaments.forEach(t=>{
    const champion=getChampionOf(t); if(!champion) return;
    let played=false;
    collectAllMatches(t).forEach(({m})=>{
      if(m.status!=="complete"||played) return;
      [1,2].forEach(side=>{
        const teamId=side===1?m.team1:m.team2;
        if(teamId===champion.id&&(m[`playerStats${side}`]||[]).some(s=>s.fid===fid)) played=true;
      });
    });
    if(!played) forEachGroupSummary(t,(teamId,s)=>{ if(teamId===champion.id&&s.fid===fid&&Number(s.apps||0)>0) played=true; });
    if(played) titles.push({tournamentName:t.name,teamName:champion.name});
  });
  return titles;
}
function footballerAwardStatus(fid){
  const f=getFootballer(fid); if(!f) return [];
  const categories=[
    {key:"topScorer",label:"Кращий бомбардир",icon:"⚽",sort:(a,b)=>b.gls-a.gls||b.ast-a.ast},
    {key:"topAssist",label:"Кращий асистент",icon:"🎯",sort:(a,b)=>b.ast-a.ast||b.gls-a.gls},
    {key:"topGA",label:"Найкращий за Г+П",icon:"⚡",sort:(a,b)=>(b.gls+b.ast)-(a.gls+a.ast)||b.gls-a.gls||b.avg-a.avg},
    {key:"bestGK",label:"Кращий воротар",icon:"🧤",sort:(a,b)=>b.cs-a.cs||b.avg-a.avg,poolFilter:s=>s.pos==="GK",onlyIf:f.pos==="GK"},
    {key:"bestDef",label:"Кращий захисник",icon:"🛡",sort:(a,b)=>b.cs-a.cs||b.avg-a.avg,poolFilter:s=>FB_DEFENDER_POS.includes(s.pos),onlyIf:FB_DEFENDER_POS.includes(f.pos)},
    {key:"potm",label:"Гравець турніру",icon:"🏆",sort:(a,b)=>b.avg-a.avg,potm:true},
  ];
  return categories.filter(c=>c.onlyIf!==false).map(cat=>{
    const wins=[]; let bestRank=null,bestRankTournament=null;
    app.database.tournaments.forEach(t=>{
      let pool=allFootballerStats(t).filter(s=>s.apps>0);
      if(cat.poolFilter) pool=pool.filter(cat.poolFilter);
      if(cat.potm){const minApps=pool.some(s=>s.apps>=5)?5:1;const eligible=pool.filter(s=>s.apps>=minApps);if(eligible.length)pool=eligible;}
      if(!pool.length) return;
      const sorted=pool.slice().sort(cat.sort);
      const idx=sorted.findIndex(s=>s.id===fid); if(idx===-1) return;
      const rank=idx+1;
      if(rank===1) wins.push(t.name);
      else if(bestRank===null||rank<bestRank){bestRank=rank;bestRankTournament=t.name;}
    });
    return {key:cat.key,label:cat.label,icon:cat.icon,wins,bestRank,bestRankTournament};
  });
}
function positionalRivalFor(fid,myStats){
  const f=getFootballer(fid); if(!f) return null;
  const candidates=app.database.footballers.filter(x=>x.id!==fid&&x.pos===f.pos);
  let best=null,bestDiff=Infinity;
  candidates.forEach(c=>{
    const cs=computeFootballerStats(c.id); if(!cs.apps) return;
    const diff=Math.abs(cs.avg-myStats.avg);
    if(diff<bestDiff){bestDiff=diff;best={id:c.id,name:c.name,avg:cs.avg,apps:cs.apps};}
  });
  return best;
}
function roundPlayerOfRoundList(tournament=currentTournament()){
  const results=[];
  const scanMatches=(matches)=>{
    let best=null;
    matches.forEach(m=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        (m[`playerStats${side}`]||[]).forEach(s=>{
          if(s.avg==null||s.avg==="") return;
          const avgNum=Number(s.avg); if(Number.isNaN(avgNum)) return;
          if(!best||avgNum>best.avg) best={fid:s.fid,avg:avgNum,teamId:side===1?m.team1:m.team2};
        });
      });
    });
    return best;
  };
  /* Груповий етап/ліга: «Гравець раунду» окремо по кожному туру — так само, як «Команда раунду» (roundOptionsList). */
  if(isGroupLike(tournament)){
    const allGroupMatches=tournament.groups.flatMap(g=>g.matches);
    [...new Set(allGroupMatches.filter(m=>m.tour).map(m=>m.tour))].sort((a,b)=>a-b).forEach(n=>{
      const best=scanMatches(allGroupMatches.filter(m=>m.tour===n));
      if(best) results.push({roundLabel:`Тур ${n}`,fid:best.fid,name:footballerName(best.fid),avg:best.avg,teamName:tournament.teams.find(x=>x.id===best.teamId)?.name||"—"});
    });
  }
  tournament.rounds.forEach(r=>{
    const best=scanMatches(r.matches);
    if(best) results.push({roundLabel:`Раунд ${r.number}`,fid:best.fid,name:footballerName(best.fid),avg:best.avg,teamName:tournament.teams.find(x=>x.id===best.teamId)?.name||"—"});
  });
  playoffRoundsFor(tournament).forEach(pr=>{
    const best=scanMatches(tournament.playoffs.matches.filter(m=>m.roundKey===pr.key));
    if(best) results.push({roundLabel:pr.label,fid:best.fid,name:footballerName(best.fid),avg:best.avg,teamName:tournament.teams.find(x=>x.id===best.teamId)?.name||"—"});
  });
  return results;
}
function footballerRoundAwardCount(fid){
  let count=0; const wins=[];
  app.database.tournaments.forEach(t=>{
    roundPlayerOfRoundList(t).forEach(r=>{ if(r.fid===fid){count++;wins.push(`${r.roundLabel} (${t.name})`);} });
  });
  return {count,wins};
}
function matchMvp(m){
  if(m.status!=="complete") return null;
  let best=null;
  [1,2].forEach(side=>{
    (m[`playerStats${side}`]||[]).forEach(s=>{
      if(s.avg==null||s.avg==="") return;
      const avgNum=Number(s.avg); if(Number.isNaN(avgNum)) return;
      if(!best||avgNum>best.avg) best={fid:s.fid,avg:avgNum,teamId:side===1?m.team1:m.team2};
    });
  });
  return best;
}
function footballerMvpMatchCount(fid,tournamentsList=null){
  let count=0; const list=[];
  (tournamentsList||app.database.tournaments).forEach(t=>{
    collectAllMatches(t).forEach(({m})=>{
      const mvp=matchMvp(m);
      if(mvp&&mvp.fid===fid){
        count++;
        const a=t.teams.find(x=>x.id===m.team1)?.name||"—", b=t.teams.find(x=>x.id===m.team2)?.name||"—";
        list.push(`${a} — ${b} (${t.name})`);
      }
    });
  });
  return {count,list};
}
function buildFormationFromEntries(entries,minApps=3,schemeKey=DEFAULT_FORMATION_SCHEME,worst=false){
  const scheme=FORMATIONS[schemeKey]||FORMATIONS[DEFAULT_FORMATION_SCHEME];
  const tiers=Array.isArray(minApps)?minApps:[minApps];
  const used=new Set();
  const byQualityThenAvg=pool=>{
    let eligible=[];
    for(const tier of tiers){
      eligible=pool.filter(e=>(e.apps||0)>=tier);
      if(eligible.length) break;
    }
    return (eligible.length?eligible:pool).sort((a,b)=>(worst?a.avg-b.avg:b.avg-a.avg)||(b.apps||0)-(a.apps||0));
  };
  const players={};
  scheme.slots.forEach(slot=>{
    const pool=entries.filter(e=>!used.has(e.id)&&formationGroupFilter(e,slot.group));
    const sorted=byQualityThenAvg(pool);
    const pick=sorted[0]||null;
    if(pick) used.add(pick.id);
    players[slot.id]=pick;
  });
  return {scheme:schemeKey,players};
}
/* «Анти-команда турніру»: найгірший середній AVG на кожній позиції схеми (мінімум 5 матчів — як у «Команді турніру»). */
function antiTournamentTeamFormation(tournament=currentTournament(),schemeKey){
  const entries=allFootballerStats(tournament).filter(s=>s.apps>0).map(s=>({id:s.id,name:s.name,pos:s.pos,avg:s.avg,apps:s.apps}));
  return buildFormationFromEntries(entries,5,schemeKey||app.pitchScheme||DEFAULT_FORMATION_SCHEME,true);
}
function openAntiTeam(){
  const t=currentTournament();
  const f=antiTournamentTeamFormation(t);
  const filled=f&&Object.values(f.players).filter(Boolean).length;
  const body=filled?`<p class="small muted" style="margin:0 0 10px">Найнижчий середній AVG на кожній позиції схеми ${esc(f.scheme)} у турнірі «${esc(t.name)}». Ураховуються гравці з щонайменше 5 матчами (якщо на позиції таких немає — усі, хто грав). Схему можна змінити в «Схема» на сторінці.</p><div class="pitch-card">${renderPitch(f)}</div>`
    :`<div class="empty">Ще немає зіграних матчів зі статистикою гравців.</div>`;
  showModal("🤡 Анти-команда турніру",body);
}
function tournamentTeamFormation(tournament=currentTournament(),schemeKey){
  const entries=allFootballerStats(tournament).filter(s=>s.apps>0).map(s=>({id:s.id,name:s.name,pos:s.pos,avg:s.avg,apps:s.apps}));
  return buildFormationFromEntries(entries,5,schemeKey||app.pitchScheme||DEFAULT_FORMATION_SCHEME);
}
/* Записи для «Команди групового етапу»: усі футболісти групи з їхнім середнім AVG за груповий етап.
   Джерела: групові підсумки t.groupStats (AVG зважується на МЧ) + (для старих турнірів) поматчева статистика групових матчів. */
function roundOptionEntries(opt,tournament){
  return roundEntriesFromMatches(opt.matches);
}
function roundOptionsList(tournament=currentTournament()){
  const opts=[];
  /* Для групового етапу/ліги пункти «Команди раунду» будуються по турах (як і швейцарські раунди) —
     замість одного пункту «Груповий етап» на весь етап одразу. */
  if(isGroupLike(tournament)){
    const allGroupMatches=tournament.groups.flatMap(g=>g.matches);
    const tourNumbers=[...new Set(allGroupMatches.filter(m=>m.tour).map(m=>m.tour))].sort((a,b)=>a-b);
    tourNumbers.forEach(n=>{
      const ms=allGroupMatches.filter(m=>m.tour===n);
      if(ms.some(m=>m.status==="complete")) opts.push({key:`group-tour-${n}`,label:`Тур ${n}`,matches:ms});
    });
  }
  tournament.rounds.forEach(r=>{ if(r.matches.some(m=>m.status==="complete")) opts.push({key:`swiss-${r.number}`,label:`Раунд ${r.number}`,matches:r.matches}); });
  playoffRoundsFor(tournament).forEach(pr=>{ const ms=tournament.playoffs.matches.filter(m=>m.roundKey===pr.key); if(ms.some(m=>m.status==="complete")) opts.push({key:`playoff-${pr.key}`,label:pr.label,matches:ms}); });
  return opts;
}
function roundEntriesFromMatches(matches){
  const list=[];
  matches.forEach(m=>{
    if(m.status!=="complete") return;
    [1,2].forEach(side=>{
      (m[`playerStats${side}`]||[]).forEach(s=>{
        if(s.avg==null||s.avg==="") return; const avgNum=Number(s.avg); if(Number.isNaN(avgNum)) return;
        const f=getFootballer(s.fid); if(!f) return;
        list.push({id:f.id,name:f.name,pos:f.pos,avg:avgNum});
      });
    });
  });
  return list;
}
function roundTeamFormation(key,tournament=currentTournament(),schemeKey){
  const opts=roundOptionsList(tournament);
  const opt=key?opts.find(o=>o.key===key):opts[opts.length-1];
  if(!opt) return {formation:null,opt:null,opts};
  return {formation:buildFormationFromEntries(roundOptionEntries(opt,tournament),3,schemeKey||app.pitchScheme||DEFAULT_FORMATION_SCHEME),opt,opts};
}
function renderPitch(formation){
  if(!formation||!formation.players) return `<div class="empty">Немає даних.</div>`;
  const scheme=FORMATIONS[formation.scheme]||FORMATIONS[DEFAULT_FORMATION_SCHEME];
  const short=n=>{ const parts=String(n||"").trim().split(/\s+/); return (n&&n.length>13&&parts.length>1)?parts[0][0]+". "+parts.slice(1).join(" "):n; };
  const tier=v=>v>=90?"r-elite":v>=85?"r-high":v>=78?"r-mid":"r-low";
  const slot=(code,cls,player,x,y)=>`<div class="pitch-slot ${player?"":"is-empty"}" style="left:${x}%;top:${y}%"><div class="jersey ${cls}">${code}</div><div class="pitch-slot-name" ${player?`title="${esc(player.name)}"`:""}>${player?`<span class="team-link" data-action="select-footballer" data-footballer="${player.id}">${esc(short(player.name))}</span>`:"—"}</div>${player&&player.avg?`<div class="pitch-slot-rating ${tier(player.avg)}">${player.avg.toFixed(1)}</div>`:""}</div>`;
  const rated=scheme.slots.map(sl=>formation.players[sl.id]).filter(p=>p&&p.avg);
  const teamAvg=rated.length?rated.reduce((a,p)=>a+p.avg,0)/rated.length:0;
  return `<div class="pitch-wrap"><div class="pitch">
    <div class="pitch-lines"></div><div class="pitch-halfway"></div><div class="pitch-circle"></div><div class="pitch-spot"></div>
    <div class="pitch-box top"></div><div class="pitch-box bottom"></div><div class="pitch-sixyard top"></div><div class="pitch-sixyard bottom"></div>
    ${scheme.slots.map(sl=>slot(sl.code,sl.jersey,formation.players[sl.id],sl.x,sl.y)).join("")}
  </div>${rated.length?`<div class="pitch-foot"><span>${esc(formation.scheme||DEFAULT_FORMATION_SCHEME)}</span><span class="pitch-foot-avg">Середній AVG <b>${teamAvg.toFixed(1)}</b></span><span>${rated.length}/${scheme.slots.length} гравців</span></div>`:""}</div>`;
}
function formationSlots(formation){
  if(!formation||!formation.players) return [];
  return Object.values(formation.players);
}
function footballerTeamOfTournamentCount(fid){
  let count=0; const list=[];
  app.database.tournaments.forEach(t=>{
    if(formationSlots(tournamentTeamFormation(t)).some(p=>p&&p.id===fid)){count++;list.push(t.name);}
  });
  return {count,list};
}
function footballerTeamOfRoundCount(fid){
  let count=0; const list=[];
  app.database.tournaments.forEach(t=>{
    roundOptionsList(t).forEach(opt=>{
      const formation=buildFormationFromEntries(roundOptionEntries(opt,t));
      if(formationSlots(formation).some(p=>p&&p.id===fid)){count++;list.push(`${opt.label} (${t.name})`);}
    });
  });
  return {count,list};
}
function tournamentAwards(){
  const stats=allFootballerStats().filter(s=>s.apps>0);
  const topScorer=stats.slice().sort((a,b)=>b.gls-a.gls||b.ast-a.ast)[0]||null;
  const topAssist=stats.slice().sort((a,b)=>b.ast-a.ast||b.gls-a.gls)[0]||null;
  const topGA=stats.slice().sort((a,b)=>(b.gls+b.ast)-(a.gls+a.ast)||b.gls-a.gls||b.avg-a.avg)[0]||null;
  const bestGK=stats.filter(s=>s.pos==="GK").sort((a,b)=>b.cs-a.cs||b.avg-a.avg)[0]||null;
  const bestDef=stats.filter(s=>FB_DEFENDER_POS.includes(s.pos)).sort((a,b)=>b.cs-a.cs||b.avg-a.avg)[0]||null;
  const minApps=stats.some(s=>s.apps>=5)?5:1;
  const eligible=stats.filter(s=>s.apps>=minApps);
  const potm=(eligible.length?eligible:stats).slice().sort((a,b)=>b.avg-a.avg)[0]||null;
  return {topScorer,topAssist,topGA,bestGK,bestDef,potm};
}
function allTimeChampions(tournamentsList=null){
  return (tournamentsList||app.database.tournaments).filter(t=>t.playoffs.status==="complete").map(t=>{
    const finalM=t.playoffs.matches.find(m=>m.roundKey==="final"&&m.status==="complete");
    const champion=getChampionOf(t);
    const runnerUpId=finalM?(finalM.winner===finalM.team1?finalM.team2:finalM.team1):null;
    const runnerUp=runnerUpId?t.teams.find(x=>x.id===runnerUpId):null;
    /* 3 місце: переможець матчу за 3-тє, або обидва півфіналісти, якщо матчу не було (через resolveTeamPlacement — працює для всіх форматів). */
    let third=[];
    try{ third=t.teams.filter(tm=>{const p=resolveTeamPlacement(tm,t);return p&&p.rank===3;}); }catch(e){ third=[]; }
    return {tournamentId:t.id,tournamentName:t.name,season:t.season,format:t.format,champion,runnerUp,third,completedAt:finalM?.completedAt||""};
  }).filter(x=>x.champion).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
}
function topClubsBy(metric,n=5,tournamentsList=null){
  return allTeamStats(tournamentsList).filter(x=>x.matches>0).slice().sort((a,b)=>(b[metric]||0)-(a[metric]||0)).slice(0,n);
}
/* Топ-N клубів за метрикою (gf/ga/gd тощо) з опційним попереднім станом (до останнього турніру)
   для індикатора зміни місця (#позиції в топах). */
function rankedClubsBy(metric,n,tournaments,tournamentsPrev=undefined){
  const valueFn=x=>x[metric]||0;
  const full=allTeamStats(tournaments).filter(x=>x.matches>0).slice().sort((a,b)=>(b[metric]||0)-(a[metric]||0));
  const top=full.slice(0,n);
  let prevMap;
  if(tournamentsPrev!==undefined){
    prevMap=new Map();
    if(tournamentsPrev){
      const fullPrev=allTeamStats(tournamentsPrev).filter(x=>x.matches>0).slice().sort((a,b)=>(b[metric]||0)-(a[metric]||0));
      const ranks=denseRanks(fullPrev,valueFn);
      fullPrev.forEach((x,i)=>prevMap.set(x.id,ranks[i]));
    }
  }
  return {top,prevMap};
}
function allTimeFootballerStats(tournamentsList=null){
  return app.database.footballers.map(f=>computeFootballerStats(f.id,null,tournamentsList)).filter(s=>s.apps>0);
}
function positionalTopList(pos,stats,n=3){
  const pool=stats.filter(s=>s.footballer.pos===pos);
  if(!pool.length) return [];
  const tiers=[50,40,30,20,10];
  let eligible=[];
  for(const tier of tiers){
    eligible=pool.filter(s=>s.apps>=tier);
    if(eligible.length) break;
  }
  return (eligible.length?eligible:pool).slice().sort((a,b)=>b.avg-a.avg||b.apps-a.apps).slice(0,n);
}
function allTimeTeamFormation(stats=allTimeFootballerStats()){
  const entries=stats.map(s=>({id:s.footballer.id,name:s.footballer.name,pos:s.footballer.pos,avg:s.avg,apps:s.apps}));
  return buildFormationFromEntries(entries,[50,40,30,20,10],app.pitchScheme||DEFAULT_FORMATION_SCHEME);
}
function topGoalsMatchesEver(n=5,tournamentsList=null){
  const list=[];
  (tournamentsList||app.database.tournaments).forEach(t=>{
    collectAllMatches(t).forEach(({m,stage})=>{
      if(m.status!=="complete") return;
      if(!Number.isFinite(m.score1)||!Number.isFinite(m.score2)) return;
      const total=m.score1+m.score2;
      const team1=t.teams.find(x=>x.id===m.team1)?.name||"—";
      const team2=t.teams.find(x=>x.id===m.team2)?.name||"—";
      const stageLabel=stage==="playoff"?(m.label||"Плей-офф"):stage==="group"?"Груповий етап":"Швейцарський раунд";
      list.push({total,team1,team2,team1Id:m.team1,team2Id:m.team2,score1:m.score1,score2:m.score2,tournamentName:t.name,stageLabel,completedAt:m.completedAt||""});
    });
  });
  return list.sort((a,b)=>b.total-a.total||String(b.completedAt).localeCompare(String(a.completedAt))).slice(0,n);
}
/* Підрахунок «дублів» (2 за матч), «хет-триків» (3), «покерів» (4) і «пентатриків» (5+) — окремо для голів,
   для асистів, і окремо за сумою голів+асистів у матчі («гольова участь») — за один прохід по всіх
   поматчевих записах (швейцарка, плей-офф, поматчеві групові дані) за всю історію бази. */
function allTimeHatTrickStats(tournamentsList=null){
  const map=new Map();
  const bump=(fid,field)=>{
    if(!map.has(fid)) map.set(fid,{doubleG:0,doubleA:0,htG:0,htA:0,pokerG:0,pokerA:0,pentaG:0,pentaA:0,doubleGA:0,htGA:0,pokerGA:0,pentaGA:0});
    map.get(fid)[field]++;
  };
  (tournamentsList||app.database.tournaments).forEach(t=>{
    collectAllMatches(t).forEach(({m})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        (m[`playerStats${side}`]||[]).forEach(s=>{
          if(!s.fid) return;
          const g=Number(s.gls||0), a=Number(s.ast||0), ga=g+a;
          if(g===2) bump(s.fid,"doubleG");
          if(g===3) bump(s.fid,"htG"); else if(g===4) bump(s.fid,"pokerG"); else if(g>=5) bump(s.fid,"pentaG");
          if(a===2) bump(s.fid,"doubleA");
          if(a===3) bump(s.fid,"htA"); else if(a===4) bump(s.fid,"pokerA"); else if(a>=5) bump(s.fid,"pentaA");
          if(ga===2) bump(s.fid,"doubleGA");
          if(ga===3) bump(s.fid,"htGA"); else if(ga===4) bump(s.fid,"pokerGA"); else if(ga>=5) bump(s.fid,"pentaGA");
        });
      });
    });
  });
  return map;
}
/* Найдовша серія матчів поспіль (у хронологічному порядку появи гравця) із голом (streakG), з
   асистом (streakA) та з результативною дією Г+А (streakGA) — окремим проходом по поматчевих записах (#10, #11). */
function allTimeStreakStats(tournamentsList=null){
  const perFid=new Map();
  sortedTournamentsChrono(tournamentsList).forEach((t,ti)=>{
    collectAllMatches(t).forEach(({m,order})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        (m[`playerStats${side}`]||[]).forEach(s=>{
          if(!s.fid) return;
          if(!perFid.has(s.fid)) perFid.set(s.fid,[]);
          perFid.get(s.fid).push({tIndex:ti,order:order||0,gls:Number(s.gls||0),ast:Number(s.ast||0)});
        });
      });
    });
  });
  const result=new Map();
  perFid.forEach((list,fid)=>{
    list.sort((a,b)=>a.tIndex-b.tIndex||a.order-b.order);
    let curG=0,maxG=0,curGA=0,maxGA=0,curA=0,maxA=0;
    list.forEach(x=>{
      if(x.gls>0){curG++; if(curG>maxG)maxG=curG;} else curG=0;
      if((x.gls+x.ast)>0){curGA++; if(curGA>maxGA)maxGA=curGA;} else curGA=0;
      if(x.ast>0){curA++; if(curA>maxA)maxA=curA;} else curA=0;
    });
    result.set(fid,{streakG:maxG,streakGA:maxGA,streakA:maxA});
  });
  return result;
}
/* Топ-10 матчів за сумою карток («найбільш «карткований» матч», #26) — за всю історію бази. */
function topCardedMatchesEver(n=10,tournamentsList=null){
  const list=[];
  (tournamentsList||app.database.tournaments).forEach(t=>{
    collectAllMatches(t).forEach(({m,stage})=>{
      if(m.status!=="complete") return;
      let yellow=0,red=0;
      [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>{yellow+=Number(s.yc||0);red+=Number(s.rc||0);}));
      if(yellow+red===0) return;
      const team1=t.teams.find(x=>x.id===m.team1)?.name||"—";
      const team2=t.teams.find(x=>x.id===m.team2)?.name||"—";
      const stageLabel=stage==="playoff"?(m.label||"Плей-офф"):stage==="group"?"Груповий етап":"Швейцарський раунд";
      list.push({yellow,red,score:red*3+yellow,team1,team2,team1Id:m.team1,team2Id:m.team2,score1:m.score1,score2:m.score2,tournamentName:t.name,stageLabel,completedAt:m.completedAt||""});
    });
  });
  return list.sort((a,b)=>b.score-a.score||String(b.completedAt).localeCompare(String(a.completedAt))).slice(0,n);
}
/* Хронологічний компаратор турнірів: раніше сортували лише за createdAt (порядок створення в базі),
   через що турнір, доданий чи відредагований не по порядку, міг «випереджати» більш ранній сезон
   у Хронології рекордів, стріках, переходах між клубами тощо. Тепер пріоритет — номер сезону (якщо
   в обох турнірів він числовий, напр. "1" і "2"): сезон 1 завжди йде перед сезоном 2, незалежно від
   того, який турнір фактично створено раніше. createdAt лишається лише тай-брейком — у межах
   одного сезону чи коли сезон не вказано чи не є числом. */
function tournamentChronoCompare(a,b){
  const na=parseFloat(String(a.season??"").replace(",",".")), nb=parseFloat(String(b.season??"").replace(",","."));
  const aNum=a.season!=null&&a.season!==""&&!Number.isNaN(na), bNum=b.season!=null&&b.season!==""&&!Number.isNaN(nb);
  if(aNum&&bNum&&na!==nb) return na-nb;
  const byCreated=String(a.createdAt||"").localeCompare(String(b.createdAt||""));
  if(byCreated!==0) return byCreated;
  return String(a.name||"").localeCompare(String(b.name||""));
}
function sortedTournamentsChrono(list){
  return (list||app.database.tournaments).slice().sort(tournamentChronoCompare);
}
/* Турніри, які враховуються в «попередньому» стані (для індикатора зміни місця в топах, #позиції):
   усі турніри, крім останнього (за хронологією сезонів). Якщо турнір один (чи жодного) — порівнювати нема з чим. */
/* Тип турніру: «club» (клубний, за замовчуванням — усі старі турніри) або «national» (турнір збірних).
   «Загальний рейтинг» рахується окремо для кожного типу, щоб клуби й збірні не змішувались. */
function tournamentTeamType(t){ return t&&t.teamType==="national"?"national":"club"; }
function isNationalTeam(team){ return !!team&&team.kind==="national"; }
/* Збірні топ-64 (nationalteams.js) — додаються до бази команд один раз (data.settings.nationalSeed).
   Наявна команда з тією самою назвою лише отримує позначку kind:"national" і зірки (якщо їх ще немає).
   Видалена користувачем збірна після цього вже не повертається. */
const NATIONAL_SEED_VERSION=1;
function ensureNationalTeams(data){
  const seed=Array.isArray(window.NATIONAL_TEAMS_SEED)?window.NATIONAL_TEAMS_SEED:[];
  if(!seed.length||Number(data.settings?.nationalSeed)>=NATIONAL_SEED_VERSION) return 0;
  const byName=new Map(data.teams.map(t=>[String(t.name||"").trim().toLowerCase(),t]));
  let added=0;
  seed.forEach(s=>{
    const k=s.name.trim().toLowerCase(); let t=byName.get(k);
    if(!t){ t={id:uid("team"),name:s.name,seed:data.teams.length+1,eligible:true}; data.teams.push(t); byName.set(k,t); added++; }
    t.kind="national"; t.nationalRank=s.rank;
    if(t.stars==null) t.stars=s.stars;
  });
  data.settings.nationalSeed=NATIONAL_SEED_VERSION;
  return added;
}
function tournamentsOfType(type){ return app.database.tournaments.filter(t=>tournamentTeamType(t)===type); }
function previousTournamentsOfType(type){
  const sorted=sortedTournamentsChrono().filter(t=>tournamentTeamType(t)===type);
  return sorted.length<2?null:sorted.slice(0,-1);
}
function rankingTeamType(){
  if(app.rankingTeamType==="club"||app.rankingTeamType==="national") return app.rankingTeamType;
  return tournamentTeamType(currentTournament());
}
function teamTypeSwitchHtml(type){
  const nC=tournamentsOfType("club").length,nN=tournamentsOfType("national").length;
  return `<div class="actions team-type-switch" style="margin:0 0 12px 0"><button class="btn ${type==="club"?"":"btn-secondary"}" data-action="ranking-team-type" data-type="club">🏟️ Клуби <span class="small muted">(${nC})</span></button><button class="btn ${type==="national"?"":"btn-secondary"}" data-action="ranking-team-type" data-type="national">🏳️ Збірні <span class="small muted">(${nN})</span></button></div>`;
}
function previousTournamentsList(){
  const sorted=sortedTournamentsChrono();
  if(sorted.length<2) return null;
  return sorted.slice(0,-1);
}
/* #3: перемикач періоду в Залі Слави («за весь час» / «поточний сезон» / «останні N турнірів»).
   hofPeriodTournaments() повертає null для "за весь час" (усі функції за замовчуванням і так
   використовують app.database.tournaments), або відфільтрований масив турнірів для інших режимів. */
/* Зал слави: «Усе» (за замовчуванням — клуби й збірні разом), «Клуби» або «Збірні» (лише турніри цього типу). */
function hofTeamType(){ return app.hofTeamType==="club"||app.hofTeamType==="national"?app.hofTeamType:"all"; }
function hofTypeFilter(list){ const ty=hofTeamType(); return ty==="all"?list:list.filter(t=>tournamentTeamType(t)===ty); }
function hofSortedTournaments(){
  return hofTypeFilter(sortedTournamentsChrono());
}
function hofCurrentSeasonValue(){
  const sorted=hofSortedTournaments();
  const latest=sorted[sorted.length-1];
  return latest?(latest.season||""):"";
}
function hofPeriodTournaments(){
  const mode=app.hofPeriodMode||"all";
  if(mode==="season"){
    const season=hofCurrentSeasonValue();
    return hofTypeFilter(app.database.tournaments.filter(t=>(t.season||"")===season));
  }
  if(mode==="lastN"){
    const n=Math.max(1,Number(app.hofLastN)||5);
    return hofSortedTournaments().slice(-n);
  }
  return hofTeamType()==="all"?null:hofSortedTournaments();
}
/* #7: «Дербі бази» — пари клубів, які найчастіше зустрічались одна проти одної за всю історію
   (у межах поточного періоду, якщо обрано фільтр). Рахує сумарний рахунок і W-D-L пари. */
function allTimeDerbies(tournamentsList=null,n=10){
  const map=new Map();
  (tournamentsList||app.database.tournaments).forEach(t=>{
    collectAllMatches(t).forEach(({m})=>{
      if(m.status!=="complete"||!m.team1||!m.team2||m.team1===m.team2) return;
      if(!Number.isFinite(m.score1)||!Number.isFinite(m.score2)) return;
      const ids=[m.team1,m.team2].sort();
      const key=ids.join("|");
      if(!map.has(key)) map.set(key,{team1Id:ids[0],team2Id:ids[1],matches:0,goals1:0,goals2:0,w1:0,w2:0,draws:0});
      const e=map.get(key);
      e.matches++;
      const s1=m.team1===ids[0]?m.score1:m.score2, s2=m.team1===ids[0]?m.score2:m.score1;
      e.goals1+=s1; e.goals2+=s2;
      if(s1>s2) e.w1++; else if(s2>s1) e.w2++; else e.draws++;
    });
  });
  return [...map.values()].map(e=>{
    const t1=app.database.teams.find(x=>x.id===e.team1Id),t2=app.database.teams.find(x=>x.id===e.team2Id);
    return {...e,team1Name:t1?t1.name:"—",team2Name:t2?t2.name:"—"};
  }).sort((a,b)=>b.matches-a.matches).slice(0,n);
}
/* Сумарні голи/асисти гравця за один турнір (матчеві playerStats + груповий підсумок groupStats,
   так само, як computeFootballerStats — щоб рахунок збігався з тим, що показує сторінка гравця). */
function tournamentPlayerTotals(t){
  const map=new Map();
  const bump=(fid,g,a,y,r)=>{ if(!fid) return; if(!map.has(fid)) map.set(fid,{gls:0,ast:0,yc:0,rc:0}); const e=map.get(fid); e.gls+=g; e.ast+=a; e.yc+=y; e.rc+=r; };
  collectAllMatches(t).forEach(({m})=>{
    if(m.status!=="complete") return;
    [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>bump(s.fid,Number(s.gls||0),Number(s.ast||0),Number(s.yc||0),Number(s.rc||0))));
  });
  forEachGroupSummary(t,(teamId,s)=>bump(s.fid,Number(s.gls||0),Number(s.ast||0),Number(s.yc||0),Number(s.rc||0)));
  return map;
}
/* ===== #5 «Хронологія рекордів» (v2) =====
   Єдиний прохід по всіх завершених матчах бази в хронологічному порядку (турніри за сезоном/датою →
   всередині турніру: раунди швейцарки / тури групи → плей-офф). Для кожної метрики фіксуються:
   • «new» — момент, коли значення перевищило попередній рекорд;
   • «tie» — момент, коли рекорд було повторено (рівне значення, окремий маркер 🤝).
   Для кожного рекорду рахується «час утримання» в раундах і турнірах (до наступного побиття або до
   сьогодні), а також «претендент» — хто найближче до рекорду (що не вистачає). Ці ж дані
   використовуються в рейтингу рекордсменів і в секції «Рекорди» на профілях гравця/клубу/менеджера. */
function pluralUk(n,one,few,many){
  const a=Math.abs(n)%100,b=a%10;
  if(a>10&&a<20) return many;
  if(b>1&&b<5) return few;
  if(b===1) return one;
  return many;
}
const RECORD_GROUPS=[
  {id:"match",title:"Рекорди одного матчу"},
  {id:"clubStreak",title:"Серії клубів"},
  {id:"playerStreak",title:"Серії гравців (у матчах, де гравець мав статистику)"},
  {id:"tournament",title:"Рекорди одного турніру"},
  {id:"career",title:"Кар'єрні лідери (хто й коли обійшов попереднього лідера)"},
  {id:"mgrMatch",title:"Менеджери — один матч (самогра, коли обидві команди веде один менеджер, не враховується)"},
  {id:"mgrStreak",title:"Менеджери — серії (наскрізно за всі клуби й турніри)"},
  {id:"mgrTournament",title:"Менеджери — один турнір (сумарно за всі його клуби в турнірі)"}
];
const RECORD_DEFS=[
  {key:"goalsMatch",group:"match",icon:"🎆",title:"Голів у матчі (сумарно)"},
  {key:"drawGoals",group:"match",icon:"🤝",title:"Найрезультативніша нічия"},
  {key:"goalDiff",group:"match",icon:"💥",title:"Найбільша перемога (різниця голів)"},
  {key:"playerGoalsMatch",group:"match",icon:"⚽",title:"Голів гравця в одному матчі"},
  {key:"playerAssistsMatch",group:"match",icon:"🎯",title:"Асистів гравця в одному матчі"},
  {key:"playerGAMatch",group:"match",icon:"✨",title:"Г+А гравця в одному матчі"},
  {key:"cardsMatch",group:"match",icon:"🟨🟥",title:"Карток у матчі"},
  {key:"winStreak",group:"clubStreak",icon:"🔥",title:"Найдовша серія перемог",sk:"win",challenge:"club"},
  {key:"unbeatenStreak",group:"clubStreak",icon:"🛡️",title:"Найдовша серія без поразок",sk:"unbeaten",challenge:"club"},
  {key:"scoreStreak",group:"clubStreak",icon:"⚽",title:"Найдовша серія матчів із забитим голом",sk:"score",challenge:"club"},
  {key:"csStreak",group:"clubStreak",icon:"🧤",title:"Найдовша серія «сухих» матчів",sk:"cs",challenge:"club"},
  {key:"winlessStreak",group:"clubStreak",icon:"📉",title:"Найдовша серія без перемог",sk:"winless",challenge:"club",anti:true},
  {key:"lossStreak",group:"clubStreak",icon:"💀",title:"Найдовша серія поразок (антирекорд)",sk:"loss",challenge:"club",anti:true},
  {key:"playerGoalStreak",group:"playerStreak",icon:"🔥",title:"Серія матчів поспіль із голом",sk:"goal",challenge:"player"},
  {key:"playerAssistStreak",group:"playerStreak",icon:"🎯",title:"Серія матчів поспіль із асистом",sk:"ast",challenge:"player"},
  {key:"playerGAStreak",group:"playerStreak",icon:"✨",title:"Серія матчів поспіль із голом або асистом",sk:"ga",challenge:"player"},
  {key:"clubGoalsT",group:"tournament",icon:"⚽",title:"Голів клубу за турнір"},
  {key:"clubGDT",group:"tournament",icon:"📈",title:"Найкраща різниця голів клубу за турнір"},
  {key:"clubYellowT",group:"tournament",icon:"🟨",title:"Жовтих карток клубу за турнір"},
  {key:"clubRedT",group:"tournament",icon:"🟥",title:"Червоних карток клубу за турнір"},
  {key:"playerGoalsT",group:"tournament",icon:"🥅",title:"Голів гравця за турнір"},
  {key:"playerAssistsT",group:"tournament",icon:"🎯",title:"Асистів гравця за турнір"},
  {key:"playerGAT",group:"tournament",icon:"✨",title:"Г+А гравця за турнір"},
  {key:"playerYellowT",group:"tournament",icon:"🟨",title:"Жовтих карток гравця за турнір"},
  {key:"playerRedT",group:"tournament",icon:"🟥",title:"Червоних карток гравця за турнір"},
  {key:"mvpT",group:"tournament",icon:"👑",title:"MVP-нагород гравця за турнір"},
  {key:"avgT",group:"tournament",icon:"⭐",title:"Найвищий AVG гравця за турнір",float:true,fmt:v=>v.toFixed(2)},
  {key:"clubsT",group:"tournament",icon:"🔄",title:"Найбільше клубів гравця в одному турнірі (переходи)"},
  {key:"careerGoals",group:"career",icon:"👑",title:"Кар'єрні голи — лідер",challenge:"career"},
  {key:"careerAssists",group:"career",icon:"🎯",title:"Кар'єрні асисти — лідер",challenge:"career"},
  {key:"managerBigWin",group:"mgrMatch",icon:"🧑‍💼",title:"Найбільша перемога менеджера (без самограю)"},
  {key:"managerBigLoss",group:"mgrMatch",icon:"💔",title:"Найбільша поразка менеджера (антирекорд)",anti:true},
  {key:"managerGoalsMatch",group:"mgrMatch",icon:"⚽",title:"Найбільше голів клубу менеджера в одному матчі"},
  {key:"managerCardsMatch",group:"mgrMatch",icon:"🟨🟥",title:"Найбільше карток клубу менеджера в одному матчі"},
  {key:"managerScorersMatch",group:"mgrMatch",icon:"🎯",title:"Найбільше різних бомбардирів клубу менеджера в одному матчі"},
  {key:"managerScoreStreak",group:"mgrStreak",icon:"⚽",title:"Найдовша серія матчів менеджера із забитим голом",sk:"score",challenge:"manager"},
  {key:"managerCsStreak",group:"mgrStreak",icon:"🧤",title:"Найдовша серія «сухих» матчів менеджера",sk:"cs",challenge:"manager"},
  {key:"managerWinlessStreak",group:"mgrStreak",icon:"📉",title:"Найдовша серія матчів менеджера без перемог (антирекорд)",sk:"winless",challenge:"manager",anti:true},
  {key:"managerLossStreak",group:"mgrStreak",icon:"💀",title:"Найдовша серія поразок менеджера (антирекорд)",sk:"loss",challenge:"manager",anti:true},
  {key:"managerGoalsT",group:"mgrTournament",icon:"🥅",title:"Голів менеджера за турнір"},
  {key:"managerGDT",group:"mgrTournament",icon:"📈",title:"Найкраща різниця голів менеджера за турнір"},
  {key:"managerConcededT",group:"mgrTournament",icon:"🛡️",title:"Найменше пропущених голів менеджера за турнір",low:true}
];
/* Мінімум матчів менеджера в турнірі для рекорду «найменше пропущених» (інакше 1 матч 1:0 був би рекордом). */
const RECORDS_MGR_MIN_MATCHES=5;
function recFmt(def,v){ return def.fmt?def.fmt(v):String(v); }
const recHClub=(id,name)=>({type:"club",id,name:name||"—"});
const recHFb=(id,name)=>({type:"footballer",id,name:name||"—"});
const recHMgr=(id)=>({type:"manager",id,name:playerName(id)});
const recHKey=h=>`${h.type}:${h.id}`;
function recTracker(def){
  /* def.low — рекорд «чим менше, тим краще» (наприклад, найменше пропущених): порівняння інвертоване. */
  const low=!!def.low, better=low?(a,b)=>a<b:(a,b)=>a>b;
  return {def,max:low?Infinity:-Infinity,events:[],bestT:new Map(),
    offer(value,ctx,payload,minValue=1){
      if(!Number.isFinite(value)||(!low&&value<minValue)) return;
      const b=this.bestT.get(ctx.tournIdx);
      if(!b||better(value,b.value)) this.bestT.set(ctx.tournIdx,{value,payload,ctx});
      if(better(value,this.max)){ this.max=value; this.events.push({kind:"new",value,...ctx,...payload}); }
      else if(value===this.max) this.events.push({kind:"tie",value,...ctx,...payload});
    }};
}
/* Картки однієї сторони матчу: з поматчевої статистики гравців, а якщо її немає — з полів матчу. */
function recSideCards(m,side){
  let y=0,r=0;
  (m[`playerStats${side}`]||[]).forEach(s=>{ y+=Number(s.yc||0); r+=Number(s.rc||0); });
  if(!y&&!r){ y=Number(m[`yellow${side}`]||0); r=Number(m[`red${side}`]||0); }
  return {y,r};
}
/* Пропонує кілька кандидатів одного рекорду з одного матчу від найкращого до гіршого — щоб у хронології
   не з'являлося двох «нових» рекордів поспіль в одному матчі, а лише один «новий» + повтор. */
function recOfferBest(tracker,ctx,cands,minValue){
  cands.slice().sort((a,b)=>tracker.def.low?a.v-b.v:b.v-a.v).forEach(c=>tracker.offer(c.v,ctx,c.payload,minValue));
}
/* Кар'єрний лідер: подія «new» — коли гравець обходить лідера (або лідер, що ділив першість, відривається),
   «tie» — коли гравець зрівнюється з лідером. Просте збільшення відриву лідером подією не є. */
function recCareerTracker(tracker){
  return {tot:new Map(),leadVal:0,leaders:new Set(),tracker,
    add(fid,delta,ctx){
      if(!delta||delta<0) return;
      const f=getFootballer(fid); if(!f) return;
      const v=(this.tot.get(fid)||0)+delta; this.tot.set(fid,v);
      const nm=id=>getFootballer(id)?.name||"—";
      if(v>this.leadVal){
        const sole=this.leaders.size===1&&this.leaders.has(fid);
        const prevIds=[...this.leaders].filter(x=>x!==fid);
        this.tracker.max=v;
        if(!sole){
          this.tracker.events.push({kind:"new",value:v,...ctx,holders:[recHFb(fid,f.name)],
            extra:prevIds.length?`обійшов: ${prevIds.map(nm).join(", ")} (${this.leadVal})`:"перший у списку"});
        }
        this.leadVal=v; this.leaders=new Set([fid]);
      } else if(v===this.leadVal&&v>0&&!this.leaders.has(fid)){
        const others=[...this.leaders].map(nm);
        this.leaders.add(fid);
        this.tracker.events.push({kind:"tie",value:v,...ctx,holders:[recHFb(fid,f.name)],extra:`зрівнявся з: ${others.join(", ")}`});
      }
    }};
}
function recManagerOf(t,teamId){ return t.teams.find(x=>x.id===teamId)?.player||null; }
function recTeamName(t,id){ return t.teams.find(x=>x.id===id)?.name||"—"; }
function recStageLabel(stage,m,order){
  if(stage==="playoff") return m.label||"Плей-офф";
  if(stage==="group") return Number(m.tour)>0?`Груповий етап • тур ${m.tour}`:"Груповий етап";
  return `Швейцарський раунд ${order}`;
}
/* Кадр хронології: усі завершені матчі у порядку часу з номером «раунду» (глобальний лічильник унікальних
   раундів: раунд швейцарки, тур групи, раунд плей-офф) і номером турніру — для «часу утримання». */
function buildRecordsFrame(tournamentsList=null){
  const tournaments=[]; let roundIdx=0,tournIdx=0;
  sortedTournamentsChrono(tournamentsList).forEach(t=>{
    const all=collectAllMatches(t).map((x,i)=>({...x,i,tourKey:x.stage==="group"?(Number(x.m.tour)||0):0}));
    all.sort((a,b)=>(a.order-b.order)||(a.tourKey-b.tourKey)||(a.i-b.i));
    const roundBefore=roundIdx, seen=new Map(), items=[];
    const hasSummary=!!(t.groupStats&&Object.keys(t.groupStats).some(k=>(t.groupStats[k]||[]).some(s=>s&&s.fid)));
    const pending=[];
    all.forEach(({m,stage,order})=>{
      if(m.status!=="complete"||!m.team1||!m.team2) return;
      if(!Number.isFinite(m.score1)||!Number.isFinite(m.score2)) return;
      const rk=stage==="swiss"?`s${order}`:stage==="group"?`g${Number(m.tour)||0}`:`p${m.roundKey||m.label||""}`;
      if(!seen.has(rk)){ roundIdx++; seen.set(rk,roundIdx); }
      pending.push({t,m,stage,order,rIdx:seen.get(rk)});
    });
    if(!pending.length&&!hasSummary) return;
    tournIdx++;
    pending.forEach(p=>items.push({t:p.t,m:p.m,stage:p.stage,tournIdx,roundIdx:p.rIdx,
      ctx:{tournamentId:t.id,matchId:p.m.id,tournamentName:t.name,season:t.season,stageLabel:recStageLabel(p.stage,p.m,p.order),roundIdx:p.rIdx,tournIdx}}));
    tournaments.push({t,tournIdx,roundBefore,lastRoundIdx:roundIdx,items,hasSummary});
  });
  return {tournaments,totalRounds:roundIdx,totalTournaments:tournIdx};
}
/* Мінімум матчів з оцінкою для AVG-рекорду — зафіксовано (раніше обирався у вікні хронології). */
const RECORDS_AVG_MIN=5;
function computeAllRecords(tournamentsList=null,opts={}){
  const avgMin=RECORDS_AVG_MIN;
  const frame=buildRecordsFrame(tournamentsList);
  const T={}; RECORD_DEFS.forEach(d=>T[d.key]=recTracker(d));
  const career={goals:recCareerTracker(T.careerGoals),assists:recCareerTracker(T.careerAssists)};
  const clubState=new Map(), fbState=new Map();
  const getClub=id=>{ if(!clubState.has(id)) clubState.set(id,{win:0,unbeaten:0,winless:0,loss:0,cs:0,score:0,lastTourn:0}); return clubState.get(id); };
  const getFb=id=>{ if(!fbState.has(id)) fbState.set(id,{goal:0,ga:0,ast:0,lastTourn:0}); return fbState.get(id); };
  const mgrState=new Map();
  const getMgr=id=>{ if(!mgrState.has(id)) mgrState.set(id,{score:0,cs:0,loss:0,winless:0,lastTourn:0}); return mgrState.get(id); };
  const linkClub=(id,nm)=>recHClub(id,nm);
  frame.tournaments.forEach(ti=>{
    const t=ti.t;
    let summariesDone=false, curRound=ti.roundBefore;
    const mgrT=new Map(); /* менеджер → {gf,ga,n,teams} за цей турнір (без самограю) */
    const doSummaries=()=>{
      if(summariesDone) return; summariesDone=true;
      if(!ti.hasSummary) return;
      const ctx={tournamentId:t.id,tournamentName:t.name,season:t.season,stageLabel:"Груповий підсумок (введено сумарно)",roundIdx:curRound,tournIdx:ti.tournIdx};
      forEachGroupSummary(t,(teamId,s)=>{
        const f=getFootballer(s.fid); if(!f) return;
        const sctx={...ctx,teamId};
        career.goals.add(f.id,Number(s.gls||0),sctx);
        career.assists.add(f.id,Number(s.ast||0),sctx);
        const st=getFb(f.id); st.goal=0; st.ga=0; st.ast=0; st.lastTourn=ti.tournIdx; /* порядок матчів невідомий — серія перериваться */
      });
    };
    ti.items.forEach(it=>{
      const {m,stage,ctx}=it;
      if(stage==="playoff") doSummaries();
      curRound=it.roundIdx;
      const n1=recTeamName(t,m.team1), n2=recTeamName(t,m.team2);
      const mbase={team1Id:m.team1,team1:n1,team2Id:m.team2,team2:n2,score1:m.score1,score2:m.score2};
      const bothClubs=[linkClub(m.team1,n1),linkClub(m.team2,n2)];
      const total=m.score1+m.score2, diff=Math.abs(m.score1-m.score2);
      T.goalsMatch.offer(total,ctx,{...mbase,holders:bothClubs});
      if(m.score1===m.score2){
        const pen=(stage!=="group"&&m.pen1!=null&&m.pen2!=null)?`пенальті ${m.pen1}:${m.pen2}`:"";
        T.drawGoals.offer(total,ctx,{...mbase,holders:bothClubs,extra:pen});
      }
      if(diff>0){
        const wSide=m.score1>m.score2?1:2, wId=wSide===1?m.team1:m.team2, lId=wSide===1?m.team2:m.team1;
        T.goalDiff.offer(diff,ctx,{...mbase,holders:[linkClub(wId,recTeamName(t,wId))]});
        const mw=recManagerOf(t,wId), ml=recManagerOf(t,lId);
        if(mw&&mw!==ml&&getPlayer(mw)) T.managerBigWin.offer(diff,ctx,{...mbase,holders:[recHMgr(mw)],extra:ml&&getPlayer(ml)?`проти менеджера ${playerName(ml)}`:""});
      }
      /* Картки: фактична кількість (жовті + червоні). Джерело — поматчева статистика гравців, а якщо її нема — поля матчу. */
      let py=0,pr=0;
      [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>{ py+=Number(s.yc||0); pr+=Number(s.rc||0); }));
      const yellow=(py||pr)?py:Number(m.yellow1||0)+Number(m.yellow2||0);
      const red=(py||pr)?pr:Number(m.red1||0)+Number(m.red2||0);
      T.cardsMatch.offer(yellow+red,ctx,{...mbase,holders:bothClubs,extra:`🟨 ${yellow} • 🟥 ${red}`});
      /* Менеджери: самогра (обидві команди ведe один менеджер) у рекордах менеджерів не враховується */
      const mg1=recManagerOf(t,m.team1), mg2=recManagerOf(t,m.team2);
      if(m.team1!==m.team2&&!(mg1&&mg1===mg2)){
        const sides=[];
        [1,2].forEach(side=>{
          const mid=side===1?mg1:mg2; if(!mid||!getPlayer(mid)) return;
          const oid=side===1?mg2:mg1;
          const ownId=side===1?m.team1:m.team2, oppId=side===1?m.team2:m.team1;
          const own=side===1?m.score1:m.score2, opp=side===1?m.score2:m.score1;
          const vs=oid&&getPlayer(oid)?`проти менеджера ${playerName(oid)}`:"";
          const cards=recSideCards(m,side);
          const scorers=new Set(); (m[`playerStats${side}`]||[]).forEach(s=>{ if(s.fid&&Number(s.gls||0)>0) scorers.add(s.fid); });
          sides.push({side,mid,ownId,oppId,own,opp,vs,cards,scorers:scorers.size,hs:[recHMgr(mid)],clubName:recTeamName(t,ownId)});
          /* підсумки турніру */
          const a=mgrT.get(mid)||{gf:0,ga:0,n:0,teams:new Set()};
          a.gf+=own; a.ga+=opp; a.n++; a.teams.add(recTeamName(t,ownId)); mgrT.set(mid,a);
        });
        const pl=(x,extra)=>({...mbase,holders:x.hs,extra:[`клуб ${x.clubName}`,extra,x.vs].filter(Boolean).join(" • ")});
        recOfferBest(T.managerGoalsMatch,ctx,sides.map(x=>({v:x.own,payload:pl(x)})));
        recOfferBest(T.managerBigLoss,ctx,sides.filter(x=>x.own<x.opp).map(x=>({v:x.opp-x.own,payload:pl(x)})));
        recOfferBest(T.managerCardsMatch,ctx,sides.map(x=>({v:x.cards.y+x.cards.r,payload:pl(x,`🟨 ${x.cards.y} • 🟥 ${x.cards.r}`)})));
        recOfferBest(T.managerScorersMatch,ctx,sides.map(x=>({v:x.scorers,payload:pl(x)})),2);
        /* Серії менеджера (наскрізно) */
        sides.forEach(x=>{
          const outcome=matchOutcomeForTeam(m,x.ownId,stage); if(!outcome) return;
          const st=getMgr(x.mid); st.lastTourn=it.tournIdx;
          st.score=x.own>0?st.score+1:0;
          st.cs=matchCleanSheetForSide(m,x.side)?st.cs+1:0;
          st.loss=outcome==="loss"?st.loss+1:0;
          st.winless=outcome!=="win"?st.winless+1:0;
          const payload={holders:x.hs,opponentId:x.oppId,opponentName:recTeamName(t,x.oppId),ownScore:x.own,oppScore:x.opp,extra:[`клуб ${x.clubName}`,x.vs].filter(Boolean).join(" • ")};
          T.managerScoreStreak.offer(st.score,ctx,payload); T.managerCsStreak.offer(st.cs,ctx,payload);
          T.managerLossStreak.offer(st.loss,ctx,payload); T.managerWinlessStreak.offer(st.winless,ctx,payload);
        });
      }
      /* Гравці матчу */
      [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>{
        if(!s.fid) return; const f=getFootballer(s.fid); if(!f) return;
        const g=Number(s.gls||0), a=Number(s.ast||0), hs=[recHFb(f.id,f.name)];
        T.playerGoalsMatch.offer(g,ctx,{...mbase,holders:hs});
        T.playerAssistsMatch.offer(a,ctx,{...mbase,holders:hs});
        T.playerGAMatch.offer(g+a,ctx,{...mbase,holders:hs});
        const st=getFb(f.id); st.lastTourn=it.tournIdx;
        st.goal=g>0?st.goal+1:0; st.ga=(g+a)>0?st.ga+1:0; st.ast=a>0?st.ast+1:0;
        T.playerGoalStreak.offer(st.goal,ctx,{...mbase,holders:hs});
        T.playerAssistStreak.offer(st.ast,ctx,{...mbase,holders:hs});
        T.playerGAStreak.offer(st.ga,ctx,{...mbase,holders:hs});
        career.goals.add(f.id,g,ctx); career.assists.add(f.id,a,ctx);
      }));
      /* Серії клубів */
      if(m.team1!==m.team2) [1,2].forEach(side=>{
        const ownId=side===1?m.team1:m.team2, oppId=side===1?m.team2:m.team1;
        const outcome=matchOutcomeForTeam(m,ownId,stage); if(!outcome) return;
        const own=side===1?m.score1:m.score2, opp=side===1?m.score2:m.score1;
        const st=getClub(ownId); st.lastTourn=it.tournIdx;
        st.win=outcome==="win"?st.win+1:0;
        st.unbeaten=outcome!=="loss"?st.unbeaten+1:0;
        st.winless=outcome!=="win"?st.winless+1:0;
        st.loss=outcome==="loss"?st.loss+1:0;
        st.cs=matchCleanSheetForSide(m,side)?st.cs+1:0;
        st.score=own>0?st.score+1:0;
        const payload={holders:[linkClub(ownId,recTeamName(t,ownId))],clubId:ownId,opponentId:oppId,opponentName:recTeamName(t,oppId),ownScore:own,oppScore:opp};
        T.winStreak.offer(st.win,ctx,payload); T.unbeatenStreak.offer(st.unbeaten,ctx,payload);
        T.winlessStreak.offer(st.winless,ctx,payload); T.lossStreak.offer(st.loss,ctx,payload);
        T.csStreak.offer(st.cs,ctx,payload); T.scoreStreak.offer(st.score,ctx,payload);
      });
    });
    doSummaries();
    /* ---- рекорди за турнір ---- */
    const tctx={tournamentId:t.id,tournamentName:t.name,season:t.season,stageLabel:"",roundIdx:ti.lastRoundIdx,tournIdx:ti.tournIdx};
    const teamRows=t.teams.map(team=>({team,g:tournamentGoalStatsForTeam(team,t)}));
    const desc=(arr,f)=>arr.slice().sort((a,b)=>f(b)-f(a));
    desc(teamRows,x=>x.g.gf).forEach(x=>T.clubGoalsT.offer(x.g.gf,tctx,{holders:[recHClub(x.team.id,x.team.name)],extra:`забито ${x.g.gf}, пропущено ${x.g.ga}`}));
    desc(teamRows,x=>x.g.gd).forEach(x=>T.clubGDT.offer(x.g.gd,tctx,{holders:[recHClub(x.team.id,x.team.name)],extra:`забито ${x.g.gf}, пропущено ${x.g.ga}`}));
    desc(teamRows,x=>x.g.yellow).forEach(x=>T.clubYellowT.offer(x.g.yellow,tctx,{holders:[recHClub(x.team.id,x.team.name)]}));
    desc(teamRows,x=>x.g.red).forEach(x=>T.clubRedT.offer(x.g.red,tctx,{holders:[recHClub(x.team.id,x.team.name)]}));
    const totals=tournamentPlayerTotals(t);
    const arr=[...totals.entries()].map(([fid,v])=>({fid,...v,ga:v.gls+v.ast,f:getFootballer(fid)})).filter(x=>x.f);
    const pH=p=>({holders:[recHFb(p.fid,p.f.name)]});
    desc(arr,x=>x.gls).forEach(p=>T.playerGoalsT.offer(p.gls,tctx,pH(p)));
    desc(arr,x=>x.ast).forEach(p=>T.playerAssistsT.offer(p.ast,tctx,pH(p)));
    desc(arr,x=>x.ga).forEach(p=>T.playerGAT.offer(p.ga,tctx,pH(p)));
    desc(arr,x=>x.yc).forEach(p=>T.playerYellowT.offer(p.yc,tctx,pH(p)));
    desc(arr,x=>x.rc).forEach(p=>T.playerRedT.offer(p.rc,tctx,pH(p)));
    const mvpCounts=new Map(), avgAcc=new Map(), clubsSet=new Map();
    ti.items.forEach(({m})=>{
      const mvp=matchMvp(m); if(mvp&&mvp.fid) mvpCounts.set(mvp.fid,(mvpCounts.get(mvp.fid)||0)+1);
      [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(s=>{
        if(!s.fid) return;
        const teamId=side===1?m.team1:m.team2;
        if(!clubsSet.has(s.fid)) clubsSet.set(s.fid,new Set()); clubsSet.get(s.fid).add(teamId);
        if(s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg))){
          const e=avgAcc.get(s.fid)||{sum:0,n:0}; e.sum+=Number(s.avg); e.n+=1; avgAcc.set(s.fid,e);
        }
      }));
    });
    forEachGroupSummary(t,(teamId,s)=>{
      if(!clubsSet.has(s.fid)) clubsSet.set(s.fid,new Set()); clubsSet.get(s.fid).add(teamId);
      if(summaryHasAvg(s)){ const n=Number(s.apps||0); if(n>0){ const e=avgAcc.get(s.fid)||{sum:0,n:0}; e.sum+=Number(s.avg)*n; e.n+=n; avgAcc.set(s.fid,e); } }
    });
    desc([...mvpCounts.entries()].map(([fid,c])=>({fid,c,f:getFootballer(fid)})).filter(x=>x.f),x=>x.c)
      .forEach(p=>T.mvpT.offer(p.c,tctx,pH(p)));
    desc([...avgAcc.entries()].filter(([,e])=>e.n>=avgMin).map(([fid,e])=>({fid,v:Math.round(e.sum/e.n*100)/100,n:e.n,f:getFootballer(fid)})).filter(x=>x.f),x=>x.v)
      .forEach(p=>T.avgT.offer(p.v,tctx,{holders:[recHFb(p.fid,p.f.name)],extra:`за ${p.n} ${pluralUk(p.n,"матч","матчі","матчів")} з оцінкою`},0.01));
    desc([...clubsSet.entries()].map(([fid,set])=>({fid,c:set.size,set,f:getFootballer(fid)})).filter(x=>x.f),x=>x.c)
      .forEach(p=>T.clubsT.offer(p.c,tctx,{holders:[recHFb(p.fid,p.f.name)],extra:`клуби: ${[...p.set].map(id=>recTeamName(t,id)).join(", ")}`},2));
    /* Менеджери за турнір (сума по всіх його клубах у турнірі, без самограю) */
    const mgrRows=[...mgrT.entries()].map(([mid,a])=>({mid,...a,gd:a.gf-a.ga}));
    const mH=r=>({holders:[recHMgr(r.mid)],extra:`забито ${r.gf}, пропущено ${r.ga} за ${r.n} ${pluralUk(r.n,"матч","матчі","матчів")} • ${[...r.teams].join(", ")}`});
    desc(mgrRows,x=>x.gf).forEach(r=>T.managerGoalsT.offer(r.gf,tctx,mH(r)));
    desc(mgrRows,x=>x.gd).forEach(r=>T.managerGDT.offer(r.gd,tctx,mH(r)));
    mgrRows.filter(r=>r.n>=RECORDS_MGR_MIN_MATCHES).sort((a,b)=>a.ga-b.ga).forEach(r=>T.managerConcededT.offer(r.ga,tctx,mH(r)));
  });
  /* ---- підсумок: час утримання, поточні власники, претенденти ---- */
  const threats={}, holdings=new Map();
  const addHolding=(h,entry)=>{ const k=recHKey(h); if(!holdings.has(k)) holdings.set(k,{current:[],former:[]}); holdings.get(k)[entry.lostBy?"former":"current"].push(entry); };
  RECORD_DEFS.forEach(def=>{
    const tr=T[def.key], ev=tr.events; let lastNew=null;
    ev.forEach(e=>{
      if(e.kind==="new"){
        if(lastNew){ lastNew.heldRounds=e.roundIdx-lastNew.roundIdx; lastNew.heldTourn=e.tournIdx-lastNew.tournIdx; lastNew.ongoing=false; }
        e.ties=0; e.ongoing=true; lastNew=e;
      } else if(lastNew) lastNew.ties++;
    });
    if(lastNew){ lastNew.heldRounds=frame.totalRounds-lastNew.roundIdx; lastNew.heldTourn=frame.totalTournaments-lastNew.tournIdx; }
    tr.lastNew=lastNew;
    /* поточні власники = автор останнього рекорду + ті, хто його повторив */
    const curMap=new Map();
    if(lastNew){ const idx=ev.indexOf(lastNew); ev.slice(idx).forEach(e=>(e.holders||[]).forEach(h=>{ if(!curMap.has(recHKey(h))) curMap.set(recHKey(h),h); })); }
    tr.current=[...curMap.values()];
    /* історія власників (для профілів): хто тримав/тримає */
    const cur=new Map();
    ev.forEach(e=>{
      const hs=e.holders||[];
      if(e.kind==="new"){
        const keys=new Set(hs.map(recHKey));
        cur.forEach((info,k)=>{ if(!keys.has(k)){ addHolding(info.holder,{def,value:info.last.value,since:info.since,last:info.last,lostBy:e}); cur.delete(k); } });
        hs.forEach(h=>{ const k=recHKey(h); if(cur.has(k)) cur.get(k).last=e; else cur.set(k,{holder:h,since:e,last:e}); });
      } else hs.forEach(h=>{ const k=recHKey(h); if(!cur.has(k)) cur.set(k,{holder:h,since:e,last:e}); else cur.get(k).last=e; });
    });
    cur.forEach(info=>addHolding(info.holder,{def,value:tr.max,since:info.since,last:info.last,lostBy:null}));
    /* претендент («рекорд під загрозою») */
    let thr=null;
    if(lastNew){
      const rec=tr.max;
      if(def.challenge==="club"){
        let best=null; clubState.forEach((st,id)=>{ if(st.lastTourn===frame.totalTournaments&&st[def.sk]>0&&(!best||st[def.sk]>best.value)) best={value:st[def.sk],holder:null,id}; });
        if(best){ const nm=frame.tournaments.length?recTeamName(frame.tournaments[frame.tournaments.length-1].t,best.id):"—"; thr={value:best.value,holder:recHClub(best.id,nm),active:true}; }
      } else if(def.challenge==="player"){
        let best=null; fbState.forEach((st,id)=>{ if(st.lastTourn===frame.totalTournaments&&st[def.sk]>0&&(!best||st[def.sk]>best.value)) best={value:st[def.sk],id}; });
        if(best){ const f=getFootballer(best.id); if(f) thr={value:best.value,holder:recHFb(f.id,f.name),active:true}; }
      } else if(def.challenge==="career"){
        const ct=def.key==="careerGoals"?career.goals:career.assists;
        let best=null; ct.tot.forEach((v,id)=>{ if(!ct.leaders.has(id)&&(!best||v>best.value)) best={value:v,id}; });
        if(best){ const f=getFootballer(best.id); if(f) thr={value:best.value,holder:recHFb(f.id,f.name),career:true,leadVal:ct.leadVal}; }
      } else if(def.challenge==="manager"){
        let best=null; mgrState.forEach((st,id)=>{ if(st.lastTourn===frame.totalTournaments&&st[def.sk]>0&&(!best||st[def.sk]>best.value)) best={value:st[def.sk],id}; });
        if(best&&getPlayer(best.id)) thr={value:best.value,holder:recHMgr(best.id),active:true};
      } else {
        const b=tr.bestT.get(frame.totalTournaments);
        if(b&&b.payload.holders) thr={value:b.value,holder:b.payload.holders[0],where:b.ctx.tournamentName,payload:b.payload};
      }
    }
    threats[def.key]=thr;
  });
  return {frame,T,threats,holdings,avgMin};
}
/* Кеш повного розрахунку (усі турніри) — використовується профілями; скидається в persist(). */
function getRecordsAll(){
  const key=`${RECORDS_AVG_MIN}`;
  const c=app._recCache;
  if(c&&c.db===app.database&&c.key===key) return c.data;
  const data=computeAllRecords(null);
  app._recCache={db:app.database,key,data};
  return data;
}
function recHolderLink(h){
  const nm=esc(h.name||"—");
  if(h.type==="club") return `<span class="team-link" data-action="global-team-details" data-team="${escAttr(h.id)}">${nm}</span>`;
  if(h.type==="footballer") return `<span class="team-link" data-action="select-footballer" data-footballer="${escAttr(h.id)}">${nm}</span>`;
  return `<span class="team-link" data-action="select-player" data-player="${escAttr(h.id)}">${nm}</span>`;
}
function recHoldText(rounds,tourn,ongoing){
  const rt=rounds>0?`${rounds} ${pluralUk(rounds,"раунд","раунди","раундів")}`:"менше раунду";
  const tt=tourn>0?` • ${tourn} ${pluralUk(tourn,"турнір","турніри","турнірів")}`:"";
  if(ongoing&&rounds===0&&tourn===0) return "🔒 актуальний рекорд (щойно встановлено)";
  return `${ongoing?"🔒 тримається досі":"⏱ тримався"}: ${rt}${tt}`;
}
const REC_HOLD_HINT="Раунди — це раунди швейцарки, тури групового етапу та раунди плей-офф, що відбулися між встановленням рекорду і його побиттям (або до сьогодні). Турніри — скільки турнірів минуло за цей час; якщо рекорд побито в тому ж турнірі, показано лише раунди.";
function recWhere(e){
  return `${esc(e.tournamentName)}${e.season?` (${esc(e.season)})`:""}${e.stageLabel?` • ${esc(e.stageLabel)}`:""}`;
}
/* ---- Менеджер на момент рекорду ----
   Для клубу — менеджер, призначений на цей клуб у турнірі, де встановлено/повторено рекорд.
   Для футболіста — менеджер клубу, за який він грав у тому матчі (або в турнірі, якщо рекорд турнірний).
   Менеджери призначаються на команду в межах турніру (t.teams[i].player), тож це саме той, хто керував на момент події. */
function recMatchIndex(t){
  const root=(app._recMgrIdx ||= new Map());
  let idx=root.get(t.id);
  if(!idx){
    idx=new Map();
    const add=m=>{ if(m&&m.id) idx.set(m.id,m); };
    (t.rounds||[]).forEach(r=>(r.matches||[]).forEach(add));
    (t.groups||[]).forEach(g=>(g.matches||[]).forEach(add));
    ((t.playoffs&&t.playoffs.matches)||[]).forEach(add);
    root.set(t.id,idx);
  }
  return idx;
}
function recFootballerTeamIds(t,fid,matchId,teamId){
  if(teamId) return [teamId];
  const ids=new Set();
  const m=matchId?recMatchIndex(t).get(matchId):null;
  if(m){
    if((m.playerStats1||[]).some(x=>x.fid===fid)) ids.add(m.team1);
    if((m.playerStats2||[]).some(x=>x.fid===fid)) ids.add(m.team2);
    if(ids.size) return [...ids];
  }
  recMatchIndex(t).forEach(mm=>{
    if((mm.playerStats1||[]).some(x=>x.fid===fid)) ids.add(mm.team1);
    if((mm.playerStats2||[]).some(x=>x.fid===fid)) ids.add(mm.team2);
  });
  Object.keys(t.groupStats||{}).forEach(tid=>{ if((t.groupStats[tid]||[]).some(x=>x&&x.fid===fid)) ids.add(tid); });
  return [...ids];
}
/* Повертає [{managerId,name,avatar,teamId,teamName}] для тримачів події (без дублів). */
function recEventManagers(e){
  const t=(app.database?.tournaments||[]).find(x=>x.id===e.tournamentId); if(!t) return [];
  const out=[], seen=new Set(), hs=e.holders||[];
  const mgrHolders=new Set(hs.filter(h=>h.type==="manager").map(h=>h.id));
  const push=(teamId)=>{
    const mid=recManagerOf(t,teamId); if(!mid||mgrHolders.has(mid)) return;
    const p=getPlayer(mid); if(!p) return;
    const key=mid+"|"+teamId; if(seen.has(key)) return; seen.add(key);
    out.push({managerId:mid,name:p.name,avatar:p.avatar||"",teamId,teamName:recTeamName(t,teamId)});
  };
  hs.forEach(h=>{
    if(h.type==="club") push(h.id);
    else if(h.type==="footballer") recFootballerTeamIds(t,h.id,e.matchId,e.teamId).forEach(push);
  });
  return out;
}
function recManagersHtml(e){
  let list; try{ list=recEventManagers(e); }catch(err){ return ""; }
  if(!list.length) return "";
  const showTeam=list.length>1||(e.holders||[]).some(h=>h.type==="footballer");
  const items=list.map(x=>`${x.avatar?`${esc(x.avatar)} `:""}${recHolderLink({type:"manager",id:x.managerId,name:x.name})}${showTeam?` <span class="muted">(${esc(x.teamName)})</span>`:""}`).join(", ");
  return `<div class="small rec-mgr" title="Менеджер, який керував командою в цьому турнірі на момент події">🧑‍💼 Менеджер на момент ${e.kind==="tie"?"повтору":"рекорду"}: ${items}</div>`;
}
function recEntryHtml(def,e,opts){
  const hs=e.holders||[], persons=hs.filter(h=>h.type!=="club");
  let main;
  if(e.team1Id!==undefined){
    main=`<span class="team-link" data-action="global-team-details" data-team="${escAttr(e.team1Id)}">${esc(e.team1)}</span> ${e.score1}:${e.score2} <span class="team-link" data-action="global-team-details" data-team="${escAttr(e.team2Id)}">${esc(e.team2)}</span>`;
    if(persons.length) main+=` <span class="rec-holder">— ${persons.map(recHolderLink).join(", ")}</span>`;
  } else if(e.opponentId!==undefined){
    main=`${hs.map(recHolderLink).join(", ")} — ${e.ownScore}:${e.oppScore} проти <span class="team-link" data-action="global-team-details" data-team="${escAttr(e.opponentId)}">${esc(e.opponentName)}</span>`;
  } else main=hs.map(recHolderLink).join(", ");
  const meta=[recWhere(e)]; if(e.extra) meta.push(esc(e.extra));
  if(e.kind==="tie"){
    return `<div class="rec-entry rec-tie">${opts&&opts.num?`<span class="rec-tie-badge">#${opts.num}</span>`:`<span class="rec-tie-badge" title="Рекорд повторено — рівне значення">🤝 повтор</span>`} <strong>${esc(recFmt(def,e.value))}</strong> — ${main}<div class="small muted">${meta.join(" • ")}</div>${recManagersHtml(e)}</div>`;
  }
  const hold=`<span title="${escAttr(REC_HOLD_HINT)}">${recHoldText(e.heldRounds,e.heldTourn,e.ongoing)}</span>${e.ties&&opts&&opts.key!==undefined?` • <button type="button" class="rec-tie-badge rec-tie-btn" data-action="rec-ties" data-rec-key="${escAttr(opts.key)}" data-rec-idx="${opts.idx}" title="Показати всі повторення цього рекорду">🤝 повторено ×${e.ties}</button>`:""}`;
  return `<div class="rec-entry"><strong>${esc(recFmt(def,e.value))}</strong> — ${main}<div class="small muted">${meta.join(" • ")}</div>${recManagersHtml(e)}<div class="small rec-hold">${hold}</div></div>`;
}
function recThreatHtml(def,thr,rec){
  if(!thr) return "";
  const nm=recHolderLink(thr.holder);
  if(def.low){
    const g=thr.value-rec; if(g<=0) return "";
    return `<div class="small rec-threat">🎯 Близько до рекорду: ${nm}: ${esc(recFmt(def,thr.value))}${thr.where?` — у турнірі «${esc(thr.where)}»`:""}. Треба пропустити на ${g} менше, щоб зрівняти рекорд (на ${g+1} — щоб побити).</div>`;
  }
  if(thr.value>=rec) return thr.active?`<div class="small rec-threat">🔥 Серія триває зараз: ${nm} — ${esc(recFmt(def,thr.value))}</div>`:"";
  const gap=rec-thr.value;
  const label=def.anti?"⚠️ Наближається до антирекорду":"🎯 Під загрозою";
  const gapTxt=def.float?`${gap.toFixed(2)}`:`${gap}`;
  const beat=def.float?"":` (${gap+1} — щоб побити)`;
  const ctx=thr.career?" — поточний претендент на лідерство":thr.active?" — поточна серія":thr.where?` — у турнірі «${esc(thr.where)}»`:"";
  return `<div class="small rec-threat">${label}: ${nm}: ${esc(recFmt(def,thr.value))}${ctx}. Не вистачає ${gapTxt} до рівного рекорду${beat}.</div>`;
}
function renderRecordSection(R,def){
  const tr=R.T[def.key];
  const last=tr.lastNew;
  let head="";
  if(last){
    const others=tr.current.length?tr.current.map(recHolderLink).join(", "):"—";
    head=`<div class="rec-current"><div>🏅 Зараз: <strong>${esc(recFmt(def,tr.max))}</strong> — ${others}</div><div class="small muted">${recHoldText(last.heldRounds,last.heldTourn,true)}${last.ties?` • <button type="button" class="rec-tie-badge rec-tie-btn" data-action="rec-ties" data-rec-key="${escAttr(def.key)}" data-rec-idx="${tr.events.indexOf(last)}" title="Показати всі повторення цього рекорду">🤝 повторено ×${last.ties}</button>`:""}</div>${(def.group==="match"||def.group==="mgrMatch")?"":recThreatHtml(def,R.threats[def.key],tr.max)}</div>`;
  }
  const newEvents=tr.events.map((e,idx)=>({e,idx})).filter(x=>x.e.kind==="new");
  const body=newEvents.length?`<div class="table-wrap" style="max-height:320px;overflow:auto">${newEvents.slice().reverse().map(x=>recEntryHtml(def,x.e,{key:def.key,idx:x.idx})).join("")}</div>`:`<div class="empty">Немає даних.</div>`;
  return `<div class="card"><div class="card-title">${def.icon} ${esc(def.title)}</div>${head}${body}</div>`;
}
function recLeaderboard(R){
  const rows=new Map();
  const get=h=>{ const k=recHKey(h); if(!rows.has(k)) rows.set(k,{h,set:0,ties:0,now:0}); return rows.get(k); };
  RECORD_DEFS.filter(d=>!d.anti).forEach(def=>{
    const tr=R.T[def.key];
    tr.events.forEach(e=>(e.holders||[]).forEach(h=>{ const r=get(h); if(e.kind==="new") r.set++; else r.ties++; }));
    tr.current.forEach(h=>{ get(h).now++; });
  });
  return [...rows.values()];
}
function renderRecordsLeaderboardHtml(R){
  const all=recLeaderboard(R);
  const block=(title,icon,type)=>{
    const list=all.filter(r=>r.h.type===type).sort((a,b)=>(b.set-a.set)||(b.now-a.now)||(b.ties-a.ties)).slice(0,10);
    const rowsHtml=list.map((r,i)=>`<tr><td>${rankBadge(i+1)}</td><td>${recHolderLink(r.h)}</td><td><strong>${r.set}</strong></td><td title="Рекордів, які він тримає (або ділить) просто зараз">${r.now}</td><td title="Скільки разів повторив чужий/власний рекорд">${r.ties}</td></tr>`).join("");
    return `<div class="card"><div class="card-title">${icon} ${title}</div>${list.length?`<div class="table-wrap"><table class="ranking-table"><thead><tr><th>#</th><th>Хто</th><th title="Скільки разів встановлював новий рекорд">Побито</th><th title="Тримає зараз">Тримає</th><th title="Повторено">🤝</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>`;
  };
  return `<div class="small muted" style="margin:0 0 8px">«Побито» — скільки разів людина/клуб встановлювали новий рекорд у хронології (кожне оновлення, у т.ч. власного рекорду); «Тримає» — скільки рекордів діє зараз; 🤝 — повторення рекорду. Рекорди, що стосуються обох команд матчу (голи, нічия, картки), зараховуються обом клубам. Антирекорди в рейтингу не враховуються.</div>
  <div class="grid rec-lb-stack">${block("Клуби","🛡️","club")}${block("Футболісти","🧑","footballer")}${block("Менеджери","🧑‍💼","manager")}</div>`;
}
function renderRecordsTimelineHtml(){
  const period=hofPeriodTournaments();
  const R=period===null?getRecordsAll():computeAllRecords(period);
  app._recLastR=R;
  const groupTitle=t=>`<div class="small muted" style="margin:16px 0 8px;font-weight:750;text-transform:uppercase;letter-spacing:.03em">${esc(t)}</div>`;
  const avgSel=`<span class="small muted">Мін. матчів з оцінкою для AVG-рекорду: <strong>${RECORDS_AVG_MIN}</strong> • Мін. матчів менеджера в турнірі для рекорду «найменше пропущених»: <strong>${RECORDS_MGR_MIN_MATCHES}</strong></span>`;
  const sections=RECORD_GROUPS.map(g=>`${groupTitle(g.title)}<div class="grid grid-2">${RECORD_DEFS.filter(d=>d.group===g.id).map(d=>renderRecordSection(R,d)).join("")}</div>`).join("");
  return `<div class="small muted" style="margin-bottom:10px">Кожен запис — момент, коли встановлювався новий рекорд (найновіший — згори). Натисни «🤝 повторено ×N», щоб побачити всі повторення рекорду (рівне значення). Для кожного рекорду показано, скільки раундів і турнірів він тримався, та хто найближчий претендент.</div>
  <div style="margin-bottom:8px">${avgSel}</div>
  ${groupTitle("🏆 Рейтинг рекордсменів")}
  ${renderRecordsLeaderboardHtml(R)}
  ${sections}`;
}
function bindRecordsModal(root){
  root.querySelectorAll("[data-action]").forEach(x=>x.onclick=handleAction);
}
function openRecordTies(key,idx){
  const R=app._recLastR||getRecordsAll();
  const def=RECORD_DEFS.find(d=>d.key===key), tr=R&&R.T[key];
  if(!def||!tr) return;
  const base=tr.events[idx]; if(!base) return;
  const ties=[]; for(let i=idx+1;i<tr.events.length&&tr.events[i].kind==="tie";i++) ties.push(tr.events[i]);
  const body=`<div class="rec-current" style="margin-bottom:10px"><div class="small muted">Рекорд встановлено</div>${recEntryHtml(def,base,{})}</div>
    <div class="card-title" style="margin-bottom:4px">🤝 Повторення (${ties.length})</div>
    <div style="max-height:55vh;overflow:auto">${ties.map((e,i)=>recEntryHtml(def,e,{num:i+1})).join("")||`<div class="empty">Немає повторень.</div>`}</div>`;
  const div=document.createElement("div");
  div.className="modal-backdrop rec-ties-backdrop";
  div.style.zIndex="1100";
  div.innerHTML=`<div class="modal"><div class="modal-head"><h3>${def.icon} ${esc(def.title)}</h3><button class="icon-btn" data-close-modal>×</button></div><div class="modal-body">${body}</div><div class="modal-foot"><button class="btn btn-secondary" data-close-modal>Закрити</button></div></div>`;
  document.body.appendChild(div);
  div.querySelectorAll("[data-close-modal]").forEach(x=>x.onclick=()=>div.remove());
  div.addEventListener("click",ev=>{ if(ev.target===div) div.remove(); });
  div.querySelectorAll("[data-action]").forEach(x=>x.onclick=ev=>{ div.remove(); return handleAction(ev); });
}
function openRecordsTimeline(){
  showModal("📜 Хронологія рекордів",renderRecordsTimelineHtml());
  const modal=document.querySelector(".modal-backdrop .modal");
  modal?.classList.add("modal-wide");
  const body=document.querySelector(".modal-backdrop .modal-body");
  if(body) bindRecordsModal(body);
}
/* #50: секція «Рекорди» на профілі футболіста / клубу / менеджера — що тримає зараз і що тримав раніше. */
function renderRecordsProfileSection(type,id){
  let R; try{ R=getRecordsAll(); }catch(err){ console.error(err); return ""; }
  const h=R.holdings.get(`${type}:${id}`)||{current:[],former:[]};
  const order=k=>RECORD_DEFS.findIndex(d=>d.key===k);
  const cur=h.current.slice().sort((a,b)=>order(a.def.key)-order(b.def.key));
  const former=h.former.slice().sort((a,b)=>(b.lostBy.tournIdx-a.lostBy.tournIdx)||(b.lostBy.roundIdx-a.lostBy.roundIdx));
  const F=R.frame;
  const row=(x)=>{
    const endR=x.lostBy?x.lostBy.roundIdx:F.totalRounds, endT=x.lostBy?x.lostBy.tournIdx:F.totalTournaments;
    const hold=recHoldText(endR-x.since.roundIdx,endT-x.since.tournIdx,!x.lostBy);
    const lost=x.lostBy?` • побито: ${(x.lostBy.holders||[]).map(recHolderLink).join(", ")} (${esc(recFmt(x.def,x.lostBy.value))})`:"";
    const extra=x.last.extra?` • ${esc(x.last.extra)}`:"";
    return `<div class="rec-entry"><strong>${x.def.icon} ${esc(x.def.title)}</strong> — ${esc(recFmt(x.def,x.value))}<div class="small muted">${recWhere(x.last)}${extra}</div>${recManagersHtml(x.last)}<div class="small rec-hold" title="${escAttr(REC_HOLD_HINT)}">${hold}${lost}</div>${x.lostBy?recManagersHtml({...x.lostBy,kind:"new"}).replace("на момент рекорду","на момент побиття"):""}</div>`;
  };
  const list=(arr,empty,limit)=>arr.length?`<div style="max-height:360px;overflow:auto">${arr.slice(0,limit).map(row).join("")}${arr.length>limit?`<div class="small muted" style="padding:6px 0">…та ще ${arr.length-limit}</div>`:""}</div>`:`<div class="small muted" style="padding:6px 0">${empty}</div>`;
  return `<div class="section card" style="margin-top:14px"><div class="section-head"><h2>📜 Рекорди</h2><button type="button" class="btn btn-secondary btn-small" data-action="hof-records-timeline">Хронологія рекордів</button></div>
    <div class="small muted">За весь час, за всіма турнірами. Антирекорди (серії без перемог і поразок) теж позначені.</div>
    <div class="grid grid-2" style="margin-top:8px"><div><div class="card-title">🏅 Тримає зараз (${cur.length})</div>${list(cur,"Зараз не тримає жодного рекорду.",50)}</div>
    <div><div class="card-title">🕰 Тримав раніше (${former.length})</div>${list(former,"Ще не втрачав рекордів.",30)}</div></div></div>`;
}
/* Рейтингова позиція 1-2-3 показується кольоровим круглим "чіпом" з номером (як позиції в
   топ-5 картках), а не медаллю-емодзі (#38: користувач попросив уніфікований вигляд). */
function rankBadge(rank){
  const cls=rank===1?"rank-circle-1":rank===2?"rank-circle-2":rank===3?"rank-circle-3":"";
  return `<span class="rank-circle ${cls}">${rank}</span>`;
}
/* Спільні місця («dense ranking»): якщо кілька гравців/клубів мають однакове значення основної
   метрики — вони отримують те саме місце, а наступне (відмінне) значення отримує місце рівно на 1
   більше, а не «стрибає» на кількість гравців, які його розділили. Наприклад голи 12,10,9,9,8 →
   місця 1,2,3,3,4 (а не 1,2,3,3,5). Масив має бути вже відсортований за valueFn за спаданням. */
function denseRanks(arr,valueFn){
  let rank=0,prevVal,hasPrev=false;
  return arr.map(x=>{
    const v=valueFn(x);
    if(!hasPrev||v!==prevVal){ rank++; prevVal=v; hasPrev=true; }
    return rank;
  });
}
/* Індикатор зміни місця в топі порівняно з попереднім турніром (без урахування останнього доданого турніру).
   prevRank===undefined -> порівняння недоступне (взагалі немає попереднього турніру), нічого не показуємо.
   prevRank===null -> гравця/клубу не було в цьому топі раніше (дебют). */
function rankChangeHtml(curRank,prevRank){
  if(prevRank===undefined) return "";
  if(prevRank===null) return ` <span class="rank-change rank-new" title="Не було в топі до останнього турніру">🆕</span>`;
  const diff=prevRank-curRank;
  if(diff===0) return ` <span class="rank-change rank-same" title="Без змін від попереднього турніру">–</span>`;
  if(diff>0) return ` <span class="rank-change rank-up" title="Був на ${prevRank}-му місці до останнього турніру">▲${diff}</span>`;
  return ` <span class="rank-change rank-down" title="Був на ${prevRank}-му місці до останнього турніру">▼${Math.abs(diff)}</span>`;
}
/* Будує топ-N зі списку fbStats за компаратором/фільтром і, якщо переданий fbStatsPrev, паралельно
   рахує позиції в такому самому топі до останнього турніру — для індикатора зміни місця. */
function rankedFootballerTop(fbStats,comparator,filterFn,n=10,fbStatsPrev=undefined,valueFn=null){
  const full=fbStats.slice().sort(comparator).filter(filterFn);
  const top=full.slice(0,n);
  let prevMap;
  if(fbStatsPrev!==undefined){
    prevMap=new Map();
    if(fbStatsPrev){
      const fullPrev=fbStatsPrev.slice().sort(comparator).filter(filterFn);
      if(valueFn){
        const ranks=denseRanks(fullPrev,valueFn);
        fullPrev.forEach((x,i)=>prevMap.set(x.footballer.id,ranks[i]));
      } else {
        fullPrev.forEach((x,i)=>prevMap.set(x.footballer.id,i+1));
      }
    }
  }
  return {top,prevMap};
}
/* Топ-N за значенням із allTimeHatTrickStats (дублі/хет-трики/покери/пентатрики), з опційним
   попереднім станом (до останнього турніру) для індикатора зміни місця. */
function topHatTrickList(fbStats,htMap,field,n=10,fbStatsPrev=undefined,htMapPrev=undefined){
  const build=(stats,hMap)=>stats.map(s=>{const h=hMap.get(s.footballer.id); return {...s,_htVal:h?h[field]:0};})
    .filter(x=>x._htVal>0).sort((a,b)=>b._htVal-a._htVal||b.apps-a.apps);
  const full=build(fbStats,htMap);
  const top=full.slice(0,n);
  let prevMap;
  if(fbStatsPrev!==undefined){
    prevMap=new Map();
    if(fbStatsPrev&&htMapPrev){
      const fullPrev=build(fbStatsPrev,htMapPrev);
      const ranks=denseRanks(fullPrev,x=>x._htVal);
      fullPrev.forEach((x,i)=>prevMap.set(x.footballer.id,ranks[i]));
    }
  }
  return {top,prevMap};
}
/* Те саме, але для allTimeStreakStats (найдовші серії матчів поспіль, #10, #11). */
function topStreakList(fbStats,streakMap,field,n=10,fbStatsPrev=undefined,streakMapPrev=undefined){
  const build=(stats,sMap)=>stats.map(s=>{const h=sMap.get(s.footballer.id); return {...s,_htVal:h?h[field]:0};})
    .filter(x=>x._htVal>0).sort((a,b)=>b._htVal-a._htVal||b.apps-a.apps);
  const full=build(fbStats,streakMap);
  const top=full.slice(0,n);
  let prevMap;
  if(fbStatsPrev!==undefined){
    prevMap=new Map();
    if(fbStatsPrev&&streakMapPrev){
      const fullPrev=build(fbStatsPrev,streakMapPrev);
      const ranks=denseRanks(fullPrev,x=>x._htVal);
      fullPrev.forEach((x,i)=>prevMap.set(x.footballer.id,ranks[i]));
    }
  }
  return {top,prevMap};
}
/* Ліміт рядків у розширеному (модальному) перегляді будь-якого рейтингу Залу Слави ("Показати більше"). */
const HOF_EXPAND_LIMIT=50;
/* #1: "Показати всі" в модалці розширеного рейтингу — перерахунок без обмеження в 50. */
const HOF_EXPAND_UNLIMITED=1000000;
/* Реєстр усіх рейтингів Залу Слави: кожен ключ — те, що відкриває кнопка "Показати більше" на картці.
   list(n) повертає топ-N записів (той самий розрахунок, що й на картці, але з великим n), а type
   визначає, які колонки й посилання рендерити в модалці (hofExpandTableHtml нижче). Рахується заново
   при кожному відкритті модалки, тому завжди відображає актуальний стан бази. */
function hofSpecs(){
  const periodTournaments=hofPeriodTournaments();
  let fbStats=allTimeFootballerStats(periodTournaments);
  if(app.hofPosFilter) fbStats=fbStats.filter(s=>s.footballer.pos===app.hofPosFilter);
  const htMap=allTimeHatTrickStats(periodTournaments);
  const streakMap=allTimeStreakStats(periodTournaments);
  const csPool=fbStats.filter(s=>s.footballer.pos==="GK"||FB_DEFENDER_POS.includes(s.footballer.pos));
  const csPctPool=csPool.filter(s=>s.apps>=5);
  const productivityPool=fbStats.filter(s=>s.apps>=5);
  const mvpFootballers=app.hofPosFilter?app.database.footballers.filter(f=>f.pos===app.hofPosFilter):app.database.footballers;
  const posLabels={GK:"Воротарі",CB:"Центральні захисники",LB:"Ліві захисники",RB:"Праві захисники",CDM:"Опорні півзахисники",CM:"Центральні півзахисники",CAM:"Атакувальні півзахисники",LM:"Ліві півзахисники",RM:"Праві півзахисники",LW:"Ліві вінгери",RW:"Праві вінгери",ST:"Нападники"};
  const specs={
    clubGF:{title:"Топ клубів за голами",type:"club",valueLabel:"Голи",valueFn:v=>v.gf,fmt:v=>v.gf,
      list:n=>rankedClubsBy("gf",n,periodTournaments,undefined).top},
    clubGA:{title:"Антирейтинг команд за пропущеними голами",type:"club",valueLabel:"Пропущено",valueFn:v=>v.ga,fmt:v=>v.ga,
      list:n=>rankedClubsBy("ga",n,periodTournaments,undefined).top},
    clubGD:{title:"Топ клубів за різницею голів",type:"club",valueLabel:"РГ",valueFn:v=>v.gd,fmt:v=>(v.gd>0?"+":"")+v.gd,
      list:n=>rankedClubsBy("gd",n,periodTournaments,undefined).top},
    derbies:{title:"Дербі бази",type:"derby",
      list:n=>allTimeDerbies(periodTournaments,n)},
    scorers:{title:"Топ бомбардирів",type:"fb",valueLabel:"Голи",valueFn:v=>v.gls,fmt:v=>v.gls,
      list:n=>rankedFootballerTop(fbStats,(a,b)=>b.gls-a.gls||b.apps-a.apps,s=>s.gls>0,n).top},
    assists:{title:"Топ асистентів",type:"fb",valueLabel:"Асисти",valueFn:v=>v.ast,fmt:v=>v.ast,
      list:n=>rankedFootballerTop(fbStats,(a,b)=>b.ast-a.ast||b.apps-a.apps,s=>s.ast>0,n).top},
    cs:{title:"Топ за сухими матчами",type:"fb",valueLabel:"Сухі",valueFn:v=>v.cs,fmt:v=>v.cs,
      list:n=>rankedFootballerTop(csPool,(a,b)=>b.cs-a.cs||b.apps-a.apps,s=>s.cs>0,n).top},
    ga:{title:"Топ за Г+А",type:"fb",valueLabel:"Г+А",valueFn:v=>v.gls+v.ast,fmt:v=>v.gls+v.ast,
      list:n=>rankedFootballerTop(fbStats,(a,b)=>((b.gls+b.ast)-(a.gls+a.ast))||b.apps-a.apps,s=>(s.gls+s.ast)>0,n).top},
    productivity:{title:"Топ за результативністю за матч",type:"fb",valueLabel:"Г+А/матч",valueFn:v=>(v.gls+v.ast)/v.apps,fmt:v=>((v.gls+v.ast)/v.apps).toFixed(2),
      list:n=>rankedFootballerTop(productivityPool,(a,b)=>((b.gls+b.ast)/b.apps)-((a.gls+a.ast)/a.apps)||b.apps-a.apps,()=>true,n).top},
    apps:{title:"Топ «залізних людей»",type:"fb",valueLabel:"Час на полі",valueFn:v=>v.min,fmt:v=>fmtMinutes(v.min),
      list:n=>rankedFootballerTop(fbStats,(a,b)=>b.min-a.min||b.apps-a.apps,s=>s.min>0,n).top},
    csPct:{title:"Топ за % сухих матчів",type:"fb",valueLabel:"% сухих",valueFn:v=>v.cs/v.apps,fmt:v=>(v.cs/v.apps*100).toFixed(1)+"%",
      list:n=>rankedFootballerTop(csPctPool,(a,b)=>(b.cs/b.apps)-(a.cs/a.apps)||b.apps-a.apps,s=>s.cs>0,n).top},
    streakG:{title:"Топ за серією матчів із голом",type:"fbHt",valueLabel:"Серія",
      list:n=>topStreakList(fbStats,streakMap,"streakG",n).top},
    streakA:{title:"Топ за серією матчів із асистом",type:"fbHt",valueLabel:"Серія",
      list:n=>topStreakList(fbStats,streakMap,"streakA",n).top},
    streakGA:{title:"Топ за серією матчів із Г+А",type:"fbHt",valueLabel:"Серія",
      list:n=>topStreakList(fbStats,streakMap,"streakGA",n).top},
    cards:{title:"Антирейтинг дисципліни",type:"cards",
      list:n=>rankedFootballerTop(fbStats,(a,b)=>(b.rc*3+b.yc)-(a.rc*3+a.yc)||b.apps-a.apps,s=>(s.yc+s.rc)>0,n).top},
    mvp:{title:"Топ за MVP матчу",type:"mvp",
      list:n=>mvpFootballers.map(f=>({footballer:f,apps:computeFootballerStats(f.id).apps,mvp:footballerMvpMatchCount(f.id,periodTournaments).count})).filter(x=>x.mvp>0).sort((a,b)=>b.mvp-a.mvp).slice(0,n)},
    matches:{title:"Топ найрезультативніших матчів",type:"goalsMatch",
      list:n=>topGoalsMatchesEver(n,periodTournaments)},
    cardedMatches:{title:"Топ найкартованіших матчів",type:"cardsMatch",
      list:n=>topCardedMatchesEver(n,periodTournaments)},
    doublesG:{title:"Топ дублів (голи)",type:"fbHt",valueLabel:"Дублі",list:n=>topHatTrickList(fbStats,htMap,"doubleG",n).top},
    doublesA:{title:"Топ дублів (асисти)",type:"fbHt",valueLabel:"Дублі",list:n=>topHatTrickList(fbStats,htMap,"doubleA",n).top},
    htG:{title:"Топ хет-триків (голи)",type:"fbHt",valueLabel:"Хет-трики",list:n=>topHatTrickList(fbStats,htMap,"htG",n).top},
    htA:{title:"Топ хет-триків (асисти)",type:"fbHt",valueLabel:"Хет-трики",list:n=>topHatTrickList(fbStats,htMap,"htA",n).top},
    pokersG:{title:"Топ покерів (голи)",type:"fbHt",valueLabel:"Покери",list:n=>topHatTrickList(fbStats,htMap,"pokerG",n).top},
    pokersA:{title:"Топ покерів (асисти)",type:"fbHt",valueLabel:"Покери",list:n=>topHatTrickList(fbStats,htMap,"pokerA",n).top},
    pentaG:{title:"Топ пентатриків (голи)",type:"fbHt",valueLabel:"Пентатрики",list:n=>topHatTrickList(fbStats,htMap,"pentaG",n).top},
    pentaA:{title:"Топ пентатриків (асисти)",type:"fbHt",valueLabel:"Пентатрики",list:n=>topHatTrickList(fbStats,htMap,"pentaA",n).top},
    htGA:{title:"Топ хет-триків (гол+асист)",type:"fbHt",valueLabel:"Хет-трики",list:n=>topHatTrickList(fbStats,htMap,"htGA",n).top},
    pokersGA:{title:"Топ покерів (гол+асист)",type:"fbHt",valueLabel:"Покери",list:n=>topHatTrickList(fbStats,htMap,"pokerGA",n).top},
    pentaGA:{title:"Топ пентатриків (гол+асист)",type:"fbHt",valueLabel:"Пентатрики",list:n=>topHatTrickList(fbStats,htMap,"pentaGA",n).top},
    doublesGA:{title:"Топ дублів (гол+асист)",type:"fbHt",valueLabel:"Дублі",list:n=>topHatTrickList(fbStats,htMap,"doubleGA",n).top},
  };
  FB_POSITIONS.forEach(pos=>{
    specs["pos_"+pos]={title:`Кращі на позиції: ${posLabels[pos]||pos}`,type:"positional",
      list:n=>positionalTopList(pos,fbStats,n)};
  });
  return specs;
}
/* Збалансована сітка «Кращі на своїй позиції»: підбираємо кількість колонок так, щоб рядки були однакової довжини */
function posGridVars(n){
  const c=m=>Math.ceil(n/Math.ceil(n/m));
  return `--c6:${c(6)};--c4:${c(4)};--c3:${c(3)};--c2:${c(2)}`;
}
function hofExpandBtn(key){
  return `<button type="button" class="btn btn-secondary btn-small" data-action="hof-expand" data-hof="${escAttr(key)}" title="Показати розширений список">Більше ⤢</button>`;
}
function hofExpandBtnMini(key){
  return `<button type="button" class="btn btn-secondary btn-small" data-action="hof-expand" data-hof="${escAttr(key)}" style="padding:2px 6px;font-size:11px;flex:0 0 auto" title="Показати розширений список">⤢</button>`;
}
function hofExpandTableHtml(key,limit){
  limit=limit||HOF_EXPAND_LIMIT;
  const spec=hofSpecs()[key];
  if(!spec) return `<div class="empty">Немає даних.</div>`;
  const list=spec.list(limit);
  if(!list.length) return `<div class="empty">Немає даних.</div>`;
  const fbLink=x=>`<span class="team-link" data-action="select-footballer" data-footballer="${x.footballer.id}">${esc(x.footballer.name)}</span>`;
  const clubLink=x=>`<span class="team-link" data-action="global-team-details" data-team="${x.id}">${esc(x.name)}</span>`;
  let header="",rows="";
  if(spec.type==="club"){
    const rs=denseRanks(list,spec.valueFn);
    header=`<tr><th>#</th><th>Клуб</th><th>${spec.valueLabel}</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${clubLink(x)}</td><td><strong>${spec.fmt(x)}</strong></td></tr>`).join("");
  } else if(spec.type==="derby"){
    const rs=denseRanks(list,e=>e.matches);
    header=`<tr><th>#</th><th>Клуб 1</th><th>Клуб 2</th><th>Матчів</th><th>В-Н-В</th><th>Голи</th></tr>`;
    rows=list.map((e,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${clubLink({id:e.team1Id,name:e.team1Name})}</td><td>${clubLink({id:e.team2Id,name:e.team2Name})}</td><td><strong>${e.matches}</strong></td><td>${e.w1}-${e.draws}-${e.w2}</td><td>${e.goals1}:${e.goals2}</td></tr>`).join("");
  } else if(spec.type==="fb"){
    const rs=denseRanks(list,spec.valueFn);
    header=`<tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>${spec.valueLabel}</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${fbLink(x)}</td><td>${esc(x.footballer.pos)}</td><td>${x.apps}</td><td><strong>${spec.fmt(x)}</strong></td></tr>`).join("");
  } else if(spec.type==="fbHt"){
    const rs=denseRanks(list,x=>x._htVal);
    header=`<tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>${spec.valueLabel}</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${fbLink(x)}</td><td>${esc(x.footballer.pos)}</td><td>${x.apps}</td><td><strong>${x._htVal}</strong></td></tr>`).join("");
  } else if(spec.type==="cards"){
    const rs=denseRanks(list,x=>x.rc*3+x.yc);
    header=`<tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>🟨</th><th>🟥</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${fbLink(x)}</td><td>${esc(x.footballer.pos)}</td><td>${x.apps}</td><td>${x.yc}</td><td><strong>${x.rc}</strong></td></tr>`).join("");
  } else if(spec.type==="mvp"){
    const rs=denseRanks(list,x=>x.mvp);
    header=`<tr><th>#</th><th>Гравець</th><th>Поз.</th><th>MVP</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${fbLink(x)}</td><td>${esc(x.footballer.pos)}</td><td><strong>${x.mvp}</strong></td></tr>`).join("");
  } else if(spec.type==="goalsMatch"){
    const rs=denseRanks(list,m=>m.total);
    header=`<tr><th>#</th><th>Матч</th><th>Рахунок</th><th>Голів</th><th>Турнір</th></tr>`;
    rows=list.map((m,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${clubLink({id:m.team1Id,name:m.team1})} — ${clubLink({id:m.team2Id,name:m.team2})}</td><td><strong>${m.score1}:${m.score2}</strong></td><td>${m.total}</td><td>${esc(m.tournamentName)}<div class="small muted">${esc(m.stageLabel)}</div></td></tr>`).join("");
  } else if(spec.type==="cardsMatch"){
    const rs=denseRanks(list,m=>m.score);
    header=`<tr><th>#</th><th>Матч</th><th>🟨</th><th>🟥</th><th>Турнір</th></tr>`;
    rows=list.map((m,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${clubLink({id:m.team1Id,name:m.team1})} — ${clubLink({id:m.team2Id,name:m.team2})}<div class="small muted">${m.score1}:${m.score2}</div></td><td>${m.yellow}</td><td><strong>${m.red}</strong></td><td>${esc(m.tournamentName)}<div class="small muted">${esc(m.stageLabel)}</div></td></tr>`).join("");
  } else if(spec.type==="positional"){
    const rs=denseRanks(list,x=>x.avg);
    header=`<tr><th>#</th><th>Гравець</th><th>Матчі</th><th>AVG</th></tr>`;
    rows=list.map((x,i)=>`<tr><td>${rankBadge(rs[i])}</td><td>${fbLink(x)}</td><td>${x.apps}</td><td><strong>${x.avg.toFixed(1)}</strong></td></tr>`).join("");
  }
  const canShowMore=list.length>=limit && limit<HOF_EXPAND_UNLIMITED;
  return `<div class="small muted" style="margin-bottom:10px">Показано ${list.length>=HOF_EXPAND_UNLIMITED?`усі (${list.length})`:`топ-${list.length}`}${list.length>=limit&&limit<HOF_EXPAND_UNLIMITED?` (обмеження — ${limit})`:""}.</div><div class="table-wrap" style="max-height:65vh;overflow:auto">${rows?`<table><thead>${header}</thead><tbody>${rows}</tbody></table>`:`<div class="empty">Немає даних.</div>`}</div>${canShowMore?`<div style="margin-top:12px;text-align:center"><button type="button" class="btn btn-secondary" data-action="hof-expand-all" data-hof="${escAttr(key)}">Показати всі</button></div>`:""}`;
}
function openHofExpanded(key,limit){
  const spec=hofSpecs()[key];
  if(!spec) return;
  showModal(`📋 ${esc(spec.title)}`,hofExpandTableHtml(key,limit));
  document.querySelector(".modal-backdrop .modal")?.classList.add("modal-wide");
}
function renderHallOfFame(){
  const periodTournaments=hofPeriodTournaments(); // #3: null="за весь час", інакше — відфільтрований масив
  const champions=allTimeChampions(periodTournaments);
  /* «Попередній» стан для індикаторів ▲/▼ має сенс лише в режимі «за весь час» — в інших режимах
     періоду порівнювати «до останнього турніру» немає однозначного сенсу, тож просто вимикаємо. */
  const prevTournaments=(app.hofPeriodMode==="all"||!app.hofPeriodMode)?(hofTeamType()==="all"?previousTournamentsList():previousTournamentsOfType(hofTeamType())):null;
  const hasPrev=prevTournaments!==null;
  let fbStats=allTimeFootballerStats(periodTournaments);
  let fbStatsPrev=hasPrev?allTimeFootballerStats(prevTournaments):undefined;
  if(app.hofPosFilter){ // #8: фільтр за позицією застосовується до всіх особистих (не клубних/матчевих) рейтингів
    fbStats=fbStats.filter(s=>s.footballer.pos===app.hofPosFilter);
    if(hasPrev) fbStatsPrev=fbStatsPrev.filter(s=>s.footballer.pos===app.hofPosFilter);
  }
  const htMap=allTimeHatTrickStats(periodTournaments);
  const htMapPrev=hasPrev?allTimeHatTrickStats(prevTournaments):undefined;
  const streakMap=allTimeStreakStats(periodTournaments);
  const streakMapPrev=hasPrev?allTimeStreakStats(prevTournaments):undefined;
  const clubTournamentsPrev=hasPrev?prevTournaments:undefined;
  const derbies=allTimeDerbies(periodTournaments,10); // #7

  const {top:topScored,prevMap:topScoredPrev}=rankedClubsBy("gf",10,periodTournaments,clubTournamentsPrev);
  const {top:topConceded,prevMap:topConcededPrev}=rankedClubsBy("ga",10,periodTournaments,clubTournamentsPrev);
  const {top:topClubsGD,prevMap:topClubsGDPrev}=rankedClubsBy("gd",10,periodTournaments,clubTournamentsPrev); // #18

  const {top:topScorers,prevMap:topScorersPrev}=rankedFootballerTop(fbStats,(a,b)=>b.gls-a.gls||b.apps-a.apps,s=>s.gls>0,10,fbStatsPrev,s=>s.gls);
  const {top:topAssists,prevMap:topAssistsPrev}=rankedFootballerTop(fbStats,(a,b)=>b.ast-a.ast||b.apps-a.apps,s=>s.ast>0,10,fbStatsPrev,s=>s.ast);
  const csPool=fbStats.filter(s=>s.footballer.pos==="GK"||FB_DEFENDER_POS.includes(s.footballer.pos));
  const csPoolPrev=hasPrev?fbStatsPrev.filter(s=>s.footballer.pos==="GK"||FB_DEFENDER_POS.includes(s.footballer.pos)):undefined;
  const {top:topCS,prevMap:topCSPrev}=rankedFootballerTop(csPool,(a,b)=>b.cs-a.cs||b.apps-a.apps,s=>s.cs>0,10,csPoolPrev,s=>s.cs);
  const {top:topGA,prevMap:topGAPrev}=rankedFootballerTop(fbStats,(a,b)=>((b.gls+b.ast)-(a.gls+a.ast))||b.apps-a.apps,s=>(s.gls+s.ast)>0,10,fbStatsPrev,s=>s.gls+s.ast);
  const productivityPool=fbStats.filter(s=>s.apps>=5);
  const productivityPoolPrev=hasPrev?fbStatsPrev.filter(s=>s.apps>=5):undefined;
  const {top:topProductivity,prevMap:topProductivityPrev}=rankedFootballerTop(productivityPool,(a,b)=>((b.gls+b.ast)/b.apps)-((a.gls+a.ast)/a.apps)||b.apps-a.apps,()=>true,10,productivityPoolPrev,s=>(s.gls+s.ast)/s.apps);
  const {top:topCards,prevMap:topCardsPrev}=rankedFootballerTop(fbStats,(a,b)=>(b.rc*3+b.yc)-(a.rc*3+a.yc)||b.apps-a.apps,s=>(s.yc+s.rc)>0,10,fbStatsPrev,s=>s.rc*3+s.yc);
  const topMatches=topGoalsMatchesEver(10,periodTournaments);
  const topCardedMatches=topCardedMatchesEver(10,periodTournaments); // #26

  const {top:topDoublesG,prevMap:topDoublesGPrev}=topHatTrickList(fbStats,htMap,"doubleG",10,fbStatsPrev,htMapPrev);
  const {top:topDoublesA,prevMap:topDoublesAPrev}=topHatTrickList(fbStats,htMap,"doubleA",10,fbStatsPrev,htMapPrev);
  const {top:topHatTricksG,prevMap:topHatTricksGPrev}=topHatTrickList(fbStats,htMap,"htG",10,fbStatsPrev,htMapPrev);
  const {top:topHatTricksA,prevMap:topHatTricksAPrev}=topHatTrickList(fbStats,htMap,"htA",10,fbStatsPrev,htMapPrev);
  const {top:topPokersG,prevMap:topPokersGPrev}=topHatTrickList(fbStats,htMap,"pokerG",10,fbStatsPrev,htMapPrev);
  const {top:topPokersA,prevMap:topPokersAPrev}=topHatTrickList(fbStats,htMap,"pokerA",10,fbStatsPrev,htMapPrev);
  const {top:topPentaG,prevMap:topPentaGPrev}=topHatTrickList(fbStats,htMap,"pentaG",10,fbStatsPrev,htMapPrev);
  const {top:topPentaA,prevMap:topPentaAPrev}=topHatTrickList(fbStats,htMap,"pentaA",10,fbStatsPrev,htMapPrev);
  const {top:topHatTricksGA,prevMap:topHatTricksGAPrev}=topHatTrickList(fbStats,htMap,"htGA",10,fbStatsPrev,htMapPrev);
  const {top:topPokersGA,prevMap:topPokersGAPrev}=topHatTrickList(fbStats,htMap,"pokerGA",10,fbStatsPrev,htMapPrev);
  const {top:topPentaGA,prevMap:topPentaGAPrev}=topHatTrickList(fbStats,htMap,"pentaGA",10,fbStatsPrev,htMapPrev);
  const {top:topDoublesGA,prevMap:topDoublesGAPrev}=topHatTrickList(fbStats,htMap,"doubleGA",10,fbStatsPrev,htMapPrev);

  const {top:topApps,prevMap:topAppsPrev}=rankedFootballerTop(fbStats,(a,b)=>b.min-a.min||b.apps-a.apps,s=>s.min>0,10,fbStatsPrev,s=>s.min); // #2
  const csPctPool=csPool.filter(s=>s.apps>=5);
  const csPctPoolPrev=hasPrev?csPoolPrev.filter(s=>s.apps>=5):undefined;
  const {top:topCSPct,prevMap:topCSPctPrev}=rankedFootballerTop(csPctPool,(a,b)=>(b.cs/b.apps)-(a.cs/a.apps)||b.apps-a.apps,s=>s.cs>0,10,csPctPoolPrev,s=>s.cs/s.apps); // #3
  const {top:topStreakG,prevMap:topStreakGPrev}=topStreakList(fbStats,streakMap,"streakG",10,fbStatsPrev,streakMapPrev); // #10
  const {top:topStreakGA,prevMap:topStreakGAPrev}=topStreakList(fbStats,streakMap,"streakGA",10,fbStatsPrev,streakMapPrev); // #11
  const {top:topStreakA,prevMap:topStreakAPrev}=topStreakList(fbStats,streakMap,"streakA",10,fbStatsPrev,streakMapPrev);

  const mvpFootballers=app.hofPosFilter?app.database.footballers.filter(f=>f.pos===app.hofPosFilter):app.database.footballers;
  const mvpFull=mvpFootballers.map(f=>({footballer:f,mvp:footballerMvpMatchCount(f.id,periodTournaments).count})).filter(x=>x.mvp>0).sort((a,b)=>b.mvp-a.mvp);
  const mvpList=mvpFull.slice(0,10);
  let mvpPrevMap;
  if(hasPrev){
    mvpPrevMap=new Map();
    mvpFootballers.map(f=>({footballer:f,mvp:footballerMvpMatchCount(f.id,prevTournaments).count})).filter(x=>x.mvp>0).sort((a,b)=>b.mvp-a.mvp).forEach((x,i)=>mvpPrevMap.set(x.footballer.id,i+1));
  }

  const posLabels={GK:"Воротарі",CB:"Центральні захисники",LB:"Ліві захисники",RB:"Праві захисники",CDM:"Опорні півзахисники",CM:"Центральні півзахисники",CAM:"Атакувальні півзахисники",LM:"Ліві півзахисники",RM:"Праві півзахисники",LW:"Ліві вінгери",RW:"Праві вінгери",ST:"Нападники"};
  const posGroups=FB_POSITIONS.map(pos=>({pos,label:posLabels[pos]||pos,list:positionalTopList(pos,fbStats,10)})).filter(g=>g.list.length);
  /* Попередній стан («Кращі на своїй позиції») для індикатора зміни місця — той самий каскад
     порогів рахується окремо на пулі fbStatsPrev (до останнього турніру). */
  const posPrevMaps=hasPrev?Object.fromEntries(FB_POSITIONS.map(pos=>{
    const prevList=positionalTopList(pos,fbStatsPrev,10);
    const ranks=denseRanks(prevList,x=>x.avg);
    const m=new Map();
    prevList.forEach((x,i)=>m.set(x.footballer.id,ranks[i]));
    return [pos,m];
  })):undefined;
  const tournamentsWithFootballers=app.database.tournaments.filter(t=>formationSlots(tournamentTeamFormation(t)).some(Boolean));
  const hofTid=(app.hofTournamentId&&tournamentsWithFootballers.some(t=>t.id===app.hofTournamentId))?app.hofTournamentId:(tournamentsWithFootballers[0]?.id||"");
  const hofTournament=tournamentsWithFootballers.find(t=>t.id===hofTid)||null;
  const rankCellHtml=(rank,prevRank)=>`${rankBadge(rank)}${prevRank!==undefined?rankChangeHtml(rank,prevRank):""}`;
  const statRow=(icon,x,valueLabel,valueFn)=>`<tr><td>${rankCellHtml(x._rank,x._prevRank)}</td><td>${icon?icon+" ":""}<span class="team-link" data-action="select-footballer" data-footballer="${x.footballer.id}">${esc(x.footballer.name)}</span></td><td>${esc(x.footballer.pos)}</td><td>${x.apps}</td><td><strong>${valueFn(x)}</strong></td></tr>`;
  /* valueFn (опційний) — метрика, за якою визначаються спільні місця (dense ranking): гравці/клуби з
     однаковим значенням отримують однакове місце. Без valueFn — послідовна нумерація (як раніше). */
  const withRank=(arr,prevMap,valueFn)=>{
    const ranks=valueFn?denseRanks(arr,valueFn):arr.map((_,i)=>i+1);
    return arr.map((x,i)=>{x._rank=ranks[i];x._prevRank=prevMap?(prevMap.get(x.footballer.id)??null):undefined;return x;});
  };
  const clubRow=(rank,prevRank,x,valueFn)=>`<tr><td>${rankCellHtml(rank,prevRank)}</td><td><span class="team-link" data-action="global-team-details" data-team="${x.id}">${esc(x.name)}</span></td><td><strong>${valueFn(x)}</strong></td></tr>`;
  const clubRanks=(list,valueFn)=>denseRanks(list,valueFn);
  const currentSeasonValue=hofCurrentSeasonValue();
  const periodMode=app.hofPeriodMode||"all";
  const periodNote=periodMode==="season"?` • період: поточний сезон${currentSeasonValue?` (${esc(currentSeasonValue)})`:" (без назви)"}`:periodMode==="lastN"?` • період: останні ${app.hofLastN||5} турнір(ів)`:"";
  const posFilterNote=(app.hofPosFilter?` • позиція: ${esc(app.hofPosFilter)}`:"")+(hofTeamType()==="club"?" • лише клубні турніри":hofTeamType()==="national"?" • лише турніри збірних":"")+(hofTeamType()!=="all"&&!hofSortedTournaments().length?" • ⚠ турнірів цього типу ще немає":"");
  return `<div class="page-head"><div><h1>🏛️ Зал Слави</h1><p>Загальна статистика за всі збережені турніри й сезони разом.${hasPrev?` Позначки ▲/▼/🆕 біля місця показують зміну порівняно зі станом до останнього турніру.`:``}${periodNote||posFilterNote?`<br><span class="small muted">Активні фільтри${periodNote}${posFilterNote}</span>`:``}</p></div><div class="actions" style="flex-wrap:wrap;gap:8px;align-items:center">
    <label class="small muted" for="hofTeamTypeSelect">Турніри:</label>
    <select id="hofTeamTypeSelect">
      <option value="all" ${hofTeamType()==="all"?"selected":""}>Усе (клуби + збірні)</option>
      <option value="club" ${hofTeamType()==="club"?"selected":""}>🏟️ Лише клуби</option>
      <option value="national" ${hofTeamType()==="national"?"selected":""}>🏳️ Лише збірні</option>
    </select>
    <label class="small muted" for="hofPeriodSelect">Період:</label>
    <select id="hofPeriodSelect">
      <option value="all" ${periodMode==="all"?"selected":""}>За весь час</option>
      <option value="season" ${periodMode==="season"?"selected":""}>Поточний сезон</option>
      <option value="lastN" ${periodMode==="lastN"?"selected":""}>Останні N турнірів</option>
    </select>
    ${periodMode==="lastN"?`<input id="hofLastNInput" type="number" min="1" max="${app.database.tournaments.length||1}" value="${app.hofLastN||5}" style="width:64px">`:""}
    <label class="small muted" for="hofPosFilterSelect">Позиція:</label>
    <select id="hofPosFilterSelect"><option value="">Усі позиції</option>${FB_POSITIONS.map(p=>`<option value="${p}" ${app.hofPosFilter===p?"selected":""}>${p}</option>`).join("")}</select>
    <button type="button" class="btn btn-secondary btn-small" data-action="hof-records-timeline">📜 Хронологія рекордів</button>
  </div></div>
  <div class="section card"><div class="section-head"><h2>🏆 Чемпіони турнірів</h2></div>${champions.length?`<div class="table-wrap fit"><table><thead><tr><th>Сезон</th><th>Турнір</th><th>Чемпіон</th><th>Фіналіст</th><th>3 місце</th></tr></thead><tbody>${champions.map(c=>`<tr><td>${esc(c.season||"—")}</td><td>${esc(c.tournamentName)}</td><td><strong><span class="team-link" data-action="global-team-details" data-team="${c.champion.id}">🏆 ${esc(c.champion.name)}</span></strong></td><td>${c.runnerUp?`🥈 <span class="team-link" data-action="global-team-details" data-team="${c.runnerUp.id}">${esc(c.runnerUp.name)}</span>`:"—"}</td><td>${(c.third&&c.third.length)?c.third.map(x=>`🥉 <span class="team-link" data-action="global-team-details" data-team="${x.id}">${esc(x.name)}</span>`).join("<br>"):"—"}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Жоден турнір ще не завершено фіналом.</div>`}</div>
  <div class="section card" style="margin-top:14px"><div class="section-head"><h2>🆚 Топ-10 дербі бази</h2>${hofExpandBtn("derbies")}</div><div class="small muted" style="margin-bottom:10px">Пари клубів із найбільшою кількістю зіграних матчів одна проти одної</div>${derbies.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Клуб 1</th><th>Клуб 2</th><th>Матчів</th><th>В-Н-В</th><th>Голи</th></tr></thead><tbody>${(()=>{const rs=denseRanks(derbies,e=>e.matches);return derbies.map((e,i)=>`<tr><td>${rankBadge(rs[i])}</td><td><span class="team-link" data-action="global-team-details" data-team="${e.team1Id}">${esc(e.team1Name)}</span></td><td><span class="team-link" data-action="global-team-details" data-team="${e.team2Id}">${esc(e.team2Name)}</span></td><td><strong>${e.matches}</strong></td><td>${e.w1}-${e.draws}-${e.w2}</td><td>${e.goals1}:${e.goals2}</td></tr>`).join("");})()}</tbody></table></div>`:`<div class="empty">Немає завершених матчів між клубами.</div>`}</div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>⚽ Топ-10 клубів за голами</h2>${hofExpandBtn("clubGF")}</div>${topScored.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Клуб</th><th>Голи</th></tr></thead><tbody>${(()=>{const rs=clubRanks(topScored,v=>v.gf);return topScored.map((x,i)=>clubRow(rs[i],topScoredPrev?(topScoredPrev.get(x.id)??null):undefined,x,v=>v.gf)).join("");})()}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🥅 Антирейтинг команд за пропущеними голами</h2>${hofExpandBtn("clubGA")}</div>${topConceded.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Клуб</th><th>Пропущено</th></tr></thead><tbody>${(()=>{const rs=clubRanks(topConceded,v=>v.ga);return topConceded.map((x,i)=>clubRow(rs[i],topConcededPrev?(topConcededPrev.get(x.id)??null):undefined,x,v=>v.ga)).join("");})()}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>📈 Топ-10 клубів за різницею голів</h2>${hofExpandBtn("clubGD")}</div><div class="small muted" style="margin-bottom:10px">Різниця «забито − пропущено» за всю історію бази</div>${topClubsGD.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Клуб</th><th>РГ</th></tr></thead><tbody>${(()=>{const rs=clubRanks(topClubsGD,v=>v.gd);return topClubsGD.map((x,i)=>clubRow(rs[i],topClubsGDPrev?(topClubsGDPrev.get(x.id)??null):undefined,x,v=>(v.gd>0?"+":"")+v.gd)).join("");})()}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🟨🟥 Топ-10 найкартованіших матчів</h2>${hofExpandBtn("cardedMatches")}</div><div class="small muted" style="margin-bottom:10px">За сумою жовтих і червоних карток в одному матчі</div>${topCardedMatches.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Матч</th><th>🟨</th><th>🟥</th><th>Турнір</th></tr></thead><tbody>${(()=>{const rs=denseRanks(topCardedMatches,m=>m.score);return topCardedMatches.map((m,i)=>`<tr><td>${rankBadge(rs[i])}</td><td><span class="team-link" data-action="global-team-details" data-team="${m.team1Id}">${esc(m.team1)}</span> — <span class="team-link" data-action="global-team-details" data-team="${m.team2Id}">${esc(m.team2)}</span><div class="small muted">${m.score1}:${m.score2}</div></td><td>${m.yellow}</td><td><strong>${m.red}</strong></td><td>${esc(m.tournamentName)}<div class="small muted">${esc(m.stageLabel)}</div></td></tr>`).join("");})()}</tbody></table></div>`:`<div class="empty">Немає карток за всю історію.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>⚽ Топ-10 бомбардирів</h2>${hofExpandBtn("scorers")}</div>${topScorers.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Голи</th></tr></thead><tbody>${withRank(topScorers,topScorersPrev,v=>v.gls).map(x=>statRow("",x,"Голи",v=>v.gls)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🎯 Топ-10 асистентів</h2>${hofExpandBtn("assists")}</div>${topAssists.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Асисти</th></tr></thead><tbody>${withRank(topAssists,topAssistsPrev,v=>v.ast).map(x=>statRow("",x,"Асисти",v=>v.ast)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🧤 Топ-10 за сухими матчами</h2>${hofExpandBtn("cs")}</div>${topCS.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Сухі</th></tr></thead><tbody>${withRank(topCS,topCSPrev,v=>v.cs).map(x=>statRow("",x,"Сухі",v=>v.cs)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>⭐ Топ-10 за MVP матчу</h2>${hofExpandBtn("mvp")}</div>${mvpList.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>MVP</th></tr></thead><tbody>${withRank(mvpList,mvpPrevMap,v=>v.mvp).map(x=>`<tr><td>${rankCellHtml(x._rank,x._prevRank)}</td><td><span class="team-link" data-action="select-footballer" data-footballer="${x.footballer.id}">${esc(x.footballer.name)}</span></td><td>${esc(x.footballer.pos)}</td><td><strong>${x.mvp}</strong></td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🎁 Топ-10 за Г+А</h2>${hofExpandBtn("ga")}</div>${topGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Г+А</th></tr></thead><tbody>${withRank(topGA,topGAPrev,v=>v.gls+v.ast).map(x=>statRow("",x,"Г+А",v=>v.gls+v.ast)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>⚡ Топ-10 за результативністю за матч</h2>${hofExpandBtn("productivity")}</div><div class="small muted" style="margin-bottom:10px">(голи + асисти) / матч, серед тих, хто зіграв 5+ матчів</div>${topProductivity.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Г+А/матч</th></tr></thead><tbody>${withRank(topProductivity,topProductivityPrev,v=>(v.gls+v.ast)/v.apps).map(x=>statRow("",x,"Г+А/матч",v=>((v.gls+v.ast)/v.apps).toFixed(2))).join("")}</tbody></table></div>`:`<div class="empty">Ще немає гравців із 5+ матчами.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🏃 Топ-10 «залізних людей»</h2>${hofExpandBtn("apps")}</div><div class="small muted" style="margin-bottom:10px">Найбільше зіграного часу за всю історію бази (60 хв. = 1 год.)</div>${topApps.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Час на полі</th></tr></thead><tbody>${withRank(topApps,topAppsPrev,v=>v.min).map(x=>statRow("",x,"Час на полі",v=>fmtMinutes(v.min))).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🧤 Топ-10 за % сухих матчів</h2>${hofExpandBtn("csPct")}</div><div class="small muted" style="margin-bottom:10px">Сухі матчі / зіграні матчі, серед воротарів і захисників із 5+ матчами</div>${topCSPct.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>% сухих</th></tr></thead><tbody>${withRank(topCSPct,topCSPctPrev,v=>v.cs/v.apps).map(x=>statRow("",x,"% сухих",v=>(v.cs/v.apps*100).toFixed(1)+"%")).join("")}</tbody></table></div>`:`<div class="empty">Ще немає гравців із 5+ матчами.</div>`}</div>
  </div>
  <div class="grid grid-3 hof-grid-3" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🔥 Топ-10 за серією матчів із голом</h2>${hofExpandBtn("streakG")}</div><div class="small muted" style="margin-bottom:10px">Найдовша серія матчів поспіль, у яких гравець забивав</div>${topStreakG.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Серія</th></tr></thead><tbody>${withRank(topStreakG,topStreakGPrev,v=>v._htVal).map(x=>statRow("",x,"Серія",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🎯 Топ-10 за серією матчів із асистом</h2>${hofExpandBtn("streakA")}</div><div class="small muted" style="margin-bottom:10px">Найдовша серія матчів поспіль, у яких гравець віддавав асист</div>${topStreakA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Серія</th></tr></thead><tbody>${withRank(topStreakA,topStreakAPrev,v=>v._htVal).map(x=>statRow("",x,"Серія",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🔥 Топ-10 за серією матчів із Г+А</h2>${hofExpandBtn("streakGA")}</div><div class="small muted" style="margin-bottom:10px">Найдовша серія матчів поспіль із результативною дією (гол або асист)</div>${topStreakGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Серія</th></tr></thead><tbody>${withRank(topStreakGA,topStreakGAPrev,v=>v._htVal).map(x=>statRow("",x,"Серія",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🟨🟥 Антирейтинг дисципліни</h2>${hofExpandBtn("cards")}</div>${topCards.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>🟨</th><th>🟥</th></tr></thead><tbody>${withRank(topCards,topCardsPrev,v=>v.rc*3+v.yc).map(x=>`<tr><td>${rankCellHtml(x._rank,x._prevRank)}</td><td><span class="team-link" data-action="select-footballer" data-footballer="${x.footballer.id}">${esc(x.footballer.name)}</span></td><td>${esc(x.footballer.pos)}</td><td>${x.apps}</td><td>${x.yc}</td><td><strong>${x.rc}</strong></td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Немає карток за всю історію.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🎆 Топ-10 найрезультативніших матчів</h2>${hofExpandBtn("matches")}</div>${topMatches.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Матч</th><th>Рахунок</th><th>Голів</th><th>Турнір</th></tr></thead><tbody>${(()=>{const rs=denseRanks(topMatches,m=>m.total);return topMatches.map((m,i)=>`<tr><td>${rankBadge(rs[i])}</td><td><span class="team-link" data-action="global-team-details" data-team="${m.team1Id}">${esc(m.team1)}</span> — <span class="team-link" data-action="global-team-details" data-team="${m.team2Id}">${esc(m.team2)}</span></td><td><strong>${m.score1}:${m.score2}</strong></td><td>${m.total}</td><td>${esc(m.tournamentName)}<div class="small muted">${esc(m.stageLabel)}</div></td></tr>`).join("");})()}</tbody></table></div>`:`<div class="empty">Немає завершених матчів.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>✌️ Топ-10 дублів (голи)</h2>${hofExpandBtn("doublesG")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець забив рівно 2 голи</div>${topDoublesG.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Дублі</th></tr></thead><tbody>${withRank(topDoublesG,topDoublesGPrev,v=>v._htVal).map(x=>statRow("",x,"Дублі",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>✌️ Топ-10 дублів (асисти)</h2>${hofExpandBtn("doublesA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець віддав рівно 2 асисти</div>${topDoublesA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Дублі</th></tr></thead><tbody>${withRank(topDoublesA,topDoublesAPrev,v=>v._htVal).map(x=>statRow("",x,"Дублі",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🎩 Топ-10 хет-триків (голи)</h2>${hofExpandBtn("htG")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець забив рівно 3 голи</div>${topHatTricksG.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Хет-трики</th></tr></thead><tbody>${withRank(topHatTricksG,topHatTricksGPrev,v=>v._htVal).map(x=>statRow("",x,"Хет-трики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🎩 Топ-10 хет-триків (асисти)</h2>${hofExpandBtn("htA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець віддав рівно 3 асисти</div>${topHatTricksA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Хет-трики</th></tr></thead><tbody>${withRank(topHatTricksA,topHatTricksAPrev,v=>v._htVal).map(x=>statRow("",x,"Хет-трики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🃏 Топ-10 покерів (голи)</h2>${hofExpandBtn("pokersG")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець забив рівно 4 голи</div>${topPokersG.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Покери</th></tr></thead><tbody>${withRank(topPokersG,topPokersGPrev,v=>v._htVal).map(x=>statRow("",x,"Покери",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🃏 Топ-10 покерів (асисти)</h2>${hofExpandBtn("pokersA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець віддав рівно 4 асисти</div>${topPokersA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Покери</th></tr></thead><tbody>${withRank(topPokersA,topPokersAPrev,v=>v._htVal).map(x=>statRow("",x,"Покери",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🖐️ Топ-10 пентатриків (голи)</h2>${hofExpandBtn("pentaG")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець забив 5 і більше голів</div>${topPentaG.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Пентатрики</th></tr></thead><tbody>${withRank(topPentaG,topPentaGPrev,v=>v._htVal).map(x=>statRow("",x,"Пентатрики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🖐️ Топ-10 пентатриків (асисти)</h2>${hofExpandBtn("pentaA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, в яких гравець віддав 5 і більше асистів</div>${topPentaA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Пентатрики</th></tr></thead><tbody>${withRank(topPentaA,topPentaAPrev,v=>v._htVal).map(x=>statRow("",x,"Пентатрики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>✌️⚽🅰️ Топ-10 дублів (гол+асист)</h2>${hofExpandBtn("doublesGA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, де сума голів і асистів гравця дорівнює рівно 2</div>${topDoublesGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Дублі</th></tr></thead><tbody>${withRank(topDoublesGA,topDoublesGAPrev,v=>v._htVal).map(x=>statRow("",x,"Дублі",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🎩⚽🅰️ Топ-10 хет-триків (гол+асист)</h2>${hofExpandBtn("htGA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, де сума голів і асистів гравця дорівнює рівно 3</div>${topHatTricksGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Хет-трики</th></tr></thead><tbody>${withRank(topHatTricksGA,topHatTricksGAPrev,v=>v._htVal).map(x=>statRow("",x,"Хет-трики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>🃏⚽🅰️ Топ-10 покерів (гол+асист)</h2>${hofExpandBtn("pokersGA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, де сума голів і асистів гравця дорівнює рівно 4</div>${topPokersGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Покери</th></tr></thead><tbody>${withRank(topPokersGA,topPokersGAPrev,v=>v._htVal).map(x=>statRow("",x,"Покери",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
    <div class="card"><div class="section-head"><h2>🖐️⚽🅰️ Топ-10 пентатриків (гол+асист)</h2>${hofExpandBtn("pentaGA")}</div><div class="small muted" style="margin-bottom:10px">Матчі, де сума голів і асистів гравця дорівнює 5 і більше</div>${topPentaGA.length?`<div class="table-wrap fit"><table><thead><tr><th>#</th><th>Гравець</th><th>Поз.</th><th>Матчі</th><th>Пентатрики</th></tr></thead><tbody>${withRank(topPentaGA,topPentaGAPrev,v=>v._htVal).map(x=>statRow("",x,"Пентатрики",v=>v._htVal)).join("")}</tbody></table></div>`:`<div class="empty">Немає даних.</div>`}</div>
  </div>
  <div class="section card" style="margin-top:14px"><div class="section-head"><h2>🏅 Кращі на своїй позиції (усі часи)</h2></div>${posGroups.length?`<div class="pos-rating-grid" style="${posGridVars(posGroups.length)}">${posGroups.map(g=>{const rs=denseRanks(g.list,x=>x.avg);const prevMap=posPrevMaps?posPrevMaps[g.pos]:undefined;return `<div class="pos-rating-col"><div class="pos-rating-title" style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span>${esc(g.label)}</span>${hofExpandBtnMini("pos_"+g.pos)}</div>${g.list.map((x,i)=>`<div class="pos-rating-row"><span class="pos-rating-rank">${rankCellHtml(rs[i],prevMap?(prevMap.get(x.footballer.id)??null):undefined)}</span><span class="team-link" data-action="select-footballer" data-footballer="${x.footballer.id}">${esc(x.footballer.name)}</span><span class="pos-rating-avg">${x.avg.toFixed(1)}</span></div>`).join("")}</div>`;}).join("")}</div>`:`<div class="empty">Немає даних.</div>`}</div>
  <div class="actions" style="margin-top:10px"><label class="small muted" for="pitchSchemeSelect">Схема:</label><select id="pitchSchemeSelect">${FORMATION_SCHEME_KEYS.map(k=>`<option value="${k}" ${app.pitchScheme===k?"selected":""}>${k}</option>`).join("")}</select></div>
  <div class="pitch-card" style="margin-top:14px"><div class="pitch-head"><h3>👑 Команда за весь час</h3><span class="small muted">${esc(app.pitchScheme)} • найкращі гравці за середнім AVG за всю історію бази</span></div>${renderPitch(allTimeTeamFormation(fbStats))}</div>
  <div class="pitch-card" style="margin-top:14px"><div class="pitch-head"><h3>🗓️ Команди турнірів (архів)</h3>${tournamentsWithFootballers.length>1?`<select id="hofTournamentSelect">${tournamentsWithFootballers.map(t=>`<option value="${t.id}" ${t.id===hofTid?"selected":""}>${esc(t.name)}${t.season?` (${esc(t.season)})`:""}</option>`).join("")}</select>`:""}</div>${hofTournament?renderPitch(tournamentTeamFormation(hofTournament)):`<div class="empty">Ще немає турнірів зі статистикою гравців.</div>`}</div>`;
}

function findMatchGeneric(context,matchId,roundNumber,groupKey){
  if(context==="swiss") return getRound(roundNumber)?.matches.find(m=>m.id===matchId)||null;
  if(context==="group") return getGroup(groupKey)?.matches.find(m=>m.id===matchId)||null;
  if(context==="playoff") return currentTournament()?.playoffs.matches.find(m=>m.id===matchId)||null;
  return null;
}
function renderPstatRow(fid,stat={},isCS=false){
  const f=getFootballer(fid); if(!f) return "";
  const n=x=>Number(x||0);
  return `<div class="pstat-row" data-fid="${fid}">
    <span class="pstat-pos">${esc(f.pos||"")}</span>
    <span class="pstat-name">${esc(f.name)}</span>
    <input type="number" min="0" max="200" class="pstat-input" data-field="min" value="${stat.min??""}" placeholder="90" title="Зіграні хвилини (порожньо — 90)">
    <input type="number" min="0" max="100" step="any" class="pstat-input" data-field="avg" value="${stat.avg??""}" placeholder="—" title="Рейтинг матчу (0–100)">
    <input type="number" min="0" class="pstat-input" data-field="gls" value="${n(stat.gls)}" placeholder="0" title="Голи">
    <input type="number" min="0" class="pstat-input" data-field="ast" value="${n(stat.ast)}" placeholder="0" title="Асисти">
    <input type="number" min="0" class="pstat-input" data-field="yc" value="${n(stat.yc)}" placeholder="0" title="Жовті картки">
    <input type="number" min="0" class="pstat-input" data-field="rc" value="${n(stat.rc)}" placeholder="0" title="Червоні картки">
    <span class="pstat-cs-badge ${isCS?"active":""}" title="Сухий матч — рахується автоматично за рахунком гри">${isCS?"✓":"—"}</span>
    <button type="button" class="pstat-remove" title="Прибрати">×</button>
  </div>`;
}
function matchCleanSheetForSide(m,side){
  if(!m||m.status!=="complete") return false;
  const conceded=side===1?Number(m.score2):Number(m.score1);
  return Number.isFinite(conceded)&&conceded===0;
}
function usedFootballerIdsForMatchContext(match,side,context,roundIdentifier){
  const otherSide=side===1?2:1;
  const used=new Set((match[`playerStats${otherSide}`]||[]).map(s=>s.fid));
  if(roundIdentifier!=null){
    const t=currentTournament();
    let matches=[];
    if(context==="swiss") matches=getRound(roundIdentifier)?.matches||[];
    else if(context==="playoff") matches=t.playoffs.matches.filter(m=>m.roundKey===roundIdentifier);
    else if(context==="group") matches=t.groups.flatMap(gr=>gr.matches).filter(m=>m.tour===roundIdentifier);
    matches.forEach(m=>{ if(m.id===match.id) return; [1,2].forEach(s=>(m[`playerStats${s}`]||[]).forEach(x=>used.add(x.fid))); });
  }
  return used;
}
function renderPlayerStatsBlock(match,side,opts){
  const teamId=match[`team${side}`]; const team=getTeam(teamId); if(!team) return "";
  const arr=match[`playerStats${side}`]||[];
  const isCS=matchCleanSheetForSide(match,side);
  const roundIdentifier=(opts.context==="swiss"||opts.context==="group")?opts.roundNumber:(opts.context==="playoff"?match.roundKey:null);
  const usedElsewhere=usedFootballerIdsForMatchContext(match,side,opts.context,roundIdentifier);
  /* Список «обрати футболіста» (тисячі рядків × 64 команди раунду) будується лише коли блок відкривають —
     інакше екран раунду будувався секунди (на телефоні — довше). Відкритий одразу блок — будується одразу. */
  const optionsHtml=()=>{
    const hints=recentFootballerIdsForTeam(teamId).filter(fid=>!arr.some(s=>s.fid===fid)&&!usedElsewhere.has(fid));
    const hintSet=new Set(hints);
    const others=app.database.footballers.filter(f=>!hintSet.has(f.id)&&!arr.some(s=>s.fid===f.id)&&!usedElsewhere.has(f.id)).sort((a,b)=>a.name.localeCompare(b.name,"uk"));
    return `${hints.length?`<optgroup label="Нещодавно грав(ла) за ${esc(team.name)}">${hints.map(fid=>{const f=getFootballer(fid);return `<option value="${fid}">${esc(f.name)} (${esc(f.pos)})</option>`;}).join("")}</optgroup>`:""}
          ${others.length?`<optgroup label="Усі футболісти">${others.map(f=>`<option value="${f.id}">${esc(f.name)} (${esc(f.pos)})</option>`).join("")}</optgroup>`:""}`;
  };
  const lazyKey=`${match.id}_${side}`;
  if(!arr.length) PSTAT_LAZY_OPTIONS.set(lazyKey,optionsHtml);
  const initialRows=arr.map(s=>renderPstatRow(s.fid,s,isCS)).join("");
  return `<details class="pstat-details" ${arr.length?"open":""}>
    <summary>🧑 Статистика гравців — ${esc(team.name)}</summary>
    <div class="pstat-wrap" data-match="${match.id}" data-side="${side}" data-cs="${isCS?"1":"0"}">
      <div class="pstat-row pstat-grid-head"><span>Поз.</span><span>Ім'я</span><span title="Хвилини">ХВ</span><span>AVG</span><span>GLS</span><span>AST</span><span>🟨</span><span>🟥</span><span>CS</span><span></span></div>
      <div class="pstat-rows" id="pstatRows_${match.id}_${side}">${initialRows}</div>
      <div class="pstat-add">
        <select class="pstat-select-existing" ${arr.length?"":`data-lazy="${lazyKey}"`}>
          <option value="">— обрати футболіста —</option>
          ${arr.length?optionsHtml():""}
        </select>
        <button type="button" class="btn btn-small" data-action="pstat-add-existing" data-match="${match.id}" data-side="${side}" data-context="${opts.context}" ${opts.roundNumber!=null?`data-round="${opts.roundNumber}"`:""} ${opts.groupKey?`data-group="${escAttr(opts.groupKey)}"`:""}>Додати</button>
        <span class="muted small">або нове ім'я:</span>
        <input type="text" class="pstat-new-name" placeholder="Ім'я">
        <select class="pstat-new-pos">${FB_POSITIONS.map(p=>`<option value="${p}">${p}</option>`).join("")}</select>
        <button type="button" class="btn btn-small btn-success" data-action="pstat-add-new" data-match="${match.id}" data-side="${side}" data-context="${opts.context}" ${opts.roundNumber!=null?`data-round="${opts.roundNumber}"`:""} ${opts.groupKey?`data-group="${escAttr(opts.groupKey)}"`:""}>+ Створити і додати</button>
      </div>
      <p class="small muted" style="margin:4px 0 0">CS проставляється автоматично, якщо команда не пропустила голів у цьому матчі.</p>
      <details class="pstat-bulk">
        <summary>📋 Вставити текстом (швидке масове заповнення)</summary>
        <p class="small muted" style="margin:6px 0">По одному гравцю на рядок — той самий порядок колонок, що в аркуші «Гравці» звіту (tournament.xlsx): <strong>ID, Гравець, Позиція, Команда, Хвилини, AVG, Гол, Асист, Жовта, Червона</strong>. Найпростіше — виділити рядки в Excel і вставити сюди (MVP і OVR у кінці ігноруються, рядок заголовків пропускається). Розділювач — таб, кома або 2+ пробіли. ID, Позиція і Команда необов'язкові; новий гравець без позиції створюється як ST.</p>
        <textarea class="pstat-bulk-input" rows="5" placeholder="256630&#9;Florian Wirtz&#9;CAM&#9;Liverpool&#9;90&#9;100&#9;4&#9;0&#9;0&#9;0&#10;227127&#9;Álex Remiro&#9;GK&#9;Real Sociedad&#9;90&#9;60&#9;0&#9;0&#9;0&#9;0"></textarea>
        <div class="actions" style="margin-top:6px">
          <button type="button" class="btn btn-small btn-success" data-action="pstat-bulk-parse" data-match="${match.id}" data-side="${side}" data-context="${opts.context}" ${opts.roundNumber!=null?`data-round="${opts.roundNumber}"`:""} ${opts.groupKey?`data-group="${escAttr(opts.groupKey)}"`:""}>Розпарсити і додати рядки</button>
        </div>
      </details>
      <button type="button" class="btn btn-small btn-secondary" data-action="save-pstats" data-match="${match.id}" data-side="${side}" data-context="${opts.context}" ${opts.roundNumber!=null?`data-round="${opts.roundNumber}"`:""} ${opts.groupKey?`data-group="${escAttr(opts.groupKey)}"`:""}>💾 Зберегти статистику гравців</button>
    </div>
  </details>`;
}
const PSTAT_LAZY_OPTIONS=new Map();
function pstatFillLazy(scope){
  (scope||document).querySelectorAll("select.pstat-select-existing[data-lazy]").forEach(sel=>{
    const make=PSTAT_LAZY_OPTIONS.get(sel.dataset.lazy); sel.removeAttribute("data-lazy");
    if(make) sel.insertAdjacentHTML("beforeend",make());
  });
}
document.addEventListener("toggle",e=>{ const d=e.target; if(d&&d.matches&&d.matches("details.pstat-details")&&d.open) pstatFillLazy(d); },true);
document.addEventListener("focusin",e=>{ const t=e.target; if(t&&t.matches&&t.matches("select.pstat-select-existing[data-lazy]")) pstatFillLazy(t.closest(".pstat-wrap")); },true);
function renderPlayerStatsPanel(match,opts){ return `<div class="pstat-panel">${renderPlayerStatsBlock(match,1,opts)}${renderPlayerStatsBlock(match,2,opts)}</div>`; }
function wireRemoveButtons(scope){ scope.querySelectorAll(".pstat-remove").forEach(btn=>{btn.onclick=()=>btn.closest(".pstat-row")?.remove();}); }
function addPstatRowChecked(el,fid){
  const wrap=document.querySelector(`.pstat-wrap[data-match="${el.dataset.match}"][data-side="${el.dataset.side}"]`); if(!wrap) return;
  const context=el.dataset.context,side=Number(el.dataset.side);
  const match=findMatchGeneric(context,el.dataset.match,el.dataset.round?Number(el.dataset.round):null,el.dataset.group||null);
  const roundIdentifier=(context==="swiss"||context==="group")?(el.dataset.round?Number(el.dataset.round):null):(context==="playoff"?match?.roundKey:null);
  const conflict=match?findFootballerConflict(fid,match,side,context,roundIdentifier):null;
  if(conflict){
    const t1=getTeam(conflict.team1)?.name||"—",t2=getTeam(conflict.team2)?.name||"—";
    throw new Error(`${footballerName(fid)} уже бере участь у матчі ${t1} — ${t2} цього раунду (за іншу команду або в іншому матчі). Один футболіст не може грати два матчі — чи за дві команди в одному матчі — в межах одного раунду.`);
  }
  addPstatRow(wrap,fid,match?matchCleanSheetForSide(match,side):false);
}
function addPstatRow(wrap,fid,isCS=false,stat={}){
  const rowsEl=wrap.querySelector(".pstat-rows");
  if(rowsEl.querySelector(`.pstat-row[data-fid="${fid}"]`)){toast("Цей футболіст уже в списку","info");return;}
  rowsEl.insertAdjacentHTML("beforeend",renderPstatRow(fid,stat,isCS));
  wireRemoveButtons(rowsEl);
}
/* Розбирає один рядок швидкої вставки. Формат — як аркуш «Гравці» звіту tournament.xlsx:
     ID, Гравець, Позиція, Команда, Хвилини, AVG, Гол, Асист, Жовта, Червона  (MVP, OVR — ігноруються)
   Розділювач — таб (вставка з Excel), кома або 2+ пробіли. ID і Команда необов'язкові;
   код позиції (ST/CB/…) у будь-якій текстовій колонці теж розпізнається. Зайві колонки в кінці
   (наприклад MVP) ігноруються. AVG у шкалі 0–100; якщо вставлено 0–10 (6.4) — множиться на 10.
   Рядок заголовків повертає {header:true}. */
function parsePstatBulkLine(line){
  line=line.replace(/\u00a0/g," ");
  let parts=line.includes("\t")?line.split("\t"):(line.includes(",")?line.split(","):line.split(/\s{2,}/));
  parts=parts.map(p=>p.trim());
  const isNum=v=>v!==""&&Number.isFinite(Number(String(v).replace(",",".")));
  if(!parts.some(isNum)) return /гравець|player|ім'я|name/i.test(line)?{header:true}:null;
  let pid=null,pos=null;
  if(/^\d{3,}$/.test(parts[0])&&parts.length>2){ pid=parts[0]; parts=parts.slice(1); }
  const texts=[]; let k=0;
  const isText=v=>v!=null&&v!==""&&!isNum(v);
  while(k<parts.length&&(isText(parts[k])||(parts[k]===""&&isText(parts[k+1])))){   // порожня клітинка між текстами (напр. без позиції)
    if(parts[k]===""){ k++; continue; }
    const up=parts[k].toUpperCase();
    if(!pos&&FB_POSITIONS.includes(up)) pos=up; else texts.push(parts[k]);
    k++;
  }
  const name=(texts[0]||"").trim(); if(!name) return null;
  let rest=parts.slice(k);
  /* порожні «Позиція»/«Команда» перед хвилинами: текстових колонок має бути 3 (Гравець, Позиція, Команда) */
  let have=texts.length+(pos?1:0);
  while(have<3&&rest[0]===""){ rest=rest.slice(1); have++; }
  const num=v=>{ const t=(v??"").toString().trim().replace(",","."); if(t==="") return null; const n=Number(t); return Number.isFinite(n)?n:null; };
  const clean=v=>(v==null||v<0)?0:v;
  const [min,avgRaw,gls,ast,yc,rc]=[0,1,2,3,4,5].map(x=>num(rest[x]));
  let avg=avgRaw;
  if(avg!=null&&avg>0&&avg<=10) avg=Math.round(avg*100)/10;
  if(avg!=null&&(avg<0||avg>100)) avg=null;
  return {name,team:texts[1]||"",pos,pid,min:min==null?null:clean(min),avg,gls:clean(gls),ast:clean(ast),yc:clean(yc),rc:clean(rc)};
}
async function pstatBulkParseAndAdd(el){
  const wrap=document.querySelector(`.pstat-wrap[data-match="${el.dataset.match}"][data-side="${el.dataset.side}"]`); if(!wrap) return;
  const textarea=wrap.querySelector(".pstat-bulk-input");
  const raw=(textarea?.value||"").trim();
  if(!raw){toast("Встав текст зі статистикою гравців перед розбором.","error");return;}
  const context=el.dataset.context,side=Number(el.dataset.side);
  const match=findMatchGeneric(context,el.dataset.match,el.dataset.round?Number(el.dataset.round):null,el.dataset.group||null);
  const roundIdentifier=(context==="swiss"||context==="group")?(el.dataset.round?Number(el.dataset.round):null):(context==="playoff"?match?.roundKey:null);
  const isCS=match?matchCleanSheetForSide(match,side):false;
  const lines=raw.split("\n").map(l=>l.trim()).filter(Boolean);
  let added=0,skipped=[],created=[];
  const seenInBatch=new Set();
  lines.forEach(line=>{
    const parsed=parsePstatBulkLine(line);
    if(parsed&&parsed.header) return;
    if(!parsed){skipped.push(`«${line}» — не вдалось розпізнати рядок`);return;}
    let f=parsed.pid?app.database.footballers.find(x=>String(x.fifaId||"")===parsed.pid)||null:null;
    if(!f) f=typeof findFootballerByName==="function"?findFootballerByName(parsed.name,parsed.pid):app.database.footballers.find(x=>x.name.toLowerCase()===parsed.name.toLowerCase());
    if(!f&&window.fbNames&&match){ const r=fbNames.resolve(parsed.name,getTeam(side===1?match.team1:match.team2)?.name,parsed.pos,null,parsed.pid,tournamentTeamType(currentTournament())==="national"); if(r.how==="auto"){ f=r.f; fbNames.addAlias(f,r.alias); } }
    if(!f){
      f=parsed.pid&&window.fbNames?fbNames.getOrCreate(parsed.name,parsed.pos||"ST",parsed.pid):getOrCreateFootballer(parsed.name,parsed.pos||"ST");
      if(!parsed.pos) created.push(f.name);
    }
    if(parsed.pid&&!f.fifaId) f.fifaId=parsed.pid;
    if(f.name!==parsed.name&&window.fbNames) fbNames.addAlias(f,parsed.name);
    if(seenInBatch.has(f.id)){skipped.push(`${f.name} — вже доданий цим же вставленням`);return;}
    if(wrap.querySelector(`.pstat-row[data-fid="${f.id}"]`)){skipped.push(`${f.name} — вже є в списку цієї команди`);return;}
    const conflict=match?findFootballerConflict(f.id,match,side,context,roundIdentifier):null;
    if(conflict){
      const t1=getTeam(conflict.team1)?.name||"—",t2=getTeam(conflict.team2)?.name||"—";
      skipped.push(`${f.name} — вже бере участь у матчі ${t1} — ${t2} цього раунду`);
      return;
    }
    seenInBatch.add(f.id);
    addPstatRow(wrap,f.id,isCS,{min:parsed.min,gls:parsed.gls,ast:parsed.ast,yc:parsed.yc,rc:parsed.rc,avg:parsed.avg});
    added++;
  });
  if(textarea) textarea.value="";
  if(added) await persist();
  if(added&&!skipped.length) toast(`Додано гравців: ${added}`,"success");
  else if(added&&skipped.length) toast(`Додано: ${added}. Пропущено: ${skipped.length} — ${skipped.slice(0,3).join("; ")}${skipped.length>3?"…":""}`,"info");
  else toast(`Нічого не додано. ${skipped.slice(0,3).join("; ")}${skipped.length>3?"…":""}`,"error");
  if(created.length) toast(`Нові гравці без позиції (поставлено ST — виправ у картці гравця): ${created.slice(0,5).join(", ")}${created.length>5?` та ще ${created.length-5}`:""}`,"info");
}
function readPstatRows(wrap){
  return [...wrap.querySelectorAll(".pstat-rows .pstat-row")].map(row=>{
    const fid=row.dataset.fid;
    const num=sel=>{const v=row.querySelector(sel)?.value; return v===""||v===undefined?0:Number(v);};
    const avgEl=row.querySelector('[data-field="avg"]'); let avg=avgEl.value===""?null:Number(avgEl.value);
    if(avg!=null&&(Number.isNaN(avg)||avg<0||avg>100)) throw new Error(`Рейтинг (AVG) для ${footballerName(fid)} має бути від 0 до 100.`);
    const minEl=row.querySelector('[data-field="min"]'); let min=!minEl||minEl.value===""?null:Number(minEl.value);
    if(min!=null&&(Number.isNaN(min)||min<0||min>200)) throw new Error(`Хвилини для ${footballerName(fid)} мають бути від 0 до 200.`);
    const out={fid,gls:num('[data-field="gls"]'),ast:num('[data-field="ast"]'),yc:num('[data-field="yc"]'),rc:num('[data-field="rc"]'),avg};
    if(min!=null) out.min=min;
    return out;
  });
}
function findFootballerConflict(fid,match,side,context,roundIdentifier){
  const otherSide=side===1?2:1;
  if((match[`playerStats${otherSide}`]||[]).some(s=>s.fid===fid)) return match;
  if(roundIdentifier==null) return null;
  const t=currentTournament(); if(!t) return null;
  let matches;
  if(context==="swiss") matches=getRound(roundIdentifier)?.matches||[];
  else if(context==="playoff") matches=t.playoffs.matches.filter(m=>m.roundKey===roundIdentifier);
  else if(context==="group") matches=t.groups.flatMap(gr=>gr.matches).filter(m=>m.tour===roundIdentifier);
  else return null;
  for(const m of matches){
    if(m.id===match.id) continue;
    for(const s of [1,2]) if((m[`playerStats${s}`]||[]).some(x=>x.fid===fid)) return m;
  }
  return null;
}
async function savePstats(el){
  const wrap=document.querySelector(`.pstat-wrap[data-match="${el.dataset.match}"][data-side="${el.dataset.side}"]`); if(!wrap) return;
  const list=readPstatRows(wrap);
  const context=el.dataset.context,side=Number(el.dataset.side);
  const match=findMatchGeneric(context,el.dataset.match,el.dataset.round?Number(el.dataset.round):null,el.dataset.group||null);
  if(!match) throw new Error("Матч не знайдено.");
  const roundIdentifier=(context==="swiss"||context==="group")?(el.dataset.round?Number(el.dataset.round):null):(context==="playoff"?match.roundKey:null);
  for(const row of list){
    const conflict=findFootballerConflict(row.fid,match,side,context,roundIdentifier);
    if(conflict){
      const t1=getTeam(conflict.team1)?.name||"—",t2=getTeam(conflict.team2)?.name||"—";
      throw new Error(`${footballerName(row.fid)} уже бере участь у матчі ${t1} — ${t2} цього раунду (за іншу команду або в іншому матчі). Один футболіст не може грати два матчі — чи за дві команди в одному матчі — в межах одного раунду.`);
    }
  }
  match[`playerStats${el.dataset.side}`]=list;
  syncCardsFromPlayerStats(match);
  if(context==="group"){ const gg=getGroup(el.dataset.group); if(gg&&fairPlayEnabled(currentTournament())) finalizeGroupIfComplete(gg); }
  await persist();
  if(context==="group") renderAfterGroupChange(el.dataset.group); else render();
  toast("Статистику гравців збережено","success");
}
function fbSortIndicator(key){if(app.fbSort!==key)return"";return app.fbSortDir==="asc"?" ▲":" ▼";}
function computeFilteredFootballerRows(){
  const stats=allFootballerStats();
  const sortKey=app.fbSort||"avg",dir=app.fbSortDir||"desc";
  const sorted=stats.slice().sort((a,b)=>{let diff;if(sortKey==="name")diff=a.name.localeCompare(b.name,"uk",{sensitivity:"base"});else diff=(b[sortKey]??0)-(a[sortKey]??0);return dir==="asc"?-diff:diff;});
  const posFilter=app.fbPosFilter||"";
  const searchQuery=(app.fbSearchQuery||"").trim().toLowerCase();
  const byPos=posFilter?sorted.filter(r=>r.pos===posFilter):sorted;
  const filtered=searchQuery?byPos.filter(r=>r.name.toLowerCase().includes(searchQuery)):byPos;
  return {filtered,posFilter,searchQuery};
}
function footballerRowHtml(r,i){
  return `<tr><td>${i+1}</td><td><span class="team-link" data-action="select-footballer" data-footballer="${r.id}">${esc(r.name)}</span></td><td>${esc(r.pos)}</td><td>${r.apps}</td><td>${r.gls}</td><td>${r.ast}</td><td>${r.cs}</td><td>${r.yc}</td><td>${r.rc}</td><td><strong>${r.avg?r.avg.toFixed(1):"—"}</strong></td><td class="small muted">${r.teams.map(esc).join(", ")||"—"}</td><td><button class="btn btn-secondary btn-small" data-action="delete-footballer" data-footballer="${r.id}">✕</button></td></tr>`;
}
function footballerFilterCountText(){
  const {filtered,posFilter,searchQuery}=computeFilteredFootballerRows();
  if(!posFilter&&!searchQuery) return "";
  return `${filtered.length} футболіст(ів)${posFilter?` на позиції ${esc(posFilter)}`:""}${searchQuery?` за запитом «${esc(app.fbSearchQuery)}»`:""}`;
}
function renderFootballerTableBody(){
  const {filtered,posFilter,searchQuery}=computeFilteredFootballerRows();
  if(filtered.length) return filtered.map((r,i)=>footballerRowHtml(r,i)).join("");
  if(posFilter||searchQuery) return `<tr><td colspan="11" class="empty">Нічого не знайдено${posFilter?` на позиції ${esc(posFilter)}`:""}${searchQuery?` за запитом «${esc(searchQuery)}»`:""}.</td></tr>`;
  return `<tr><td colspan="11" class="empty">Ще немає футболістів. Додай першого вище.</td></tr>`;
}
function renderFootballers(){
  if(app.selectedFootballerId && getFootballer(app.selectedFootballerId)) return renderFootballerDetail(app.selectedFootballerId);
  const {filtered,posFilter,searchQuery}=computeFilteredFootballerRows();
  const aw=tournamentAwards();
  const roundAwards=roundPlayerOfRoundList();
  const tournamentFormation=tournamentTeamFormation();
  const roundTof=roundTeamFormation(app.tofRound);
  const awardCard=(icon,label,x,extra)=>`<div class="card">${x?`<div class="card-title">${icon} ${label}</div><div class="metric blue"><span class="team-link" data-action="select-footballer" data-footballer="${x.id}">${esc(x.name)}</span></div><div class="metric-sub">${esc(x.pos)} • ${extra(x)}</div>`:`<div class="card-title">${icon} ${label}</div><div class="empty">—</div>`}</div>`;
  return `<div class="page-head"><div><h1>Футболісти</h1><p>Глобальний список віртуальних футболістів — не прив'язаний до команди. Якщо гравець за турнір змінив команду, його статистика все одно підсумовується разом. Додається прямо у формі рахунку матчу («🧑 Статистика гравців»). Клікни на ім'я, щоб побачити повну статистику за всіма турнірами.</p></div><div class="actions"><input id="newFootballerName" type="text" placeholder="Ім'я футболіста" class="search"><select id="newFootballerPos">${FB_POSITIONS.map(p=>`<option value="${p}">${p}</option>`).join("")}</select><button class="btn btn-success" data-action="add-footballer">+ Додати футболіста</button></div></div>
  <div class="section grid grid-3">
    ${awardCard("⚽","Кращий бомбардир",aw.topScorer,x=>`${x.gls} голів`)}
    ${awardCard("🎯","Кращий асистент",aw.topAssist,x=>`${x.ast} асистів`)}
    ${awardCard("⚡","Найкращий за Г+П",aw.topGA,x=>`${x.gls+x.ast} Г+П (${x.gls} г. + ${x.ast} а.)`)}
    ${awardCard("🧤","Кращий воротар",aw.bestGK,x=>`${x.cs} сухих матчів`)}
    ${awardCard("🛡","Кращий захисник",aw.bestDef,x=>`${x.cs} сухих, ${x.avg.toFixed(1)} AVG`)}
    ${awardCard("🏆","Гравець турніру",aw.potm,x=>`${x.avg.toFixed(1)} AVG, ${x.apps} матчів`)}
  </div>
  <div class="actions" style="margin-top:10px"><label class="small muted" for="pitchSchemeSelect">Схема:</label><select id="pitchSchemeSelect">${FORMATION_SCHEME_KEYS.map(k=>`<option value="${k}" ${app.pitchScheme===k?"selected":""}>${k}</option>`).join("")}</select><button type="button" class="btn btn-secondary btn-small" data-action="scorers-race">🏁 Гонка бомбардирів</button><button type="button" class="btn btn-secondary btn-small" data-action="anti-team" title="Найгірші гравці турніру на кожній позиції (мін. 5 матчів)">🤡 Анти-команда турніру</button></div>
  <div class="section grid grid-2" style="margin-top:14px">
    <div class="pitch-card">
      <div class="pitch-head"><h3>🏆 Команда турніру</h3><span class="small muted">${esc(app.pitchScheme)} • за середнім AVG</span></div>
      ${renderPitch(tournamentFormation)}
    </div>
    <div class="pitch-card">
      <div class="pitch-head"><h3>🌟 Команда раунду</h3>${roundTof.opts.length?`<select id="tofRoundSelect">${roundTof.opts.map(o=>`<option value="${o.key}" ${roundTof.opt&&roundTof.opt.key===o.key?"selected":""}>${esc(o.label)}</option>`).join("")}</select>`:""}</div>
      ${roundTof.formation?renderPitch(roundTof.formation):`<div class="empty">Ще немає завершених раундів зі статистикою гравців.</div>`}
    </div>
  </div>
  <div class="section card" style="margin-top:14px">
    <div class="card-title">🌟 Гравець раунду</div>
    <p class="small muted" style="margin-top:4px">Футболіст з найвищим рейтингом матчу (AVG) у кожному турі групового етапу та раунді (швейцарка, плей-офф) поточного турніру.</p>
    <div class="table-wrap" style="margin-top:8px"><table class="ranking-table"><thead><tr><th>Раунд / тур</th><th>Футболіст</th><th>Клуб</th><th>AVG</th></tr></thead><tbody>${roundAwards.length?roundAwards.map(r=>`<tr><td>${esc(r.roundLabel)}</td><td><span class="team-link" data-action="select-footballer" data-footballer="${r.fid}">${esc(r.name)}</span></td><td>${esc(r.teamName)}</td><td><strong>${r.avg.toFixed(1)}</strong></td></tr>`).join(""):`<tr><td colspan="4" class="empty">Ще немає завершених раундів зі статистикою гравців.</td></tr>`}</tbody></table></div>
  </div>
  <div class="section card" style="margin-top:14px">
    <div class="actions" style="margin-bottom:10px"><input id="fbNameSearch" type="search" placeholder="🔍 Пошук за ім'ям…" value="${escAttr(app.fbSearchQuery||"")}" style="max-width:220px"><label class="small muted" for="fbPosFilter">Позиція:</label><select id="fbPosFilter"><option value="">Усі позиції</option>${FB_POSITIONS.map(p=>`<option value="${p}" ${posFilter===p?"selected":""}>${p}</option>`).join("")}</select>${(posFilter||searchQuery)?`<span class="small muted" id="fbFilterCount">${footballerFilterCountText()}</span>`:`<span class="small muted" id="fbFilterCount"></span>`}</div>
    <div class="table-wrap"><table class="ranking-table"><thead><tr><th>#</th><th class="sortable" data-sort-key="name" data-sort-scope="footballers">Ім'я${fbSortIndicator("name")}</th><th>Поз.</th><th class="sortable" data-sort-key="apps" data-sort-scope="footballers">APP${fbSortIndicator("apps")}</th><th class="sortable" data-sort-key="gls" data-sort-scope="footballers">GLS${fbSortIndicator("gls")}</th><th class="sortable" data-sort-key="ast" data-sort-scope="footballers">AST${fbSortIndicator("ast")}</th><th class="sortable" data-sort-key="cs" data-sort-scope="footballers">CS${fbSortIndicator("cs")}</th><th class="sortable" data-sort-key="yc" data-sort-scope="footballers">🟨${fbSortIndicator("yc")}</th><th class="sortable" data-sort-key="rc" data-sort-scope="footballers">🟥${fbSortIndicator("rc")}</th><th class="sortable" data-sort-key="avg" data-sort-scope="footballers">AVG${fbSortIndicator("avg")}</th><th>Команди</th><th></th></tr></thead><tbody id="footballersTableBody">${renderFootballerTableBody()}</tbody></table></div>
  </div>`;
}
function renderFootballerDetail(fid){
  const filterTid=app.fbDetailTournamentId||"";
  const s=computeFootballerStats(fid,filterTid||null);
  const timeline=footballerMatchTimeline(fid,filterTid||null);
  const playedTournaments=footballerTournamentIds(fid).map(id=>app.database.tournaments.find(t=>t.id===id)).filter(Boolean);
  const rival=positionalRivalFor(fid,s);
  const titles=footballerTitles(fid);
  const awards=footballerAwardStatus(fid);
  const roundAwards=footballerRoundAwardCount(fid);
  const mvp=footballerMvpMatchCount(fid);
  const totCount=footballerTeamOfTournamentCount(fid);
  const torCount=footballerTeamOfRoundCount(fid);
  return `<div class="page-head"><div><h1>${esc(s.footballer.name)}</h1><p>${esc(s.footballer.pos)} • статистика ${filterTid?`за турніром «${esc(app.database.tournaments.find(t=>t.id===filterTid)?.name||"")}»`:"за всіма турнірами"} (${s.apps} матч(ів)).</p></div><div class="actions">${playedTournaments.length>1?`<select id="fbDetailTournamentSelect"><option value="">Усі турніри</option>${playedTournaments.map(t=>`<option value="${t.id}" ${filterTid===t.id?"selected":""}>${esc(t.name)}${t.season?` (${esc(t.season)})`:""}</option>`).join("")}</select>`:""}<button class="btn btn-secondary" data-action="back-to-footballers">← Усі футболісти</button></div></div>
  <div class="section card" style="margin-top:0 0 14px 0"><div class="card-title">📈 Динаміка форми (AVG)</div>${renderAvgTimelineChart(timeline)}</div>
  <div class="grid grid-4">
    <div class="card"><div class="card-title">Матчів</div><div class="metric blue">${s.apps}</div></div>
    <div class="card"><div class="card-title">Голи / Асисти</div><div class="metric green">${s.gls} / ${s.ast}</div></div>
    <div class="card"><div class="card-title">🟨 Жовті / 🟥 Червоні</div><div class="metric">${s.yc} / ${s.rc}</div></div>
    <div class="card"><div class="card-title">Середній рейтинг матчу</div><div class="metric">${s.avg?s.avg.toFixed(1):"—"}</div><div class="metric-sub">${s.cs} сухих матчів</div></div>
  </div>
  <div class="grid grid-4" style="margin-top:14px">
    <div class="card"><div class="card-title">В / Н / П</div><div class="metric">${s.wins} / ${s.draws} / ${s.losses}</div><div class="metric-sub">Win rate ${s.winRate.toFixed(1)}%</div></div>
    <div class="card"><div class="card-title">Голів за матч</div><div class="metric">${s.avgGoalsPerMatch.toFixed(2)}</div></div>
    <div class="card"><div class="card-title">Асистів за матч</div><div class="metric">${s.avgAssistsPerMatch.toFixed(2)}</div></div>
    <div class="card"><div class="card-title">Клуб з найбільшою кількістю матчів</div><div class="metric">${s.topClub?esc(s.topClub.name):"—"}</div>${s.topClub?`<div class="small muted" style="margin-top:6px">${s.topClub.count} матч(ів)</div>`:""}${s.topNational?`<div class="small" style="margin-top:6px">🏳️ Збірна: <strong>${esc(s.topNational.name)}</strong> · ${s.topNational.count} матч(ів)</div>`:""}</div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="card-title">⚡ Коефіцієнт результативності</div><div class="metric green">${s.apps?((s.gls+s.ast)/s.apps).toFixed(2):"0.00"}</div><div class="metric-sub">(голи + асисти) за матч</div></div>
    <div class="card"><div class="card-title">Г+А сумарно</div><div class="metric">${s.gls+s.ast}</div></div>
  </div>
  <div class="grid grid-3" style="margin-top:14px">
    <div class="card"><div class="card-title">🥊 Суперник по позиції</div><div class="metric">${rival?esc(rival.name):"—"}</div>${rival?`<div class="small muted" style="margin-top:6px">AVG ${rival.avg.toFixed(1)} • ${rival.apps} матч(ів)</div>`:`<div class="small muted" style="margin-top:6px">Немає інших футболістів на цій позиції</div>`}</div>
    <div class="card"><div class="card-title">Найчастіший суперник-футболіст</div><div class="metric">${s.topOppFootballer?`<span class="team-link" data-action="select-footballer" data-footballer="${s.topOppFootballer.id}">${esc(s.topOppFootballer.name)}</span>`:"—"}</div>${s.topOppFootballer?`<div class="small muted" style="margin-top:6px">${s.topOppFootballer.count} матч(ів) один проти одного</div>`:""}</div>
    <div class="card"><div class="card-title">Клуб-суперник</div><div class="metric">${s.topOppClub?esc(s.topOppClub.name):"—"}</div>${s.topOppClub?`<div class="small muted" style="margin-top:6px">${s.topOppClub.count} матч(ів) проти</div>`:""}</div>
  </div>
  <div class="grid grid-4" style="margin-top:14px">
    <div class="card"><div class="card-title">🏆 Виграних титулів</div><div class="metric green">${titles.length}</div>${titles.length?`<div class="small muted" style="margin-top:6px">${titles.map(x=>`${esc(x.teamName)} (${esc(x.tournamentName)})`).join(", ")}</div>`:`<div class="small muted" style="margin-top:6px">Ще жодного титулу</div>`}</div>
    <div class="card"><div class="card-title">🌟 Гравець раунду</div><div class="metric green">${roundAwards.count}</div>${roundAwards.count?`<div class="small muted" style="margin-top:6px">${roundAwards.wins.join(", ")}</div>`:`<div class="small muted" style="margin-top:6px">Ще жодного разу</div>`}</div>
    <div class="card"><div class="card-title">Клуб, якому найчастіше вигравав</div><div class="metric green">${s.topWinClub?esc(s.topWinClub.name):"—"}</div>${s.topWinClub?`<div class="small muted" style="margin-top:6px">${s.topWinClub.count} перемог(и)</div>`:""}</div>
    <div class="card"><div class="card-title">Клуб, якому найчастіше програвав</div><div class="metric red">${s.topLossClub?esc(s.topLossClub.name):"—"}</div>${s.topLossClub?`<div class="small muted" style="margin-top:6px">${s.topLossClub.count} поразк(и)</div>`:""}</div>
  </div>
  <div class="grid grid-3" style="margin-top:14px">
    <div class="card"><div class="card-title">⭐ MVP матчу</div><div class="metric green">${mvp.count}</div>${mvp.count?`<div class="small muted" style="margin-top:6px">${mvp.list.map(esc).join(", ")}</div>`:`<div class="small muted" style="margin-top:6px">Ще жодного разу</div>`}</div>
    <div class="card"><div class="card-title">🏆 Потрапляв у «Команду турніру»</div><div class="metric green">${totCount.count}</div>${totCount.count?`<div class="small muted" style="margin-top:6px">${totCount.list.map(esc).join(", ")}</div>`:`<div class="small muted" style="margin-top:6px">Ще жодного разу</div>`}</div>
    <div class="card"><div class="card-title">🌟 Потрапляв у «Команду раунду»</div><div class="metric green">${torCount.count}</div>${torCount.count?`<div class="small muted" style="margin-top:6px">${torCount.list.map(esc).join(", ")}</div>`:`<div class="small muted" style="margin-top:6px">Ще жодного разу</div>`}</div>
  </div>
  <div class="section card" style="margin-top:14px"><div class="card-title">Індивідуальні нагороди</div><p class="small muted" style="margin-top:4px">Якщо нагороду не виграно жодного разу — показане місце в рейтингу цієї номінації в тому турнірі, де результат найкращий.</p><div class="grid grid-3" style="margin-top:8px">${awards.map(a=>`<div class="card"><div class="card-title">${a.icon} ${a.label}</div>${a.wins.length?`<div class="metric green">🏆 ×${a.wins.length}</div><div class="small muted" style="margin-top:6px">${a.wins.map(esc).join(", ")}</div>`:a.bestRank?`<div class="metric">#${a.bestRank}</div><div class="small muted" style="margin-top:6px">${esc(a.bestRankTournament)}</div>`:`<div class="empty">—</div>`}</div>`).join("")}</div></div>
  ${renderRecordsProfileSection("footballer",fid)}
  ${renderFootballerTransfers(fid,filterTid||null)}
  ${renderFootballerNational(fid,filterTid||null)}
  <div class="section card" style="margin-top:14px"><div class="card-title">Статистика по клубах</div><div class="small muted" style="margin-top:4px">Клуби подано в порядку переходів: від першого до останнього.</div><div class="table-wrap" style="margin-top:8px"><table class="ranking-table"><thead><tr><th>Клуб</th><th>Матчів</th><th>Голи</th><th>Асисти</th><th>CS</th><th>🟨</th><th>🟥</th><th>AVG</th><th>В/Н/П</th></tr></thead><tbody>${s.clubs.length?s.clubs.map(c=>`<tr><td>${esc(c.name)}</td><td>${c.apps}</td><td>${c.gls}</td><td>${c.ast}</td><td>${c.cs}</td><td>${c.yc}</td><td>${c.rc}</td><td>${c.avg?c.avg.toFixed(1):"—"}</td><td>${c.wins}/${c.draws}/${c.losses}</td></tr>`).join(""):`<tr><td colspan="9" class="empty">Ще немає зіграних матчів.</td></tr>`}</tbody></table></div></div>`;
}
/* ===== 🏁 Гонка бомбардирів (анімований рейтинг по раундах) ===== */
function scorersRaceSteps(scope){
  const list=scope==="all"?sortedTournamentsChrono():[currentTournament()].filter(Boolean);
  const steps=[], cum=new Map();
  const pushStep=(label,deltas)=>{
    if(!deltas.size) return;
    deltas.forEach((d,fid)=>{ const c=cum.get(fid)||[0,0,""]; cum.set(fid,[c[0]+d.g,c[1]+d.a,d.club||c[2]]); });
    steps.push({label,snap:new Map([...cum].map(([k,v])=>[k,v.slice()]))});
  };
  const addTo=(map,fid,st,clubName)=>{ const d=map.get(fid)||{g:0,a:0,club:""}; d.g+=Number(st.gls||0); d.a+=Number(st.ast||0); if(clubName) d.club=clubName; map.set(fid,d); };
  list.forEach(t=>{
    const prefix=scope==="all"?`${t.name}${t.season?` (${t.season})`:""} • `:"";
    const sum=new Map();
    forEachGroupSummary(t,(teamId,st)=>{ if(getFootballer(st.fid)) addTo(sum,st.fid,st,t.teams.find(x=>x.id===teamId)?.name); });
    pushStep(prefix+"Груповий етап (зведена статистика)",sum);
    const buckets=new Map();
    collectAllMatches(t).forEach(({m,stage,order})=>{
      if(m.status!=="complete") return;
      const key=stage==="swiss"?`s${order}`:stage==="group"?`g${Number(m.tour||0)}`:`p${m.roundKey||m.label||order}`;
      let b=buckets.get(key);
      if(!b){ b={label:recStageLabel(stage,m,order),ord:stage==="swiss"?order:stage==="group"?Number(m.tour||0):1000+order,deltas:new Map()}; buckets.set(key,b); }
      [1,2].forEach(side=>(m[`playerStats${side}`]||[]).forEach(st=>{
        if(!getFootballer(st.fid)) return;
        addTo(b.deltas,st.fid,st,t.teams.find(x=>x.id===(side===1?m.team1:m.team2))?.name);
      }));
    });
    [...buckets.values()].sort((a,b)=>a.ord-b.ord).forEach(b=>pushStep(prefix+b.label,b.deltas));
  });
  if(steps.length) steps.unshift({label:"Старт",snap:new Map()});
  return steps;
}
function raceHue(name){ let h=0; for(const ch of String(name)) h=(h*31+ch.charCodeAt(0))%360; return h; }
function openScorersRace(){
  showModal("🏁 Гонка бомбардирів",`<div id="raceRoot"></div>`);
  document.querySelector(".modal-backdrop .modal")?.classList.add("modal-wide");
  initScorersRace(document.getElementById("raceRoot"));
}
function initScorersRace(root){
  if(!root) return;
  const st={scope:"tournament",metric:"gls",n:10,speed:1,idx:0,playing:false,timer:null,steps:[],rows:new Map(),prevOrder:new Map()};
  const metricVal=v=>st.metric==="gls"?v[0]:st.metric==="ast"?v[1]:v[0]+v[1];
  const metricTitle=()=>st.metric==="gls"?"голів":st.metric==="ast"?"асистів":"Г+А";
  const ROW_H=46;
  root.innerHTML=`<div class="race-controls">
      <select data-r="scope"><option value="tournament">Поточний турнір</option><option value="all">Усі турніри (за весь час)</option></select>
      <select data-r="metric"><option value="gls">⚽ Голи</option><option value="ast">🎯 Асисти</option><option value="ga">⚡ Г+А</option></select>
      <select data-r="n"><option value="5">Топ-5</option><option value="10" selected>Топ-10</option><option value="15">Топ-15</option></select>
      <select data-r="speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>
    </div>
    <div class="race-transport"><button type="button" class="btn btn-success btn-small" data-r="play">▶ Грати</button><button type="button" class="btn btn-secondary btn-small" data-r="restart">⟲ Спочатку</button>
      <input type="range" data-r="slider" min="0" max="0" value="0" step="1"><span class="small muted" data-r="counter"></span></div>
    <div class="race-stage" data-r="stage"></div><div class="race-chart" data-r="chart"></div>`;
  const q=k=>root.querySelector(`[data-r="${k}"]`);
  const chart=q("chart");
  const stop=()=>{ st.playing=false; clearTimeout(st.timer); const b=q("play"); if(b) b.textContent="▶ Грати"; };
  function build(){
    stop(); st.steps=scorersRaceSteps(st.scope); st.rows=new Map(); st.prevOrder=new Map(); st.idx=0;
    if(st.steps.length<2){ chart.style.height="auto"; chart.innerHTML=`<div class="empty">Ще немає завершених матчів зі статистикою гравців — гонку показувати нема з чого.</div>`; q("stage").textContent=""; q("slider").max=0; q("counter").textContent=""; return; }
    /* які футболісти хоч раз потрапляють у топ-N — лише для них створюємо рядки */
    const ever=new Set();
    st.steps.forEach(step=>{ [...step.snap.entries()].map(([fid,v])=>({fid,val:metricVal(v)})).filter(x=>x.val>0).sort((a,b)=>b.val-a.val).slice(0,st.n).forEach(x=>ever.add(x.fid)); });
    chart.style.height=`${st.n*ROW_H}px`; chart.innerHTML="";
    ever.forEach(fid=>{
      const name=footballerName(fid), row=document.createElement("div"); row.className="race-row"; row.style.transform=`translateY(${st.n*ROW_H}px)`; row.style.opacity="0";
      row.innerHTML=`<div class="race-name"><span class="team-link" data-action="select-footballer" data-footballer="${escAttr(fid)}">${esc(name)}</span><small class="muted"></small></div><div class="race-track"><div class="race-bar" style="background:hsl(${raceHue(name)} 62% 52%)"></div></div><div class="race-val">0</div>`;
      row.querySelector("[data-action]").onclick=handleAction;
      chart.appendChild(row); st.rows.set(fid,row);
    });
    q("slider").max=st.steps.length-1; q("slider").value=0; show(0);
  }
  function show(i){
    st.idx=i; const step=st.steps[i]; if(!step) return;
    const arr=[...step.snap.entries()].map(([fid,v])=>({fid,val:metricVal(v),club:v[2]})).filter(x=>x.val>0);
    arr.sort((a,b)=>b.val-a.val||((st.prevOrder.get(a.fid)??1e9)-(st.prevOrder.get(b.fid)??1e9))||footballerName(a.fid).localeCompare(footballerName(b.fid)));
    const top=arr.slice(0,st.n), max=top.length?top[0].val:1, pos=new Map(top.map((x,k)=>[x.fid,k]));
    st.prevOrder=new Map(arr.map((x,k)=>[x.fid,k]));
    const byFid=new Map(top.map(x=>[x.fid,x]));
    st.rows.forEach((row,fid)=>{
      const it=byFid.get(fid);
      if(it){ const k=pos.get(fid);
        row.style.opacity="1"; row.style.transform=`translateY(${k*ROW_H}px)`;
        row.querySelector(".race-bar").style.width=`${Math.max(2,it.val/max*100)}%`;
        row.querySelector(".race-val").textContent=it.val;
        row.querySelector("small").textContent=it.club||"";
        row.querySelector(".team-link").textContent=(k===0?"👑 ":"")+footballerName(fid);
      } else { row.style.opacity="0"; row.style.transform=`translateY(${st.n*ROW_H}px)`; }
    });
    q("stage").innerHTML=`<strong>${esc(step.label)}</strong> <span class="muted">• ${metricTitle()}</span>`;
    q("slider").value=i; q("counter").textContent=`${i+1} / ${st.steps.length}`;
  }
  function tick(){
    if(!root.isConnected){ stop(); return; }
    if(st.idx>=st.steps.length-1){ stop(); return; }
    show(st.idx+1);
    st.timer=setTimeout(tick,1500/st.speed);
  }
  const applyDur=()=>chart.style.setProperty("--race-dur",`${Math.min(800,1200/st.speed)}ms`);
  q("play").onclick=()=>{
    if(st.playing){ stop(); return; }
    if(st.steps.length<2) return;
    if(st.idx>=st.steps.length-1) show(0);
    st.playing=true; q("play").textContent="⏸ Пауза"; applyDur(); st.timer=setTimeout(tick,600/st.speed);
  };
  q("restart").onclick=()=>{ stop(); if(st.steps.length) show(0); };
  q("slider").oninput=e=>{ stop(); show(Number(e.target.value)); };
  q("scope").onchange=e=>{ st.scope=e.target.value; build(); };
  q("metric").onchange=e=>{ st.metric=e.target.value; build(); };
  q("n").onchange=e=>{ st.n=Number(e.target.value); build(); };
  q("speed").onchange=e=>{ st.speed=Number(e.target.value); applyDur(); };
  applyDur(); build();
}
function renderFootballerTransfers(fid,tournamentId=null){
  const list=footballerTransfers(fid,tournamentId);
  const moves=Math.max(0,list.length-1);
  const rows=list.map((x,i)=>`<tr>
    <td>${i+1}</td>
    <td><strong>${x.from?`${esc(x.from)} <span class="muted">→</span> ${esc(x.clubName)}`:esc(x.clubName)}</strong>
      <div class="small muted" style="margin-top:3px">${x.from?`Перехід після: ${esc(x.afterLabel)}`:`Дебют: ${esc(x.firstLabel)}`}</div>
      <div class="small muted">Період: ${x.firstLabel===x.lastLabel?esc(x.firstLabel):`${esc(x.firstLabel)} — ${esc(x.lastLabel)}`}</div></td>
    <td>${x.apps}</td><td>${x.gls}</td><td>${x.ast}</td><td>${x.avg?x.avg.toFixed(1):"—"}</td></tr>`).join("");
  return `<div class="section card" style="margin-top:14px"><div class="card-title">🔄 Трансфери (клуби)</div>
    <div class="small muted" style="margin-top:4px">${list.length?(moves?`Змінював клуб ${moves} раз(и). `:"Трансферів не було — увесь час в одному клубі. ")+"Кожен рядок — період у клубі: скільки матчів зіграв, голів, асистів і яка середня оцінка за цей час.":"Ще немає зіграних матчів."}</div>
    ${list.length?`<div class="table-wrap" style="margin-top:8px"><table class="ranking-table"><thead><tr><th>#</th><th>Перехід</th><th>Матчів</th><th>Голи</th><th>Асисти</th><th>AVG</th></tr></thead><tbody>${rows}</tbody></table></div>`:""}</div>`;
}
function allMatchesForTeamInTournament(team,tournament){
  return collectAllMatches(tournament).filter(({m})=>m.team1===team.id||m.team2===team.id).map(({m,stage})=>{
    const isT1=m.team1===team.id;
    return {m,stage,oppId:isT1?m.team2:m.team1,ownGoals:isT1?m.score1:m.score2,oppGoals:isT1?m.score2:m.score1,ownYellow:isT1?m.yellow1:m.yellow2,ownRed:isT1?m.red1:m.red2,complete:m.status==="complete",completedAt:m.completedAt,outcome:matchOutcomeForTeam(m,team.id,stage)};
  });
}
function placementBucket(rank){
  if(rank===1) return {key:"champion",label:"Чемпіон"};
  if(rank===2) return {key:"final",label:"Фінал"};
  if(rank<=4) return {key:"third",label:"Матч за 3-тє"};
  if(rank<=8) return {key:"qf",label:"1/4 фіналу"};
  if(rank<=16) return {key:"r8",label:"1/8 фіналу"};
  if(rank<=32) return {key:"r16",label:"1/16 фіналу"};
  if(rank<=64) return {key:"r32",label:"1/32 фіналу"};
  if(rank<=128) return {key:"r64",label:"1/64 фіналу"};
  return {key:"early",label:"Без плей-офф"};
}
const PLACEMENT_FUNNEL_ORDER=["champion","final","third","qf","r8","r16","r32","r64","early"];
function resolveLeaguePlacement(team,tournament){
  const g=tournament.groups[0]; if(!g||!groupIsComplete(g)) return null;
  const table=groupStandings(g,tournament), pos=table.findIndex(x=>x.id===team.id);
  if(pos<0) return null;
  return {rank:pos+1, label: pos===0?"Чемпіон ліги (1 місце)":`${pos+1} місце в лізі`};
}
function resolveDoubleElimPlacement(team,tournament){
  const p=tournament.playoffs; if(p.status!=="complete") return null;
  const champion=getChampionOf(tournament);
  if(champion&&champion.id===team.id) return {rank:1,label:"Чемпіон (1 місце)"};
  const reset=p.matches.find(m=>m.roundKey==="gf2"), gf=p.matches.find(m=>m.roundKey==="gf");
  const decider=reset||gf;
  if(decider&&decider.status==="complete"){
    const runnerUp=decider.winner===decider.team1?decider.team2:decider.team1;
    if(runnerUp===team.id) return {rank:2,label:"Фіналіст (2 місце)"};
  }
  const {lb}=doubleElimStructureFor(tournament);
  for(let i=lb.length-1;i>=0;i--){
    const key=lb[i].key;
    const lost=p.matches.some(m=>m.roundKey===key&&m.status==="complete"&&(m.team1===team.id||m.team2===team.id)&&m.winner!==team.id);
    if(lost) return {rank:3+(lb.length-1-i), label:`Вибув у ${lb[i].label} нижньої сітки`};
  }
  return null;
}
function resolveTeamPlacement(team,tournament){
  if(isLeague(tournament)) return resolveLeaguePlacement(team,tournament);
  if(isDoubleElim(tournament)) return resolveDoubleElimPlacement(team,tournament);
  const p=tournament.playoffs;
  if(p.status!=="complete") return null;
  const finalM=p.matches.find(m=>m.roundKey==="final"&&m.status==="complete");
  const thirdM=p.matches.find(m=>m.roundKey==="third"&&m.status==="complete");
  if(finalM){
    if(finalM.winner===team.id) return {rank:1,label:"Чемпіон (1 місце)"};
    if(finalM.team1===team.id||finalM.team2===team.id) return {rank:2,label:"Фіналіст (2 місце)"};
  }
  if(thirdM){
    if(thirdM.winner===team.id) return {rank:3,label:"3 місце"};
    if(thirdM.team1===team.id||thirdM.team2===team.id) return {rank:4,label:"4 місце"};
  }
  if(!thirdM && p.thirdPlaceMatch===false){
    const sfLoss=p.matches.find(m=>m.roundKey==="sf"&&m.status==="complete"&&(m.team1===team.id||m.team2===team.id)&&m.winner!==team.id);
    if(sfLoss) return {rank:3,label:"Півфіналіст (3 місце, без матчу за 3-тє)"};
  }
  const lostIn=key=>p.matches.some(m=>m.roundKey===key&&m.status==="complete"&&(m.team1===team.id||m.team2===team.id)&&m.winner!==team.id);
  const eliminationStages=playoffMainOrder(tournament).filter(k=>k!=="final"&&k!=="sf");
  let cursor=5;
  for(let i=eliminationStages.length-1;i>=0;i--){
    const key=eliminationStages[i], m=expectedPlayoffMatches(key);
    if(lostIn(key)){
      const end=cursor+m-1;
      return {rank:cursor,label:`${bracketRoundLabel(key)} фіналу (${cursor}${end>cursor?"–"+end:""} місце)`};
    }
    cursor+=m;
  }
  if(isUL(tournament)){ const pos=ulStandingIds(tournament).indexOf(team.id); if(pos>=UL_DIRECT+UL_PRELIM_TEAMS) return {rank:pos+1,label:`${pos+1} місце в лізі (не вийшов у плей-офф)`}; return null; }
  const nonQualifyBase=playoffSize(tournament)+1;
  if(isGroupLike(tournament)){
    const group=tournament.groups.find(g=>g.teams.includes(team.id));
    if(group&&groupIsComplete(group)){
      const table=groupStandings(group,tournament),pos=table.findIndex(x=>x.id===team.id),q=qualifiersPerGroup(tournament);
      if(pos>=q) return {rank:nonQualifyBase+(pos-q),label:`${pos+1} місце в групі (не вийшов у плей-офф)`};
    }
    return null;
  }
  const w=swissWinsToQualify(tournament);
  if(team.wins<w&&team.losses>=w) return {rank:nonQualifyBase+(w-1-team.wins),label:`Вибув на етапі Swiss (${team.wins}-${team.losses})`};
  return null;
}
function computePlayerStats(playerId){
  const player=getPlayer(playerId);
  const controlled=[];
  app.database.tournaments.forEach(t=>t.teams.forEach(team=>{if(team.player===playerId)controlled.push({tournament:t,team});}));
  const ownTeamIdsByTournament=new Map();
  controlled.forEach(({tournament,team})=>{
    if(!ownTeamIdsByTournament.has(tournament.id)) ownTeamIdsByTournament.set(tournament.id,new Set());
    ownTeamIdsByTournament.get(tournament.id).add(team.id);
  });
  let goalsFor=0,goalsAgainst=0,yellow=0,red=0,wins=0,draws=0,losses=0,matches=0,cleanWins=0,cleanDraws=0,cleanLosses=0;
  let cleanMatches=0,cleanGoalsFor=0,cleanGoalsAgainst=0,cleanYellow=0,cleanRed=0;
  const opponentCount=new Map(),opponentLossCount=new Map(),ownTeamCount=new Map(),opponentBreakdown=new Map();
  const tournamentsWon=[],placements=[],chronological=[];
  const progressMap=new Map();
  let bestScoredRecord=null,bestConcededRecord=null;
  controlled.forEach(({tournament,team})=>{
    const s=tournamentStatsForTeam(team,tournament);
    if(s.matches){
      const existing=progressMap.get(tournament.id);
      if(existing) existing.points+=s.points; else progressMap.set(tournament.id,{tournamentId:tournament.id,name:tournament.name,season:tournament.season,points:s.points,record:`${s.wins}-${s.draws||0}-${s.losses}`});
    }
    const ownIds=ownTeamIdsByTournament.get(tournament.id);
    allMatchesForTeamInTournament(team,tournament).forEach(e=>{
      if(!e.complete) return;
      matches++;
      ownTeamCount.set(team.name,(ownTeamCount.get(team.name)||0)+1);
      if(Number.isFinite(e.ownGoals)) goalsFor+=e.ownGoals;
      if(Number.isFinite(e.oppGoals)) goalsAgainst+=e.oppGoals;
      yellow+=Number(e.ownYellow||0); red+=Number(e.ownRed||0);
      const oppTeam=tournament.teams.find(x=>x.id===e.oppId),oppName=oppTeam?.name||"Невідома команда";
      const isSelfMatch=ownIds.has(e.oppId);
      opponentCount.set(oppName,(opponentCount.get(oppName)||0)+1);
      if(!isSelfMatch){
        if(!opponentBreakdown.has(oppName)) opponentBreakdown.set(oppName,{name:oppName,wins:0,draws:0,losses:0,matches:0});
        var ob=opponentBreakdown.get(oppName); ob.matches++;
        /* «Чисті» (без самограю) підсумки — рахуються лише для матчів, де суперник не є
           іншою командою цього самого менеджера. */
        cleanMatches++;
        if(Number.isFinite(e.ownGoals)) cleanGoalsFor+=e.ownGoals;
        if(Number.isFinite(e.oppGoals)) cleanGoalsAgainst+=e.oppGoals;
        cleanYellow+=Number(e.ownYellow||0); cleanRed+=Number(e.ownRed||0);
      }
      if(e.outcome==="win"){wins++;if(!isSelfMatch){ob.wins++;cleanWins++;}}
      else if(e.outcome==="draw"){draws++;if(!isSelfMatch){ob.draws++;cleanDraws++;}}
      else if(e.outcome==="loss"){losses++;if(!isSelfMatch){ob.losses++;cleanLosses++;opponentLossCount.set(oppName,(opponentLossCount.get(oppName)||0)+1);}}
      if(!isSelfMatch&&Number.isFinite(e.ownGoals)&&(!bestScoredRecord||e.ownGoals>bestScoredRecord.goals)) bestScoredRecord={goals:e.ownGoals,team:team.name,opponent:oppName,tournamentName:tournament.name};
      if(!isSelfMatch&&Number.isFinite(e.oppGoals)&&(!bestConcededRecord||e.oppGoals>bestConcededRecord.goals)) bestConcededRecord={goals:e.oppGoals,team:team.name,opponent:oppName,tournamentName:tournament.name};
      chronological.push({completedAt:e.completedAt||"",outcome:e.outcome,isSelfMatch});
    });
    /* Картки групового етапу зберігаються сумарно по команді за всю групу (не по окремому матчу),
       тому «самограй» серед них відокремити неможливо — враховуємо їх однаково і в звичайному,
       і в «чистому» підсумку. */
    (tournament.groupStats?.[team.id]||[]).forEach(x=>{yellow+=Number(x.yc||0);red+=Number(x.rc||0);cleanYellow+=Number(x.yc||0);cleanRed+=Number(x.rc||0);});
    if(tournament.playoffs.status==="complete"){
      const champion=getChampionOf(tournament);
      if(champion&&champion.id===team.id) tournamentsWon.push(tournament.name);
      const placement=resolveTeamPlacement(team,tournament);
      if(placement) placements.push({tournamentName:tournament.name,...placement});
    }
  });
  const top=map=>{const arr=[...map.entries()].sort((a,b)=>b[1]-a[1]);return arr[0]?{name:arr[0][0],count:arr[0][1]}:null;};
  const bestPlacement=placements.length?placements.reduce((a,b)=>a.rank<=b.rank?a:b):null;
  const worstPlacement=placements.length?placements.reduce((a,b)=>a.rank>=b.rank?a:b):null;
  const decisive=wins+draws+losses;
  const winRate=decisive?wins/decisive*100:0;
  const cleanDecisive=cleanWins+cleanDraws+cleanLosses;
  const cleanWinRate=cleanDecisive?cleanWins/cleanDecisive*100:0;
  chronological.sort((a,b)=>String(a.completedAt).localeCompare(String(b.completedAt)));
  /* Рахує найдовшу серію перемог і серію без поразок для переданої хронології матчів. */
  const computeStreaks=arr=>{
    let win=0,curWin=0,unbeaten=0,curUnbeaten=0;
    arr.forEach(e=>{
      if(e.outcome==="win"){curWin++;curUnbeaten++;} else if(e.outcome==="draw"){curWin=0;curUnbeaten++;} else {curWin=0;curUnbeaten=0;}
      if(curWin>win)win=curWin;
      if(curUnbeaten>unbeaten)unbeaten=curUnbeaten;
    });
    return {win,unbeaten};
  };
  const streaks=computeStreaks(chronological);
  /* «Чиста» серія — та сама хронологія, але матчі-самограї (проти власної другої команди в
     тому самому турнірі) повністю виключені з послідовності, ніби їх не було. */
  const cleanStreaks=computeStreaks(chronological.filter(e=>!e.isSelfMatch));
  const longestWinStreak=streaks.win,longestUnbeatenStreak=streaks.unbeaten;
  const cleanLongestWinStreak=cleanStreaks.win,cleanLongestUnbeatenStreak=cleanStreaks.unbeaten;
  const funnel={}; PLACEMENT_FUNNEL_ORDER.forEach(k=>funnel[k]=0);
  placements.forEach(p=>{const b=placementBucket(p.rank); funnel[b.key]=(funnel[b.key]||0)+1;});
  const opponentList=[...opponentBreakdown.values()].sort((a,b)=>b.matches-a.matches);
  const topWinOpponent=opponentList.filter(o=>o.wins>0).sort((a,b)=>b.wins-a.wins)[0]||null;
  const progress=[...progressMap.values()];
  return {player,controlledCount:controlled.length,matches,wins,draws,losses,winRate,cleanWins,cleanDraws,cleanLosses,cleanDecisive,cleanWinRate,goalsFor,goalsAgainst,gd:goalsFor-goalsAgainst,yellow,red,cleanMatches,cleanGoalsFor,cleanGoalsAgainst,cleanGd:cleanGoalsFor-cleanGoalsAgainst,cleanYellow,cleanRed,tournamentsWon,bestPlacement,worstPlacement,placements,funnel,topOpponent:top(opponentCount),topLossOpponent:top(opponentLossCount),topOwnTeam:top(ownTeamCount),bestScoredRecord,bestConcededRecord,longestWinStreak,longestUnbeatenStreak,cleanLongestWinStreak,cleanLongestUnbeatenStreak,opponentBreakdown:opponentList,topWinOpponent,progress};
}
function computeHeadToHead(playerAId,playerBId){
  let wins=0,draws=0,losses=0,gf=0,ga=0,matches=0; const details=[];
  app.database.tournaments.forEach(t=>{
    const teamsA=t.teams.filter(x=>x.player===playerAId),teamsB=t.teams.filter(x=>x.player===playerBId);
    if(!teamsA.length||!teamsB.length) return;
    const idsA=new Set(teamsA.map(x=>x.id)),idsB=new Set(teamsB.map(x=>x.id));
    collectAllMatches(t).forEach(({m,stage})=>{
      if(m.status!=="complete") return;
      const aIsT1=idsA.has(m.team1)&&idsB.has(m.team2), aIsT2=idsA.has(m.team2)&&idsB.has(m.team1);
      if(!aIsT1&&!aIsT2) return;
      matches++;
      const aTeamId=aIsT1?m.team1:m.team2,bTeamId=aIsT1?m.team2:m.team1;
      const ag=aIsT1?m.score1:m.score2,bg=aIsT1?m.score2:m.score1;
      if(Number.isFinite(ag)&&Number.isFinite(bg)){gf+=ag;ga+=bg;}
      const outcome=matchOutcomeForTeam(m,aTeamId,stage);
      if(outcome==="win") wins++; else if(outcome==="draw") draws++; else if(outcome==="loss") losses++;
      details.push({tournament:t.name,teamA:t.teams.find(x=>x.id===aTeamId)?.name||"—",teamB:t.teams.find(x=>x.id===bTeamId)?.name||"—",score:(Number.isFinite(ag)&&Number.isFinite(bg))?`${ag}:${bg}`:"—"});
    });
  });
  return {wins,draws,losses,gf,ga,matches,details};
}
function computeLeaderboard(){
  return app.database.players.map(p=>computePlayerStats(p.id));
}
function computeHeadToHeadMatrix(){
  const players=app.database.players;
  return players.map(rowP=>({player:rowP,cells:players.map(colP=>{
    if(rowP.id===colP.id) return null;
    return computeHeadToHead(rowP.id,colP.id);
  })}));
}
function getPlayerBadges(playerId,leaderboard=computeLeaderboard()){
  const s=leaderboard.find(x=>x.player.id===playerId); if(!s) return [];
  const badges=[];
  const MIN_MATCHES=3;
  if(s.tournamentsWon.length>0) badges.push({icon:"🏆",label:"Чемпіон"});
  if(s.bestScoredRecord&&s.bestScoredRecord.goals>=3) badges.push({icon:"🎩",label:"Хет-трик і більше за матч"});
  if(s.red>=1) badges.push({icon:"🟥",label:"Знає, де межа"});
  if(s.matches>=MIN_MATCHES){
    const eligible=leaderboard.filter(x=>x.matches>=MIN_MATCHES);
    if(eligible.length){
      const maxGoals=Math.max(...eligible.map(x=>x.goalsFor));
      if(s.goalsFor===maxGoals&&maxGoals>0) badges.push({icon:"⚽",label:"Бомбардир ліги"});
      const maxWinRate=Math.max(...eligible.map(x=>x.winRate));
      if(s.winRate===maxWinRate&&maxWinRate>0) badges.push({icon:"🥇",label:"Найкращий win rate"});
      const minCardsPerMatch=Math.min(...eligible.map(x=>(x.yellow+x.red)/x.matches));
      if(((s.yellow+s.red)/s.matches)===minCardsPerMatch) badges.push({icon:"🕊️",label:"Найдисциплінованіший"});
      const maxStreak=Math.max(...eligible.map(x=>x.longestWinStreak));
      if(s.longestWinStreak===maxStreak&&maxStreak>=3) badges.push({icon:"🔥",label:"Найдовша серія перемог"});
      const maxGD=Math.max(...eligible.map(x=>x.gd));
      if(s.gd===maxGD&&maxGD>0) badges.push({icon:"🛡️",label:"Найкраща різниця голів"});
    }
  }
  return badges;
}
function footballerStatsForManager(playerId,excludeSelfPlay=false){
  const map=new Map();
  app.database.tournaments.forEach(t=>{
    const myTeamIds=new Set(t.teams.filter(tm=>tm.player===playerId).map(tm=>tm.id));
    if(!myTeamIds.size) return;
    collectAllMatches(t).forEach(({m})=>{
      if(m.status!=="complete") return;
      /* Самограй — матч, де обидві команди належать цьому самому менеджеру. Групову (сумарну по
         команді, а не по матчу) статистику гравців нижче відокремити за цим принципом неможливо —
         вона враховується однаково в обох режимах (те саме обмеження, що й для карток менеджера). */
      if(excludeSelfPlay&&myTeamIds.has(m.team1)&&myTeamIds.has(m.team2)) return;
      [1,2].forEach(side=>{
        const teamId=side===1?m.team1:m.team2;
        if(!myTeamIds.has(teamId)) return;
        (m[`playerStats${side}`]||[]).forEach(s=>{
          const f=getFootballer(s.fid); if(!f) return;
          if(!map.has(s.fid)) map.set(s.fid,{id:f.id,name:f.name,pos:f.pos,apps:0,min:0,gls:0,ast:0,cs:0,yc:0,rc:0,avgSum:0,avgCount:0});
          const e=map.get(s.fid);
          e.apps++; e.min+=pstatMinutes(s); e.gls+=Number(s.gls||0); e.ast+=Number(s.ast||0); if(matchCleanSheetForSide(m,side)) e.cs++; e.yc+=Number(s.yc||0); e.rc+=Number(s.rc||0);
          const hasAvg=s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg));
          if(hasAvg){e.avgSum+=Number(s.avg);e.avgCount++;}
        });
      });
    });
    addGroupSummaryToFootballerMap(map,t,id=>myTeamIds.has(id));
  });
  return [...map.values()].map(e=>({...e,avg:e.avgCount?e.avgSum/e.avgCount:0}));
}
function managerFavorites(playerId,excludeSelfPlay=false){
  const list=footballerStatsForManager(playerId,excludeSelfPlay);
  if(!list.length) return {favorite:null,topScorer:null,topAssist:null,favoriteTop:[],topScorers:[],topAssists:[],primeTeam:null,pool:[]};
  const nameCmp=(a,b)=>a.name.localeCompare(b.name,"uk",{sensitivity:"base"});
  const favoriteTop=list.slice().sort((a,b)=>b.min-a.min||b.apps-a.apps||nameCmp(a,b)).slice(0,10);
  const favorite=favoriteTop[0]||null;
  const topScorers=list.filter(x=>x.gls>0).sort((a,b)=>b.gls-a.gls||b.apps-a.apps||nameCmp(a,b)).slice(0,10);
  const topScorer=topScorers[0]||null;
  const topAssists=list.filter(x=>x.ast>0).sort((a,b)=>b.ast-a.ast||b.apps-a.apps||nameCmp(a,b)).slice(0,10);
  const topAssist=topAssists[0]||null;
  const primeTeam=buildFormationFromEntries(list.map(x=>({id:x.id,name:x.name,pos:x.pos,avg:x.avg,apps:x.apps})),3,app.pitchScheme||DEFAULT_FORMATION_SCHEME);
  return {favorite,topScorer,topAssist,favoriteTop,topScorers,topAssists,primeTeam,pool:list};
}
function tournamentGoalStatsForTeam(team, tournament=currentTournament()){
  let gf=0,ga=0,cleanSheets=0,yellow=0,red=0;
  collectAllMatches(tournament).forEach(({m})=>{
    if(m.status!=="complete") return;
    if(m.team1!==team.id&&m.team2!==team.id) return;
    const isT1=m.team1===team.id;
    const own=isT1?m.score1:m.score2, opp=isT1?m.score2:m.score1;
    if(Number.isFinite(own)&&Number.isFinite(opp)){gf+=own;ga+=opp;if(opp===0)cleanSheets++;}
    yellow+=Number((isT1?m.yellow1:m.yellow2)||0);
    red+=Number((isT1?m.red1:m.red2)||0);
  });
  (tournament.groupStats?.[team.id]||[]).forEach(x=>{yellow+=Number(x.yc||0);red+=Number(x.rc||0);});
  return {gf,ga,gd:gf-ga,cleanSheets,yellow,red};
}
function statsSortIndicator(key){if(app.statsSort!==key)return"";return app.statsSortDir==="asc"?" ▲":" ▼";}
function renderTournamentStats(){
  const t=currentTournament();
  const sortKey=app.statsSort||"points",dir=app.statsSortDir||"desc";
  const rows=t.teams.map(team=>{const s=tournamentStatsForTeam(team,t),g=tournamentGoalStatsForTeam(team,t);return {id:team.id,name:team.name,points:s.points,coefficient:s.coefficient,matches:s.matches,wins:s.wins,draws:s.draws||0,losses:s.losses,gf:g.gf,ga:g.ga,gd:g.gd,cleanSheets:g.cleanSheets,yellow:g.yellow,red:g.red};});
  const sorted=rows.slice().sort((a,b)=>{let diff;if(sortKey==="name")diff=a.name.localeCompare(b.name,"uk",{sensitivity:"base"});else diff=(b[sortKey]??0)-(a[sortKey]??0);return dir==="asc"?-diff:diff;});
  return `<div class="page-head"><div><h1>Статистика турніру <span class="type-badge">${tournamentTeamType(t)==="national"?"🏳️ збірні":"🏟️ клуби"}</span></h1><p>Показники ${tournamentTeamType(t)==="national"?"збірних":"клубів"} лише в межах «${esc(t.name)}»: бали, голи, різниця голів, сухі матчі. Клікни на заголовок колонки, щоб відсортувати.</p></div></div><div class="section card"><div class="table-wrap"><table class="ranking-table"><thead><tr><th>#</th><th>Команда</th><th class="sortable" data-sort-key="matches" data-sort-scope="stats">Матчі${statsSortIndicator("matches")}</th><th class="sortable" data-sort-key="wins" data-sort-scope="stats">В${statsSortIndicator("wins")}</th><th class="sortable" data-sort-key="draws" data-sort-scope="stats">Н${statsSortIndicator("draws")}</th><th class="sortable" data-sort-key="losses" data-sort-scope="stats">П${statsSortIndicator("losses")}</th><th class="sortable" data-sort-key="gf" data-sort-scope="stats">Голи+${statsSortIndicator("gf")}</th><th class="sortable" data-sort-key="ga" data-sort-scope="stats">Голи-${statsSortIndicator("ga")}</th><th class="sortable" data-sort-key="gd" data-sort-scope="stats">РГ${statsSortIndicator("gd")}</th><th class="sortable" data-sort-key="cleanSheets" data-sort-scope="stats">Сухі${statsSortIndicator("cleanSheets")}</th><th class="sortable" data-sort-key="yellow" data-sort-scope="stats">🟨${statsSortIndicator("yellow")}</th><th class="sortable" data-sort-key="red" data-sort-scope="stats">🟥${statsSortIndicator("red")}</th><th class="sortable" data-sort-key="points" data-sort-scope="stats">Бали${statsSortIndicator("points")}</th><th class="sortable" data-sort-key="coefficient" data-sort-scope="stats">Коеф.${statsSortIndicator("coefficient")}</th><th></th></tr></thead><tbody>${sorted.map((r,i)=>`<tr><td>${i+1}</td><td><span class="team-link" data-action="team-details" data-team="${r.id}">${teamNameWithAvatar(r.name,r.id)}</span></td><td>${r.matches}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gd>0?"+":""}${r.gd}</td><td>${r.cleanSheets}</td><td>${r.yellow}</td><td>${r.red}</td><td><strong>${r.points}</strong></td><td><strong>${r.coefficient.toFixed(3)}</strong></td><td><button class="btn btn-secondary btn-small" data-action="team-details" data-team="${r.id}">Деталі</button></td></tr>`).join("")||`<tr><td colspan="14" class="empty">Команд ще немає.</td></tr>`}</tbody></table></div></div>`;
}
/* Перемикач «без самограю» — один свіч на вкладку «Менеджери» (діє і на лідерборді, і в профілі
   конкретного менеджера), а не купа окремих прапорців біля кожного показника. */
function selfPlayToggleHtml(){
  return `<label class="self-play-toggle" title="Не враховувати матчі, де обидві команди керуються цим самим менеджером (В/Н/П, голи, картки, серії, улюблений гравець/бомбардир/асистент)">
    <span class="switch"><input type="checkbox" id="excludeSelfPlayToggle" ${app.excludeSelfPlay?"checked":""}><span class="switch-track"></span><span class="switch-thumb"></span></span>
    <span class="switch-text"><span class="switch-label">Без самограю</span><span class="switch-sub">без матчів «сам проти себе»</span></span>
  </label>`;
}
function playersSortIndicator(key){if(app.playersSort!==key)return"";return app.playersSortDir==="asc"?" ▲":" ▼";}
function renderPlayers(){
  if(app.selectedPlayerId && getPlayer(app.selectedPlayerId)) return renderPlayerDetail(app.selectedPlayerId);
  const players=app.database.players;
  const leaderboard=computeLeaderboard();
  const excl=!!app.excludeSelfPlay;
  const sortKey=app.playersSort||"winRate",dir=app.playersSortDir||"desc";
  /* Свіч «Без самограю» перемикає одразу всі показники нижче на «чисті» (без матчів, де обидві
     команди належать тому самому менеджеру) — замість окремої другої колонки на кожен показник. */
  const _el=typeof eloResult==="function"?(()=>{try{return eloResult();}catch(e){return null;}})():null;
  const rows=leaderboard.map(s=>({id:s.player.id,name:s.player.name,avatar:s.player.avatar||"⚽",elo:(_el&&_el.mgrs.get(s.player.id))?_el.mgrs.get(s.player.id).r:null,
    matches:excl?s.cleanMatches:s.matches,wins:excl?s.cleanWins:s.wins,draws:excl?s.cleanDraws:s.draws,losses:excl?s.cleanLosses:s.losses,
    winRate:excl?s.cleanWinRate:s.winRate,goalsFor:excl?s.cleanGoalsFor:s.goalsFor,goalsAgainst:excl?s.cleanGoalsAgainst:s.goalsAgainst,gd:excl?s.cleanGd:s.gd,
    yellow:excl?s.cleanYellow:s.yellow,red:excl?s.cleanRed:s.red,tournamentsWonCount:s.tournamentsWon.length}));
  const sorted=rows.slice().sort((a,b)=>{let diff;if(sortKey==="name")diff=a.name.localeCompare(b.name,"uk",{sensitivity:"base"});else diff=(b[sortKey]??0)-(a[sortKey]??0);return dir==="asc"?-diff:diff;});
  const matrix=players.length>=2?computeHeadToHeadMatrix():null;
  return `<div class="page-head"><div><h1>Менеджери</h1><p>Реальні люди, які керують командами в турнірах (не плутати з «Футболістами» — віртуальними гравцями в самих матчах). Признач менеджера командам у розділі «Склад». Клікни «Детальна статистика», щоб побачити повний профіль: бейджі, серії, стадії плей-офф, суперників тощо.</p></div><div class="actions" style="align-items:center">${selfPlayToggleHtml()}<input id="newPlayerName" type="text" placeholder="Ім'я нового менеджера" class="search"><select id="newPlayerAvatar">${PLAYER_AVATARS.map(a=>`<option value="${a}">${a}</option>`).join("")}</select><button class="btn btn-success" data-action="add-player">+ Додати менеджера</button></div></div>
  ${players.length?`<div class="section card"><div class="section-head"><h2>Лідерборд менеджерів</h2>${excl?`<span class="small muted">Без урахування матчів «сам проти себе»</span>`:``}</div><div class="table-wrap"><table><thead><tr><th>#</th><th class="sortable" data-sort-key="name" data-sort-scope="players">Менеджер${playersSortIndicator("name")}</th><th class="sortable" data-sort-key="matches" data-sort-scope="players">Матчів${playersSortIndicator("matches")}</th><th class="sortable" data-sort-key="wins" data-sort-scope="players">В${playersSortIndicator("wins")}</th><th class="sortable" data-sort-key="draws" data-sort-scope="players">Н${playersSortIndicator("draws")}</th><th class="sortable" data-sort-key="losses" data-sort-scope="players">П${playersSortIndicator("losses")}</th><th class="sortable" data-sort-key="winRate" data-sort-scope="players">Win rate${playersSortIndicator("winRate")}</th><th class="sortable" data-sort-key="goalsFor" data-sort-scope="players">Голи+${playersSortIndicator("goalsFor")}</th><th class="sortable" data-sort-key="goalsAgainst" data-sort-scope="players">Голи-${playersSortIndicator("goalsAgainst")}</th><th class="sortable" data-sort-key="gd" data-sort-scope="players">РГ${playersSortIndicator("gd")}</th><th class="sortable" data-sort-key="yellow" data-sort-scope="players">🟨${playersSortIndicator("yellow")}</th><th class="sortable" data-sort-key="red" data-sort-scope="players">🟥${playersSortIndicator("red")}</th><th class="sortable" data-sort-key="elo" data-sort-scope="players" title="Рейтинг Elo менеджера (лише матчі проти інших менеджерів)">Elo${playersSortIndicator("elo")}</th><th class="sortable" data-sort-key="tournamentsWonCount" data-sort-scope="players">🏆${playersSortIndicator("tournamentsWonCount")}</th><th></th></tr></thead><tbody>${sorted.map((r,i)=>`<tr><td>${i+1}</td><td>${r.avatar} ${esc(r.name)}</td><td>${r.matches}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td>${r.winRate.toFixed(1)}%</td><td>${r.goalsFor}</td><td>${r.goalsAgainst}</td><td>${r.gd>0?"+":""}${r.gd}</td><td>${r.yellow}</td><td>${r.red}</td><td>${Number.isFinite(r.elo)?`<strong>${Math.round(r.elo)}</strong>`:"—"}</td><td>${r.tournamentsWonCount}</td><td><button class="btn btn-secondary btn-small" data-action="select-player" data-player="${r.id}">Профіль</button></td></tr>`).join("")}</tbody></table></div></div>`:""}
  ${matrix?`<div class="section card"><div class="section-head"><h2>Матриця особистих зустрічей</h2></div><div class="table-wrap"><table><thead><tr><th></th>${players.map(p=>`<th>${p.avatar||"⚽"} ${esc(p.name)}</th>`).join("")}</tr></thead><tbody>${matrix.map(row=>`<tr><td><strong>${row.player.avatar||"⚽"} ${esc(row.player.name)}</strong></td>${row.cells.map(c=>`<td>${c?(c.matches?`${c.wins}-${c.draws}-${c.losses}`:"—"):"—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="small muted" style="margin-top:8px">Читати по рядку: В-Н-П менеджера з лівого стовпця проти менеджера у верхньому рядку.</div></div>`:""}
  <div class="section players-grid">${players.length?players.map(p=>{const s=computePlayerStats(p.id);const badges=getPlayerBadges(p.id,leaderboard).slice(0,3);return `<div class="card player-card"><div class="section-head"><h2>${p.avatar||"⚽"} ${esc(p.name)}</h2><button class="btn btn-secondary btn-small" data-action="delete-player" data-player="${p.id}" title="Видалити гравця">✕</button></div><select class="avatarPickerSelect" data-player-id="${p.id}">${PLAYER_AVATARS.map(a=>`<option value="${a}" ${p.avatar===a?"selected":""}>${a}</option>`).join("")}</select>${badges.length?`<div class="badge-row">${badges.map(b=>`<span class="badge-pill" title="${esc(b.label)}">${b.icon}</span>`).join("")}</div>`:""}<div class="grid grid-2" style="margin-top:10px"><div class="kpi-line"><span>Матчів</span><strong>${excl?s.cleanMatches:s.matches}</strong></div><div class="kpi-line"><span>Голи +/-</span><strong>${excl?s.cleanGoalsFor:s.goalsFor}:${excl?s.cleanGoalsAgainst:s.goalsAgainst}</strong></div><div class="kpi-line"><span>Турнірів виграно</span><strong>${s.tournamentsWon.length}</strong></div><div class="kpi-line"><span>Найкраще місце</span><strong>${s.bestPlacement?esc(s.bestPlacement.label):"—"}</strong></div></div><button class="btn" style="margin-top:12px;width:100%" data-action="select-player" data-player="${p.id}">Детальна статистика →</button></div>`;}).join(""):`<div class="empty">Ще немає жодного менеджера. Додай першого вище — потім признач йому команди у розділі «Склад».</div>`}</div>`;
}
function renderPlacementFunnel(s){
  if(!s.placements.length) return "";
  const labels={champion:"🏆 Чемпіон",final:"🥈 Фінал",third:"🥉 Матч за 3-тє",qf:"1/4 фіналу",r8:"1/8 фіналу",r16:"1/16 фіналу",r32:"1/32 фіналу",r64:"1/64 фіналу",early:"Без плей-офф"};
  const max=Math.max(...PLACEMENT_FUNNEL_ORDER.map(k=>s.funnel[k]||0),1);
  const rows=PLACEMENT_FUNNEL_ORDER.filter(k=>(s.funnel[k]||0)>0).map(k=>{
    const count=s.funnel[k]||0,pct=Math.max(8,Math.round(count/max*100));
    return `<div class="funnel-row"><span class="funnel-label">${labels[k]}</span><div class="funnel-bar-wrap"><div class="funnel-bar" style="width:${pct}%">${count}</div></div></div>`;
  }).join("");
  return `<div class="section card" style="margin-top:14px"><div class="section-head"><h2>Розподіл по стадіях плей-офф</h2></div>${rows}</div>`;
}
function renderOpponentTopList(list,valueKey){
  if(!list.length) return `<div class="empty">Ще немає даних.</div>`;
  const maxVal=Math.max(...list.map(o=>o[valueKey]),1);
  return list.map(o=>{
    const widthPct=Math.max(15,Math.round(o[valueKey]/maxVal*100));
    const wPct=o.matches?o.wins/o.matches*100:0,dPct=o.matches?o.draws/o.matches*100:0,lPct=o.matches?o.losses/o.matches*100:0;
    return `<div class="opp-row"><span class="opp-label">${esc(o.name)}</span><div class="opp-bar-wrap" style="width:${widthPct}%"><div class="opp-seg win" style="width:${wPct}%"></div><div class="opp-seg draw" style="width:${dPct}%"></div><div class="opp-seg loss" style="width:${lPct}%"></div></div><span class="opp-record">${o.wins}-${o.draws}-${o.losses}</span></div>`;
  }).join("");
}
function renderOpponentBreakdown(s){
  if(!s.opponentBreakdown.length) return "";
  const easiest=s.opponentBreakdown.filter(o=>o.wins>0).sort((a,b)=>b.wins-a.wins||b.matches-a.matches).slice(0,5);
  const toughest=s.opponentBreakdown.filter(o=>o.losses>0).sort((a,b)=>b.losses-a.losses||b.matches-a.matches).slice(0,5);
  return `<div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="section-head"><h2>⭐ Топ-5 найлегших суперників</h2></div><div class="small muted" style="margin-bottom:10px">Найбільше перемог саме проти цієї команди.</div>${renderOpponentTopList(easiest,"wins")}</div>
    <div class="card"><div class="section-head"><h2>💀 Топ-5 найважчих суперників</h2></div><div class="small muted" style="margin-bottom:10px">Найбільше поразок саме від цієї команди.</div>${renderOpponentTopList(toughest,"losses")}</div>
  </div>`;
}
function exportPlayerCard(playerId){
  const s=computePlayerStats(playerId);
  const W=800,H=1000;
  const canvas=document.createElement("canvas");
  canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext("2d");
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,"#1b2440"); grad.addColorStop(1,"#0b0f1f");
  ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
  ctx.strokeStyle="rgba(255,255,255,0.18)"; ctx.lineWidth=4; ctx.strokeRect(12,12,W-24,H-24);
  ctx.textAlign="center";
  ctx.font="130px sans-serif"; ctx.fillText(s.player.avatar||"⚽", W/2, 190);
  ctx.fillStyle="#ffffff"; ctx.font="bold 50px sans-serif"; ctx.fillText(s.player.name, W/2, 265);
  ctx.fillStyle="#8ea6ff"; ctx.font="26px sans-serif";
  ctx.fillText(s.topOwnTeam?`Улюблена команда: ${s.topOwnTeam.name}`:"Ще без улюбленої команди", W/2, 305);
  ctx.strokeStyle="rgba(255,255,255,0.18)"; ctx.beginPath(); ctx.moveTo(60,340); ctx.lineTo(W-60,340); ctx.stroke();
  const stats=[
    ["Матчів", String(s.matches)],
    ["В–Н–П", `${s.wins}–${s.draws}–${s.losses}`],
    ["Win rate", s.winRate.toFixed(1)+"%"],
    ["Голи (заб:проп)", `${s.goalsFor}:${s.goalsAgainst}`],
    ["Різниця голів", (s.gd>0?"+":"")+s.gd],
    ["🟨 / 🟥", `${s.yellow} / ${s.red}`],
    ["Турнірів виграно", String(s.tournamentsWon.length)],
    ["Найкраще місце", s.bestPlacement?s.bestPlacement.label:"—"],
    ["Найдовша серія перемог", String(s.longestWinStreak)],
    ["Рекорд голів за матч", s.bestScoredRecord?String(s.bestScoredRecord.goals):"—"]
  ];
  let y=400;
  stats.forEach(([label,val])=>{
    ctx.textAlign="left"; ctx.fillStyle="#9aa4c7"; ctx.font="25px sans-serif"; ctx.fillText(label,70,y);
    ctx.textAlign="right"; ctx.fillStyle="#ffffff"; ctx.font="bold 28px sans-serif"; ctx.fillText(val,W-70,y);
    y+=59;
  });
  const badges=getPlayerBadges(playerId);
  if(badges.length){
    ctx.textAlign="center"; ctx.font="46px sans-serif";
    ctx.fillText(badges.slice(0,6).map(b=>b.icon).join("   "), W/2, y+40);
  }
  ctx.textAlign="center"; ctx.fillStyle="#5c6a99"; ctx.font="18px sans-serif";
  ctx.fillText("Картка менеджера • Tournament Manager", W/2, H-36);
  const url=canvas.toDataURL("image/png");
  const a=document.createElement("a");
  a.href=url; a.download=`${s.player.name.replace(/[^\p{L}\p{N}]+/gu,"_")}_card.png`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  toast("Картку збережено","success");
}
function renderTop5Card(icon,label,items,o){
  const max=Math.max(1,...items.map(x=>o.value(x)));
  return `<div class="card top5-card"><div class="card-title">${icon} ${label}</div>${items.length?`<ol class="top5-list">${items.map((x,i)=>`<li class="top5-row"><span class="top5-rank top5-rank-${i+1}">${i+1}</span><div class="top5-body"><div class="top5-head"><span class="team-link" data-action="select-footballer" data-footballer="${x.id}">${esc(x.name)}</span><strong class="top5-val">${o.fmt?o.fmt(x):o.value(x)}${o.unit?`<span class="top5-unit"> ${o.unit}</span>`:""}</strong></div><div class="top5-bar"><span style="width:${Math.max(4,Math.round(o.value(x)/max*100))}%"></span></div><div class="small muted">${esc(x.pos)} • ${o.sub(x)}</div></div></li>`).join("")}</ol>`:`<div class="empty">—</div>`}</div>`;
}
function renderPlayerDetail(playerId){
  const s=computePlayerStats(playerId);
  const excl=!!app.excludeSelfPlay;
  const otherPlayers=app.database.players.filter(p=>p.id!==playerId);
  const hthId=(app.hthOpponentId&&otherPlayers.some(p=>p.id===app.hthOpponentId))?app.hthOpponentId:(otherPlayers[0]?.id||null);
  const hth=hthId?computeHeadToHead(playerId,hthId):null;
  const otherStats=hthId?computePlayerStats(hthId):null;
  const cmpRow=(label,a,b,fmt=x=>x)=>`<tr><td>${label}</td><td><strong>${fmt(a)}</strong></td><td><strong>${fmt(b)}</strong></td></tr>`;
  /* Значення нижче показуються «чистими» (без матчів проти власної другої команди), коли активний
     свіч «Без самограю» вгорі — той самий свіч, що й на лідерборді менеджерів. */
  const vMatches=excl?s.cleanMatches:s.matches, vWins=excl?s.cleanWins:s.wins, vDraws=excl?s.cleanDraws:s.draws, vLosses=excl?s.cleanLosses:s.losses;
  const vWinRate=excl?s.cleanWinRate:s.winRate;
  const vGoalsFor=excl?s.cleanGoalsFor:s.goalsFor, vGoalsAgainst=excl?s.cleanGoalsAgainst:s.goalsAgainst, vGd=excl?s.cleanGd:s.gd;
  const vYellow=excl?s.cleanYellow:s.yellow, vRed=excl?s.cleanRed:s.red;
  const vWinStreak=excl?s.cleanLongestWinStreak:s.longestWinStreak, vUnbeatenStreak=excl?s.cleanLongestUnbeatenStreak:s.longestUnbeatenStreak;
  return `<div class="page-head"><div><h1>${s.player.avatar||"⚽"} ${esc(s.player.name)}</h1><p>Статистика гравця за всіма контрольованими командами у всіх турнірах (${s.controlledCount} прив'язок команда↔турнір).</p>${(()=>{const badges=getPlayerBadges(playerId);return badges.length?`<div class="badge-row" style="margin-top:8px">${badges.map(b=>`<span class="badge-pill" title="${esc(b.label)}">${b.icon} ${esc(b.label)}</span>`).join("")}</div>`:"";})()}</div><div class="actions" style="align-items:center">${selfPlayToggleHtml()}<button class="btn" data-action="export-player-card" data-player="${playerId}">🖼️ Зберегти картку</button><button class="btn btn-secondary" data-action="back-to-players">← Усі гравці</button></div></div>
  <div class="grid grid-4">
    <div class="card"><div class="card-title">Матчів</div><div class="metric blue">${vMatches}</div></div>
    <div class="card"><div class="card-title">В / Н / П</div><div class="metric">${vWins} / ${vDraws} / ${vLosses}</div><div class="metric-sub">Win rate ${vWinRate.toFixed(1)}%</div></div>
    <div class="card"><div class="card-title">Забито : Пропущено</div><div class="metric green">${vGoalsFor}:${vGoalsAgainst}</div><div class="metric-sub">РГ ${vGd>0?"+":""}${vGd}</div></div>
    <div class="card"><div class="card-title">🟨 Жовті / 🟥 Червоні</div><div class="metric">${vYellow} / ${vRed}</div></div>
  </div>
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="card-title">🔥 Найдовша серія перемог</div><div class="metric green">${vWinStreak}</div></div>
    <div class="card"><div class="card-title">🛡️ Найдовша серія без поразок</div><div class="metric blue">${vUnbeatenStreak}</div></div>
  </div>
  <div class="grid grid-3" style="margin-top:14px">
    <div class="card"><div class="card-title">Турнірів виграно</div><div class="metric green">${s.tournamentsWon.length}</div>${s.tournamentsWon.length?`<div class="small muted" style="margin-top:6px">${s.tournamentsWon.map(esc).join(", ")}</div>`:""}</div>
    <div class="card"><div class="card-title">Найкраще місце</div><div class="metric">${s.bestPlacement?esc(s.bestPlacement.label):"—"}</div>${s.bestPlacement?`<div class="small muted" style="margin-top:6px">${esc(s.bestPlacement.tournamentName)}</div>`:""}</div>
    <div class="card"><div class="card-title">Найгірший результат</div><div class="metric">${s.worstPlacement?esc(s.worstPlacement.label):"—"}</div>${s.worstPlacement?`<div class="small muted" style="margin-top:6px">${esc(s.worstPlacement.tournamentName)}</div>`:""}</div>
  </div>
  <div class="grid grid-3" style="margin-top:14px">
    <div class="card"><div class="card-title">Улюблена команда</div><div class="metric">${s.topOwnTeam?esc(s.topOwnTeam.name):"—"}</div>${s.topOwnTeam?`<div class="small muted" style="margin-top:6px">${s.topOwnTeam.count} матч(ів)</div>`:""}</div>
    <div class="card"><div class="card-title">Найчастіший суперник</div><div class="metric">${s.topOpponent?esc(s.topOpponent.name):"—"}</div>${s.topOpponent?`<div class="small muted" style="margin-top:6px">${s.topOpponent.count} матч(ів)</div>`:""}</div>
    <div class="card"><div class="card-title">Найчастіше програвав</div><div class="metric red">${s.topLossOpponent?esc(s.topLossOpponent.name):"—"}</div>${s.topLossOpponent?`<div class="small muted" style="margin-top:6px">${s.topLossOpponent.count} поразк(и)</div>`:""}</div>
  </div>
  ${(()=>{
    const fav=managerFavorites(playerId,excl);
    if(!fav.pool.length) return "";
    return `<div class="grid grid-3" style="margin-top:14px">
      ${renderTop5Card("💙","Улюблений гравець — топ-10",fav.favoriteTop,{value:x=>x.min,fmt:x=>fmtMinutes(x.min),unit:"",sub:x=>`${x.apps} матч. · `+(x.avg?`AVG ${x.avg.toFixed(1)}`:"AVG —")})}
      ${renderTop5Card("⚽","Бомбардир менеджера — топ-10",fav.topScorers,{value:x=>x.gls,unit:"гол.",sub:x=>`${x.apps} матч(ів)`})}
      ${renderTop5Card("🎯","Асистент менеджера — топ-10",fav.topAssists,{value:x=>x.ast,unit:"ас.",sub:x=>`${x.apps} матч(ів)`})}
    </div>
    <div class="pitch-card" style="margin-top:14px">
      <div class="pitch-head"><h3>👑 Прайм-команда менеджера</h3><span class="small muted">${esc(app.pitchScheme)} • найкращі гравці за середнім AVG у складі менеджера${excl?" • без самограю":""}</span></div>
      ${renderPitch(fav.primeTeam)}
    </div>`;
  })()}
  <div class="grid grid-2" style="margin-top:14px">
    <div class="card"><div class="card-title">Рекорд забитих голів за матч</div><div class="metric green">${s.bestScoredRecord?s.bestScoredRecord.goals:"—"}</div>${s.bestScoredRecord?`<div class="small muted" style="margin-top:6px">${esc(s.bestScoredRecord.team)} проти ${esc(s.bestScoredRecord.opponent)} • ${esc(s.bestScoredRecord.tournamentName)}</div>`:""}</div>
    <div class="card"><div class="card-title">Рекорд пропущених голів за матч</div><div class="metric red">${s.bestConcededRecord?s.bestConcededRecord.goals:"—"}</div>${s.bestConcededRecord?`<div class="small muted" style="margin-top:6px">${esc(s.bestConcededRecord.team)} проти ${esc(s.bestConcededRecord.opponent)} • ${esc(s.bestConcededRecord.tournamentName)}</div>`:""}</div>
  </div>
  ${typeof eloProfileHtml==="function"?eloProfileHtml("mgr",playerId):""}${renderRecordsProfileSection("manager",playerId)}
  ${renderPlacementFunnel(s)}
  ${renderOpponentBreakdown(s)}
  ${s.progress.length>=2?`<div class="section card" style="margin-top:14px"><div class="section-head"><h2>Динаміка балів по турнірах</h2></div>${renderPointsSparkline(s.progress)}</div>`:""}
  ${s.placements.length?`<div class="section card" style="margin-top:14px"><div class="section-head"><h2>Усі місця по турнірах</h2></div><div class="table-wrap"><table><thead><tr><th>Турнір</th><th>Місце</th></tr></thead><tbody>${s.placements.slice().sort((a,b)=>a.rank-b.rank).map(p=>`<tr><td>${esc(p.tournamentName)}</td><td><strong>${esc(p.label)}</strong></td></tr>`).join("")}</tbody></table></div></div>`:""}
  <div class="section card" style="margin-top:14px">
    <div class="section-head"><h2>Особисті зустрічі та порівняння з гравцем</h2>${otherPlayers.length?`<select id="hthOpponentSelect">${otherPlayers.map(p=>`<option value="${p.id}" ${p.id===hthId?"selected":""}>${esc(p.name)}</option>`).join("")}</select>`:""}</div>
    ${!otherPlayers.length?`<div class="empty">Додай іншого гравця, щоб порівняти статистику.</div>`:`
      <div class="table-wrap"><table><thead><tr><th>Показник</th><th>${esc(s.player.name)}</th><th>${esc(otherStats.player.name)}</th></tr></thead><tbody>
        ${cmpRow("Матчів",s.matches,otherStats.matches)}
        ${cmpRow("В / Н / П",`${s.wins}/${s.draws}/${s.losses}`,`${otherStats.wins}/${otherStats.draws}/${otherStats.losses}`)}
        ${cmpRow("Win rate",s.winRate,otherStats.winRate,x=>x.toFixed(1)+"%")}
        ${cmpRow("Голи (заб:проп)",`${s.goalsFor}:${s.goalsAgainst}`,`${otherStats.goalsFor}:${otherStats.goalsAgainst}`)}
        ${cmpRow("🟨 / 🟥",`${s.yellow}/${s.red}`,`${otherStats.yellow}/${otherStats.red}`)}
        ${cmpRow("Турнірів виграно",s.tournamentsWon.length,otherStats.tournamentsWon.length)}
        ${cmpRow("Найкраще місце",s.bestPlacement?s.bestPlacement.label:"—",otherStats.bestPlacement?otherStats.bestPlacement.label:"—")}
      </tbody></table></div>
      <hr class="sep">
      ${(!hth||!hth.matches)?`<div class="empty">Команди цих гравців ще не зустрічались одна проти одної.</div>`:
      `<div class="notice success">Особисті зустрічі: В ${hth.wins} — Н ${hth.draws} — П ${hth.losses}, голи ${hth.gf}:${hth.ga}, матчів: ${hth.matches}</div><div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Турнір</th><th>${esc(s.player.name)}</th><th>Рахунок</th><th>${esc(playerName(hthId))}</th></tr></thead><tbody>${hth.details.map(d=>`<tr><td>${esc(d.tournament)}</td><td>${esc(d.teamA)}</td><td><strong>${esc(d.score)}</strong></td><td>${esc(d.teamB)}</td></tr>`).join("")}</tbody></table></div>`}
    `}
  </div>`;
}
function renderCompareCard(x){return `<div class="card"><div class="section-head"><h2>${esc(x?.name||"—")}</h2></div><div class="grid grid-2"><div class="kpi-line"><span>Коефіцієнт</span><strong>${x?x.coefficient.toFixed(3):"—"}</strong></div><div class="kpi-line"><span>Бали</span><strong>${x?.points??"—"}</strong></div><div class="kpi-line"><span>Турніри</span><strong>${x?.tournaments??"—"}</strong></div><div class="kpi-line"><span>Матчі</span><strong>${x?.matches??"—"}</strong></div><div class="kpi-line"><span>Перемоги</span><strong>${x?.wins??"—"}</strong></div><div class="kpi-line"><span>Поразки</span><strong>${x?.losses??"—"}</strong></div><div class="kpi-line"><span>Win rate</span><strong>${x&&x.matches?(x.wins/x.matches*100).toFixed(1)+"%":"—"}</strong></div></div></div>`;}
function renderCompare(){
  const teams=app.database.teams.slice().sort(teamNameCompare);
  if(teams.length<2)return `<div class="page-head"><div><h1>Порівняння команд</h1><p>Кар'єрна статистика та особисті зустрічі.</p></div></div><div class="empty">Потрібно щонайменше дві команди у базі.</div>`;
  const id1=teams.some(t=>t.id===app.compareTeam1)?app.compareTeam1:teams[0].id;
  const id2=teams.some(t=>t.id===app.compareTeam2)?app.compareTeam2:(teams[1]?.id||teams[0].id);
  const stats=allTeamStats();
  const x1=stats.find(x=>x.id===id1),x2=stats.find(x=>x.id===id2);
  const sameTeam=id1===id2;
  const h2h=sameTeam?[]:headToHeadMatches(id1,id2);
  const wins1=h2h.filter(m=>m.winner===id1).length,wins2=h2h.filter(m=>m.winner===id2).length;
  const selector=`<div class="card"><div class="form-row"><div class="field"><label>Команда 1</label><select id="compareTeam1">${teams.map(t=>`<option value="${t.id}" ${t.id===id1?"selected":""}>${esc(t.name)}</option>`).join("")}</select></div><div class="pair-vs">VS</div><div class="field"><label>Команда 2</label><select id="compareTeam2">${teams.map(t=>`<option value="${t.id}" ${t.id===id2?"selected":""}>${esc(t.name)}</option>`).join("")}</select></div></div></div>`;
  if(sameTeam)return `<div class="page-head"><div><h1>Порівняння команд</h1><p>Кар'єрна статистика та особисті зустрічі між двома командами.</p></div></div>${selector}<div class="notice error" style="margin-top:12px">Обери дві різні команди для порівняння.</div>`;
  return `<div class="page-head"><div><h1>Порівняння команд</h1><p>Кар'єрна статистика та особисті зустрічі між двома командами.</p></div></div>${selector}${typeof eloCompareCardHtml==="function"?eloCompareCardHtml(id1,id2):""}<div class="section grid grid-2">${renderCompareCard(x1)}${renderCompareCard(x2)}</div><div class="section card"><div class="section-head"><h2>Особисті зустрічі</h2><span class="muted small">${h2h.length} матчів</span></div><div class="notice ${h2h.length?"success":""}">${h2h.length?`${esc(x1?.name)} ${wins1} — ${wins2} ${esc(x2?.name)}`:"Ці команди ще не грали одна з одною."}</div>${h2h.length?`<div class="timeline" style="margin-top:12px">${h2h.map(m=>`<div class="timeline-item"><div class="muted">${esc(m.season||"—")} • ${esc(m.tournamentName)} • ${esc(m.stage)}</div><div><span class="dot ${m.winner===id1?"win":"loss"}"></span>${esc((m.winner===id1?x1:x2)?.name||"—")} переміг</div></div>`).join("")}</div>`:""}</div>`;
}
function renderPlayoffs(){if(isUL(currentTournament()))return renderPlayoffsUL(currentTournament());const t=currentTournament(),qualified=qualifiedTeams(),p=t.playoffs,isGroups=t.format==="groups",mode=app.playoffViewMode||"bracket";const size=playoffSize(t),firstKey=playoffRoundsFor(t)[0]?.key,firstLabel=bracketRoundLabel(firstKey),qDesc=isGroups?`посіли топ-${qualifiersPerGroup(t)} місце у своїй групі`:`отримали ${swissWinsToQualify(t)} перемоги у Swiss`;return `<div class="page-head"><div><h1>Плей-офф</h1><p>${size} команд(и), які ${qDesc}, переходять у одноматчевий ${esc(firstLabel)}.</p></div><div class="actions"><span class="badge ${p.status==="complete"?"badge-qualified":p.status==="open"?"badge-active":"badge-pending"}">${p.status==="complete"?"ЗАВЕРШЕНО":p.status==="open"?"ВІДКРИТО":"ЗАБЛОКОВАНО"}</span></div></div><div class="notice ${qualified.length===size?"success":"warn"}">Qualified ${isGroups?"через групи":"через Swiss"}: <strong>${qualified.length}/${size}</strong>. ${isGroups?`Топ-${qualifiersPerGroup(t)} команди кожної з ${groupsCount(t)} груп.`:`Участь беруть команди з <strong>${swissWinsToQualify(t)}+ перемог</strong>.`} Пари визначаються у FIFA 20 і вводяться вручну.</div>${qualified.length===size&&p.status==="locked"?`<div class="section card"><div class="actions"><button class="btn btn-success" data-action="open-playoffs">Відкрити плей-офф</button></div></div>`:""}<div class="tabs" style="margin:14px 0"><button class="tab-btn ${mode==="bracket"?"active":""}" data-view-mode="bracket">🏆 Сітка плей-офф</button><button class="tab-btn ${mode==="list"?"active":""}" data-view-mode="list">📋 Введення результатів</button></div>${mode==="bracket"?renderPlayoffBracket():`<div class="section">${renderPlayoffSections()}</div>`}`;}
/* «Введення результатів» плей-офф: фільтр за раундом (стадією) і статусом матчів — як «Тур» / «Показати»
   у Єдиній Лізі. Стан — app.poRound ("" = усі стадії) і app.poStatus ("all" | "todo" | "done"). */
function renderPlayoffFilterBar(t,order){
  const all=t.playoffs.matches, done=ms=>ms.filter(m=>m.status==="complete").length;
  if(app.poRound&&!order.some(r=>r.key===app.poRound)) app.poRound="";
  const st=app.poStatus||"all";
  const chip=(key,label,ms,total)=>{ const dn=done(ms); const cls=ms.length&&dn===ms.length?"done":dn?"part":""; return `<button type="button" class="gchip ${cls} ${(app.poRound||"")===key?"active":""}" data-action="po-round" data-round="${escAttr(key)}">${esc(label)} <small>${dn}/${total}</small></button>`; };
  const sChip=(s,l)=>`<button type="button" class="gchip ${st===s?"active":""}" data-action="po-status" data-status="${s}">${l}</button>`;
  return `<div class="gchips"><span class="small muted gchips-label">Раунд:</span>${chip("","Усі",all,all.length)}${order.map(r=>{ const ms=all.filter(m=>m.roundKey===r.key); return chip(r.key,r.short||r.label,ms,Math.max(ms.length,expectedPlayoffMatches(r.key))); }).join("")}</div><div class="gchips"><span class="small muted gchips-label">Показати:</span>${sChip("all","Усі")}${sChip("todo","Без результату")}${sChip("done","Зіграні")}</div>`;
}
function renderPlayoffSections(){const t=currentTournament(),rules=pointRulesFor(t),order=playoffRoundsFor(t),firstKey=order[0]?.key;const bar=renderPlayoffFilterBar(t,order);const st=app.poStatus||"all";const statusOk=m=>st==="all"||(st==="done"?m.status==="complete":m.status!=="complete");const shown=order.filter(r=>!app.poRound||r.key===app.poRound);const html=shown.map(r=>{const all=t.playoffs.matches.filter(m=>m.roundKey===r.key);const ms=all.filter(statusOk);if(st!=="all"&&!ms.length&&!app.poRound)return "";const locked=t.playoffs.status==="locked"||((r.key!==firstKey)&&!playoffRoundCanOpen(r.key));const creator=st==="all";return `<div class="round-section"><div class="round-section-head"><h3>${esc(r.label)} <span class="badge ${r.key==="final"?"badge-qualified":"badge-active"}">+${playoffWinPoints(r.key,rules)} за перемогу</span></h3><span class="muted small">${all.length?(typeof rsbButtonHtml==="function"?rsbButtonHtml("playoff",r.key):"")+" ":""}${st==="all"?`${all.length} матчів`:`${ms.length} з ${all.length} матчів`}</span></div><div class="match-list">${ms.length?ms.map(m=>renderPlayoffMatch(m)).join(""):all.length?`<div class="card empty">${st==="done"?"Зіграних матчів у цьому раунді ще немає.":"Усі матчі цього раунду вже мають результат."}</div>`:locked?`<div class="card empty">Раунд ще не відкритий.</div>`:creator?`<div class="card"><div class="notice">Введи пари з FIFA 20 для цього раунду.</div>${renderPlayoffPairCreator(r.key)}</div>`:`<div class="card empty">Пар ще немає.</div>`}</div>${creator&&all.length&&all.length<expectedPlayoffMatches(r.key)&&!locked?`<div class="card" style="margin-top:8px">${renderPlayoffPairCreator(r.key)}</div>`:""}</div>`;}).join("");return bar+(html||`<div class="card empty" style="margin-top:10px">Матчів за обраним фільтром немає.</div>`);}
function getChampionOf(tournament){
  if(isLeague(tournament)){ const g=tournament.groups[0]; if(!g||!groupIsComplete(g))return null; const table=groupStandings(g,tournament); return table[0]?tournament.teams.find(x=>x.id===table[0].id):null; }
  if(isDoubleElim(tournament)){ const reset=tournament.playoffs.matches.find(m=>m.roundKey==="gf2"); const gf=tournament.playoffs.matches.find(m=>m.roundKey==="gf"); const decider=reset||gf; return decider&&decider.status==="complete"?tournament.teams.find(x=>x.id===decider.winner):null; }
  const f=tournament.playoffs.matches.find(m=>m.roundKey==="final"&&m.status==="complete");return f?tournament.teams.find(x=>x.id===f.winner):null;
}
function getChampion(){return getChampionOf(currentTournament());}
/* Обчислює порядок відображення матчів у кожній колонці сітки так, щоб матч завжди стояв
   навпроти (по вертикалі, посередині) двох матчів попереднього раунду, які в нього фідять —
   а не в тому порядку, в якому адмін вручну додав пари. Перший раунд лишається у порядку
   створення (це "база" дерева, орієнтир для решти). Для "third" (матч за 3 місце) джерело —
   програші SF, а не перемоги. */
/* Обчислює порядок відображення матчів у кожній колонці сітки. Авторитетний — той раунд, де
   адмін РЕАЛЬНО розставив пари (тобто найпізніший раунд, що вже існує) — саме ранні раунди
   підлаштовуються під нього (переміщуються так, щоб два "батьківські" матчі завжди стояли
   поруч навпроти свого "нащадка"), а не навпаки. Раунд без жодного пізнішого раунду з даними
   (найдальший вправо, який ще існує) лишається у порядку створення — це єдиний "вільний" анкер,
   від якого все інше рахується назад, у бік 1/16. Для "third" (матч за 3 місце) джерело —
   програші SF (вже у щойно порахованому порядку sf), а не перемоги. */
function computeBracketOrder(t){
  const order=playoffMainOrder(t);
  const layout=new Map();
  const byCreated=(a,b)=>new Date(a.createdAt)-new Date(b.createdAt);
  for(let idx=order.length-1; idx>=0; idx--){
    const key=order[idx];
    const matches=t.playoffs.matches.filter(m=>m.roundKey===key);
    const nextOrdered=layout.get(order[idx+1])||[];
    const placed=[],used=new Set();
    nextOrdered.forEach(nm=>{
      [nm.team1,nm.team2].forEach(teamId=>{
        if(!teamId) return;
        const p=matches.find(m=>m.status==="complete"&&m.winner===teamId&&!used.has(m.id));
        if(p){ placed.push(p); used.add(p.id); }
      });
    });
    const remaining=matches.filter(m=>!used.has(m.id)).sort(byCreated);
    layout.set(key,[...placed,...remaining]);
  }
  if(order.includes("sf")){
    const sfOrdered=layout.get("sf")||[];
    const thirdMatches=t.playoffs.matches.filter(m=>m.roundKey==="third");
    const placed=[],used=new Set();
    sfOrdered.forEach(sm=>{
      if(sm.status!=="complete") return;
      const loserId=sm.winner===sm.team1?sm.team2:sm.team1;
      if(!loserId) return;
      const p=thirdMatches.find(m=>(m.team1===loserId||m.team2===loserId)&&!used.has(m.id));
      if(p){ placed.push(p); used.add(p.id); }
    });
    const remaining=thirdMatches.filter(m=>!used.has(m.id)).sort(byCreated);
    layout.set("third",[...placed,...remaining]);
  }
  return layout;
}
function renderPlayoffBracket(){
  const t=currentTournament(),champion=getChampion(),layout=computeBracketOrder(t);
  const cols=playoffMainOrder(t).filter(k=>k!=="final").map(key=>renderBracketColumn(key,layout)).join("");
  return `<div class="bracket-layout">
  <div class="bracket-main card"><div class="bracket-shell">
    <div class="champion-banner ${champion?"has-champion":""}"><div class="confetti-layer" id="confettiLayer"></div>${champion?`<span class="trophy">🏆</span> Чемпіон турніру: <strong>${esc(champion.name)}</strong>`:`<span class="trophy dim">🏆</span> Чемпіон визначиться після фіналу`}</div>
    <div class="bracket-scroll" id="bracketScroll">
      <div class="bracket-columns" id="bracketColumns">
        <svg class="bracket-lines" id="bracketLines"></svg>
        ${cols}
        ${renderBracketFinalColumn(layout)}
      </div>
    </div>
    <div class="bracket-timeline" id="bracketTimeline"></div>
  </div></div>
  <aside class="match-panel card" id="matchPanel" aria-live="polite"></aside>
  </div>`;
}
function renderBracketColumn(key,layout){
  const real=(layout&&layout.get(key))||currentTournament().playoffs.matches.filter(m=>m.roundKey===key),total=expectedPlayoffMatches(key);
  const boxes=[];
  for(let i=0;i<total;i++){const m=real[i];boxes.push(m?renderBracketBox(m,key):renderBracketPlaceholder());}
  return `<div class="bracket-col" data-round="${key}"><div class="bracket-col-title">${esc(bracketRoundLabel(key))}</div><div class="bracket-col-matches">${boxes.join("")}</div></div>`;
}
function renderBracketFinalColumn(layout){
  const t=currentTournament(),final=t.playoffs.matches.find(m=>m.roundKey==="final"),thirdOrdered=(layout&&layout.get("third"))||t.playoffs.matches.filter(m=>m.roundKey==="third"),third=thirdOrdered[0],hasThird=playoffRoundsFor(t).some(x=>x.key==="third");
  return `<div class="bracket-col bracket-col-final" data-round="final"><div class="bracket-col-title">Фінал</div><div class="bracket-col-matches">${final?renderBracketBox(final,"final"):renderBracketPlaceholder()}</div>${hasThird?`<div class="bracket-col-title bracket-third-title">Матч за 3 місце</div><div class="bracket-col-matches">${third?renderBracketBox(third,"third"):renderBracketPlaceholder()}</div>`:""}</div>`;
}
function renderBracketBox(m,key){
  const a=getTeam(m.team1),b=getTeam(m.team2),complete=m.status==="complete",winA=complete&&m.winner===m.team1,winB=complete&&m.winner===m.team2;
  const pen=(m.pen1!=null&&m.pen2!=null)?`<div class="bracket-pen">пен. ${m.pen1}:${m.pen2}</div>`:"";
  return `<div class="bracket-box ${complete?"bracket-complete":""} ${key==="final"?"bracket-final-box":""}" id="bbox_${m.id}" data-match-id="${m.id}" data-round="${key}">
    <div class="bracket-team ${winA?"bracket-winner":""}" data-team="${a?a.id:""}"><span class="bracket-team-name">${a?teamNameWithAvatar(a.name,a.id):"TBD"}</span>${complete?`<span class="bracket-team-score">${m.score1}</span>`:""}</div>
    <div class="bracket-team ${winB?"bracket-winner":""}" data-team="${b?b.id:""}"><span class="bracket-team-name">${b?teamNameWithAvatar(b.name,b.id):"TBD"}</span>${complete?`<span class="bracket-team-score">${m.score2}</span>`:""}</div>
    ${pen}
  </div>`;
}
function renderBracketPlaceholder(){return `<div class="bracket-box bracket-placeholder"><div class="bracket-team"><span class="bracket-team-name muted">TBD</span></div><div class="bracket-team"><span class="bracket-team-name muted">TBD</span></div></div>`;}
function drawBracketConnectors(){
  const svg=document.getElementById("bracketLines"),cols=document.getElementById("bracketColumns");
  if(!svg||!cols) return;
  const w=cols.scrollWidth||cols.offsetWidth,h=cols.scrollHeight||cols.offsetHeight;
  svg.setAttribute("width",w);svg.setAttribute("height",h);svg.setAttribute("viewBox",`0 0 ${w} ${h}`);svg.innerHTML="";
  const containerRect=cols.getBoundingClientRect();
  const t=currentTournament(); if(!t) return;
  const mainOrder=playoffMainOrder(t);
  const pairs=[];
  for(let i=1;i<mainOrder.length;i++) pairs.push([mainOrder[i-1],mainOrder[i]]);
  if(mainOrder.includes("sf")) pairs.push(["sf","third"]);
  pairs.forEach(([prevKey,curKey])=>{
    t.playoffs.matches.filter(m=>m.roundKey===curKey).forEach(m=>{
      const curBox=document.getElementById(`bbox_${m.id}`); if(!curBox) return;
      [m.team1,m.team2].forEach(teamId=>{
        if(!teamId) return;
        const prevMatch=t.playoffs.matches.find(pm=>pm.roundKey===prevKey&&pm.status==="complete"&&pm.winner===teamId);
        if(!prevMatch) return;
        const prevBox=document.getElementById(`bbox_${prevMatch.id}`); if(!prevBox) return;
        const f=prevBox.getBoundingClientRect(),c=curBox.getBoundingClientRect();
        const x1=f.right-containerRect.left,y1=f.top+f.height/2-containerRect.top;
        const x2=c.left-containerRect.left,y2=c.top+c.height/2-containerRect.top;
        const midX=(x1+x2)/2;
        const path=document.createElementNS("http://www.w3.org/2000/svg","path");
        path.setAttribute("d",`M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`);
        path.setAttribute("class","bracket-line "+(m.status==="complete"?"bracket-line-complete":""));path.setAttribute("data-a",prevMatch.id);path.setAttribute("data-b",m.id);path.setAttribute("data-k",prevMatch.id+">"+m.id);path.setAttribute("data-team",teamId);
        svg.appendChild(path);
      });
    });
  });
}
function maybeTriggerConfetti(){
  const t=currentTournament(); if(!t) return;
  const champion=getChampion(); if(!champion) return;
  const key=t.id+"_"+champion.id;
  if(app._confettiFor===key) return;
  app._confettiFor=key;
  const layer=document.getElementById("confettiLayer"); if(!layer) return;
  const colors=["#ff6b6b","#feca57","#1dd1a1","#54a0ff","#c56cf0","#f8a5c2"];
  for(let i=0;i<40;i++){
    const el=document.createElement("span");
    el.className="confetti-piece";
    el.style.left=Math.random()*100+"%";
    el.style.background=colors[Math.floor(Math.random()*colors.length)];
    el.style.animationDelay=(Math.random()*0.5)+"s";
    el.style.animationDuration=(1.8+Math.random()*1.3)+"s";
    layer.appendChild(el);
  }
  setTimeout(()=>{if(layer)layer.innerHTML="";},3200);
}
function playoffRoundCanOpen(key){const order=playoffRoundsFor(currentTournament()).map(x=>x.key),idx=order.indexOf(key);if(idx<=0)return currentTournament().playoffs.status==="open";if(key==="third"||key==="final")return currentTournament().playoffs.matches.filter(m=>m.roundKey==="sf"&&m.status==="complete").length===2;const prev=order[idx-1];return currentTournament().playoffs.matches.filter(m=>m.roundKey===prev&&m.status==="complete").length===expectedPlayoffMatches(prev);}
function renderPlayoffPairCreator(roundKey){const t=currentTournament(),order=playoffRoundsFor(t).map(x=>x.key),first=order[0];const qualified=t.teams.filter(x=>x.status==="qualified").sort(teamNameCompare),used=new Set(t.playoffs.matches.filter(m=>m.roundKey===roundKey).flatMap(m=>[m.team1,m.team2]));let candidates=qualified;if(isUL(t)&&(roundKey==="prelim"||roundKey==="r16")){candidates=ulPairCandidates(t,roundKey);}else if(roundKey!==first){if(roundKey==="third"){candidates=t.playoffs.matches.filter(m=>m.roundKey==="sf"&&m.status==="complete").map(m=>getTeam(m.winner===m.team1?m.team2:m.team1)).filter(Boolean);}else if(roundKey==="final"&&order.includes("sf")){candidates=t.playoffs.matches.filter(m=>m.roundKey==="sf"&&m.status==="complete").map(m=>getTeam(m.winner)).filter(Boolean);}else{const idx=order.indexOf(roundKey),prevKey=order[idx-1];candidates=t.playoffs.matches.filter(m=>m.roundKey===prevKey&&m.status==="complete").map(m=>m.winner).map(id=>getTeam(id)).filter(Boolean);}}candidates=candidates.filter(x=>!used.has(x.id)).sort(teamNameCompare);const id=`pf_${roundKey}`;return `<div class="pair-row playoff-pair-row"><div class="field"><label>Команда 1</label><select id="${id}_1">${candidates.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")||`<option value="">Немає доступних</option>`}</select></div><div class="pair-vs">VS</div><div class="field"><label>Команда 2</label><select id="${id}_2">${candidates.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")||`<option value="">Немає доступних</option>`}</select></div><button class="btn btn-small" data-action="add-playoff-pair" data-round-key="${roundKey}">Додати</button></div>`;}
function renderPlayoffMatch(m){const a=getTeam(m.team1),b=getTeam(m.team2),wa=m.status==="complete"&&m.winner===m.team1,wb=m.status==="complete"&&m.winner===m.team2;const complete=m.status==="complete";return `<div class="match-card-wrap"><div class="match-card score-match ${complete?"completed":""}"><div class="match-team ${wa?"match-winner":""}"><div>${a?teamNameWithAvatar(a.name,a.id):"—"}</div></div>${renderScoreForm(m,{context:"playoff",allowDraw:false})}<div class="match-team right ${wb?"match-winner":""}"><div>${b?teamNameWithAvatar(b.name,b.id):"—"}</div></div><div class="actions"><button class="btn btn-small btn-danger" data-action="delete-playoff-match" data-match="${m.id}" ${complete?"disabled":""}>×</button></div></div>${complete?`<div class="score-result-line">Переміг ${wa?(a?teamNameWithAvatar(a.name,a.id):"—"):(b?teamNameWithAvatar(b.name,b.id):"—")} — ${m.score1}:${m.score2}${(m.pen1!=null&&m.pen2!=null)?` (пен. ${m.pen1}:${m.pen2})`:""}</div>`:""}${a&&b?renderPlayerStatsPanel(m,{context:"playoff"}):""}</div>`;}
function renderDoubleElimMatch(m){const a=getTeam(m.team1),b=getTeam(m.team2),wa=m.status==="complete"&&m.winner===m.team1,wb=m.status==="complete"&&m.winner===m.team2;const complete=m.status==="complete";const locked=m.roundKey==="gf"||m.roundKey==="gf2";return `<div class="match-card-wrap"><div class="match-card score-match ${complete?"completed":""}"><div class="match-team ${wa?"match-winner":""}"><div>${a?teamNameWithAvatar(a.name,a.id):"—"}</div></div>${renderScoreForm(m,{context:"doubleelim",allowDraw:false})}<div class="match-team right ${wb?"match-winner":""}"><div>${b?teamNameWithAvatar(b.name,b.id):"—"}</div></div><div class="actions">${locked?"":`<button class="btn btn-small btn-danger" data-action="delete-de-match" data-match="${m.id}" ${complete?"disabled":""}>×</button>`}</div></div>${complete?`<div class="score-result-line">Переміг ${wa?(a?teamNameWithAvatar(a.name,a.id):"—"):(b?teamNameWithAvatar(b.name,b.id):"—")} — ${m.score1}:${m.score2}${(m.pen1!=null&&m.pen2!=null)?` (пен. ${m.pen1}:${m.pen2})`:""}</div>`:""}${a&&b?renderPlayerStatsPanel(m,{context:"doubleelim"}):""}</div>`;}
function renderDoubleElimPairCreator(roundKey){
  const t=currentTournament(),used=new Set(deMatchesFor(t,roundKey).flatMap(m=>[m.team1,m.team2]));
  const candidates=deCandidatesFor(t,roundKey).filter(x=>!used.has(x.id));
  const id=`de_${roundKey}`;
  return `<div class="pair-row playoff-pair-row"><div class="field"><label>Команда 1</label><select id="${id}_1">${candidates.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")||`<option value="">Немає доступних</option>`}</select></div><div class="pair-vs">VS</div><div class="field"><label>Команда 2</label><select id="${id}_2">${candidates.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join("")||`<option value="">Немає доступних</option>`}</select></div><button class="btn btn-small" data-action="add-de-pair" data-round-key="${roundKey}">Додати</button></div>`;
}
function renderDoubleElimSection(round){
  const t=currentTournament(),ms=deMatchesFor(t,round.key),canOpen=deRoundCanOpen(t,round.key),expected=deExpectedMatches(t,round.key);
  return `<div class="round-section"><div class="round-section-head"><h3>${esc(round.label)} ${round.type==="dropin"?`<span class="badge badge-active" title="Сюди приєднуються програні з WB">+dropin</span>`:""}</h3><span class="muted small">${ms.length?(typeof rsbButtonHtml==="function"?rsbButtonHtml("playoff",round.key):"")+" ":""}${ms.length}/${expected} матчів</span></div><div class="match-list">${ms.length?ms.map(m=>renderDoubleElimMatch(m)).join(""):canOpen?`<div class="card"><div class="notice">Раунд відкритий — додай пари.</div>${renderDoubleElimPairCreator(round.key)}</div>`:`<div class="card empty">Чекає завершення попереднього раунду.</div>`}</div>${ms.length&&ms.length<expected&&canOpen?`<div class="card" style="margin-top:8px">${renderDoubleElimPairCreator(round.key)}</div>`:""}</div>`;
}
function renderDoubleElim(){
  const t=currentTournament(),{wb,lb}=doubleElimStructureFor(t);
  const gf=t.playoffs.matches.find(m=>m.roundKey==="gf"),gf2=t.playoffs.matches.find(m=>m.roundKey==="gf2");
  const champion=getChampion();
  return `<div class="page-head"><div><h1>Сітка подвійного вибування</h1><p>${doubleElimParticipants(t)} команд. Верхня сітка (WB) — звичайний плей-офф; програш переводить команду у нижню сітку (LB). Вибуття — лише після 2-ї поразки.</p></div><div class="actions">${champion?`<span class="badge badge-qualified">🏆 ${esc(champion.name)}</span>`:`<span class="badge ${t.playoffs.status==="complete"?"badge-qualified":"badge-active"}">${t.playoffs.status==="complete"?"ЗАВЕРШЕНО":"ТРИВАЄ"}</span>`}</div></div>
  <div class="section"><div class="section-head"><h2>Верхня сітка (Winners Bracket)</h2></div>${wb.map(r=>renderDoubleElimSection(r)).join("")}</div>
  <div class="section"><div class="section-head"><h2>Нижня сітка (Losers Bracket)</h2></div>${lb.length?lb.map(r=>renderDoubleElimSection(r)).join(""):`<div class="empty">Для 2 учасників нижньої сітки немає.</div>`}</div>
  <div class="section"><div class="section-head"><h2>Гранд-фінал</h2></div>${gf?renderDoubleElimMatch(gf):`<div class="card empty">Чекає завершення фіналів обох сіток.</div>`}${gf&&gf.status==="complete"&&gf.winner!==gf.wbSide?`<div class="notice warn" style="margin-top:8px">Команда з нижньої сітки виграла гранд-фінал — потрібен вирішальний матч-реванш.</div>`:""}${gf2?`<div style="margin-top:10px">${renderDoubleElimMatch(gf2)}</div>`:""}</div>`;
}

function renderTeamDatabase(){
  const rows=allTeamStats().sort((a,b)=>b.coefficient-a.coefficient||a.name.localeCompare(b.name,"uk",{sensitivity:"base"}));
  return `<div class="page-head"><div><h1>База команд</h1><p>Єдиний список клубів між сезонами. <strong>Eligible</strong> означає, що команда може бути включена до наступного турніру.</p></div><div class="actions"><button class="btn btn-secondary" data-action="select-all-eligible">Усі доступні</button></div></div>
  <div class="notice">Тут можна виключити команду з наступного сезону, не видаляючи її історію та коефіцієнт. Наприклад, через втрату рейтингу після трансферів.</div>
  <div class="section card"><div class="table-wrap"><table><thead><tr><th>#</th><th>Емблема</th><th>Колір</th><th>Команда</th><th>Коефіцієнт</th><th>Турніри</th><th>Матчі</th><th>Статус</th><th></th></tr></thead><tbody>
  ${rows.length?rows.map((x,i)=>`<tr><td>${i+1}</td><td><select class="clubEmblemSelect" data-club-id="${x.id}"><option value="">—</option>${CLUB_EMBLEMS.map(em=>`<option value="${em}" ${clubEmblemFor(x.id)===em?"selected":""}>${em}</option>`).join("")}</select></td><td><input type="color" class="clubColorInput" data-club-id="${x.id}" value="${clubColorFor(x.id)||"#6c8cff"}"></td><td><span class="team-link" data-action="global-team-details" data-team="${x.id}">${esc(x.name)}</span></td><td><strong>${x.matches?x.coefficient.toFixed(3):"—"}</strong></td><td>${x.tournaments}</td><td>${x.matches}</td><td><span class="badge ${x.eligible!==false?"badge-qualified":"badge-eliminated"}">${x.eligible!==false?"ELIGIBLE":"OUT"}</span></td><td><button class="btn btn-small ${x.eligible!==false?"btn-danger":"btn-success"}" data-action="toggle-eligibility" data-team="${x.id}">${x.eligible!==false?"Виключити":"Допустити"}</button></td></tr>`).join(""):`<tr><td colspan="9" class="empty">База команд порожня.</td></tr>`}
  </tbody></table></div></div>`;
}

function renderSettings(){const t=currentTournament();return `<div class="page-head"><div><h1>Налаштування</h1><p>Турніри, сезони та локальні резервні копії.</p></div></div><div class="grid grid-2"><div class="card"><div class="section-head"><h2>Поточний турнір</h2></div><div class="field"><label>Назва</label><input id="tournamentName" type="text" value="${escAttr(t.name)}"></div><div class="field" style="margin-top:10px"><label>Сезон</label><input id="tournamentSeason" type="text" value="${escAttr(t.season)}"></div><div class="field" style="margin-top:10px"><label>Тип турніру</label><select id="tournamentTeamType"><option value="club" ${tournamentTeamType(t)==="club"?"selected":""}>🏟️ Клубний турнір</option><option value="national" ${tournamentTeamType(t)==="national"?"selected":""}>🏳️ Турнір збірних</option></select></div><button class="btn" style="margin-top:10px" data-action="save-tournament-meta">Зберегти</button><hr class="sep"><div class="kpi-line"><span>Формат</span><strong>${esc(TOURNAMENT_FORMATS.find(f=>f.key===t.format)?.label||t.format)}</strong></div><div class="kpi-line"><span>Команд</span><strong>${t.teams.length}/${tournamentParticipants(t)}</strong></div>${isGroupLike(t)?`<div class="kpi-line"><span>${(isLeague(t)||isUL(t))?"Матчів завершено":"Груп завершено"}</span><strong>${(isLeague(t)||isUL(t))?(t.groups[0]?.matches.filter(m=>m.status==="complete").length||0)+"/"+(t.groups[0]?.matches.length||0):t.groups.filter(g=>groupIsComplete(g)).length+"/"+t.groups.length}</strong></div>`:isDoubleElim(t)?`<div class="kpi-line"><span>Стан сітки</span><strong>${t.playoffs.status==="complete"?"Завершено":"Триває"}</strong></div>`:`<div class="kpi-line"><span>Swiss</span><strong>R${currentSwissRound()}</strong></div>`}${!isLeague(t)&&!isDoubleElim(t)?`<div class="kpi-line"><span>Плей-офф</span><strong>${t.playoffs.status}</strong></div>`:""}</div><div class="card"><div class="section-head"><h2>Бонусні очки цього турніру</h2></div><div class="notice">Впливають лише на розрахунок балів/коефіцієнта для «${esc(t.name)}» (загальний рейтинг). ${isGroupLike(t)?"Турнірна таблиця завжди рахується за фіксованою схемою: перемога = 3, нічия = 1 — ці бонусні бали на неї не впливають.":""} Інші сезони зберігають власні правила.</div><div id="pointRulesForm" style="margin-top:10px">${pointRuleFieldsFor(t).map(f=>`<div class="field" style="margin-top:8px"><label>${f.label}</label><input type="number" step="1" id="rule_${f.key}" value="${Number(pointRulesFor(t)[f.key])}"></div>`).join("")}</div><button class="btn" style="margin-top:10px" data-action="save-point-rules">Зберегти бонусні очки</button><button class="btn btn-secondary" style="margin-top:10px" data-action="reset-point-rules">Скинути до стандартних</button></div>${renderTiebreakSettings(t)}${renderSandboxCard()}${renderConstructorWizard()}<div class="section card"><div class="section-head"><h2>Збережені турніри</h2><span class="muted small">${app.database.tournaments.length}</span></div>${app.database.tournaments.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).map(x=>`<div class="team-row tournament-row"><div><strong>${esc(x.name)}</strong><div class="small muted">Сезон ${esc(x.season||"—")} • ${x.teams.length}/${tournamentParticipants(x)} • ${TOURNAMENT_FORMATS.find(f=>f.key===x.format)?.label||x.format} • ${x.id===app.activeTournamentId?"поточний":""}</div></div><div class="actions">${x.id===app.activeTournamentId?`<span class="badge badge-active">ACTIVE</span>`:`<button class="btn btn-secondary btn-small" data-action="switch-tournament" data-tournament="${x.id}">Відкрити</button>`}<button class="btn btn-danger btn-small" data-action="delete-tournament" data-tournament="${x.id}" ${app.database.tournaments.length===1?"disabled":""}>Видалити</button></div></div>`).join("")}</div><div class="section card"><div class="section-head"><h2>Резервні копії та перегляд</h2></div><div class="notice success">Усі турніри, рейтинги та історія зберігаються локально.</div><div class="actions" style="margin-top:12px"><button class="btn" data-action="export">Експортувати всю базу JSON</button><button class="btn btn-secondary" data-action="import">Імпортувати базу JSON</button><button class="btn btn-secondary" data-action="export-readonly">📄 Експорт read-only перегляду поточного турніру (HTML)</button></div><div class="small muted" style="margin-top:8px">Read-only файл — це окрема, самодостатня HTML-сторінка зі знімком поточного стану турніру (без можливості редагування). Її можна надіслати будь-кому — вона відкривається в будь-якому браузері без інтернету й без цього додатку. Це не "живе" посилання: подальші зміни в турнірі на ній не з'являться, потрібно експортувати знімок заново.</div></div>`;}
function renderConstructorWizard(){
  return `<div class="card"><div class="section-head"><h2>🛠️ Конструктор турнірів — новий турнір</h2></div><div class="field"><label>Тип турніру</label><select id="newTournamentTeamType"><option value="club">🏟️ Клубний турнір</option><option value="national">🏳️ Турнір збірних</option></select></div><div class="field" style="margin-top:10px"><label>Формат турніру</label><select id="newTournamentFormat">${TOURNAMENT_FORMATS.map(f=>`<option value="${f.key}">${f.label}</option>`).join("")}</select></div><div class="field" style="margin-top:10px"><label>Назва</label><input id="newTournamentName" type="text" value="Tournament"></div><div class="field" style="margin-top:10px"><label>Сезон</label><input id="newTournamentSeason" type="text" value="${new Date().getFullYear()}"></div>
  <div id="newTournamentSwissFields" style="margin-top:10px">
    <div class="notice">Швейцарський етап: обери кількість учасників і скільки перемог потрібно для кваліфікації у плей-офф (кількість поразок для вильоту — та сама цифра). Кількість раундів рахується автоматично.</div>
    <div class="field" style="margin-top:8px"><label>Кількість учасників: <strong id="participantsSliderVal">${DEFAULT_SWISS_PARTICIPANTS}</strong></label><input id="newTournamentParticipants" type="range" min="0" max="${PARTICIPANT_OPTIONS.length-1}" step="1" value="${PARTICIPANT_OPTIONS.indexOf(DEFAULT_SWISS_PARTICIPANTS)}" list="participantOptionsList"><datalist id="participantOptionsList">${PARTICIPANT_OPTIONS.map((n,i)=>`<option value="${i}" label="${n}"></option>`).join("")}</datalist></div>
    <div class="field" style="margin-top:8px"><label>Перемог для кваліфікації: <strong id="winsSliderVal">${DEFAULT_SWISS_WINS}</strong></label><input id="newTournamentWins" type="range" min="1" max="7" step="1" value="${DEFAULT_SWISS_WINS}"></div>
    <div class="notice" id="winsRoundsHint" style="margin-top:8px">Раундів: ${swissTotalRounds(DEFAULT_SWISS_WINS)}. Плей-офф: половина учасників (${DEFAULT_SWISS_PARTICIPANTS/2}).</div>
    <label class="check-row" style="margin-top:8px"><input type="checkbox" id="newTournamentAutoPair"> Дозволити автоматичне утворення пар у корзині (можна й вручну, як і раніше — це просто додаткова кнопка)</label>
    <label class="check-row" style="margin-top:6px"><input type="checkbox" id="newTournamentThirdPlace" checked> Матч за 3 місце у плей-офф</label>
  </div>
  <div id="newTournamentGroupFields" style="margin-top:10px;display:none">
    <div class="notice">Груповий етап: обери кількість груп, розмір групи та скільки команд з групи виходить у плей-офф. Кількість груп × кількість кваліфікантів має утворювати рівну сітку плей-офф (2, 4, 8, 16...).</div>
    <div class="field" style="margin-top:8px"><label>Кількість груп: <strong id="groupsCountSliderVal">${DEFAULT_GROUPS_COUNT}</strong></label><input id="newTournamentGroupsCount" type="range" min="2" max="64" step="1" value="${DEFAULT_GROUPS_COUNT}"></div>
    <div class="field" style="margin-top:8px"><label>Команд у групі: <strong id="teamSizeSliderVal">${DEFAULT_TEAM_SIZE}</strong></label><input id="newTournamentTeamSize" type="range" min="2" max="12" step="1" value="${DEFAULT_TEAM_SIZE}"></div>
    <div class="field" style="margin-top:8px"><label>Виходять у плей-офф: <strong id="qualifiersSliderVal">${DEFAULT_QUALIFIERS_PER_GROUP}</strong></label><input id="newTournamentQualifiers" type="range" min="1" max="4" step="1" value="${DEFAULT_QUALIFIERS_PER_GROUP}"></div>
    <div class="notice" id="groupsSummaryHint" style="margin-top:8px">Учасників: ${DEFAULT_GROUPS_COUNT*DEFAULT_TEAM_SIZE}. Плей-офф: ${DEFAULT_GROUPS_COUNT*DEFAULT_QUALIFIERS_PER_GROUP} команд.</div>
    <label class="check-row" style="margin-top:8px"><input type="checkbox" id="newTournamentDoubleRound"> Двоколовий груповий етап (кожна команда грає з кожною двічі)</label>
    <label class="check-row" style="margin-top:6px"><input type="checkbox" id="newTournamentThirdPlaceG" checked> Матч за 3 місце у плей-офф</label>
    <label class="check-row" style="margin-top:6px"><input type="checkbox" id="newTournamentCustomSizesToggle"> Групи різного розміру (замість однакового розміру для всіх)</label>
    <div class="field" id="customSizesField" style="margin-top:8px;display:none"><label>Розміри кожної групи через кому (сума = учасники), напр. "4,4,4,3"</label><textarea id="newTournamentCustomSizes" rows="2" placeholder="4, 4, 4, 4, 3"></textarea></div>
  </div>
  <div id="newTournamentLeagueFields" style="margin-top:10px;display:none">
    <div class="notice">Ліга: усі команди грають одна з одною за круговою системою. Плей-офф немає — переможець визначається турнірною таблицею.</div>
    <div class="field" style="margin-top:8px"><label>Кількість команд: <strong id="leagueParticipantsVal">16</strong></label><input id="newTournamentLeagueParticipants" type="range" min="3" max="40" step="1" value="16"></div>
    <label class="check-row" style="margin-top:8px"><input type="checkbox" id="newTournamentLeagueDouble"> Два кола (кожна команда грає з кожною двічі)</label>
  </div>
  <div id="newTournamentUlFields" style="margin-top:10px;display:none">
    <div class="notice">Єдина Ліга: рівно 64 команди. Перед стартом формуються 4 корзини по 16 за балами «Загального рейтингу». Кожна команда грає 4 матчі — по одному проти команди з кожної корзини (жеребкування). Єдина таблиця: 1–16 одразу в 1/16, 17–48 грають попередній одноматчевий раунд, 49–64 вибувають. Бали: перемога 2, нічия 1; вихід з 1–8 → 5, 9–16 → 4, 17–48 → 2; перемога в попередньому раунді → 1; далі як у стандартному плей-офф (змінюється в Налаштуваннях).</div>
    <label class="check-row" style="margin-top:8px"><input type="checkbox" id="newTournamentThirdPlaceUl" checked> Матч за 3 місце у плей-офф</label>
  </div>
  <div id="newTournamentDeFields" style="margin-top:10px;display:none">
    <div class="notice">Подвійне вибування: програш не виключає одразу — команда переходить у нижню сітку і вибуває лише після 2-ї поразки. Учасників має бути степінь двійки.</div>
    <div class="field" style="margin-top:8px"><label>Кількість учасників: <strong id="deParticipantsSliderVal">8</strong></label><input id="newTournamentDeParticipants" type="range" min="0" max="${PARTICIPANT_OPTIONS.length-1}" step="1" value="0" list="deParticipantOptionsList"><datalist id="deParticipantOptionsList">${PARTICIPANT_OPTIONS.map((n,i)=>`<option value="${i}" label="${n}"></option>`).join("")}</datalist></div>
  </div>
  <button class="btn btn-success" style="margin-top:14px" data-action="new-tournament">Створити окремий турнір</button><hr class="sep"><div class="small muted">Старі турніри не видаляються. Кожен сезон має власні команди, матчі та плей-офф і власну конфігурацію конструктора.</div></div>`;
}

function renderTimeline(m){const a=getTeam(m.team1),b=getTeam(m.team2),winner=getTeam(m.winner);return `<div class="timeline-item"><div class="muted">R${m.round}</div><div><span class="dot win"></span>${esc(winner?.name||"—")} переміг у матчі проти ${esc((winner?.id===a?.id?b:a)?.name||"—")}</div><div class="muted">${formatRecord(a)} / ${formatRecord(b)}</div></div>`;}

function updatePairSelects(){const basket=document.getElementById("pairBasket"),s1=document.getElementById("pairTeam1"),s2=document.getElementById("pairTeam2"),availability=document.getElementById("pairAvailability");if(!basket||!s1||!s2)return;const used=new Set(getRound(app.activeRound).matches.flatMap(m=>[m.team1,m.team2]));const teams=teamsInBasket(basket.value).filter(t=>!used.has(t.id)).sort(teamNameCompare);const opts=teams.length?teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join(""):`<option value="">Немає доступних команд</option>`;s1.innerHTML=opts;s2.innerHTML=opts;if(availability)availability.textContent=`${Math.floor(teams.length/2)} можливих пар`;
  const checkRepeat=()=>{
    const warn=document.getElementById("pairRepeatWarning"); if(!warn) return;
    if(s1.value&&s2.value&&s1.value!==s2.value&&teamsPlayedInTournament(s1.value,s2.value)){
      warn.innerHTML=`<div class="notice warn" style="margin-top:8px">⚠ Ці команди вже грали одна проти одної в цьому турнірі раніше.</div>`;
    } else warn.innerHTML="";
  };
  s1.onchange=checkRepeat; s2.onchange=checkRepeat; checkRepeat();
}

function bindViewEvents(){if(typeof bindChallengesEvents==="function")bindChallengesEvents();document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{app.view=b.dataset.view;render();});document.querySelectorAll("[data-view-btn]").forEach(b=>b.onclick=()=>{app.view=b.dataset.viewBtn;render();});document.querySelectorAll("[data-view-mode]").forEach(b=>b.onclick=()=>{app.playoffViewMode=b.dataset.viewMode;render();});document.querySelectorAll("[data-action]").forEach(el=>el.onclick=handleAction);const search=document.getElementById("teamSearch");if(search)search.oninput=()=>{document.getElementById("teamsTable").innerHTML=renderTeamRows(search.value);bindViewEvents();};const pb=document.getElementById("pairBasket");if(pb){updatePairSelects();pb.onchange=updatePairSelects;}document.querySelectorAll(".playerAssignSelect").forEach(s=>s.onchange=()=>assignPlayerToTeam(s.dataset.teamId,s.value));const hthSel=document.getElementById("hthOpponentSelect");if(hthSel)hthSel.onchange=()=>{app.hthOpponentId=hthSel.value;render();};const c1=document.getElementById("compareTeam1"),c2=document.getElementById("compareTeam2");if(c1)c1.onchange=()=>{app.compareTeam1=c1.value;render();};if(c2)c2.onchange=()=>{app.compareTeam2=c2.value;render();};document.querySelectorAll("th[data-sort-key]").forEach(th=>th.onclick=()=>{const key=th.dataset.sortKey,scope=th.dataset.sortScope||"stats";const scopeMap={ranking:["rankingSort","rankingSortDir"],stats:["statsSort","statsSortDir"],footballers:["fbSort","fbSortDir"],players:["playersSort","playersSortDir"]};const[sortProp,dirProp]=scopeMap[scope]||scopeMap.stats;if(app[sortProp]===key)app[dirProp]=app[dirProp]==="asc"?"desc":"asc";else{app[sortProp]=key;app[dirProp]=key==="name"?"asc":"desc";}render();});document.querySelectorAll(".pstat-rows").forEach(wireRemoveButtons);const fbPosSel=document.getElementById("fbPosFilter");if(fbPosSel)fbPosSel.onchange=()=>{app.fbPosFilter=fbPosSel.value;render();};const fbSearchInput=document.getElementById("fbNameSearch");if(fbSearchInput)fbSearchInput.oninput=()=>{app.fbSearchQuery=fbSearchInput.value;const body=document.getElementById("footballersTableBody");if(body){body.innerHTML=renderFootballerTableBody();bindViewEvents();}const countEl=document.getElementById("fbFilterCount");if(countEl)countEl.textContent=footballerFilterCountText();};const tofSel=document.getElementById("tofRoundSelect");if(tofSel)tofSel.onchange=()=>{app.tofRound=tofSel.value;render();};document.querySelectorAll(".avatarPickerSelect").forEach(s=>s.onchange=()=>setPlayerAvatar(s.dataset.playerId,s.value));document.querySelectorAll(".clubEmblemSelect").forEach(s=>s.onchange=()=>setClubEmblem(s.dataset.clubId,s.value));document.querySelectorAll(".clubColorInput").forEach(s=>s.onchange=()=>setClubColor(s.dataset.clubId,s.value));const ulTeamSel=document.getElementById("ulTeamFilter");if(ulTeamSel)ulTeamSel.onchange=()=>{app.ulTeam=ulTeamSel.value;app.ulPage=0;render();};const hofSel=document.getElementById("hofTournamentSelect");if(hofSel)hofSel.onchange=()=>{app.hofTournamentId=hofSel.value;render();};const pitchSchemeSel=document.getElementById("pitchSchemeSelect");if(pitchSchemeSel)pitchSchemeSel.onchange=()=>{app.pitchScheme=pitchSchemeSel.value;render();};const hofPeriodSel=document.getElementById("hofPeriodSelect");{const hts=document.getElementById("hofTeamTypeSelect");if(hts)hts.onchange=()=>{app.hofTeamType=hts.value;render();};}if(hofPeriodSel)hofPeriodSel.onchange=()=>{app.hofPeriodMode=hofPeriodSel.value;render();};const hofLastNInp=document.getElementById("hofLastNInput");if(hofLastNInp)hofLastNInp.onchange=()=>{app.hofLastN=Math.max(1,Number(hofLastNInp.value)||5);render();};const hofPosFilterSel=document.getElementById("hofPosFilterSelect");if(hofPosFilterSel)hofPosFilterSel.onchange=()=>{app.hofPosFilter=hofPosFilterSel.value;render();};const fbDetailTSel=document.getElementById("fbDetailTournamentSelect");if(fbDetailTSel)fbDetailTSel.onchange=()=>{app.fbDetailTournamentId=fbDetailTSel.value;render();};const selfPlaySel=document.getElementById("excludeSelfPlayToggle");if(selfPlaySel)selfPlaySel.onchange=()=>{app.excludeSelfPlay=selfPlaySel.checked;render();};document.querySelectorAll(".group-tour-select").forEach(s=>s.onchange=()=>setGroupMatchTour(s.dataset.match,s.dataset.group,s.value));
  const ntFormat=document.getElementById("newTournamentFormat");
  if(ntFormat){
    const swissFields=document.getElementById("newTournamentSwissFields"),groupFields=document.getElementById("newTournamentGroupFields"),leagueFields=document.getElementById("newTournamentLeagueFields"),deFields=document.getElementById("newTournamentDeFields");
    const toggleFormat=()=>{
      const f=ntFormat.value;
      if(swissFields)swissFields.style.display=f==="swiss"?"block":"none";
      if(groupFields)groupFields.style.display=f==="groups"?"block":"none";
      if(leagueFields)leagueFields.style.display=f==="league"?"block":"none";
      if(deFields)deFields.style.display=f==="double_elim"?"block":"none";
      const ulFields=document.getElementById("newTournamentUlFields"); if(ulFields)ulFields.style.display=f==="ul"?"block":"none";
    };
    ntFormat.onchange=toggleFormat; toggleFormat();

    const partSel=document.getElementById("newTournamentParticipants"),winsInput=document.getElementById("newTournamentWins"),winsHint=document.getElementById("winsRoundsHint"),partVal=document.getElementById("participantsSliderVal"),winsVal=document.getElementById("winsSliderVal");
    const updateWinsHint=()=>{
      if(!winsHint)return;
      const p=PARTICIPANT_OPTIONS[Number(partSel?.value)]||DEFAULT_SWISS_PARTICIPANTS,w=Math.max(1,Number(winsInput?.value)||DEFAULT_SWISS_WINS);
      if(partVal)partVal.textContent=p; if(winsVal)winsVal.textContent=w;
      const safe=swissComboIsSafe(p,w);
      winsHint.innerHTML = safe ? `Раундів: ${swissTotalRounds(w)}. Плей-офф: половина учасників (${p/2}).` : `<strong style="color:#e74c3c">⚠ Команди не вдасться розбити на пари порівну на одному з етапів. Максимум перемог для ${p} учасників: ${maxSafeWinsFor(p)}.</strong>`;
    };
    if(partSel)partSel.oninput=updateWinsHint; if(winsInput)winsInput.oninput=updateWinsHint; updateWinsHint();

    const gCountInput=document.getElementById("newTournamentGroupsCount"),gSizeInput=document.getElementById("newTournamentTeamSize"),gQualInput=document.getElementById("newTournamentQualifiers"),gHint=document.getElementById("groupsSummaryHint");
    const gCountVal=document.getElementById("groupsCountSliderVal"),gSizeVal=document.getElementById("teamSizeSliderVal"),gQualVal=document.getElementById("qualifiersSliderVal");
    const updateGroupsHint=()=>{
      if(!gHint)return;
      const g=Math.max(1,Number(gCountInput?.value)||DEFAULT_GROUPS_COUNT),s=Math.max(1,Number(gSizeInput?.value)||DEFAULT_TEAM_SIZE),q=Math.max(1,Number(gQualInput?.value)||DEFAULT_QUALIFIERS_PER_GROUP);
      if(gCountVal)gCountVal.textContent=g; if(gSizeVal)gSizeVal.textContent=s; if(gQualVal)gQualVal.textContent=q;
      gHint.textContent=`Учасників: ${g*s}. Плей-офф: ${g*q} команд.`;
    };
    [gCountInput,gSizeInput,gQualInput].forEach(el=>{ if(el)el.oninput=updateGroupsHint; }); updateGroupsHint();

    const csToggle=document.getElementById("newTournamentCustomSizesToggle"),csField=document.getElementById("customSizesField");
    if(csToggle){ const toggleCs=()=>{ if(csField)csField.style.display=csToggle.checked?"block":"none"; }; csToggle.onchange=toggleCs; toggleCs(); }

    const lgPart=document.getElementById("newTournamentLeagueParticipants"),lgVal=document.getElementById("leagueParticipantsVal");
    if(lgPart)lgPart.oninput=()=>{ if(lgVal)lgVal.textContent=lgPart.value; };

    const dePart=document.getElementById("newTournamentDeParticipants"),deVal=document.getElementById("deParticipantsSliderVal");
    const updateDeVal=()=>{ if(deVal)deVal.textContent=PARTICIPANT_OPTIONS[Number(dePart?.value)]||8; };
    if(dePart)dePart.oninput=updateDeVal; updateDeVal();
  }
  if(app.view==="playoffs"&&app.playoffViewMode==="bracket"){requestAnimationFrame(()=>{requestAnimationFrame(()=>{drawBracketConnectors();maybeTriggerConfetti();});});}}

async function handleAction(e){const _inModal=!!(e&&e.currentTarget&&e.currentTarget.closest&&e.currentTarget.closest(".modal-backdrop"));if(_inModal)app._modalNav=true;try{return await handleActionInner(e);}finally{app._modalNav=false;}}
async function handleActionInner(e){const el=e.currentTarget,a=el.dataset.action;try{if(a==="ranking-team-type"){app.rankingTeamType=el.dataset.type==="national"?"national":"club";render();return;}if(a==="po-round"){app.poRound=el.dataset.round||"";render();return;}if(a==="po-status"){app.poStatus=el.dataset.status||"all";render();return;}if(a&&a.startsWith("groups-"))return handleGroupsUiAction(el,a);if(a&&a.startsWith("ul-"))return await handleUlAction(el,a);if(a&&a.startsWith("sbx-"))return await handleSandboxAction(el,a);if(a&&a.startsWith("rsb-"))return rsbHandle(el,a);if(a&&a.startsWith("cd-")&&typeof clubDrawHandle==="function")return clubDrawHandle(el,a);if(a&&a.startsWith("elo-")&&typeof eloHandle==="function")return await eloHandle(el,a);if(a&&a.startsWith("eloui-")&&typeof eloUiHandle==="function")return eloUiHandle(el,a);if(a&&a.startsWith("feed-")&&typeof feedHandle==="function")return feedHandle(el,a);if(a&&a.startsWith("ch-")&&typeof handleChallengesAction==="function")return await handleChallengesAction(el,a);if(a==="set-fairplay")return await setFairPlay(el);if(a==="export")return exportDatabase();if(a==="import")return document.getElementById("importFile").click();if(a==="reset")return newTournament(true);if(a==="select-round"||a==="go-round"){app.activeRound=Number(el.dataset.round);app.view="rounds";render();return;}if(a==="go-playoffs"){app.view="playoffs";render();return;}if(a==="add-pair")return addPair();if(a==="delete-match")return deleteMatch(el.dataset.match,Number(el.dataset.round));if(a==="complete-round")return completeRound(Number(el.dataset.round));if(a==="reopen-round")return reopenRound(Number(el.dataset.round));if(a==="clear-round")return clearIncomplete(Number(el.dataset.round));if(a==="edit-teams")return openTeamEditor();if(a==="team-details")return openTeamDetails(el.dataset.team);if(a==="global-team-details")return openGlobalTeamDetails(el.dataset.team);if(a==="save-tournament-meta")return saveTournamentMeta();if(a==="save-point-rules")return savePointRules();if(a==="reset-point-rules")return resetPointRules();if(a==="new-tournament")return newTournament(false);if(a==="switch-tournament")return switchTournament(el.dataset.tournament);if(a==="delete-tournament")return deleteTournament(el.dataset.tournament);if(a==="toggle-eligibility")return toggleEligibility(el.dataset.team);if(a==="select-all-eligible")return selectAllEligible();if(a==="fill-demo")return fillDemo();if(a==="replace-teams")return replaceTeams();if(a==="open-playoffs")return openPlayoffs();if(a==="add-playoff-pair")return addPlayoffPair(el.dataset.roundKey);if(a==="delete-playoff-match")return deletePlayoffMatch(el.dataset.match);if(a==="add-de-pair")return addDoubleElimPair(el.dataset.roundKey);if(a==="delete-de-match")return deleteDoubleElimMatch(el.dataset.match);if(a==="export-readonly")return exportReadOnlySnapshot();if(a==="auto-pair-basket")return autoPairBasket(document.getElementById("pairBasket")?.value);if(a==="add-player")return addPlayer(document.getElementById("newPlayerName")?.value,document.getElementById("newPlayerAvatar")?.value);if(a==="delete-player")return deletePlayer(el.dataset.player);if(a==="export-player-card")return exportPlayerCard(el.dataset.player);if(a==="add-footballer")return addFootballer(document.getElementById("newFootballerName")?.value,document.getElementById("newFootballerPos")?.value);if(a==="delete-footballer")return deleteFootballer(el.dataset.footballer);if(a==="select-footballer"){document.querySelector(".modal-backdrop")?.remove();app.selectedFootballerId=el.dataset.footballer;app.fbDetailTournamentId="";app.view="footballers";render();return;}if(a==="back-to-footballers"){app.selectedFootballerId=null;app.fbDetailTournamentId="";render();return;}if(a==="pstat-add-existing"){const wrap=document.querySelector(`.pstat-wrap[data-match="${el.dataset.match}"][data-side="${el.dataset.side}"]`);const sel=wrap?.querySelector(".pstat-select-existing");if(!sel||!sel.value)return;addPstatRowChecked(el,sel.value);sel.value="";return;}if(a==="pstat-add-new"){const wrap=document.querySelector(`.pstat-wrap[data-match="${el.dataset.match}"][data-side="${el.dataset.side}"]`);const nameInput=wrap?.querySelector(".pstat-new-name"),posSelect=wrap?.querySelector(".pstat-new-pos");if(!nameInput)return;const f=getOrCreateFootballer(nameInput.value,posSelect?.value);await persist();addPstatRowChecked(el,f.id);nameInput.value="";return;}if(a==="pstat-bulk-parse")return pstatBulkParseAndAdd(el);if(a==="save-pstats")return savePstats(el);if(a==="select-player"){app.selectedPlayerId=el.dataset.player;app.hthOpponentId=null;render();return;}if(a==="back-to-players"){app.selectedPlayerId=null;render();return;}if(a==="submit-score"){const s=readScoreInputs(el.dataset.match);if(el.dataset.context==="swiss")return setSwissMatchScore(el.dataset.match,Number(el.dataset.round),s.score1,s.score2,s.pen1,s.pen2);if(el.dataset.context==="playoff")return setPlayoffMatchScore(el.dataset.match,s.score1,s.score2,s.pen1,s.pen2);if(el.dataset.context==="doubleelim")return setDoubleElimMatchScore(el.dataset.match,s.score1,s.score2,s.pen1,s.pen2);if(el.dataset.context==="group")return setGroupMatchScore(el.dataset.match,el.dataset.group,s.score1,s.score2);}if(a==="reset-group-tours")return resetGroupTours(el.dataset.group);if(a==="hof-expand")return openHofExpanded(el.dataset.hof);if(a==="hof-expand-all")return openHofExpanded(el.dataset.hof,HOF_EXPAND_UNLIMITED);if(a==="hof-records-timeline")return openRecordsTimeline();if(a==="scorers-race")return openScorersRace();if(a==="anti-team")return openAntiTeam();if(a==="rec-ties")return openRecordTies(el.dataset.recKey,Number(el.dataset.recIdx));if(a==="zoom-chart")return openZoomedChart(el.dataset.chartKind,el.dataset.chartPayload);}catch(err){console.error(err);toast(err.message||"Сталася помилка","error");}}

function addPair(){const r=getRound(app.activeRound),basket=document.getElementById("pairBasket").value,t1=document.getElementById("pairTeam1").value,t2=document.getElementById("pairTeam2").value;if(r.status==="locked")throw new Error("Раунд заблокований.");if(!t1||!t2)throw new Error("У цій корзині недостатньо доступних команд.");if(t1===t2)throw new Error("Команда не може грати сама з собою.");if(r.matches.some(m=>[m.team1,m.team2].includes(t1)||[m.team1,m.team2].includes(t2)))throw new Error("Одна з команд уже має пару в цьому раунді.");if(!swissRoundConfigFor(currentTournament())[app.activeRound].find(c=>c.key===basket)?.playable)throw new Error("Ця корзина не грає в цьому раунді.");r.matches.push({id:uid("match"),basket,team1:t1,team2:t2,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});persist();render();toast("Пару додано","success");}
function undoMatchResult(match){const a=getTeam(match.team1),b=getTeam(match.team2);if(!a||!b||match.status!=="complete"||!match.winner)return;const winner=getTeam(match.winner),loser=match.winner===a.id?b:a;if(winner)winner.wins=Math.max(0,winner.wins-1);if(loser)loser.losses=Math.max(0,loser.losses-1);const wq=swissWinsToQualify(currentTournament());winner&&(winner.status=statusFor(winner,wq));loser&&(loser.status=statusFor(loser,wq));match.winner=null;match.status="pending";delete match.completedAt;}
async function setSwissMatchScore(matchId,roundNumber,score1,score2,pen1,pen2){const r=getRound(roundNumber),m=r.matches.find(x=>x.id===matchId);if(!m)throw new Error("Матч не знайдено.");const outcome=resolveDecisiveResult(score1,score2,pen1,pen2);const winnerId=outcome.side==="team1"?m.team1:m.team2;const unchanged=m.status==="complete"&&m.winner===winnerId&&m.score1===score1&&m.score2===score2&&(m.pen1??null)===(outcome.penalties?pen1:null)&&(m.pen2??null)===(outcome.penalties?pen2:null);if(unchanged)return;if(m.status==="complete"&&m.winner===winnerId){m.score1=score1;m.score2=score2;m.pen1=outcome.penalties?pen1:null;m.pen2=outcome.penalties?pen2:null;syncCardsFromPlayerStats(m);await persist();render();toast("Рахунок збережено","success");return;}if(m.status==="complete"){const tt=currentTournament(),plan=planSwissChange(tt,roundNumber,m,winnerId),parts=[];if(plan.removals.length)parts.push(`буде видалено пар у наступних раундах: ${plan.removals.length} (лише ті, де грали ці дві команди та їхні суперники, які пройшли далі завдяки цим матчам)`);if(plan.fullPlayoffReset)parts.push("плей-офф буде скинуто, бо швейцарський етап знову стане незавершеним");else if(plan.playoffDrop.length)parts.push(`у плей-офф буде видалено матчів: ${plan.playoffDrop.length} (команди, що втратили кваліфікацію, та їхні наступні пари)`);const msg="Переможець матчу зміниться."+(parts.length?"\n\nНаслідки: "+parts.join("; ")+".":"")+"\n\nПродовжити?";if(!confirm(msg))return;applySwissPlan(tt,plan);undoMatchResult(m);}const a=getTeam(m.team1),b=getTeam(m.team2),w=getTeam(winnerId),l=winnerId===a.id?b:a;m.score1=score1;m.score2=score2;m.pen1=outcome.penalties?pen1:null;m.pen2=outcome.penalties?pen2:null;syncCardsFromPlayerStats(m);m.winner=winnerId;m.status="complete";m.completedAt=now();w.wins++;l.losses++;const swq=swissWinsToQualify(currentTournament());w.status=statusFor(w,swq);l.status=statusFor(l,swq);[w,l].forEach(t=>{if(!t.matchIds.includes(m.id))t.matchIds.push(m.id);});await persist();render();toast("Рахунок збережено","success");}
async function deleteMatch(id,n){const r=getRound(n),i=r.matches.findIndex(m=>m.id===id);if(i<0)return;const m=r.matches[i];if(m.status==="complete")return toast("Спочатку зміни результат.","error");if(!confirm("Видалити цю пару?"))return;r.matches.splice(i,1);await persist();render();}
async function completeRound(n){const r=getRound(n),s=roundStats(n),t=currentTournament(),total=tournamentRoundsCount(t);if(!swissRoundCanOpen(n))throw new Error("Попередній раунд ще не завершений.");if(!s.total||s.total!==s.completed)throw new Error("Не всі матчі мають результат.");r.status="complete";r.completedAt=now();if(n<total)getRound(n+1).status="open";else t.tournamentFinishedAt=now();await persist();render();toast(`Round ${n} завершено`,`success`);}
function resetFollowingRounds(n){const t=currentTournament();for(let i=n;i<tournamentRoundsCount(t);i++){const r=t.rounds[i];r.matches.filter(m=>m.status==="complete").forEach(undoMatchResult);r.matches=[];r.status="locked";r.completedAt=null;}t.rounds[n-1].status="open";t.playoffs={status:"locked",matches:[]};}
async function reopenRound(n){if(!confirm("Відкрити раунд для редагування? Наступні раунди та плей-офф будуть скинуті."))return;const r=getRound(n);if(r.status!=="complete")return;resetFollowingRounds(n);r.matches.filter(m=>m.status==="complete").forEach(undoMatchResult);r.matches.forEach(m=>{m.status="pending";m.winner=null;delete m.completedAt;});r.status="open";r.completedAt=null;await persist();render();}
async function clearIncomplete(n){const r=getRound(n);r.matches=r.matches.filter(m=>m.status==="complete");await persist();render();}

async function openPlayoffs(){
  const t=currentTournament();
  if(isUL(t)){ if(!ulLeagueDone(t)) throw new Error("Спочатку заверши всі матчі Єдиної Ліги."); t.playoffs.status="open"; await persist(); render(); toast("Плей-офф відкрито","success"); return; }
  if(isGroupLike(t)){
    const incomplete=t.groups.filter(g=>!groupIsComplete(g));
    if(incomplete.length)throw new Error(`Спочатку заверши всі групи. Залишилось: ${incomplete.length}.`);
  } else {
    const lastRound=tournamentRoundsCount(t);
    if(t.rounds[lastRound-1].status!=="complete")throw new Error(`Спочатку заверши Round ${lastRound}.`);
  }
  const size=playoffSize(t);
  if(qualifiedTeams().length!==size)throw new Error(`Для плей-офф потрібно ${size} Qualified. Зараз: ${qualifiedTeams().length}.`);
  t.playoffs.status="open";await persist();render();toast("Плей-офф відкрито","success");
}
function addPlayoffPair(roundKey){const t=currentTournament(),r=playoffRoundsFor(t).find(x=>x.key===roundKey);if(!r)throw new Error("Невідомий раунд плей-офф.");if(t.playoffs.status!=="open")throw new Error("Плей-офф ще не відкритий.");if(!playoffRoundCanOpen(roundKey))throw new Error("Цей раунд ще не можна проводити.");const id=`pf_${roundKey}`,s1=document.getElementById(`${id}_1`),s2=document.getElementById(`${id}_2`),t1=s1?.value,t2=s2?.value;if(!t1||!t2)throw new Error("Недостатньо команд.");if(t1===t2)throw new Error("Команда не може грати сама з собою.");if(isUL(t)&&roundKey==="r16"){const dset=new Set(ulDirectIds(t));if(dset.has(t1)===dset.has(t2))throw new Error("У 1/16 команда, що вийшла напряму (1–16), грає проти переможця попереднього раунду.");}const existing=t.playoffs.matches.filter(m=>m.roundKey===roundKey);if(existing.length>=expectedPlayoffMatches(roundKey))throw new Error("Усі пари цього раунду вже створені.");if(existing.some(m=>[m.team1,m.team2].includes(t1)||[m.team1,m.team2].includes(t2)))throw new Error("Одна з команд уже має пару в цьому раунді.");t.playoffs.matches.push({id:uid("pfm"),roundKey,label:r.label,team1:t1,team2:t2,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});persist();render();toast(`Пару ${r.label} додано`,`success`);}
function findPlayoffMatch(id){return currentTournament().playoffs.matches.find(m=>m.id===id);}
async function setPlayoffMatchScore(matchId,score1,score2,pen1,pen2){const t=currentTournament(),m=findPlayoffMatch(matchId);if(!m)throw new Error("Матч не знайдено.");const outcome=resolveDecisiveResult(score1,score2,pen1,pen2);const winnerId=outcome.side==="team1"?m.team1:m.team2;const wasComplete=m.status==="complete";const unchanged=wasComplete&&m.winner===winnerId&&m.score1===score1&&m.score2===score2&&(m.pen1??null)===(outcome.penalties?pen1:null)&&(m.pen2??null)===(outcome.penalties?pen2:null);if(unchanged)return;if(wasComplete&&m.winner!==winnerId){const drop=playoffMatchesToInvalidate(t,[m]);const msg=drop.length?`Переможець матчу зміниться. Буде видалено пов'язаних матчів плей-офф: ${drop.length} (лише пари цих двох команд і наступні пари, що від них залежали). Продовжити?`:"Переможець матчу зміниться. Продовжити?";if(!confirm(msg))return;removePlayoffMatches(t,drop);}
m.score1=score1;m.score2=score2;m.pen1=outcome.penalties?pen1:null;m.pen2=outcome.penalties?pen2:null;syncCardsFromPlayerStats(m);m.winner=winnerId;m.status="complete";m.completedAt=now();const loser=winnerId===m.team1?m.team2:m.team1;const w=getTeam(winnerId),l=getTeam(loser);if(!w.playoffMatchIds.includes(m.id))w.playoffMatchIds.push(m.id);if(!l.playoffMatchIds.includes(m.id))l.playoffMatchIds.push(m.id);const finalDone=t.playoffs.matches.some(x=>x.roundKey==="final"&&x.status==="complete"),thirdRequired=t.playoffs.thirdPlaceMatch!==false&&playoffMainOrder(t).includes("sf"),thirdDone=!thirdRequired||t.playoffs.matches.some(x=>x.roundKey==="third"&&x.status==="complete");t.playoffs.status=(finalDone&&thirdDone)?"complete":"open";await persist();render();toast("Рахунок плей-офф збережено","success");}
/* Точкове скасування пар плей-офф. Раніше при зміні результату видалялися ВСІ пари «пізніших» стадій
   (у т.ч. фінал при правці матчу за 3 місце). Тепер видаляються лише пари, які залежали від цього матчу:
   пари пізніших стадій, де грала будь-яка з двох команд матчу, і далі ланцюжком (кожна видалена пара
   тягне за собою пізніші пари її учасників). «Матч за 3 місце» і «Фінал» — одна й та сама стадія,
   тому один одного не скасовують. includeSeeds=true — самі стартові пари теж видаляються. */
function playoffTierOf(t,key){ const main=playoffMainOrder(t); return main.indexOf(key==="third"?"final":key); }
function playoffMatchesToInvalidate(t,seedMatches,includeSeeds=false){
  const seedIds=new Set(seedMatches.map(x=>x.id));
  const removed=new Set(includeSeeds?seedIds:[]);
  const queue=[...seedMatches];
  while(queue.length){
    const cur=queue.pop(), tier=playoffTierOf(t,cur.roundKey);
    t.playoffs.matches.forEach(x=>{
      if(removed.has(x.id)||seedIds.has(x.id)) return;
      if(playoffTierOf(t,x.roundKey)<=tier) return;
      if(x.team1===cur.team1||x.team1===cur.team2||x.team2===cur.team1||x.team2===cur.team2){ removed.add(x.id); queue.push(x); }
    });
  }
  return t.playoffs.matches.filter(x=>removed.has(x.id));
}
function removePlayoffMatches(t,list){
  const ids=new Set(list.map(x=>x.id)); if(!ids.size) return;
  t.playoffs.matches=t.playoffs.matches.filter(x=>!ids.has(x.id));
  t.teams.forEach(tm=>{ tm.playoffMatchIds=(tm.playoffMatchIds||[]).filter(id=>!ids.has(id)); });
}
/* Вплив зміни результату групового матчу на плей-офф: команди, що втратили кваліфікацію з групи,
   і пари плей-офф, які від цього стають недійсними (їхні власні + ланцюжок наступних). */
function planGroupPlayoffImpact(t,g,m,score1,score2,result){
  const none={drop:[],droppedNames:""};
  if(!t.playoffs||(t.playoffs.status==="locked"&&!t.playoffs.matches.length)||!groupIsComplete(g)) return none;
  const q=qualifiersPerGroup(t);
  const before=groupStandings(g,t).slice(0,q).map(r=>r.id);
  const old={score1:m.score1,score2:m.score2,result:m.result};
  m.score1=score1; m.score2=score2; m.result=result;
  const after=new Set(groupStandings(g,t).slice(0,q).map(r=>r.id));
  m.score1=old.score1; m.score2=old.score2; m.result=old.result;
  const dropped=before.filter(id=>!after.has(id)); if(!dropped.length) return none;
  const seeds=t.playoffs.matches.filter(x=>dropped.includes(x.team1)||dropped.includes(x.team2));
  return {drop:playoffMatchesToInvalidate(t,seeds,true),droppedNames:dropped.map(id=>t.teams.find(x=>x.id===id)?.name||"?").join(", ")};
}
/* Швейцарка: що саме зламається, якщо переможець матчу m (раунд n) зміниться на newWinnerId.
   Пари наступних раундів видаляються лише для команд, чий запис (W-L) змінився, і ланцюжком — для їхніх
   суперників у видалених парах (у тих теж «зникає» результат, від якого залежали їхні наступні корзини). */
function planSwissChange(t,n,m,newWinnerId){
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
  bump(m.winner,-1,0); bump(m.winner===m.team1?m.team2:m.team1,0,-1);
  bump(newWinnerId,1,0); bump(newWinnerId===m.team1?m.team2:m.team1,0,1);
  const wq=swissWinsToQualify(t);
  const droppedIds=t.teams.filter(x=>x.status==="qualified"&&rec.get(x.id).w<wq).map(x=>x.id);
  const qualifiedChanged=droppedIds.length>0||t.teams.some(x=>x.status!=="qualified"&&rec.get(x.id).w>=wq);
  const playoffsActive=!!t.playoffs&&(t.playoffs.status!=="locked"||t.playoffs.matches.length>0);
  const fullPlayoffReset=playoffsActive&&removals.length>0;
  let playoffDrop=[];
  if(playoffsActive&&!fullPlayoffReset&&droppedIds.length){
    const seeds=t.playoffs.matches.filter(x=>droppedIds.includes(x.team1)||droppedIds.includes(x.team2));
    playoffDrop=playoffMatchesToInvalidate(t,seeds,true);
  }
  return {removals,droppedIds,qualifiedChanged,fullPlayoffReset,playoffDrop,playoffsActive};
}
function applySwissPlan(t,plan){
  const total=tournamentRoundsCount(t), affected=new Set();
  plan.removals.forEach(({round,match:x})=>{
    if(x.status==="complete") undoMatchResult(x);
    const rd=t.rounds[round-1]; rd.matches=rd.matches.filter(y=>y.id!==x.id);
    [x.team1,x.team2].forEach(id=>{ const tm=t.teams.find(z=>z.id===id); if(tm) tm.matchIds=(tm.matchIds||[]).filter(i=>i!==x.id); });
    affected.add(round);
  });
  if(affected.size){
    const first=Math.min(...affected);
    for(let r=first;r<=total;r++){ const rd=t.rounds[r-1]; rd.status=(r===first)?"open":"locked"; rd.completedAt=null; }
    delete t.tournamentFinishedAt;
  }
  if(plan.fullPlayoffReset){
    t.teams.forEach(tm=>{ tm.playoffMatchIds=[]; });
    t.playoffs={status:"locked",matches:[],thirdPlaceMatch:t.playoffs.thirdPlaceMatch!==false};
  } else if(plan.playoffDrop.length){
    removePlayoffMatches(t,plan.playoffDrop);
    if(t.playoffs.status==="complete") t.playoffs.status="open";
  }
}
async function deletePlayoffMatch(id){const t=currentTournament(),m=findPlayoffMatch(id);if(!m||m.status==="complete")return;if(!confirm("Видалити пару?"))return;t.playoffs.matches=t.playoffs.matches.filter(x=>x.id!==id);await persist();render();}

function openTeamEditor(){const t=currentTournament();const n=tournamentParticipants(t);const names=t.teams.map(x=>x.name).join("\n");showModal("Редагування складу",`<div class="notice ${canReplaceTeams()?"success":"error"}">${canReplaceTeams()?"Склад можна змінити, бо турнір ще не має матчів.":"Склад уже не можна змінювати, бо турнір розпочато."}</div><div class="field" style="margin-top:12px"><label>${n} назви, по одній на рядок</label><textarea id="editTeamNames" rows="18">${esc(names)}</textarea></div>`,canReplaceTeams()?`<button class="btn" data-modal-action="save-teams">Зберегти склад</button>`:"");}
function canReplaceTeams(){const t=currentTournament();return t.teams.length===0||t.rounds.every(r=>r.matches.length===0)&&t.playoffs.matches.length===0;}
async function replaceTeamsFromText(text){const t=currentTournament();const n=tournamentParticipants(t);const names=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(names.length!==n)throw new Error(`Потрібно рівно ${n} команд. Зараз: ${names.length}.`);if(new Set(names.map(x=>x.toLowerCase())).size!==n)throw new Error("Назви команд повинні бути унікальними.");const existingByName=new Map(app.database.teams.map(x=>[x.name.toLowerCase(),x]));t.teams=names.map((name,i)=>{const old=existingByName.get(name.toLowerCase());const team=makeTeam(name,i+1,old?.id);return {...team,eligible:old?.eligible!==false};});t.rounds=Array.from({length:tournamentRoundsCount(t)},(_,i)=>({number:i+1,status:i===0?"open":"locked",matches:[],completedAt:null}));t.playoffs={status:"locked",matches:[]};syncGlobalTeams();await persist();}
async function replaceTeams(){if(!canReplaceTeams())throw new Error("Після створення матчу склад уже заблокований.");await replaceTeamsFromText(document.getElementById("teamNames")?.value||document.getElementById("editTeamNames")?.value||"");render();toast("Склад збережено","success");}
async function fillDemo(){if(!canReplaceTeams())throw new Error("Demo-склад можна створити лише до початку турніру.");const n=tournamentParticipants(currentTournament());await replaceTeamsFromText(Array.from({length:n},(_,i)=>`Team ${String(i+1).padStart(2,"0")}`).join("\n"));render();}
function syncGlobalTeams(){const seen=new Map(app.database.teams.map(x=>[x.id,x]));app.database.tournaments.forEach(t=>t.teams.forEach(x=>{if(!seen.has(x.id))seen.set(x.id,{id:x.id,name:x.name,seed:x.seed,eligible:x.eligible!==false});else{const g=seen.get(x.id);g.name=x.name;}}));app.database.teams=[...seen.values()];}

async function toggleEligibility(id){
  const g=app.database.teams.find(x=>x.id===id); if(!g) throw new Error("Команду не знайдено.");
  g.eligible=g.eligible===false; await persist(); render(); toast(`${g.name}: ${g.eligible?"допущена":"виключена"} з наступних турнірів`,"success");
}
async function selectAllEligible(){
  app.database.teams.forEach(t=>t.eligible=true); await persist(); render(); toast("Усі команди допущено","success");
}
function requiredParticipantsFor(format,opts){
  if(format==="groups") return (Array.isArray(opts.customSizes)&&opts.customSizes.length) ? opts.customSizes.reduce((a,b)=>a+b,0) : opts.groupsCount*opts.teamSize;
  return opts.participants;
}
function openTournamentTeamSelector(name,season,format="swiss",opts={} ){
  const need=requiredParticipantsFor(format,opts);
  /* Турнір збірних — у списку лише збірні, автоматично обрані всі (якщо їх більше, ніж потрібно, — найвищі в топ-64);
     клубний турнір — лише клуби. */
  const ttype=window.__newTeamType==="national"?"national":"club";
  const eligible=app.database.teams.filter(t=>t.eligible!==false&&(ttype==="national"?isNationalTeam(t):!isNationalTeam(t))).sort(teamNameCompare);
  /* Клубний турнір: автоматично обираємо клуби з «Топ-64 клубів» (за зірками з гри, за порядком рейтингу); якщо їх менше, ніж потрібно, —
     добираємо решту клубів за назвою. */
  const TOP64_CLUBS=["VfB Stuttgart","Arsenal","FC Barcelona","Brighton & Hove Albion","Liverpool","Inter","Real Madrid CF","Atlético Madrid","RCD Mallorca","FC Bayern München","Manchester City","VfL Wolfsburg","Chelsea","Real Betis Balompié","Real Sociedad","Al Hilal","Borussia Dortmund","Olympique Lyonnais","Roma","AS Saint-Étienne","Fiorentina","Аль Наср","Lazio","Guangzhou","Torino","Piemonte Calcio","Newcastle United","Fenerbahçe SK","Galatasaray SK","Napoli","Atalanta","AEK Athens","RB Leipzig","Girona FC","Milan","Paris Saint-Germain","RC Celta","Tottenham Hotspur","SL Benfica","Fulham","Sevilla FC","AFC Bournemouth","Aston Villa","LA Galaxy","Villarreal CF","1. FSV Mainz 05","Athletic Club de Bilbao","Olympique de Marseille","Crystal Palace","Nottingham Forest","Leeds United","Everton","Sporting CP","Stade Rennais FC","Manchester United","Tigres","SD Eibar","Брюге","Bayer 04 Leverkusen","Valencia CF","CA Osasuna","Paris FC","Brentford","FC Porto"];
  /* FC 26: свій «Топ-64 клубів» (склад Squads20260809005359619, назви як у грі; неліцензовані — справжніми назвами: Inter = Lombardia FC, AC Milan = Milano FC, Lazio = Latium, Atalanta = Bergamo Calcio, відповідність — у club_aliases.csv FC 26). Клуби, яких ще немає в базі, додаються автоматично. */
  const TOP64_CLUBS_FC26=["Paris Saint-Germain", "Real Madrid", "Bayern München", "Liverpool", "FC Barcelona", "Arsenal", "Manchester City", "Inter", "Chelsea", "Napoli", "Atlético de Madrid", "Borussia Dortmund", "AC Milan", "Aston Villa", "Al Hilal", "Manchester United", "Newcastle United", "Juventus", "Tottenham Hotspur", "Athletic Club de Bilbao", "Roma", "Bayer 04 Leverkusen", "RB Leipzig", "Galatasaray", "Olympique de Marseille", "Inter Miami", "Crystal Palace", "Sporting CP", "Nottingham Forest", "Atalanta", "Fenerbahçe", "Villarreal CF", "Real Betis Balompié", "Everton", "FC Porto", "Benfica", "Brighton & Hove Albion", "Al Nassr", "VfB Stuttgart", "Sunderland", "Eintracht Frankfurt", "Lazio", "Fulham", "AFC Bournemouth", "Real Sociedad", "Brentford", "Olympique Lyonnais", "AS Monaco", "CA Osasuna", "Rayo Vallecano", "West Ham United", "Club Brugge", "RC Lens", "Boca Juniors", "Paris FC", "PSV", "TSG 1899 Hoffenheim", "RC Celta de Vigo", "Girona FC", "Como", "Fiorentina", "Olympiacos", "LOSC Lille", "Bologna"];
  const isFc26=window.GAME&&window.GAME.key==="fc26";
  if(isFc26&&ttype==="club"){
    const have=new Set(app.database.teams.map(t=>t.name.trim().toLowerCase()));
    const missing=TOP64_CLUBS_FC26.filter(n=>!have.has(n.toLowerCase()));
    if(missing.length){
      missing.forEach(n=>{const team={id:uid("team"),name:n,seed:app.database.teams.length+1,eligible:true};app.database.teams.push(team);eligible.push(team);});
      eligible.sort(teamNameCompare);
      persist();
    }
  }
  const topList=isFc26?TOP64_CLUBS_FC26:TOP64_CLUBS;
  let ordered;
  if(ttype==="national") ordered=eligible.slice().sort((a,b)=>(a.nationalRank||999)-(b.nationalRank||999)||(b.stars||0)-(a.stars||0));
  else{
    const rank=new Map(topList.map((n,i)=>[n.toLowerCase(),i]));
    const top=eligible.filter(t=>rank.has(t.name.trim().toLowerCase())).sort((a,b)=>rank.get(a.name.trim().toLowerCase())-rank.get(b.name.trim().toLowerCase()));
    const topIds=new Set(top.map(t=>t.id));
    ordered=top.concat(eligible.filter(t=>!topIds.has(t.id)));
  }
  const chosen=ordered.slice(0,need).map(t=>t.id);
  const nextLabel=format==="groups"?"Далі: розподіл по групах":"Створити турнір";
  const footer=`<button class="btn btn-secondary" id="addNewTeamToTournamentBtn">＋ Додати нову команду</button><button class="btn btn-success" data-modal-action="create-selected-tournament" ${eligible.length<need?"disabled":""}>${nextLabel}</button>`;
  showModal("Склад нового турніру",`<div class="notice ${eligible.length>=need?"success":"error"}">Доступних команд: <strong id="eligibleTeamCount">${eligible.length}</strong>. Для нового турніру потрібно рівно ${need}.</div>
    <div class="card" id="newTeamCreateBox" style="margin-top:12px;display:none">
      <div class="section-head"><h3>Нова команда</h3></div>
      <div class="field"><label>Назва команди</label><input id="newTournamentTeamName" type="text" placeholder="Наприклад: FC Kharkiv"></div>
      <div class="actions" style="margin-top:8px"><button class="btn btn-success" id="saveNewTournamentTeamBtn">Додати до бази та турніру</button><button class="btn btn-secondary" id="cancelNewTournamentTeamBtn">Скасувати</button></div>
    </div>
    <div class="field" style="margin-top:12px"><label>Пошук</label><input id="newTeamSearch" type="text" placeholder="${ttype==="national"?"Пошук збірної...":"Пошук клубу..."}"></div>
    <div id="newTeamCount" class="notice" style="margin-top:10px">Обрано: ${chosen.length}/${need}</div>
    <div id="newTeamList" class="team-select-list">${eligible.map(t=>`<label class="team-check"><input type="checkbox" value="${t.id}" ${chosen.includes(t.id)?"checked":""}> <span>${esc(t.name)}</span></label>`).join("")}</div>`,footer);
  const modal=document.querySelector(".modal-backdrop"); if(!modal)return;
  const update=()=>{
    const checks=[...modal.querySelectorAll("#newTeamList input:checked")];
    modal.querySelector("#newTeamCount").innerHTML=`Обрано: <strong>${checks.length}/${need}</strong>`;
    modal.querySelector('[data-modal-action="create-selected-tournament"]')?.toggleAttribute("disabled",checks.length!==need);
  };
  modal.querySelectorAll("#newTeamList input").forEach(cb=>cb.onchange=()=>{
    const checked=[...modal.querySelectorAll("#newTeamList input:checked")];
    if(checked.length>need)cb.checked=false;
    update();
  });
  modal.querySelector("#newTeamSearch").oninput=e=>{
    const f=e.target.value.toLowerCase().trim();
    modal.querySelectorAll("#newTeamList .team-check").forEach(row=>row.style.display=row.textContent.toLowerCase().includes(f)?"flex":"none");
  };
  modal.querySelector("#addNewTeamToTournamentBtn").onclick=()=>{
    const box=modal.querySelector("#newTeamCreateBox");
    box.style.display=box.style.display==="none"?"block":"none";
    if(box.style.display==="block")modal.querySelector("#newTournamentTeamName").focus();
  };
  modal.querySelector("#cancelNewTournamentTeamBtn").onclick=()=>{modal.querySelector("#newTeamCreateBox").style.display="none";};
  modal.querySelector("#saveNewTournamentTeamBtn").onclick=async()=>{
    const input=modal.querySelector("#newTournamentTeamName"), teamName=(input.value||"").trim();
    if(!teamName)throw new Error("Введи назву нової команди.");
    if(app.database.teams.some(t=>t.name.trim().toLowerCase()===teamName.toLowerCase()))throw new Error("Команда з такою назвою вже існує.");
    const team=makeTeam(teamName,app.database.teams.length+1,null);
    team.eligible=true;
    app.database.teams.push(ttype==="national"?{id:team.id,name:team.name,seed:team.seed,eligible:true,kind:"national"}:{id:team.id,name:team.name,seed:team.seed,eligible:true});
    const list=modal.querySelector("#newTeamList");
    const label=document.createElement("label"); label.className="team-check";
    label.innerHTML=`<input type="checkbox" value="${team.id}" checked> <span>${esc(team.name)}</span>`;
    list.appendChild(label);
    label.querySelector("input").onchange=update;
    modal.querySelector("#newTeamCreateBox").style.display="none";
    input.value="";
    modal.querySelector("#eligibleTeamCount").textContent=app.database.teams.filter(t=>t.eligible!==false&&(ttype==="national"?isNationalTeam(t):!isNationalTeam(t))).length;
    await persist();
    update();
    toast(`Команду «${team.name}» додано до бази`,"success");
  };
  modal.querySelector('[data-modal-action="create-selected-tournament"]')?.addEventListener("click",async()=>{
    const ids=[...modal.querySelectorAll("#newTeamList input:checked")].map(x=>x.value);if(ids.length!==need)return;
    modal.remove();
    if(format==="groups"){ openGroupAssignmentModal(name,season,ids,opts); return; }
    let t;
    if(format==="swiss") t=makeTournament(name,season,"swiss",{participants:opts.participants,winsToQualify:opts.winsToQualify,autoPair:opts.autoPair,thirdPlaceMatch:opts.thirdPlaceMatch});
    else if(format==="league") t=makeTournament(name,season,"league",{participants:opts.participants,doubleRound:opts.doubleRound});
    else if(format==="double_elim") t=makeTournament(name,season,"double_elim",{participants:opts.participants});
    else if(format==="ul") t=makeTournament(name,season,"ul",{participants:UL_TOTAL,thirdPlaceMatch:opts.thirdPlaceMatch});
    else throw new Error("Невідомий формат турніру.");
    t.teams=ids.map((id,i)=>{const g=app.database.teams.find(x=>x.id===id);return makeTeam(g.name,i+1,g.id);});
    if(format==="league"){ t.teams.forEach(x=>x.group="A"); t.groups=buildGroupsFromAssignment(t.teams,t); }
    if(format==="ul") ulInitTeams(t);
    app.database.tournaments.push(t);app.database.activeTournamentId=t.id;app.activeTournamentId=t.id;app.activeRound=1;app.view="dashboard";await persist();render();toast(`Новий турнір створено зі складом ${need} команд`,"success");
  });
}
function openGroupAssignmentModal(name,season,ids,opts){
  const G=opts.groupsCount,customSizes=Array.isArray(opts.customSizes)&&opts.customSizes.length===G?opts.customSizes:null;
  const sizeOf=gi=>customSizes?customSizes[gi]:opts.teamSize;
  const pseudoT={format:"groups",groupsConfig:{groupsCount:G,teamSize:opts.teamSize,qualifiers:opts.qualifiers,customSizes}};
  const keys=groupKeysFor(pseudoT),total=customSizes?customSizes.reduce((a,b)=>a+b,0):G*opts.teamSize;
  const teams=ids.map(id=>app.database.teams.find(x=>x.id===id)).filter(Boolean).sort(teamNameCompare);
  const slotOffsets=[]; { let acc=0; for(let gi=0;gi<G;gi++){ slotOffsets.push(acc); acc+=sizeOf(gi); } }
  const slotAssignment=Array(total).fill(null);
  showModal(`Розподіл по групах (${G}${customSizes?" груп, розмір змінний":`×${opts.teamSize}`})`,`<div class="notice">Признач команду на кожне місце у групі. Команда, яку вже розподілено, зникає зі списку інших місць.</div><div class="actions" style="margin:10px 0;flex-wrap:wrap;gap:8px"><button class="btn btn-secondary btn-small" id="autoAssignAlphaBtn">Авто за алфавітом</button><button class="btn btn-secondary btn-small" id="autoAssignRatingBtn">Авто за корзинами (рейтинг)</button><button class="btn btn-small" id="animatedDrawBtn">🎲 Анімована жеребкування</button><button class="btn btn-secondary btn-small" id="clearAssignBtn">Очистити все</button><span id="groupAssignStatus" class="small muted"></span></div><div class="draw-flex-wrap"><div id="drawPotsPanel" style="display:none"></div><div id="groupAssignList" class="groups-assign-grid">${keys.map((key,gi)=>`<div class="card group-assign-card"><div class="section-head"><h3>Група ${key} <span class="muted small">(${sizeOf(gi)})</span></h3></div>${Array.from({length:sizeOf(gi)},(_,slot)=>slot).map(slot=>`<select class="groupSlotSelect" data-slot="${slotOffsets[gi]+slot}"></select>`).join("")}</div>`).join("")}</div></div>`,`<button class="btn btn-success" id="confirmGroupsBtn" disabled>Створити турнір</button>`);
  const modal=document.querySelector(".modal-backdrop"); if(!modal)return;
  modal.querySelector(".modal")?.classList.add("modal-wide");
  const selects=()=>[...modal.querySelectorAll(".groupSlotSelect")];
  const renderOptions=()=>{
    const used=new Set(slotAssignment.filter(Boolean));
    selects().forEach(sel=>{
      const idx=Number(sel.dataset.slot),current=slotAssignment[idx];
      const available=teams.filter(t=>!used.has(t.id)||t.id===current);
      sel.innerHTML=`<option value="">—</option>${available.map(t=>`<option value="${t.id}" ${t.id===current?"selected":""}>${esc(t.name)}</option>`).join("")}`;
      sel.value=current||"";
    });
  };
  const updateStatus=()=>{
    const filled=slotAssignment.filter(Boolean).length;
    modal.querySelector("#groupAssignStatus").textContent=`Розподілено: ${filled}/${total}.`;
    modal.querySelector("#confirmGroupsBtn")?.toggleAttribute("disabled",filled!==total);
  };
  const applyAssignmentMap=(map)=>{
    slotAssignment.fill(null);
    keys.forEach((key,gi)=>{
      const groupTeams=[...map.entries()].filter(([,g])=>g===key).map(([id])=>id);
      groupTeams.forEach((id,slot)=>{ if(slot<sizeOf(gi)) slotAssignment[slotOffsets[gi]+slot]=id; });
    });
    renderOptions(); updateStatus();
  };
  selects().forEach(sel=>{ sel.onchange=()=>{ slotAssignment[Number(sel.dataset.slot)]=sel.value||null; renderOptions(); updateStatus(); }; });
  modal.querySelector("#autoAssignAlphaBtn").onclick=()=>{ const sorted=[...teams].sort(teamNameCompare);const map=new Map();let gi=0,filled=0;sorted.forEach(t=>{ while(filled>=sizeOf(gi)&&gi<G-1){gi++;filled=0;} map.set(t.id,keys[gi]); filled++; });applyAssignmentMap(map); };
  const nationalDraw=window.__newTeamType==="national"&&!customSizes;
  if(nationalDraw){ const b=modal.querySelector("#autoAssignRatingBtn"); if(b) b.textContent="Авто за корзинами (зірки)"; }
  modal.querySelector("#autoAssignRatingBtn").onclick=()=>{
    if(nationalDraw){
      const {pots}=starPots(ids,opts.teamSize), plan=starDrawPlan(pots,G,opts.teamSize);
      if(!plan){ toast("Не вдалося розподілити корзини за зірками по групах (перевір кількість команд).","error"); return; }
      const map=new Map(); plan.sort((x,y)=>x.gi-y.gi||x.pot-y.pot).forEach(x=>map.set(x.team.id,keys[x.gi])); applyAssignmentMap(map); return;
    }
    applyAssignmentMap(autoAssignGroupsByRating(ids,pseudoT));
  };
  const sleep=ms=>new Promise(res=>setTimeout(res,ms));
  const setControlsDisabled=disabled=>{
    ["#autoAssignAlphaBtn","#autoAssignRatingBtn","#animatedDrawBtn","#clearAssignBtn","#confirmGroupsBtn"].forEach(sel=>modal.querySelector(sel)?.toggleAttribute("disabled",disabled));
    selects().forEach(sel=>sel.disabled=disabled);
  };
  modal.querySelector("#animatedDrawBtn").onclick=()=>{
    if(customSizes){ toast("Анімована жеребкування за корзинами доступна лише для груп однакового розміру.","warn"); return; }
    const T=opts.teamSize; /* кількість команд у групі = кількість корзин */
    const statsMap=new Map(allTeamStats().map(s=>[s.id,s]));
    const ranked=[...ids].sort((a,b)=>{const sa=statsMap.get(a)||{points:0,coefficient:0},sb=statsMap.get(b)||{points:0,coefficient:0};return sb.points-sa.points||sb.coefficient-sa.coefficient;});
    const star=nationalDraw?starPots(ids,T):null;
    const plan=star?starDrawPlan(star.pots,G,T):null;
    if(star&&!plan){ toast("Не вдалося розподілити корзини за зірками по групах (перевір кількість команд).","error"); return; }
    /* Корзина p = команди з рейтингом [p*G .. (p+1)*G) — перша корзина топ-G найкращих за балами, і так далі */
    const pots=star?star.pots:Array.from({length:T},(_,p)=>ranked.slice(p*G,(p+1)*G).map(id=>app.database.teams.find(x=>x.id===id)).filter(Boolean));
    const listEl=modal.querySelector("#groupAssignList"),panel=modal.querySelector("#drawPotsPanel");
    listEl.style.display="none";
    panel.style.display="";
    const placedIds=new Set();
    const renderPotsGrid=()=>{
      const grid=panel.querySelector(".pots-grid"); if(!grid) return;
      grid.innerHTML=pots.map((pot,pi)=>{
        const remaining=pot.filter(t=>!placedIds.has(t.id));
        return `<div class="pot-card"><h4>Корзина ${pi+1}${star?` · ${esc(star.labels[pi])}`:""} <span class="muted small">(${remaining.length}/${pot.length})</span></h4><ol>${remaining.length?remaining.map(t=>`<li data-team-id="${t.id}">${esc(t.name)}</li>`).join(""):`<li class="muted">— усі розподілені —</li>`}</ol></div>`;
      }).join("");
    };
    panel.innerHTML=`<div class="card" style="margin-top:0"><div class="section-head"><h3>${star?"Корзини за зірками збірних":"Корзини за загальним рейтингом (за балами)"}</h3></div>${star?`<div class="notice" style="margin-bottom:10px">Команди однієї корзини — у різні групи. Якщо команд у корзині більше, ніж груп, «зайві» йдуть у групи, де бракує команди іншої корзини.</div>`:""}<div class="pots-grid"></div><div class="actions" style="margin-top:12px;flex-wrap:wrap;gap:8px"><button class="btn btn-success btn-small" id="startDrawBtn">▶ Почати жеребкування</button><button class="btn btn-secondary btn-small" id="cancelDrawBtn">Скасувати</button></div></div>`;
    renderPotsGrid();
    panel.querySelector("#cancelDrawBtn").onclick=()=>{ panel.style.display="none"; panel.innerHTML=""; listEl.style.display=""; };
    panel.querySelector("#startDrawBtn").onclick=async()=>{
      setControlsDisabled(true);
      panel.querySelectorAll("button").forEach(b=>b.disabled=true);
      slotAssignment.fill(null); renderOptions(); updateStatus();
      listEl.style.display="";
      const steps=plan?plan.map(x=>({team:x.team,gi:x.gi})):pots.flatMap((pot,pi)=>shuffleArray([...pot]).slice(0,G).map((team,gi)=>({team,gi,slot:pi})));
      for(const step of steps){
        {
          const team=step.team, gi=step.gi; if(!team) continue;
          let slot=step.slot;
          if(slot==null){ slot=0; while(slot<sizeOf(gi)&&slotAssignment[slotOffsets[gi]+slot]) slot++; }
          if(slot>=sizeOf(gi)) continue;
          /* Фаза 1: підсвітити команду в корзині перед тим, як «витягнути» її */
          const li=panel.querySelector(`li[data-team-id="${team.id}"]`);
          if(li) li.classList.add("draw-flash-li");
          await sleep(550);
          /* Фаза 2: зафіксувати в групі й прибрати з корзини */
          placedIds.add(team.id);
          slotAssignment[slotOffsets[gi]+slot]=team.id;
          renderOptions(); updateStatus(); renderPotsGrid();
          const sel=modal.querySelector(`.groupSlotSelect[data-slot="${slotOffsets[gi]+slot}"]`);
          if(sel){ sel.classList.add("draw-flash"); setTimeout(()=>sel.classList.remove("draw-flash"),700); }
          await sleep(650);
        }
      }
      panel.style.display="none"; panel.innerHTML="";
      setControlsDisabled(false);
    };
  };
  modal.querySelector("#clearAssignBtn").onclick=()=>{ slotAssignment.fill(null); renderOptions(); updateStatus(); };
  renderOptions(); updateStatus();
  modal.querySelector("#confirmGroupsBtn").addEventListener("click",async()=>{
    if(slotAssignment.filter(Boolean).length!==total)return;
    const assignment=new Map();
    keys.forEach((key,gi)=>{ for(let s=0;s<sizeOf(gi);s++){ const id=slotAssignment[slotOffsets[gi]+s]; if(id) assignment.set(id,key); } });
    const t=makeTournament(name,season,"groups",{groupsCount:G,teamSize:opts.teamSize,qualifiers:opts.qualifiers,doubleRound:opts.doubleRound,customSizes,thirdPlaceMatch:opts.thirdPlaceMatch});
    t.teams=ids.map((id,i)=>{const g=app.database.teams.find(x=>x.id===id);const team=makeTeam(g.name,i+1,g.id);team.group=assignment.get(id)||null;return team;});
    t.groups=buildGroupsFromAssignment(t.teams,t);
    app.database.tournaments.push(t);app.database.activeTournamentId=t.id;app.activeTournamentId=t.id;app.activeRound=1;app.view="dashboard";
    await persist(); modal.remove(); render(); toast("Новий груповий турнір створено","success");
  });
}

function savePointRules(){
  const t=currentTournament(),rules={};
  for(const f of pointRuleFieldsFor(t)){
    const el=document.getElementById(`rule_${f.key}`);
    const v=Number(el?.value);
    if(el===null||Number.isNaN(v)||v<0)throw new Error(`Некоректне значення для «${f.label}».`);
    rules[f.key]=v;
  }
  t.pointRules={...t.pointRules,...rules}; persist(); render(); toast("Бонусні очки збережено","success");
}
function resetPointRules(){const t=currentTournament();t.pointRules={...COEFFICIENT_RULES};persist();render();toast("Бонусні очки скинуто до стандартних","success");}
function saveTournamentMeta(){const t=currentTournament();const name=document.getElementById("tournamentName").value.trim(),season=document.getElementById("tournamentSeason").value.trim();if(!name)throw new Error("Назва не може бути порожньою.");t.name=name;t.season=season;const tt=document.getElementById("tournamentTeamType")?.value;if(tt)t.teamType=tt==="national"?"national":"club";persist();render();toast("Дані турніру збережено","success");}
function renderPlayoffsStaticSummary(t){
  if(!t.playoffs.matches.length) return `<h2>Плей-офф</h2><p>Ще не розпочато.</p>`;
  const rounds=playoffRoundsFor(t);
  return `<h2>Плей-офф</h2>` + rounds.map(r=>{
    const ms=t.playoffs.matches.filter(m=>m.roundKey===r.key);
    if(!ms.length) return "";
    return `<h3>${esc(r.label)}</h3><ul>${ms.map(m=>{const a=getTeam(m.team1),b=getTeam(m.team2);const done=m.status==="complete";return `<li>${esc(a?.name||"—")} ${done?`<strong>${m.score1}:${m.score2}</strong>`:"vs"} ${esc(b?.name||"—")}${done?` — переміг ${esc(getTeam(m.winner)?.name||"")}`:""}</li>`;}).join("")}</ul>`;
  }).join("");
}
function renderDoubleElimStaticSummary(t){
  const {wb,lb}=doubleElimStructureFor(t);
  const section=(title,rounds)=>rounds.map(r=>{
    const ms=deMatchesFor(t,r.key); if(!ms.length) return "";
    return `<h3>${esc(r.label)}</h3><ul>${ms.map(m=>{const a=getTeam(m.team1),b=getTeam(m.team2);const done=m.status==="complete";return `<li>${esc(a?.name||"—")} ${done?`<strong>${m.score1}:${m.score2}</strong>`:"vs"} ${esc(b?.name||"—")}${done?` — переміг ${esc(getTeam(m.winner)?.name||"")}`:""}</li>`;}).join("")}</ul>`;
  }).join("");
  const gf=t.playoffs.matches.find(m=>m.roundKey==="gf"),gf2=t.playoffs.matches.find(m=>m.roundKey==="gf2");
  const gfHtml=[gf,gf2].filter(Boolean).map(m=>{const a=getTeam(m.team1),b=getTeam(m.team2);const done=m.status==="complete";return `<li>${esc(m.label)}: ${esc(a?.name||"—")} ${done?`<strong>${m.score1}:${m.score2}</strong>`:"vs"} ${esc(b?.name||"—")}${done?` — переміг ${esc(getTeam(m.winner)?.name||"")}`:""}</li>`;}).join("");
  return `<h2>Верхня сітка (WB)</h2>${section("WB",wb)}<h2>Нижня сітка (LB)</h2>${section("LB",lb)}<h2>Гранд-фінал</h2>${gfHtml?`<ul>${gfHtml}</ul>`:"<p>Ще не розпочато.</p>"}`;
}
function exportReadOnlySnapshot(){
  const t=currentTournament();
  let bodyHtml="";
  if(isGroupLike(t)){
    bodyHtml += t.groups.map(g=>{
      const table=groupStandings(g,t);
      return `<h2>${(isLeague(t)||isUL(t))?"Турнірна таблиця":"Група "+esc(g.key)}</h2><table border="1" cellpadding="6"><tr><th>#</th><th>Команда</th><th>І</th><th>В</th><th>Н</th><th>П</th><th>Голи</th><th>Очки</th></tr>${table.map((r,i)=>`<tr><td>${i+1}</td><td>${teamNameWithAvatar(r.name,r.id,t)}</td><td>${r.played}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}:${r.ga}</td><td>${r.pts}</td></tr>`).join("")}</table>`;
    }).join("");
    if(!isLeague(t)) bodyHtml += renderPlayoffsStaticSummary(t);
  } else if(isDoubleElim(t)){
    bodyHtml += renderDoubleElimStaticSummary(t);
  } else {
    bodyHtml += `<h2>Швейцарський етап</h2><table border="1" cellpadding="6"><tr><th>Команда</th><th>Record</th><th>Статус</th></tr>${t.teams.slice().sort(teamNameCompare).map(x=>`<tr><td>${esc(x.name)}</td><td>${formatRecord(x)}</td><td>${esc(x.status)}</td></tr>`).join("")}</table>`;
    bodyHtml += renderPlayoffsStaticSummary(t);
  }
  const champion=getChampionOf(t);
  const header=`<h1>${esc(t.name)}</h1><p>Сезон ${esc(t.season||"—")} • ${esc(TOURNAMENT_FORMATS.find(f=>f.key===t.format)?.label||t.format)} • знімок від ${new Date().toLocaleString("uk-UA")}</p>${champion?`<div style="padding:10px;background:#eefbe8;border:1px solid #b7e4b0;border-radius:8px;margin-bottom:14px">🏆 Чемпіон: <strong>${esc(champion.name)}</strong></div>`:""}`;
  const html=`<!DOCTYPE html><html lang="uk"><head><meta charset="UTF-8"><title>${esc(t.name)} — перегляд (read-only)</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#222;line-height:1.5}table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:14px}th,td{padding:6px 10px}th{background:#f2f2f2;text-align:left}h1{margin-bottom:4px}h2{margin-top:28px;border-bottom:2px solid #eee;padding-bottom:4px}h3{margin-top:16px}ul{padding-left:20px}</style></head><body>${header}${bodyHtml}<hr><p style="color:#888;font-size:12px">Статичний read-only знімок, згенеровано Конструктором турнірів. Це не "жива" сторінка — подальші зміни в турнірі тут не з'являться, потрібен новий експорт.</p></body></html>`;
  const blob=new Blob([html],{type:"text/html"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url; a.download=`${(t.name||"tournament").replace(/[^\wа-яА-ЯіІїЇєЄ0-9-]+/g,"_")}_readonly.html`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
  toast("Read-only знімок завантажено","success");
}
async function newTournament(fromReset){
  if(fromReset&&!confirm("Створити новий турнір? Поточні турніри залишаться у базі."))return;
  const name=fromReset?"Swiss 64 Tournament":document.getElementById("newTournamentName")?.value.trim()||"Tournament";
  const season=fromReset?String(new Date().getFullYear()):document.getElementById("newTournamentSeason")?.value.trim()||String(new Date().getFullYear());
  const format=fromReset?"swiss":(document.getElementById("newTournamentFormat")?.value||"swiss");
  window.__newTeamType=fromReset?"club":(document.getElementById("newTournamentTeamType")?.value==="national"?"national":"club");
  let opts={};
  if(format==="swiss"){
    const participants=fromReset?DEFAULT_SWISS_PARTICIPANTS:(PARTICIPANT_OPTIONS[Number(document.getElementById("newTournamentParticipants")?.value)]||DEFAULT_SWISS_PARTICIPANTS);
    const winsToQualify=fromReset?DEFAULT_SWISS_WINS:Number(document.getElementById("newTournamentWins")?.value)||DEFAULT_SWISS_WINS;
    const autoPair=fromReset?false:!!document.getElementById("newTournamentAutoPair")?.checked;
    const thirdPlaceMatch=fromReset?true:document.getElementById("newTournamentThirdPlace")?.checked!==false;
    if(!PARTICIPANT_OPTIONS.includes(participants))throw new Error("Оберіть коректну кількість учасників швейцарського етапу.");
    if(!Number.isInteger(winsToQualify)||winsToQualify<1)throw new Error("Кількість перемог для кваліфікації має бути цілим числом від 1.");
    if(!swissComboIsSafe(participants,winsToQualify)){
      const maxSafe=maxSafeWinsFor(participants);
      throw new Error(`Для ${participants} учасників не можна коректно розбити команди на пари при ${winsToQualify} перемогах для кваліфікації — на одному з етапів кількість команд у корзині вийде непарною. Максимум для ${participants} учасників: ${maxSafe}. Зменши кількість перемог або збільши кількість учасників.`);
    }
    opts={participants,winsToQualify,autoPair,thirdPlaceMatch};
  } else if(format==="groups"){
    const groupsCountV=fromReset?DEFAULT_GROUPS_COUNT:Number(document.getElementById("newTournamentGroupsCount")?.value)||DEFAULT_GROUPS_COUNT;
    const teamSizeV=fromReset?DEFAULT_TEAM_SIZE:Number(document.getElementById("newTournamentTeamSize")?.value)||DEFAULT_TEAM_SIZE;
    const qualifiersV=fromReset?DEFAULT_QUALIFIERS_PER_GROUP:Number(document.getElementById("newTournamentQualifiers")?.value)||DEFAULT_QUALIFIERS_PER_GROUP;
    const doubleRound=fromReset?false:!!document.getElementById("newTournamentDoubleRound")?.checked;
    const thirdPlaceMatch=fromReset?true:document.getElementById("newTournamentThirdPlaceG")?.checked!==false;
    const customSizesRaw=fromReset?"":(document.getElementById("newTournamentCustomSizes")?.value||"").trim();
    let customSizes=null;
    if(customSizesRaw && document.getElementById("newTournamentCustomSizesToggle")?.checked){
      customSizes=customSizesRaw.split(/[,\s]+/).filter(Boolean).map(Number);
      if(customSizes.some(n=>!Number.isInteger(n)||n<2))throw new Error("Розміри груп мають бути цілими числами від 2, через кому або пробіл.");
      if(customSizes.length!==groupsCountV)throw new Error(`Вказано ${customSizes.length} розмірів груп, а кількість груп — ${groupsCountV}. Вкажи по одному числу на кожну групу.`);
    }
    if(!Number.isInteger(groupsCountV)||groupsCountV<2)throw new Error("Кількість груп має бути цілим числом від 2.");
    if(!Number.isInteger(teamSizeV)||teamSizeV<2)throw new Error("Кількість команд у групі має бути цілим числом від 2.");
    if(!Number.isInteger(qualifiersV)||qualifiersV<1||qualifiersV>=teamSizeV)throw new Error("Кількість команд, що виходять з групи, має бути меншою за розмір групи.");
    if(customSizes && customSizes.some(n=>qualifiersV>=n))throw new Error("Кількість кваліфікантів має бути меншою за розмір найменшої групи.");
    const playoffN=groupsCountV*qualifiersV;
    if((playoffN&(playoffN-1))!==0)throw new Error(`Кількість груп × кількість команд, що кваліфікуються (${groupsCountV}×${qualifiersV}=${playoffN}), повинна утворювати рівну сітку плей-офф (2, 4, 8, 16, 32...). Зміни кількість груп або кваліфікантів.`);
    opts={groupsCount:groupsCountV,teamSize:teamSizeV,qualifiers:qualifiersV,doubleRound,thirdPlaceMatch,customSizes};
  } else if(format==="league"){
    const participants=fromReset?DEFAULT_SWISS_PARTICIPANTS:Number(document.getElementById("newTournamentLeagueParticipants")?.value)||16;
    const doubleRound=fromReset?false:!!document.getElementById("newTournamentLeagueDouble")?.checked;
    if(!Number.isInteger(participants)||participants<3)throw new Error("Кількість команд ліги має бути цілим числом від 3.");
    opts={participants,doubleRound};
  } else if(format==="double_elim"){
    const participants=fromReset?DEFAULT_SWISS_PARTICIPANTS:(PARTICIPANT_OPTIONS[Number(document.getElementById("newTournamentDeParticipants")?.value)]||8);
    if(!PARTICIPANT_OPTIONS.includes(participants)||participants<4)throw new Error("Для подвійного вибування обери 8, 16, 32, 64 або 128 учасників (мінімум 8).");
    opts={participants};
  } else if(format==="ul"){
    opts={participants:UL_TOTAL,thirdPlaceMatch:document.getElementById("newTournamentThirdPlaceUl")?.checked!==false};
  } else throw new Error("Невідомий формат турніру.");
  const required=requiredParticipantsFor(format,opts);
  const eligible=app.database.teams.filter(t=>t.eligible!==false);
  if(eligible.length<required) throw new Error(`Недостатньо допущених команд: ${eligible.length}/${required}. Спочатку допусти ще ${required-eligible.length} команд у «Базі команд».`);
  openTournamentTeamSelector(name,season,format,opts);
}

async function switchTournament(id){if(!app.database.tournaments.some(t=>t.id===id))return;app.database.activeTournamentId=id;app.activeTournamentId=id;app.activeRound=currentSwissRound();app.view="dashboard";await persist();render();toast("Турнір відкрито","success");}
async function deleteTournament(id){if(app.database.tournaments.length===1)return;if(!confirm("Видалити цей турнір? Його результати більше не будуть враховуватись у загальному рейтингу."))return;app.database.tournaments=app.database.tournaments.filter(t=>t.id!==id);if(app.activeTournamentId===id){app.activeTournamentId=app.database.tournaments[0].id;app.database.activeTournamentId=app.activeTournamentId;}syncGlobalTeams();await persist();render();}

function openTeamDetails(id){
  const t=getTeam(id);if(!t)return;
  const tour=currentTournament();
  const playerLine=t.player?`<div class="notice" style="margin-top:10px">Менеджер: <strong>${esc(playerName(t.player))}</strong></div>`:"";
  if(isGroupLike(tour)){
    const group=tour.groups.find(g=>g.teams.includes(id));
    const s=tournamentStatsForTeam(t,tour);
    const hist=group?group.matches.filter(m=>m.team1===id||m.team2===id).map(m=>{const opp=getTeam(m.team1===id?m.team2:m.team1);let win=null;if(m.status==="complete"){win=m.result==="draw"?"draw":(m.result==="team1"?m.team1:m.team2)===id;}const own=m.team1===id?m.score1:m.score2,other=m.team1===id?m.score2:m.score1;return {label:isUL(tour)?"Ліга":`Група ${group.key}`,opp:opp?.name||"—",win,score:(Number.isFinite(own)&&Number.isFinite(other))?`${own}:${other}`:""};}):[];
    showModal(esc(t.name),`<div class="grid grid-3"><div class="card"><div class="card-title">${isUL(tour)?"Корзина":"Група"}</div><div class="metric blue">${isUL(tour)?(t.pot?"К"+t.pot:"—"):(t.group?esc(t.group):"—")}</div></div><div class="card"><div class="card-title">Статус</div><div class="metric">${statusBadge(t.status)}</div></div><div class="card"><div class="card-title">Бали</div><div class="metric green">${s.points}</div></div></div>${playerLine}<hr class="sep"><h3>Коефіцієнт за цей турнір</h3><div class="notice success">${s.points} балів / ${s.matches} матчів = <strong>${s.coefficient.toFixed(3)}</strong></div><hr class="sep">${renderTeamPlayoffPath(id,tour)}<h3>Матчі групи та плей-офф</h3>${hist.length?`<div class="timeline">${hist.map(h=>`<div class="timeline-item"><div>${esc(h.label)}</div><div>${h.win===true?'<span class="dot win"></span>':h.win===false?'<span class="dot loss"></span>':h.win==="draw"?'<span class="dot draw"></span>':'•'} vs ${esc(h.opp)} ${h.score?`<span class="muted small">(${h.score})</span>`:""}</div><strong>${h.win===true?"Перемога":h.win===false?"Поразка":h.win==="draw"?"Нічия":"—"}</strong></div>`).join("")}</div>`:`<div class="empty">Матчів немає.</div>`}`);
    return;
  }
  const hist=[];const scoreOf=m=>{const own=m.team1===id?m.score1:m.score2,other=m.team1===id?m.score2:m.score1;return (Number.isFinite(own)&&Number.isFinite(other))?`${own}:${other}`:"";};currentTournament().rounds.forEach(r=>r.matches.filter(m=>m.team1===id||m.team2===id).forEach(m=>hist.push({label:`R${r.number}`,opp:getTeam(m.team1===id?m.team2:m.team1)?.name||"—",win:m.status==="complete"?m.winner===id:null,score:scoreOf(m)})));currentTournament().playoffs.matches.filter(m=>m.team1===id||m.team2===id).forEach(m=>hist.push({label:m.label,opp:getTeam(m.team1===id?m.team2:m.team1)?.name||"—",win:m.status==="complete"?m.winner===id:null,score:scoreOf(m)}));showModal(esc(t.name),`<div class="grid grid-3"><div class="card"><div class="card-title">Record</div><div class="metric blue">${formatRecord(t)}</div></div><div class="card"><div class="card-title">Перемоги</div><div class="metric green">${t.wins}</div></div><div class="card"><div class="card-title">Поразки</div><div class="metric red">${t.losses}</div></div></div>${playerLine}<hr class="sep"><h3>Коефіцієнт за цей турнір</h3><div class="notice success">${(()=>{const s=tournamentStatsForTeam(t);return `${s.points} балів / ${s.matches} матчів = <strong>${s.coefficient.toFixed(3)}</strong>`})()}</div><hr class="sep">${renderTeamPlayoffPath(id,currentTournament())}<h3>Історія матчів</h3>${hist.length?`<div class="timeline">${hist.map(h=>`<div class="timeline-item"><div>${esc(h.label)}</div><div>${h.win===true?'<span class="dot win"></span>':h.win===false?'<span class="dot loss"></span>':'•'} vs ${esc(h.opp)} ${h.score?`<span class="muted small">(${h.score})</span>`:""}</div><strong>${h.win===true?"Перемога":h.win===false?"Поразка":"—"}</strong></div>`).join("")}</div>`:`<div class="empty">Матчів немає.</div>`}`);}
function renderPointsSparkline(seasonStats,zoom=false){
  const vals=seasonStats.map(x=>Number(x.points)||0);
  if(vals.length<2)return `<div class="empty">Динаміка з'явиться після участі щонайменше у 2 турнірах.</div>`;
  const w=zoom?Math.max(620,seasonStats.length*70):620,h=zoom?220:170,pad=18,min=Math.min(0,...vals),max=Math.max(...vals),range=max-min||1;
  const pts=vals.map((v,i)=>{const x=pad+i*(w-pad*2)/(vals.length-1),y=h-pad-(v-min)*(h-pad*2)/range;return [x,y];});
  const poly=pts.map(p=>p.join(",")).join(" ");
  const dots=pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="${zoom?5:4}" fill="currentColor" data-tip="${escAttr(`${seasonStats[i].season||"—"} — ${seasonStats[i].name}: ${vals[i]} балів (${formatRecord(seasonStats[i].record)})`)}"></circle>`).join("");
  const svg=`<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Динаміка балів"${zoom?` style="width:${w}px;height:${h}px"`:""}><polyline points="${poly}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>${dots}</svg>`;
  if(zoom) return `<div class="sparkline-wrap sparkline-zoom-scroll">${svg}</div><div class="sparkline-labels" style="margin-top:6px">${seasonStats.map(x=>`<span>${esc(x.season||"—")}</span>`).join("")}</div>`;
  return `<div class="sparkline-wrap">${svg}</div><div class="sparkline-labels">${seasonStats.map(x=>`<span>${esc(x.season||"—")}</span>`).join("")}</div><div style="margin-top:6px">${zoomChartButton("points",seasonStats)}</div>`;
}

function computeClubStats(clubId){
  const base=allTeamStats().find(x=>x.id===clubId);
  const name=base?.name||(app.database.teams.find(x=>x.id===clubId)?.name)||"—";
  let championships=0;
  const opponentCount=new Map(),opponentWinCount=new Map(),opponentLossCount=new Map();
  const chronological=[],placements=[];
  let biggestWin=null,biggestLoss=null;
  let maxPointsRecord=null,maxGoalsRecord=null;
  app.database.tournaments.forEach(t=>{
    const team=t.teams.find(x=>x.id===clubId); if(!team) return;
    if(t.playoffs.status==="complete"){
      const champion=getChampionOf(t);
      if(champion&&champion.id===clubId) championships++;
      const placement=resolveTeamPlacement(team,t);
      if(placement) placements.push({tournamentName:t.name,...placement});
    }
    const ts=tournamentStatsForTeam(team,t);
    if(ts.matches>0&&(!maxPointsRecord||ts.points>maxPointsRecord.points)) maxPointsRecord={points:ts.points,matches:ts.matches,tournamentName:t.name,season:t.season};
    const gstats=tournamentGoalStatsForTeam(team,t);
    if(gstats.gf>0&&(!maxGoalsRecord||gstats.gf>maxGoalsRecord.goals)) maxGoalsRecord={goals:gstats.gf,tournamentName:t.name,season:t.season};
    collectAllMatches(t).forEach(({m,stage})=>{
      if(m.status!=="complete") return;
      if(m.team1!==clubId&&m.team2!==clubId) return;
      const isT1=m.team1===clubId;
      const oppId=isT1?m.team2:m.team1;
      const oppName=t.teams.find(x=>x.id===oppId)?.name||"Невідома команда";
      const ownGoals=isT1?m.score1:m.score2, oppGoals=isT1?m.score2:m.score1;
      opponentCount.set(oppName,(opponentCount.get(oppName)||0)+1);
      const outcome=matchOutcomeForTeam(m,clubId,stage);
      if(outcome==="win") opponentWinCount.set(oppName,(opponentWinCount.get(oppName)||0)+1);
      else if(outcome==="loss") opponentLossCount.set(oppName,(opponentLossCount.get(oppName)||0)+1);
      if(Number.isFinite(ownGoals)&&Number.isFinite(oppGoals)){
        const margin=ownGoals-oppGoals;
        if(outcome==="win"&&(!biggestWin||margin>biggestWin.margin)) biggestWin={margin,score:`${ownGoals}:${oppGoals}`,opponent:oppName,tournamentName:t.name};
        if(outcome==="loss"&&(!biggestLoss||margin<biggestLoss.margin)) biggestLoss={margin,score:`${ownGoals}:${oppGoals}`,opponent:oppName,tournamentName:t.name};
      }
      chronological.push({completedAt:m.completedAt||"",outcome});
    });
  });
  const top=map=>{const arr=[...map.entries()].sort((a,b)=>b[1]-a[1]);return arr[0]?{name:arr[0][0],count:arr[0][1]}:null;};
  chronological.sort((a,b)=>String(a.completedAt).localeCompare(String(b.completedAt)));
  let longestWinStreak=0,curWin=0,longestUnbeatenStreak=0,curUnbeaten=0;
  chronological.forEach(e=>{
    if(e.outcome==="win"){curWin++;curUnbeaten++;} else if(e.outcome==="draw"){curWin=0;curUnbeaten++;} else {curWin=0;curUnbeaten=0;}
    if(curWin>longestWinStreak)longestWinStreak=curWin;
    if(curUnbeaten>longestUnbeatenStreak)longestUnbeatenStreak=curUnbeaten;
  });
  const bestPlacement=placements.length?placements.reduce((a,b)=>a.rank<=b.rank?a:b):null;
  const worstPlacement=placements.length?placements.reduce((a,b)=>a.rank>=b.rank?a:b):null;
  return {id:clubId,name,base,championships,topOpponent:top(opponentCount),topBeatenOpponent:top(opponentWinCount),topLostToOpponent:top(opponentLossCount),longestWinStreak,longestUnbeatenStreak,bestPlacement,worstPlacement,placements,biggestWin,biggestLoss,maxPointsRecord,maxGoalsRecord};
}
function footballerStatsForClub(clubId){
  const map=new Map();
  app.database.tournaments.forEach(t=>{
    collectAllMatches(t).forEach(({m})=>{
      if(m.status!=="complete") return;
      [1,2].forEach(side=>{
        const teamId=side===1?m.team1:m.team2;
        if(teamId!==clubId) return;
        (m[`playerStats${side}`]||[]).forEach(s=>{
          const f=getFootballer(s.fid); if(!f) return;
          if(!map.has(s.fid)) map.set(s.fid,{id:f.id,name:f.name,pos:f.pos,apps:0,min:0,gls:0,ast:0,cs:0,yc:0,rc:0,avgSum:0,avgCount:0});
          const e=map.get(s.fid);
          e.apps++; e.min+=pstatMinutes(s); e.gls+=Number(s.gls||0); e.ast+=Number(s.ast||0); if(matchCleanSheetForSide(m,side)) e.cs++; e.yc+=Number(s.yc||0); e.rc+=Number(s.rc||0);
          const hasAvg=s.avg!=null&&s.avg!==""&&!Number.isNaN(Number(s.avg));
          if(hasAvg){e.avgSum+=Number(s.avg);e.avgCount++;}
        });
      });
    });
    addGroupSummaryToFootballerMap(map,t,id=>id===clubId);
  });
  return [...map.values()].map(e=>({...e,avg:e.avgCount?e.avgSum/e.avgCount:0}));
}
function clubFavorites(clubId){
  const list=footballerStatsForClub(clubId);
  if(!list.length) return {mostApps:null,topScorer:null,topAssist:null,favoriteTop:[],topScorers:[],topAssists:[],primeTeam:null,pool:[]};
  const nameCmp=(a,b)=>a.name.localeCompare(b.name,"uk",{sensitivity:"base"});
  /* Топ-5: спочатку за основною характеристикою, потім за середньою оцінкою (AVG). */
  const favoriteTop=list.slice().sort((a,b)=>b.min-a.min||b.apps-a.apps||nameCmp(a,b)).slice(0,5);
  const mostApps=favoriteTop[0]||null;
  const topScorers=list.filter(x=>x.gls>0).sort((a,b)=>b.gls-a.gls||b.avg-a.avg||nameCmp(a,b)).slice(0,5);
  const topScorer=topScorers[0]||null;
  const topAssists=list.filter(x=>x.ast>0).sort((a,b)=>b.ast-a.ast||b.avg-a.avg||nameCmp(a,b)).slice(0,5);
  const topAssist=topAssists[0]||null;
  const primeTeam=buildFormationFromEntries(list.map(x=>({id:x.id,name:x.name,pos:x.pos,avg:x.avg,apps:x.apps})),3,app.pitchScheme||DEFAULT_FORMATION_SCHEME);
  return {mostApps,topScorer,topAssist,favoriteTop,topScorers,topAssists,primeTeam,pool:list};
}
function openGlobalTeamDetails(id){
  const x=allTeamStats().find(t=>t.id===id);if(!x)return;
  if(typeof withElo==="function")withElo([x]);
  const ordered=x.seasonStats.slice().reverse();
  const c=computeClubStats(id);
  const fav=clubFavorites(id);
  const emblem=clubEmblemFor(id),color=clubColorFor(id);
  const titleHtml=`${color?`<span class="club-swatch" style="background:${escAttr(color)}"></span>`:""}${emblem?`${emblem} `:""}${esc(x.name)}`;
  showModal(titleHtml,`<div class="grid grid-4"><div class="card"><div class="card-title">Коефіцієнт</div><div class="metric blue">${x.coefficient.toFixed(3)}</div></div><div class="card"><div class="card-title">Бали</div><div class="metric">${x.points}</div></div><div class="card"><div class="card-title">Матчі</div><div class="metric">${x.matches}</div></div><div class="card"><div class="card-title">Win rate</div><div class="metric green">${x.matches?(x.wins/x.matches*100).toFixed(1):"0.0"}%</div></div></div>${typeof eloClubCardHtml==="function"?eloClubCardHtml(x):""}
  <div class="grid grid-4" style="margin-top:14px"><div class="card"><div class="card-title">Турнірів зіграно</div><div class="metric">${x.tournaments}</div></div><div class="card"><div class="card-title">🏆 Чемпіонств</div><div class="metric green">${c.championships}</div></div><div class="card"><div class="card-title">В / Н / П</div><div class="metric">${x.wins} / ${x.draws||0} / ${x.losses}</div></div><div class="card"><div class="card-title">Забито : Пропущено</div><div class="metric">${x.gf}:${x.ga}<span class="metric-sub"> (${x.gd>0?"+":""}${x.gd})</span></div></div></div>
  <div class="grid grid-3" style="margin-top:14px"><div class="card"><div class="card-title">🔥 Вічний суперник</div><div class="metric">${c.topOpponent?esc(c.topOpponent.name):"—"}</div>${c.topOpponent?`<div class="small muted" style="margin-top:6px">${c.topOpponent.count} матч(ів)</div>`:""}</div><div class="card"><div class="card-title">Найчастіше вигравав у</div><div class="metric green">${c.topBeatenOpponent?esc(c.topBeatenOpponent.name):"—"}</div>${c.topBeatenOpponent?`<div class="small muted" style="margin-top:6px">${c.topBeatenOpponent.count} перемог(и)</div>`:""}</div><div class="card"><div class="card-title">Найчастіше програвав</div><div class="metric red">${c.topLostToOpponent?esc(c.topLostToOpponent.name):"—"}</div>${c.topLostToOpponent?`<div class="small muted" style="margin-top:6px">${c.topLostToOpponent.count} поразк(и)</div>`:""}</div></div>
  <div class="grid grid-2" style="margin-top:14px"><div class="card"><div class="card-title">Найбільша перемога</div><div class="metric green">${c.biggestWin?esc(c.biggestWin.score):"—"}</div>${c.biggestWin?`<div class="small muted" style="margin-top:6px">проти ${esc(c.biggestWin.opponent)} • ${esc(c.biggestWin.tournamentName)}</div>`:""}</div><div class="card"><div class="card-title">Найбільша поразка</div><div class="metric red">${c.biggestLoss?esc(c.biggestLoss.score):"—"}</div>${c.biggestLoss?`<div class="small muted" style="margin-top:6px">від ${esc(c.biggestLoss.opponent)} • ${esc(c.biggestLoss.tournamentName)}</div>`:""}</div></div>
  <div class="grid grid-2" style="margin-top:14px"><div class="card"><div class="card-title">🔥 Найдовша серія перемог</div><div class="metric green">${c.longestWinStreak}</div></div><div class="card"><div class="card-title">🛡️ Найдовша серія без поразок</div><div class="metric blue">${c.longestUnbeatenStreak}</div></div></div>
  <div class="grid grid-2" style="margin-top:14px"><div class="card"><div class="card-title">🏅 Рекорд балів за турнір</div><div class="metric blue">${c.maxPointsRecord?c.maxPointsRecord.points:"—"}</div>${c.maxPointsRecord?`<div class="small muted" style="margin-top:6px">${esc(c.maxPointsRecord.tournamentName)}${c.maxPointsRecord.season?` (${esc(c.maxPointsRecord.season)})`:""} — ${c.maxPointsRecord.matches} матч(ів)</div>`:""}</div><div class="card"><div class="card-title">⚽ Рекорд голів за турнір</div><div class="metric green">${c.maxGoalsRecord?c.maxGoalsRecord.goals:"—"}</div>${c.maxGoalsRecord?`<div class="small muted" style="margin-top:6px">${esc(c.maxGoalsRecord.tournamentName)}${c.maxGoalsRecord.season?` (${esc(c.maxGoalsRecord.season)})`:""}</div>`:""}</div></div>
  <div class="grid grid-2" style="margin-top:14px"><div class="card"><div class="card-title">Найкраще місце</div><div class="metric">${c.bestPlacement?esc(c.bestPlacement.label):"—"}</div>${c.bestPlacement?`<div class="small muted" style="margin-top:6px">${esc(c.bestPlacement.tournamentName)}</div>`:""}</div><div class="card"><div class="card-title">Найгірше місце</div><div class="metric">${c.worstPlacement?esc(c.worstPlacement.label):"—"}</div>${c.worstPlacement?`<div class="small muted" style="margin-top:6px">${esc(c.worstPlacement.tournamentName)}</div>`:""}</div></div>
  <div class="grid grid-2" style="margin-top:14px"><div class="card"><div class="card-title">🟨 Жовті картки</div><div class="metric">${x.yellow}</div></div><div class="card"><div class="card-title">🟥 Червоні картки</div><div class="metric">${x.red}</div></div></div>
  ${typeof eloProfileHtml==="function"?eloProfileHtml("club",id):""}${renderRecordsProfileSection("club",id)}
  ${fav.pool.length?`<hr class="sep"><h3>Футболісти клубу</h3><div class="grid grid-3">
      ${renderTop5Card("💙","Улюблений гравець клубу — топ-5",fav.favoriteTop,{value:x=>x.min,fmt:x=>fmtMinutes(x.min),unit:"",sub:x=>`${x.apps} матч. · `+(x.avg?`AVG ${x.avg.toFixed(1)}`:"AVG —")})}
      ${renderTop5Card("⚽","Кращий бомбардир клубу — топ-5",fav.topScorers,{value:x=>x.gls,unit:"гол.",sub:x=>x.avg?`AVG ${x.avg.toFixed(1)}`:"AVG —"})}
      ${renderTop5Card("🎯","Кращий асистент клубу — топ-5",fav.topAssists,{value:x=>x.ast,unit:"ас.",sub:x=>x.avg?`AVG ${x.avg.toFixed(1)}`:"AVG —"})}
    </div>
    <div class="pitch-card" style="margin-top:14px">
      <div class="pitch-head"><h3>👑 Прайм-команда клубу</h3><span class="small muted">${esc(app.pitchScheme)} • найкращі гравці клубу за середнім AVG</span></div>
      ${renderPitch(fav.primeTeam)}
    </div>`:""}
  <hr class="sep"><h3>Динаміка балів</h3>${renderPointsSparkline(ordered)}<hr class="sep"><h3>Турніри</h3>${x.seasonStats.length?`<div class="table-wrap"><table><thead><tr><th>Сезон</th><th>Турнір</th><th>Record</th><th>Матчі</th><th>Бали</th><th>Коефіцієнт</th></tr></thead><tbody>${x.seasonStats.map(s=>`<tr><td>${esc(s.season||"—")}</td><td>${esc(s.name)}</td><td>${formatRecord(s.record)}</td><td>${s.matches}</td><td>${s.points}</td><td>${s.coefficient.toFixed(3)}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">Немає зіграних турнірів.</div>`}`);
  /* Профіль клубу — насичений контент (grid-4/grid-3, топ-5 картки, поле формації, таблиці), тому
     модальне вікно розширюється (як і для інших "важких" модалок, напр. розподіл по групах). */
  document.querySelector(".modal-backdrop .modal")?.classList.add("modal-wide");
}

/* Навігація по модальних вікнах: якщо нове вікно відкрито кліком усередині іншого (app._modalNav виставляє handleAction),
   попереднє не знищується, а «відкладається» у стек (DOM-елемент із усіма обробниками та прокруткою) —
   у новому вікні зʼявляється кнопка «← Назад». Закриття хрестиком/«Закрити» очищає весь стек. */
function showModal(title,body,footer=""){const prevModal=document.querySelector(".modal-backdrop");let canBack=false;if(prevModal&&app._modalNav){prevModal._scroll=prevModal.querySelector(".modal")?.scrollTop||0;(app._modalStack=app._modalStack||[]).push(prevModal);prevModal.remove();canBack=true;}else{prevModal?.remove();app._modalStack=[];}const div=document.createElement("div");div.className="modal-backdrop";div.innerHTML=`<div class="modal"><div class="modal-head"><div class="modal-head-main">${canBack?`<button class="icon-btn modal-back-btn" data-modal-back title="Назад (Esc)">←</button>`:""}<h3>${title}</h3></div><button class="icon-btn" data-close-modal>×</button></div><div class="modal-body">${body}</div>${footer?`<div class="modal-foot">${footer}<button class="btn btn-secondary" data-close-modal>Закрити</button></div>`:`<div class="modal-foot"><button class="btn btn-secondary" data-close-modal>Закрити</button></div>`}</div>`;document.body.appendChild(div);div.querySelectorAll("[data-close-modal]").forEach(x=>x.onclick=()=>{div.remove();app._modalStack=[];});div.querySelectorAll("[data-modal-back]").forEach(x=>x.onclick=()=>{div.remove();const back=(app._modalStack||[]).pop();if(back){document.body.appendChild(back);const md=back.querySelector(".modal");if(md)md.scrollTop=back._scroll||0;}});div.querySelectorAll("[data-action]").forEach(x=>x.onclick=handleAction);div.querySelectorAll("[data-modal-action]").forEach(x=>x.onclick=async()=>{try{if(x.dataset.modalAction==="save-teams"){await replaceTeamsFromText(document.getElementById("editTeamNames").value);div.remove();render();toast("Склад оновлено","success");}}catch(err){toast(err.message,"error");}});}
function toast(message,type="info"){const box=document.getElementById("toastContainer");if(!box)return;const t=document.createElement("div");t.className=`notice ${type==="error"?"error":type==="success"?"success":""}`;t.style.cssText="margin-bottom:8px;box-shadow:var(--shadow);";t.textContent=message;box.appendChild(t);setTimeout(()=>t.remove(),3500);}

function exportDatabase(){const data=JSON.stringify(app.database,null,2),blob=new Blob([data],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`swiss64_database_${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);toast("Всю базу експортовано","success");}
function validateImported(data){const db=normalizeDatabase(data);if(!Array.isArray(db.tournaments)||!db.tournaments.length)throw new Error("У файлі немає турнірів.");db.tournaments.forEach(t=>{if(Array.isArray(t.teams)&&!t.teams.length)return;/* порожній, ще не заповнений турнір (нова база) — допустимий */const n=tournamentParticipants(t);if(!Array.isArray(t.teams)||t.teams.length!==n)throw new Error(`Турнір «${t.name}» має не ${n} команд.`);if(t.format==="swiss"){const rc=tournamentRoundsCount(t);if(!Array.isArray(t.rounds)||t.rounds.length!==rc)throw new Error(`У турнірі «${t.name}» повинно бути ${rc} Swiss-раундів.`);}if(isGroupLike(t)&&(!Array.isArray(t.groups)||t.groups.length!==groupsCount(t)))throw new Error(`Турнір «${t.name}» повинен мати ${groupsCount(t)} груп.`);});return db;}
async function importDatabaseFile(file){const data=validateImported(JSON.parse(await file.text()));if(!confirm(`Імпортувати ${data.tournaments.length} турнір(ів) та замінити поточну базу?`))return;app.database=data;app.activeTournamentId=data.activeTournamentId;app.activeRound=1;await persist();app.view="dashboard";render();toast("Базу імпортовано","success");}

function initModalKeys(){
  document.addEventListener("keydown",ev=>{
    if(ev.key!=="Escape") return;
    const all=document.querySelectorAll(".modal-backdrop"); const top=all[all.length-1]; if(!top) return;
    const back=top.querySelector("[data-modal-back]");
    if(back) back.click(); else top.querySelector("[data-close-modal]")?.click();
  });
}
function initialUI(){initModalKeys();document.getElementById("importFile").addEventListener("change",async e=>{const f=e.target.files?.[0];if(!f)return;try{await importDatabaseFile(f);}catch(err){toast(err.message,"error");}e.target.value="";});render();}
/* #38: делегований (не прив'язаний до конкретних елементів — переживає будь-який re-render)
   кастомний тултип для крапок графіків (замість нативного повільного <title>). Елемент з
   data-tip показує підказку, що йде за курсором, під час наведення. */
function initChartTooltip(){
  const tip=document.createElement("div");
  tip.className="chart-tooltip";
  tip.style.display="none";
  document.body.appendChild(tip);
  document.addEventListener("mousemove",e=>{
    const el=e.target&&e.target.closest&&e.target.closest("[data-tip]");
    if(!el){ tip.style.display="none"; return; }
    tip.textContent=el.getAttribute("data-tip");
    tip.style.display="block";
    const vw=window.innerWidth,vh=window.innerHeight;
    let left=e.clientX+14,top=e.clientY+14;
    if(left+270>vw) left=e.clientX-270;
    if(top+60>vh) top=e.clientY-60;
    tip.style.left=left+"px"; tip.style.top=top+"px";
  });
  document.addEventListener("mouseout",e=>{ if(!e.relatedTarget) tip.style.display="none"; });
}

/* ==================== ТАЙБРЕЙКИ: налаштування ==================== */
function renderTiebreakSettings(t){
  if(!isGroupLike(t)) return "";
  const on=fairPlayEnabled(t), order=tiebreakOrderLabels(t);
  const locked=!!(t.playoffs&&t.playoffs.matches&&t.playoffs.matches.length);
  return `<div class="card"><div class="section-head"><h2>Тайбрейки таблиці</h2></div><div class="notice">Порядок при рівності очок: <strong>${order.map(esc).join(" → ")}</strong>.</div><label class="check-row" style="margin-top:10px"><input type="checkbox" data-action="set-fairplay" ${on?"checked":""} ${locked?"disabled":""}> Фейр-плей (картки) як додатковий тайбрейк перед місцем у загальному рейтингу</label><div class="small muted" style="margin-top:6px">🟨 = ${FAIR_PLAY_YELLOW} бал, 🟥 = ${FAIR_PLAY_RED} бали; менше — краще. Враховуються картки матчів цього етапу (з статистики гравців матчу).${locked?" Змінити не можна: у плей-офф уже є пари.":""}</div></div>`;
}
async function setFairPlay(el){
  const t=currentTournament(); if(!isGroupLike(t)) return;
  if(t.playoffs&&t.playoffs.matches&&t.playoffs.matches.length){ render(); throw new Error("Не можна змінювати тайбрейки, коли в плей-офф уже є пари."); }
  t.groupsConfig=t.groupsConfig||{};
  t.groupsConfig.fairPlay=!!el.checked;
  t.groups.forEach(g=>finalizeGroupIfComplete(g));
  await persist(); render(); toast(el.checked?"Фейр-плей увімкнено":"Фейр-плей вимкнено","success");
}

/* ==================== ПІСОЧНИЦЯ ====================
   Режим тестування: усі дані клонуються в пам'яті (снапшот — JSON-рядок), persist() вимкнено,
   тож реальна база не змінюється. «Вийти» повертає снапшот. Перезавантаження сторінки теж повертає реальні дані.
   Симуляція: випадкові результати (рахунок за Пуассоном + картки) для Груп / Ліги / Єдиної Ліги, за бажанням з плей-офф. */
function renderSandboxCard(){
  if(app.sandbox) return `<div class="card"><div class="section-head"><h2>🧪 Пісочниця</h2><span class="badge badge-pending">АКТИВНА</span></div><div class="notice warn">Зараз працюєш у пісочниці — керуй нею з жовтої панелі вгорі сторінки.</div></div>`;
  return `<div class="card"><div class="section-head"><h2>🧪 Пісочниця</h2></div><div class="notice">Тестовий режим: копія твоїх даних, у якій можна <strong>симулювати весь турнір випадковими результатами</strong> і перевірити налаштування (тайбрейки, зони, плей-офф) до старту. Нічого не зберігається, реальна база не змінюється. Підтримуються формати: Групи, Ліга, Єдина Ліга.</div><button class="btn" style="margin-top:10px" data-action="sbx-enter">Увійти в пісочницю</button></div>`;
}
function sandboxBarHtml(){
  const sb=app.sandbox; if(!sb) return "";
  return `<div class="sandbox-bar"><div class="sandbox-head"><strong>🧪 ПІСОЧНИЦЯ</strong><span class="small">Це копія даних — усе, що робиш тут, не зберігається й зникне після виходу.</span></div><div class="actions sandbox-actions"><label class="small">Рахунки: <select onchange="app.sandbox.style=this.value"><option value="normal" ${sb.style!=="low"?"selected":""}>звичайні</option><option value="low" ${sb.style==="low"?"selected":""}>низькорахункові (більше тайбрейків)</option></select></label><button class="btn btn-small" data-action="sbx-sim-league">🎲 Симулювати ліговий етап</button><button class="btn btn-small" data-action="sbx-sim-full">🏁 Симулювати весь турнір</button><button class="btn btn-secondary btn-small" data-action="sbx-reset">↺ Скинути до початку</button><button class="btn btn-danger btn-small" data-action="sbx-exit">Вийти з пісочниці</button></div>${sb.log?`<div class="sandbox-log">${esc(sb.log)}</div>`:""}</div>`;
}
function sbxRestore(){
  const db=JSON.parse(app.sandbox.snapshot);
  app.database=db; app.activeTournamentId=app.sandbox.activeTournamentId||db.activeTournamentId||db.tournaments[0]?.id;
  app._recCache=null; app._tbRating=null; app._recMgrIdx=null;
}
async function handleSandboxAction(el,a){
  if(a==="sbx-enter"){
    if(app.sandbox) return;
    app.sandbox={snapshot:JSON.stringify(app.database),activeTournamentId:app.activeTournamentId,style:"normal",log:""};
    const st=document.getElementById("saveState"); if(st) st.textContent="🧪 Пісочниця — зміни не зберігаються";
    render(); toast("Пісочницю увімкнено — реальні дані не зачіпаються","success"); return;
  }
  if(!app.sandbox) throw new Error("Пісочниця не активна.");
  if(a==="sbx-exit"){
    if(!confirm("Вийти з пісочниці? Усі тестові зміни буде відкинуто, реальні дані повернуться як були.")) return;
    sbxRestore(); app.sandbox=null; app.ulPage=0;
    const st=document.getElementById("saveState"); if(st) st.textContent="Локально збережено";
    render(); toast("Пісочницю закрито — реальні дані на місці","success"); return;
  }
  if(a==="sbx-reset"){
    if(!confirm("Скинути пісочницю до початкового стану (як на момент входу)?")) return;
    const style=app.sandbox.style; sbxRestore(); app.sandbox.log=""; app.sandbox.style=style;
    render(); toast("Пісочницю скинуто","success"); return;
  }
  if(a==="sbx-sim-league"||a==="sbx-sim-full"){
    const full=a==="sbx-sim-full";
    try{ app.sandbox.log=sbxSimulate(full); }
    catch(err){ app.sandbox.log="⚠️ "+err.message; toast(err.message,"error"); }
    app._recCache=null; render(); return;
  }
}
function sbxPoisson(lambda){ const L=Math.exp(-lambda); let k=0,p=1; do{ k++; p*=Math.random(); }while(p>L); return k-1; }
function sbxParams(){ return app.sandbox&&app.sandbox.style==="low"?{goals:0.85,yc:1.8,rc:0.07}:{goals:1.45,yc:1.8,rc:0.07}; }
function sbxCards(m,prm){ m.yellow1=sbxPoisson(prm.yc); m.yellow2=sbxPoisson(prm.yc); m.red1=Math.random()<prm.rc?1:0; m.red2=Math.random()<prm.rc?1:0; }
function sbxSimLeague(t,prm){
  if(isUL(t)){ const g=ulLeagueGroup(t); if(g&&!g.matches.length){ g.matches=ulGenerateMatches(t); g.status="pending"; } }
  if(!t.groups.length||t.groups.some(g=>!g.matches.length)) throw new Error("Немає матчів для симуляції: спочатку розподіли команди по групах / проведи жеребкування.");
  let n=0;
  t.groups.forEach(g=>{
    g.matches.forEach(m=>{
      if(m.status==="complete") return;
      m.score1=sbxPoisson(prm.goals); m.score2=sbxPoisson(prm.goals); sbxCards(m,prm);
      m.result=resolveGroupResult(m.score1,m.score2); m.status="complete"; m.completedAt=now(); n++;
    });
    finalizeGroupIfComplete(g);
  });
  return n;
}
function sbxPlayoffPairs(t,key){
  const done=k=>t.playoffs.matches.filter(m=>m.roundKey===k&&m.status==="complete");
  const winners=k=>done(k).map(m=>m.winner), losers=k=>done(k).map(m=>m.winner===m.team1?m.team2:m.team1);
  const zip=(a,b)=>a.map((id,i)=>[id,b[i]]);
  if(key==="third") return seqPairs(losers("sf"));
  if(key==="final") return seqPairs(winners("sf"));
  if(isUL(t)&&key==="prelim"){ const all=ulPrelimIds(t), half=UL_PRELIM_TEAMS/2; return zip(shuffleArray(all.slice(0,half)),shuffleArray(all.slice(half))); }
  if(isUL(t)&&key==="r16"){ const direct=shuffleArray(ulDirectIds(t).slice()), w=shuffleArray(winners("prelim")); return zip(direct,w); }
  const main=playoffMainOrder(t), idx=main.indexOf(key);
  const ids=idx<=0?shuffleArray(t.teams.filter(x=>x.status==="qualified").map(x=>x.id)):winners(main[idx-1]);
  return seqPairs(ids);
  function seqPairs(list){ const out=[]; for(let i=0;i+1<list.length;i+=2) out.push([list[i],list[i+1]]); return out; }
}
function sbxRefreshPlayoffStatus(t){
  const finalDone=t.playoffs.matches.some(x=>x.roundKey==="final"&&x.status==="complete");
  const thirdReq=t.playoffs.thirdPlaceMatch!==false&&playoffMainOrder(t).includes("sf");
  const thirdDone=!thirdReq||t.playoffs.matches.some(x=>x.roundKey==="third"&&x.status==="complete");
  t.playoffs.status=(finalDone&&thirdDone)?"complete":"open";
}
function sbxSimPlayoffs(t,prm){
  if(isLeague(t)) return 0;
  if(!t.groups.every(g=>groupIsComplete(g))) throw new Error("Ліговий етап не завершено — плей-офф не можна симулювати.");
  if(!isUL(t)){ const need=playoffSize(t), have=qualifiedTeams().length; if(have!==need) throw new Error(`Для плей-офф потрібно ${need} кваліфікованих команд, зараз ${have}.`); }
  if(t.playoffs.status==="locked") t.playoffs.status="open";
  let n=0;
  for(const r of playoffRoundsFor(t)){
    const key=r.key, need=expectedPlayoffMatches(key);
    const existing=t.playoffs.matches.filter(x=>x.roundKey===key);
    if(existing.length<need){
      const used=new Set(existing.flatMap(x=>[x.team1,x.team2]));
      sbxPlayoffPairs(t,key).filter(([a,b])=>a&&b&&!used.has(a)&&!used.has(b)).slice(0,need-existing.length).forEach(([a,b])=>{
        t.playoffs.matches.push({id:uid("pfm"),roundKey:key,label:r.label,team1:a,team2:b,winner:null,score1:null,score2:null,pen1:null,pen2:null,yellow1:0,red1:0,yellow2:0,red2:0,status:"pending",createdAt:now()});
      });
    }
    t.playoffs.matches.filter(x=>x.roundKey===key&&x.status!=="complete").forEach(m=>{
      m.score1=sbxPoisson(prm.goals); m.score2=sbxPoisson(prm.goals); sbxCards(m,prm);
      let p1=null,p2=null; if(m.score1===m.score2){ const w=Math.random()<0.5; p1=w?5:4; p2=w?4:5; }
      const out=resolveDecisiveResult(m.score1,m.score2,p1,p2);
      m.pen1=out.penalties?p1:null; m.pen2=out.penalties?p2:null;
      m.winner=out.side==="team1"?m.team1:m.team2; m.status="complete"; m.completedAt=now();
      [m.team1,m.team2].forEach(id=>{ const tm=t.teams.find(x=>x.id===id); if(tm&&!(tm.playoffMatchIds||[]).includes(m.id)) (tm.playoffMatchIds=tm.playoffMatchIds||[]).push(m.id); });
      n++;
    });
    sbxRefreshPlayoffStatus(t);
  }
  return n;
}
function sbxTiebreakReport(t){
  const cnt={}; let total=0;
  t.groups.forEach(g=>groupStandings(g,t).forEach(r=>{ if(r.tbWin){ cnt[r.tbWin]=(cnt[r.tbWin]||0)+1; total++; } }));
  const order=["gd","gf","h2h","fp","rank","name"].filter(k=>cnt[k]);
  return {cnt,total,text:order.length?order.map(k=>`${TB_LABELS[k].short} ${cnt[k]}`).join(" · "):"рівностей очок не було"};
}
function sbxSimulate(full){
  const t=currentTournament();
  if(!isGroupLike(t)) throw new Error("Симуляція доступна для форматів: Групи, Ліга, Єдина Ліга. Швейцарську систему та double elimination поки не підтримано.");
  const prm=sbxParams();
  const nl=sbxSimLeague(t,prm);
  let np=0;
  if(full&&!isLeague(t)) np=sbxSimPlayoffs(t,prm);
  const rep=sbxTiebreakReport(t), champ=getChampionOf(t);
  const parts=[`✅ Зіграно матчів ліги/груп: ${nl}`+(full&&!isLeague(t)?`, плей-офф: ${np}`:"")+".",`Рівності очок розв'язали: ${rep.text}.`];
  if(rep.cnt.rank||rep.cnt.name) parts.push(`⚠️ ${(rep.cnt.rank||0)+(rep.cnt.name||0)} пар розвели лише рейтинг чи алфавіт — звичайна ситуація для коротких турнірів.`);
  if(champ) parts.push(`🏆 Чемпіон: ${champ.name}.`);
  parts.push("Натисни «Скинути», щоб прогнати ще раз з іншими результатами.");
  return parts.join(" ");
}

(async function init(){await loadState();initialUI();initChartTooltip();let resizeTimer=null;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(app.view==="playoffs"&&app.playoffViewMode==="bracket")drawBracketConnectors();},150);});})();
