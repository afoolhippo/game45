const FACES = ["hippo", "turtle", "orange", "cucumber", "eggplant", "toothbrush"];

const FACE_DATA = {
  hippo:      { label:"カバ",       power:60, triple:"カバ会議" },
  turtle:     { label:"カメ",       power:50, triple:"甲羅閉店" },
  orange:     { label:"オレンジ",   power:40, triple:"ビタミン過剰" },
  cucumber:   { label:"きゅうり",   power:30, triple:"きゅうり農家" },
  eggplant:   { label:"ナス",       power:20, triple:"ナス大臣" },
  toothbrush: { label:"歯ブラシ",   power:10, triple:"歯みがき週間" }
};

const FACE_ROTATION = {
  hippo:"rotateX(0deg) rotateY(0deg)",
  turtle:"rotateX(0deg) rotateY(180deg)",
  orange:"rotateX(0deg) rotateY(-90deg)",
  cucumber:"rotateX(0deg) rotateY(90deg)",
  eggplant:"rotateX(-90deg) rotateY(0deg)",
  toothbrush:"rotateX(90deg) rotateY(0deg)"
};

const MISS_COMMENTS = [
  "次のひと振りに期待！",
  "サイコロたちは自由です",
  "これはこれで、いい並び",
  "卓上がざわついています"
];

const GAME_TITLE = "カバチロ";
// 公開先が通常の /game番号/ なら自動取得。特殊URLの場合のみ設定する。
const GAME_ID_OVERRIDE = "";
const pathGameId = location.pathname.match(/(?:^|\/)(game\d+)(?:\/|$)/i);
const GAME_ID = GAME_ID_OVERRIDE || (pathGameId ? pathGameId[1].toLowerCase() : "");
const GAME_URL = GAME_ID ? `https://afoolhippo.github.io/${GAME_ID}/` : "";
const SUPABASE_URL = "https://gmncxnybsovlallxgnkd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_ly3h5OhL8HDSHhYdmJq_Fw_9pG3mhla";
let db = null;
try { if(window.supabase?.createClient) db = window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY); } catch(e) { console.warn(e); }

let round = 1, score = 0, rolling = false, finished = false;
let generation = 0, result = null, registered = false, registering = false, buttonsReady = false;
const timers = new Set();
function later(fn, ms){
  const token = generation;
  const id = setTimeout(() => { timers.delete(id); if(token === generation) fn(); }, ms);
  timers.add(id);
}
const $ = id => document.getElementById(id);
const titleScreen = $("titleScreen"), gameScreen = $("gameScreen"), resultScreen = $("resultScreen");
const startBtn = $("startBtn"), rollBtn = $("rollBtn"), backTitleBtn = $("backTitleBtn");
const retryBtn = $("retryBtn"), shareBtn = $("shareBtn"), homeBtn = $("homeBtn"), registerBtn = $("registerBtn");
const buttons = [shareBtn,registerBtn,retryBtn,homeBtn], resultButtons = $("resultButtons");
const roundNum = $("roundNum"), scoreNum = $("scoreNum"), roleName = $("roleName"), roleDetail = $("roleDetail");
const pointText = $("pointText"), judgeBox = $("judgeBox"), progress = $("progress"), finalScore = $("finalScore");
const rankTitle = $("rankTitle"), rankStars = $("rankStars"), tableArea = document.querySelector(".table-area"), tableFx = $("tableFx");
const diceEls = [$("dice1"),$("dice2"),$("dice3")];

const volume = {dice:.45, stop:.65, miss:.55, pair:.68, triple:.75, score:.45, result:.65};
const soundNames = Object.keys(volume);
let audioContext;
const buffers = new Map(), sources = new Set();
const htmlAudios = Object.fromEntries(soundNames.map(name => {
  const el = new Audio(name+".mp3"); el.preload="auto"; el.volume=volume[name]; return [name,el];
}));
function unlockAudio(){
  try {
    if(!audioContext){
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      audioContext = new AC();
      soundNames.forEach(async name => {
        try{ const res=await fetch(name+".mp3"); if(!res.ok)return; buffers.set(name,await audioContext.decodeAudioData(await res.arrayBuffer())); }catch(e){}
      });
    }
    if(audioContext.state === "suspended") audioContext.resume().catch(()=>{});
  }catch(e){}
}
function playSE(name){
  try{
    if(audioContext?.state === "running" && buffers.has(name)){
      const src=audioContext.createBufferSource(), gain=audioContext.createGain();
      src.buffer=buffers.get(name); gain.gain.value=volume[name]; src.connect(gain); gain.connect(audioContext.destination);
      const item={name,src}; sources.add(item); src.onended=()=>sources.delete(item); src.start(); return;
    }
    const a=htmlAudios[name]; if(a){a.currentTime=0; a.play().catch(()=>{});}
  }catch(e){}
}
function stopSE(name){
  for(const item of [...sources]) if(!name || item.name===name){try{item.src.stop()}catch(e){} sources.delete(item);}
  for(const [key,a] of Object.entries(htmlAudios)) if(!name || key===name){try{a.pause();a.currentTime=0}catch(e){}}
}
function clearEffects(){
  tableArea.classList.remove("triple-fx"); tableFx.replaceChildren();
  diceEls.forEach(d=>d.parentElement.classList.remove("paired","decisive","triple-win"));
  gameScreen.querySelectorAll(".score-float").forEach(e=>e.remove()); scoreNum.classList.remove("score-flash");
}
function resetResultButtons(){
  buttonsReady=false; registered=false; registering=false;
  resultButtons.classList.remove("visible","ready"); resultButtons.inert=true;
  buttons.forEach(b=>b.disabled=true); registerBtn.textContent="記録を登録";
}
function resetSession(){
  generation++; timers.forEach(clearTimeout); timers.clear(); stopSE(); clearEffects();
  result=null; resetResultButtons();
}
startBtn.addEventListener("click",()=>{unlockAudio();startGame();});
rollBtn.addEventListener("click",()=>{unlockAudio();handleRollButton();});
backTitleBtn.addEventListener("click",goTitle);
retryBtn.addEventListener("click",goTitle);
shareBtn.addEventListener("click",shareResult);
registerBtn.addEventListener("click",registerResult);
homeBtn.addEventListener("click",()=>{resetSession();location.href="https://afoolhippo.github.io/home/?skipTitle=1";});
createProgressDots();

function createProgressDots(){
  progress.innerHTML = "";
  for(let i = 0; i < 10; i++){
    const dot = document.createElement("span");
    dot.className = "progress-dot";
    dot.setAttribute("aria-hidden", "true");
    progress.appendChild(dot);
  }
}

function updateProgress(completed){
  [...progress.children].forEach((dot, index) => {
    dot.classList.toggle("done", index < completed);
  });
  progress.setAttribute("aria-label", `10回中${completed}回終了`);
}

function showScreen(screen){
  [titleScreen, gameScreen, resultScreen].forEach(item => item.classList.remove("active"));
  screen.classList.add("active");
  screen.scrollTop=0;
}

function startGame(){
  resetSession();
  round = 1;
  score = 0;
  rolling = false;
  finished = false;

  roundNum.textContent = "1";
  scoreNum.textContent = "0";
  roleName.textContent = "ふってみよう";
  roleDetail.textContent = "全10回の合計点で勝負！";
  pointText.textContent = "0点";
  pointText.classList.remove("gain");
  judgeBox.className = "judge-box";
  rollBtn.disabled = false;
  rollBtn.textContent = "ふる！";
  updateProgress(0);

  setDiceFace(diceEls[0], "hippo");
  setDiceFace(diceEls[1], "turtle");
  setDiceFace(diceEls[2], "orange");
  showScreen(gameScreen);
}

function goTitle(){
  resetSession();
  rolling = false; finished=false;
  showScreen(titleScreen);
}

function handleRollButton(){
  if(finished){
    showResult();
    return;
  }
  rollDice();
}

function rollDice(){
  if(rolling || finished || !gameScreen.classList.contains("active")) return;
  rolling=true; rollBtn.disabled=true; clearEffects(); stopSE();
  judgeBox.className="judge-box"; pointText.classList.remove("gain");
  roleName.textContent="コロコロ……"; roleDetail.textContent=""; pointText.textContent="";
  playSE("dice");
  const faces=[randomFace(),randomFace(),randomFace()];
  diceEls.forEach((dice,index)=>rollCube(dice,index,faces[index]));
  later(()=>{
    stopSE("dice"); playSE("stop");
    const judge=judgeRoll(faces);
    const oldScore=score; score+=judge.point;
    roleName.textContent=judge.name; roleDetail.textContent=judge.detail;
    pointText.textContent=judge.point>0?`＋${judge.point}点`:"0点";
    judgeBox.classList.add("hit",judge.type);
    updateProgress(round);
    if(judge.type==="pair"){
      const single=faces.find(f=>faces.filter(x=>x===f).length===1);
      diceEls.forEach((dice,i)=>dice.parentElement.classList.add(faces[i]===single?"decisive":"paired"));
    }else if(judge.type==="triple"){
      diceEls.forEach(d=>d.parentElement.classList.add("triple-win"));
      tableArea.classList.add("triple-fx");
      for(let i=0;i<12;i++){
        const spark=document.createElement("span");
        spark.className="fx-particle"; spark.textContent=i%2===0?"★":"✦";
        const angle=i*Math.PI/6;
        spark.style.setProperty("--x",Math.cos(angle)*125+"px");
        spark.style.setProperty("--y",Math.sin(angle)*74+"px");
        tableFx.appendChild(spark);
      }
      later(()=>tableFx.replaceChildren(),850);
    }
    later(()=>playSE(judge.type),110);
    if(judge.point>0){
      pointText.classList.add("gain");
      later(()=>{flyScore(judge.point);playSE("score");countScore(oldScore,score);},judge.type==="triple"?610:420);
    }
    later(()=>{
      scoreNum.textContent=String(score);
      if(round>=10){finished=true;rollBtn.textContent="結果を見る";}
      else{round++;roundNum.textContent=String(round);rollBtn.textContent="ふる！";}
      rolling=false;rollBtn.disabled=false;
    },judge.type==="triple"?1200:judge.point>0?1000:550);
  },1170);
}
function countScore(from,to){
  for(let i=1;i<=9;i++) later(()=>{
    scoreNum.textContent=String(Math.round(from+(to-from)*i/9));
    if(i===9){scoreNum.classList.remove("score-flash");void scoreNum.offsetWidth;scoreNum.classList.add("score-flash");}
  },i*45);
}
function flyScore(points){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const a=pointText.getBoundingClientRect(),b=scoreNum.getBoundingClientRect(),g=gameScreen.getBoundingClientRect();
  const el=document.createElement("span");el.className="score-float";el.textContent="+"+points;
  el.style.left=(a.left+a.width/2-g.left-18)+"px";
  el.style.top=(a.top-g.top+gameScreen.scrollTop)+"px";
  gameScreen.appendChild(el);void el.offsetWidth;
  el.style.transform=`translate(${b.left+b.width/2-a.left-a.width/2}px,${b.top-a.top}px) scale(.55)`;
  el.style.opacity=".1";later(()=>el.remove(),520);
}

function rollCube(dice, index, finalFace){
  dice.style.transition = "none";
  dice.style.transform = `rotateX(${rand(0,360)}deg) rotateY(${rand(0,360)}deg) rotateZ(${rand(0,90)}deg)`;
  void dice.offsetWidth;

  const paths = [
    [
      {x:-22,y:-28,z:38,rx:220,ry:160,rz:-24},
      {x:14,y:8,z:0,rx:430,ry:340,rz:18},
      {x:-8,y:-14,z:28,rx:620,ry:540,rz:-10}
    ],
    [
      {x:10,y:-32,z:44,rx:-240,ry:180,rz:20},
      {x:-16,y:6,z:0,rx:-450,ry:360,rz:-18},
      {x:12,y:-12,z:30,rx:-660,ry:570,rz:12}
    ],
    [
      {x:24,y:-26,z:40,rx:210,ry:-190,rz:24},
      {x:-12,y:10,z:0,rx:420,ry:-380,rz:-16},
      {x:10,y:-10,z:26,rx:640,ry:-600,rz:14}
    ]
  ];

  const path = paths[index];
  later(() => moveCube(dice,path[0],".24s linear"),20);
  later(() => moveCube(dice,path[1],".24s linear"),280);
  later(() => moveCube(dice,path[2],".26s linear"),540);
  later(() => {
    dice.style.transition = "transform .32s cubic-bezier(.15,.8,.25,1)";
    dice.style.transform = `translate3d(0,0,0) ${FACE_ROTATION[finalFace]}`;
    dice.dataset.face = finalFace;
  },840);
}

function moveCube(dice,step,transition){
  dice.style.transition = `transform ${transition}`;
  dice.style.transform = `translate3d(${step.x}px,${step.y}px,${step.z}px) rotateX(${step.rx}deg) rotateY(${step.ry}deg) rotateZ(${step.rz}deg)`;
}

function setDiceFace(dice,face){
  dice.style.transition = "transform .25s ease";
  dice.style.transform = FACE_ROTATION[face];
  dice.dataset.face = face;
}

function randomFace(){
  return FACES[Math.floor(Math.random() * FACES.length)];
}

function rand(min,max){
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function judgeRoll(result){
  const counts = {};
  result.forEach(face => counts[face] = (counts[face] || 0) + 1);
  const unique = Object.keys(counts);

  if(unique.length === 1){
    const face = unique[0];
    return {
      type:"triple",
      name:`${FACE_DATA[face].triple}！`,
      detail:`${FACE_DATA[face].label}のゾロ目`,
      point:FACE_DATA[face].power + 60
    };
  }

  if(unique.length === 2){
    const pairFace = unique.find(face => counts[face] === 2);
    const singleFace = unique.find(face => counts[face] === 1);
    return {
      type:"pair",
      name:`${FACE_DATA[pairFace].label}のペア`,
      detail:`決め手：${FACE_DATA[singleFace].label}`,
      point:FACE_DATA[singleFace].power
    };
  }

  return {
    type:"miss",
    name:"ばらばら",
    detail:MISS_COMMENTS[Math.floor(Math.random() * MISS_COMMENTS.length)],
    point:0
  };
}

function showResult(){
  if(!finished || rolling || result || !gameScreen.classList.contains("active"))return;
  stopSE();clearEffects();resetResultButtons();
  const rank=score>=280?{title:"カバチロ名人",stars:"★★★"}:score>=180?{title:"サイコロ職人",stars:"★★☆"}:{title:"サイコロ見習い",stars:"★☆☆"};
  result=Object.freeze({score,rank:rank.title});
  finalScore.textContent=String(result.score);rankTitle.textContent=rank.title;rankStars.textContent=rank.stars;
  showScreen(resultScreen);playSE("result");
  later(()=>resultButtons.classList.add("visible"),1500);
  later(()=>{
    resultButtons.classList.add("ready");resultButtons.inert=false;
    buttonsReady=true;buttons.forEach(b=>b.disabled=false);
  },1850);
}
function shareResult(){
  if(!buttonsReady || !result)return;
  if(!GAME_URL){alert("公開URL（game番号）が決まってからシェアできます。");return;}
  const text=`運はカバにまかせた！🦛🎲\n${result.score}点\n無料ブラウザゲーム「カバチロ」\n${GAME_URL}\n#カバチロ\n#カバゲーセン`;
  window.open("https://twitter.com/intent/tweet?text="+encodeURIComponent(text),"_blank","noopener,noreferrer");
}
async function registerResult(){
  if(!buttonsReady || !result || registered || registering)return;
  if(!GAME_ID){alert("公開URL（game番号）で開いてから登録してください。");return;}
  if(!db){alert("登録に失敗しました");return;}
  const input=prompt("ニックネームを入力してね","匿名カバ");
  const nickname=input?.trim();if(!nickname)return;
  const token=generation,snapshot=result;
  registering=true;registerBtn.disabled=true;registerBtn.textContent="登録中...";
  try{
    const {error}=await db.from("kaba_scores").insert({game_id:GAME_ID,game_title:GAME_TITLE,nickname,rank_title:snapshot.rank,score:snapshot.score});
    if(error)throw error;
    if(token!==generation || result!==snapshot)return;
    registered=true;registerBtn.textContent="登録済み";alert("記録を登録しました！");
  }catch(e){
    console.error("記録登録エラー",e);
    if(token!==generation || result!==snapshot)return;
    registerBtn.textContent="記録を登録";alert("登録に失敗しました");
  }finally{
    if(token===generation && result===snapshot){registering=false;registerBtn.disabled=!buttonsReady || registered;}
  }
}
