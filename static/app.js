const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "sleep-coach-records-v1";
const GAME_KEY = "sleep-coach-game-v1";
const now = new Date();
const todayKey = now.toLocaleDateString("sv-SE");
const dateLabel = new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric", weekday: "short" }).format(now);
$("today").textContent = dateLabel;
$("record-date").textContent = dateLabel;

// 仮のバランス設定。必要に応じて後から調整できるようにまとめています。
const EXP_BY_STREAK = [100, 120, 140, 160, 180];
const LEVEL_THRESHOLDS = [0, 100, 250, 450, 700, 1050, 1500, 2100];
const CARDS = {
  meteor: { name: "流星のカード", icon: "☄️", description: "記録でもらえる経験値が5%アップ", effect: "経験値 +5%", expRate: 0.05 },
  moon: { name: "月守りのカード", icon: "🌙", description: "連続記録ボーナスが10%アップ", effect: "連続ボーナス +10%", streakRate: 0.10 },
  star: { name: "星の導きカード", icon: "✨", description: "記録時の経験値がさらに少しアップ", effect: "経験値 +3%", expRate: 0.03 },
  comet: { name: "彗星のカード", icon: "🌠", description: "記録時の経験値が少しアップ", effect: "経験値 +2%", expRate: 0.02 },
  galaxy: { name: "銀河のカード", icon: "🌌", description: "連続記録ボーナスが少しアップ", effect: "連続ボーナス +5%", streakRate: 0.05 }
};
const THEMES = [{id:"default",name:"静かな星空",level:1,swatch:"default"},{id:"moon",name:"月明かり",level:2,swatch:"moon"},{id:"star",name:"青い星雲",level:3,swatch:"star"},{id:"nebula",name:"銀河の夜",level:4,swatch:"nebula"},{id:"dawn",name:"夜明け前",level:5,swatch:"dawn"}];
const ACHIEVEMENTS = [
  { id: "first", name: "記録の第一歩", icon: "🌙", detail: "初めて睡眠を記録", test: n => n >= 1 },
  { id: "five", name: "小さな積み重ね", icon: "⭐", detail: "累計5日記録", test: n => n >= 5 },
  { id: "ten", name: "星空への道", icon: "🌟", detail: "累計10日記録", test: n => n >= 10 },
  { id: "thirty", name: "星集めの達人", icon: "🌠", detail: "累計30日記録", test: n => n >= 30 },
  { id: "streak3", name: "三日月の冒険者", icon: "🌛", detail: "3日連続で記録", test: (n, streak) => streak >= 3 },
  { id: "streak5", name: "満ちていく月", icon: "🌕", detail: "5日連続で記録", test: (n, streak) => streak >= 5 },
  { id: "card", name: "星座コレクター", icon: "🎴", detail: "カードを初めて獲得", test: (n, streak, game) => game.cards.length > 0 },
  { id: "level5", name: "夜空の探検家", icon: "🏅", detail: "レベル5に到達", test: (n, streak, game) => getLevel(game.exp).level >= 5 }
];

function getRecords() {
  try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function sortedRecords() { return getRecords().sort((a, b) => b.date.localeCompare(a.date)); }
function dateDiff(a, b) { return Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000); }
function calculateStreakEndingAt(records, endDate) {
  const dates = [...new Set(records.map(r => r.date).filter(d => d <= endDate))].sort().reverse();
  if (!dates.length || dates[0] !== endDate) return 0;
  let streak = 0, expected = endDate;
  for (const date of dates) { if (date !== expected) break; streak++; const previous = new Date(`${expected}T12:00:00`); previous.setDate(previous.getDate()-1); expected = previous.toLocaleDateString("sv-SE"); }
  return streak;
}
function getStreak(records = sortedRecords(), game = getGame()) {
  if (!records.length || !game.lastAwardDate) return 0;
  const gap = dateDiff(game.lastAwardDate, todayKey);
  if (gap > 1 && !(gap === 2 && game.guardArmed)) return 0;
  return Number(game.currentStreak) || calculateStreakEndingAt(records, game.lastAwardDate);
}
function defaultGame(recordCount) {
  return { exp: 0, totalRecorded: recordCount, currentStreak: 0, selectedTheme: "default", itemMilestonesClaimed: 0, gachaMilestonesClaimed: 0, items: { double: 0, streak: 0 }, cards: [], pendingItems: Math.floor(recordCount / 5), pendingCard: null, lastAwardDate: null, lastGuardDate: null, doubleNext: false, guardArmed: false, unlocked: [] };
}
function getGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(GAME_KEY) || "null");
    if (saved && typeof saved === "object") return { ...defaultGame(getRecords().length), ...saved, items: { double: 0, streak: 0, ...(saved.items || {}) }, cards: Array.isArray(saved.cards) ? saved.cards : [], unlocked: Array.isArray(saved.unlocked) ? saved.unlocked : [] };
  } catch {}
  const fresh = defaultGame(getRecords().length);
  localStorage.setItem(GAME_KEY, JSON.stringify(fresh));
  return fresh;
}
function saveGame(game) { localStorage.setItem(GAME_KEY, JSON.stringify(game)); }
function getLevel(exp) {
  let index = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) if (exp >= LEVEL_THRESHOLDS[i]) index = i;
  const next = LEVEL_THRESHOLDS[index + 1];
  return { level: index + 1, current: LEVEL_THRESHOLDS[index], next: next ?? LEVEL_THRESHOLDS[index], progress: next ? (exp - LEVEL_THRESHOLDS[index]) / (next - LEVEL_THRESHOLDS[index]) * 100 : 100 };
}
function renderHistory() {
  const target = $("history"), records = sortedRecords().slice(0, 7); target.replaceChildren();
  if (!records.length) { target.innerHTML = '<p class="empty">記録はまだありません。</p>'; return; }
  records.forEach(r => { const item = document.createElement("div"); item.className = "history-item"; const left = document.createElement("div"); left.textContent = r.label || r.date; const sub = document.createElement("small"); sub.textContent = `眠気 ${r.sleepiness}/5${r.memo ? " ・ " + r.memo : ""}`; left.appendChild(sub); const right = document.createElement("strong"); right.textContent = `${r.hours} 時間`; item.append(left, right); target.appendChild(item); });
}
function renderChart() {
  const target = $("sleep-chart"), records = sortedRecords().slice(0, 7).reverse(); target.replaceChildren();
  if (!records.length) { target.innerHTML = '<p class="empty">グラフを表示するには、まず睡眠を記録してね。</p>'; return; }
  const maxHours = Math.max(8, ...records.map(r => Number(r.hours) || 0));
  records.forEach(r => { const col = document.createElement("div"); col.className = "chart-column"; const value = document.createElement("strong"); value.className = "chart-value"; value.textContent = `${r.hours}h`; const track = document.createElement("div"); track.className = "chart-track"; const bar = document.createElement("div"); bar.className = "chart-bar"; bar.style.height = `${Math.max(4, (Number(r.hours) / maxHours) * 100)}%`; track.appendChild(bar); const label = document.createElement("small"); label.textContent = r.label || r.date.slice(5); col.append(value, track, label); target.appendChild(col); });
}
function renderWeeklySummary() {
  const target = $("weekly-summary"), cutoff = new Date(now); cutoff.setHours(0,0,0,0); cutoff.setDate(cutoff.getDate()-6); const startKey = cutoff.toLocaleDateString("sv-SE"); const records = sortedRecords().filter(r => r.date >= startKey && r.date <= todayKey); target.replaceChildren();
  if (!records.length) { target.innerHTML = '<p class="empty">この7日間の記録はまだありません。記録を続けると、ここにまとめが表示されるよ。</p>'; return; }
  const averageHours = records.reduce((sum,r)=>sum+(Number(r.hours)||0),0)/records.length, averageSleepiness = records.reduce((sum,r)=>sum+(Number(r.sleepiness)||0),0)/records.length; const grid=document.createElement("div"); grid.className="weekly-stats";
  [{value:`${records.length}日`,label:"記録した日数"},{value:`${averageHours.toFixed(1)}時間`,label:"平均睡眠時間"},{value:`${averageSleepiness.toFixed(1)} / 5`,label:"平均した眠気"}].forEach(item=>{const card=document.createElement("div");card.className="weekly-stat";const value=document.createElement("strong");value.textContent=item.value;const label=document.createElement("span");label.textContent=item.label;card.append(value,label);grid.appendChild(card);}); target.appendChild(grid); const note=document.createElement("p");note.className="weekly-note";note.textContent="平均は記録できた日のデータから計算しています。毎日の違いをふり返る目安として使ってね。";target.appendChild(note);
}
function renderToday() {
  const record = getRecords().find(r => r.date === todayKey), target = $("today-summary"); target.replaceChildren();
  if (!record) { target.innerHTML = '<p class="empty">まだ今日の記録はありません。記録タブから入力してみよう。</p>'; return; }
  const row=document.createElement("div");row.className="summary-values";const hours=document.createElement("div");hours.innerHTML=`<strong>${record.hours}</strong><span>時間</span>`;const sleepy=document.createElement("div");sleepy.innerHTML=`<strong>${record.sleepiness}/5</strong><span>日中の眠気</span>`;row.append(hours,sleepy);target.appendChild(row);if(record.memo){const memo=document.createElement("p");memo.className="summary-memo";memo.textContent=record.memo;target.appendChild(memo);}
}
function renderGame() {
  const game=getGame(), records=sortedRecords(), streak=getStreak(records,game), level=getLevel(game.exp), count=records.length;
  const expProgress=`${Math.max(0,Math.min(100,level.progress))}%`;
  const expRemaining=level.level>=LEVEL_THRESHOLDS.length?0:Math.max(0,level.next-game.exp);
  $("level-number").textContent=`Lv.${level.level}`; $("exp-total").textContent=`${game.exp} EXP`; $("exp-fill").style.width=expProgress; $("exp-next").textContent=level.level>=LEVEL_THRESHOLDS.length?"最高レベルに到達！":`次のレベルまであと${expRemaining} EXP`;
  $("grow-level-number").textContent=`Lv.${level.level}`; $("grow-exp-total").textContent=`${game.exp.toLocaleString("ja-JP")} EXP`; $("grow-exp-fill").style.width=expProgress; $("grow-exp-next").textContent=level.level>=LEVEL_THRESHOLDS.length?"最高レベルに到達！":`次のレベルまであと${expRemaining.toLocaleString("ja-JP")} EXP（次はLv.${level.level+1}）`;
  $("streak-count").textContent=`${streak}日`; $("record-count").textContent=`${count}日`; $("item-count").textContent=`${game.items.double+game.items.streak}個`;
  $("item-reward").hidden=game.pendingItems<=0;
  const inventory=$("item-inventory");inventory.replaceChildren();
  [{id:"double",name:"経験値2倍チケット",desc:"次に新しく記録した日の獲得経験値が2倍",qty:game.items.double},{id:"streak",name:"連続記録キープチケット",desc:"1日記録できなかったとき、次の記録で連続記録を1日分保護",qty:game.items.streak}].forEach(item=>{if(!item.qty)return;const row=document.createElement("div");row.className="inventory-item";const info=document.createElement("div");const title=document.createElement("strong");title.textContent=`${item.name} × ${item.qty}`;const desc=document.createElement("small");desc.textContent=item.desc;info.append(title,desc);const btn=document.createElement("button");btn.type="button";btn.textContent=item.id==="double"?(game.doubleNext?"使用中":"次の記録に使う"):(game.guardArmed?"使用予約中":"次の空白日に備える");btn.addEventListener("click",()=>{const g=getGame();if(item.id==="double"&&g.items.double>0&&!g.doubleNext){g.items.double--;g.doubleNext=true;}else if(item.id==="streak"&&g.items.streak>0&&!g.guardArmed){g.items.streak--;g.guardArmed=true;}saveGame(g);renderGame();});row.append(info,btn);inventory.appendChild(row);});
  if(!inventory.children.length)inventory.innerHTML='<p class="empty">アイテムはまだありません。累計5日記録すると獲得できるよ。</p>';
  const gachaReady=Math.max(0,Math.floor(count/7)-game.gachaMilestonesClaimed);$("gacha-count").textContent=`${gachaReady}回`;$("gacha-progress").textContent=gachaReady>0?"ガチャを引けるよ！":`次のガチャまであと${7-(count%7)}日`;$("gacha-button").disabled=gachaReady<=0||!!game.pendingCard;
  $("card-count").textContent=`${game.cards.length}/3`;const cards=$("card-inventory");cards.replaceChildren();
  game.cards.forEach(id=>{const c=CARDS[id];if(!c)return;const el=document.createElement("div");el.className="game-card";const icon=document.createElement("div");icon.className="card-symbol";icon.textContent=c.icon;const name=document.createElement("strong");name.textContent=c.name;const desc=document.createElement("p");desc.textContent=c.description;const effect=document.createElement("small");effect.textContent=`発動中：${c.effect}`;el.append(icon,name,desc,effect);cards.appendChild(el);});
  if(!cards.children.length)cards.innerHTML='<p class="empty">カードはまだありません。累計7日記録してガチャに挑戦しよう。</p>';
  const achievements=$("achievement-list");achievements.replaceChildren();ACHIEVEMENTS.forEach(a=>{const unlockedNow=a.test(count,streak,game);if(unlockedNow&&!game.unlocked.includes(a.id))game.unlocked.push(a.id);const unlocked=game.unlocked.includes(a.id);const el=document.createElement("div");el.className=`achievement${unlocked?" unlocked":""}`;const icon=document.createElement("div");icon.className="badge-icon";icon.textContent=unlocked?a.icon:"🔒";const name=document.createElement("strong");name.textContent=a.name;const detail=document.createElement("small");detail.textContent=unlocked?`達成！ ${a.detail}`:a.detail;el.append(icon,name,detail);achievements.appendChild(el);});
  $("settings-level").textContent=`Lv.${level.level}`; $("settings-exp").textContent=game.exp.toLocaleString("ja-JP"); $("settings-records").textContent=`${count}日`;
  const backgroundList=$("background-list");backgroundList.replaceChildren();document.body.dataset.sky=game.selectedTheme||"default";
  THEMES.forEach(theme=>{const button=document.createElement("button");button.type="button";button.className=`background-option${game.selectedTheme===theme.id?" selected":""}`;button.disabled=level.level<theme.level;const swatch=document.createElement("span");swatch.className=`background-swatch swatch-${theme.swatch}`;const name=document.createElement("strong");name.textContent=theme.name;const note=document.createElement("small");note.textContent=level.level>=theme.level?(game.selectedTheme===theme.id?"使用中":"選択する"):`Lv.${theme.level}で解放`;button.append(swatch,name,note);button.addEventListener("click",()=>{if(getLevel(getGame().exp).level<theme.level)return;const g=getGame();g.selectedTheme=theme.id;saveGame(g);renderGame();});backgroundList.appendChild(button);});
  if(game.pendingCard){$("card-replace").hidden=false;$("replace-title").textContent=`${CARDS[game.pendingCard]?.name||"新しいカード"}と交換するカードを選んでね。`;const options=$("replace-options");options.replaceChildren();game.cards.forEach(id=>{const b=document.createElement("button");b.className="replace-button";b.type="button";b.textContent=`${CARDS[id].icon} ${CARDS[id].name} を手放す`;b.addEventListener("click",()=>{const g=getGame();g.cards=g.cards.filter(x=>x!==id);if(g.pendingCard&&!g.cards.includes(g.pendingCard))g.cards.push(g.pendingCard);g.pendingCard=null;saveGame(g);$("card-replace").hidden=true;$("gacha-result").textContent="カードを交換したよ！ 新しいカードの効果が発動中。";renderGame();});options.appendChild(b);});}else{$("card-replace").hidden=true;}
  saveGame(game);
}
function renderAll(){renderToday();renderWeeklySummary();renderHistory();renderChart();renderGame();}
let activeTab = "home";
let activeSettingsView = "profile";
function showTab(name){activeTab=name;document.querySelectorAll("[data-tab-panel]").forEach(panel=>{const active=panel.dataset.tabPanel===name;panel.hidden=!active;panel.classList.toggle("active",active);});document.querySelectorAll("[data-tab]").forEach(button=>{const active=button.dataset.tab===name;button.classList.toggle("active",active);if(active)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");});window.scrollTo({top:0,behavior:"smooth"});}
function closeSettings(){const overlay=$("settings-overlay");overlay.hidden=true;overlay.setAttribute("aria-hidden","true");document.body.classList.remove("settings-open");$("open-settings").focus();}
function openSettings(){const overlay=$("settings-overlay");overlay.hidden=false;overlay.setAttribute("aria-hidden","false");document.body.classList.add("settings-open");$("settings-menu").hidden=false;$("settings-close").focus();}
function showSettingsView(name){activeSettingsView=name;$("settings-overlay").hidden=true;$("settings-overlay").setAttribute("aria-hidden","true");document.body.classList.remove("settings-open");$("settings-page-title").textContent=({profile:"プロフィール",collection:"コレクション",app:"アプリ設定",data:"記録データ",help:"使い方・ヘルプ"})[name]||"設定";document.querySelectorAll(".settings-view").forEach(view=>view.hidden=view.id!==`settings-view-${name}`);$("settings-page").hidden=false;document.body.classList.add("settings-page-open");window.scrollTo({top:0,behavior:"smooth"});}
function returnToSettings(){$("settings-page").hidden=true;document.body.classList.remove("settings-page-open");openSettings();window.scrollTo({top:0,behavior:"smooth"});}
$("open-settings").addEventListener("click",openSettings);$("settings-close").addEventListener("click",closeSettings);$("settings-return").addEventListener("click",returnToSettings);
document.querySelectorAll("[data-settings-view]").forEach(button=>button.addEventListener("click",()=>showSettingsView(button.dataset.settingsView)));
$("settings-overlay").addEventListener("click",event=>{if(event.target===$("settings-overlay"))closeSettings();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("settings-overlay").hidden)closeSettings();else if(event.key==="Escape"&&!$("settings-page").hidden)returnToSettings();});
document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>showTab(button.dataset.tab)));document.querySelectorAll("[data-go]").forEach(button=>button.addEventListener("click",()=>showTab(button.dataset.go)));

document.querySelectorAll("[data-choose-item]").forEach(button=>button.addEventListener("click",()=>{const game=getGame();if(game.pendingItems<=0)return;game.items[button.dataset.chooseItem]++;game.pendingItems--;saveGame(game);$("gacha-result").textContent="アイテムを獲得したよ！";renderGame();}));
$("gacha-button").addEventListener("click",()=>{
  const game=getGame(), count=sortedRecords().length, available=Math.max(0,Math.floor(count/7)-game.gachaMilestonesClaimed);if(!available||game.pendingCard)return;
  const pool=Object.keys(CARDS), pulled=pool[Math.floor(Math.random()*pool.length)];game.gachaMilestonesClaimed++;
  if(game.cards.length<3&&!game.cards.includes(pulled)){game.cards.push(pulled);saveGame(game);$("gacha-result").textContent=`${CARDS[pulled].icon} ${CARDS[pulled].name}を獲得！`;renderGame();return;}
  if(game.cards.includes(pulled)){game.exp+=30;saveGame(game);$("gacha-result").textContent=`${CARDS[pulled].name}が重複！ おまけで30 EXP獲得`;renderGame();return;}
  game.pendingCard=pulled;saveGame(game);$("gacha-result").textContent=`${CARDS[pulled].name}を獲得！ 交換するカードを選んでね。`;
  $("card-replace").hidden=false;$("replace-title").textContent=`${CARDS[pulled].name}と交換するカードを選んでね。`;const options=$("replace-options");options.replaceChildren();game.cards.forEach(id=>{const b=document.createElement("button");b.className="replace-button";b.type="button";b.textContent=`${CARDS[id].icon} ${CARDS[id].name} を手放す`;b.addEventListener("click",()=>{const g=getGame();g.cards=g.cards.filter(x=>x!==id);if(g.pendingCard&&!g.cards.includes(g.pendingCard))g.cards.push(g.pendingCard);g.pendingCard=null;saveGame(g);$("card-replace").hidden=true;$("gacha-result").textContent="カードを交換したよ！ 新しいカードの効果が発動中。";renderGame();});options.appendChild(b);});$("card-replace").hidden=false;
});

$("sleep-form").addEventListener("submit",event=>{
  event.preventDefault();const hours=Number($("hours").value),selected=document.querySelector('input[name="sleepiness"]:checked'),sleepiness=selected?Number(selected.value):3;
  if(!Number.isFinite(hours)||hours<0||hours>24){$("save-status").textContent="睡眠時間を0〜24時間で入力してね。";return;}
  const oldRecords=getRecords(),isNewDay=!oldRecords.some(r=>r.date===todayKey),records=oldRecords.filter(r=>r.date!==todayKey);records.push({date:todayKey,label:new Intl.DateTimeFormat("ja-JP",{month:"numeric",day:"numeric"}).format(now),hours,sleepiness,memo:$("memo").value.trim()});localStorage.setItem(STORAGE_KEY,JSON.stringify(records));
  if(isNewDay){const game=getGame(),oldLevel=getLevel(game.exp).level;game.totalRecorded++;
    const streakDay=game.lastAwardDate?dateDiff(game.lastAwardDate,todayKey):1;const usedGuard=streakDay===2&&game.guardArmed;if(usedGuard){game.lastGuardDate=todayKey;game.guardArmed=false;}else if(streakDay>1){game.currentStreak=0;}const streakCount=(streakDay===1||usedGuard)?Math.min(5,Math.max(1,(Number(game.currentStreak)||calculateStreakEndingAt(oldRecords,game.lastAwardDate))+1)):1;game.currentStreak=streakCount;
    let base=EXP_BY_STREAK[streakCount-1]||180;let expRate=0,streakRate=0;game.cards.forEach(id=>{expRate+=CARDS[id]?.expRate||0;streakRate+=CARDS[id]?.streakRate||0;});let earned=Math.round(base*(1+streakRate)*(1+expRate));if(game.doubleNext){earned*=2;game.doubleNext=false;}game.exp+=earned;game.lastAwardDate=todayKey;
    const count=records.length;const itemMilestones=Math.floor(count/5)-game.itemMilestonesClaimed;if(itemMilestones>0){game.pendingItems+=itemMilestones;game.itemMilestonesClaimed+=itemMilestones;}
    saveGame(game);const newLevel=getLevel(game.exp).level;$("save-status").textContent=`今日の記録を保存したよ。 +${earned} EXP${newLevel>oldLevel?` ／ Lv.${newLevel}にレベルアップ！`:""}`;
  }else{$("save-status").textContent="今日の記録を更新したよ。経験値は同じ日に1回だけ獲得できるよ。";}
  renderAll();
});

$("advice-button").addEventListener("click",async()=>{const latest=getRecords().find(r=>r.date===todayKey);if(!latest){$("advice-text").textContent="先に今日の睡眠記録を保存してね。";return;}const button=$("advice-button");button.disabled=true;button.textContent="考え中…";try{const res=await fetch("/api/advice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sleep_hours:latest.hours,sleepiness:latest.sleepiness})});const data=await res.json();$("advice-text").textContent=data.advice||data.error||"アドバイスを取得できませんでした。";if(data.demo)$("advice-text").textContent+="（現在はサンプルのアドバイスです）";}catch{$("advice-text").textContent="通信できませんでした。接続を確認してね。";}finally{button.disabled=false;button.textContent="アドバイスをもう一度見る";}});
renderAll();
