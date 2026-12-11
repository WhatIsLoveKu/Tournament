/* Налаштування гри для Конструктора. Підключається ПЕРШИМ (до app.js).
   name          — гра, показується в заголовку вкладки;
   storagePrefix — окремий «простір» бази в браузері: копії для різних ігор ділять одне сховище браузера,
                   тому кожна (крім основної) додає свій префікс до ключів localStorage і назви IndexedDB;
   mediaDir      — папка з фото гравців і гербами: Documents/<mediaDir> (поза папкою гри);
   dataDir       — папка спільної бази в репозиторії GitHub: data/<dataDir>/database.json (ghsync.js).
   Гра обирається так: ?game=fc26 в адресі (сайт на GitHub Pages) → інакше DEFAULT_GAME цієї копії.
   sync_fc26.py у копії FC 26 замінює лише рядок DEFAULT_GAME. */
const DEFAULT_GAME="fifa20";

(function(){
  const GAMES={
    fifa20:{name:"FIFA 20",storagePrefix:"",mediaDir:"FIFA 20 — дані",dataDir:"fifa20"},
    fc26:{name:"FC 26",storagePrefix:"fc26:",mediaDir:"FC 26 — дані",dataDir:"fc26"},
  };
  let q=null;
  try{q=new URLSearchParams(location.search).get("game");}catch(e){}
  const key=GAMES[q]?q:(GAMES[DEFAULT_GAME]?DEFAULT_GAME:"fifa20");
  window.GAMES=GAMES;
  window.GAME={key,...GAMES[key]};
})();

if(window.GAME.key!=="fifa20") document.addEventListener("DOMContentLoaded",()=>{document.title=`${GAME.name} · ${document.title}`;});

(function(){
  const NS=window.GAME.storagePrefix;
  if(!NS) return;
  const S=Storage.prototype, get=S.getItem, set=S.setItem, del=S.removeItem;
  S.getItem=function(k){return get.call(this,NS+k);};
  S.setItem=function(k,v){return set.call(this,NS+k,v);};
  S.removeItem=function(k){return del.call(this,NS+k);};
  if(window.IDBFactory){
    const open=IDBFactory.prototype.open, drop=IDBFactory.prototype.deleteDatabase;
    IDBFactory.prototype.open=function(name,...a){return open.call(this,NS+name,...a);};
    IDBFactory.prototype.deleteDatabase=function(name,...a){return drop.call(this,NS+name,...a);};
  }
})();
