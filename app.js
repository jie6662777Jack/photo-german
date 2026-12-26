/* 拍照学德语 网站版：照片只存在本机浏览器(IndexedDB)，识别在本机运行，不上传 */
"use strict";
var $=function(s){return document.querySelector(s)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function todayStr(d){d=d||new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function addDays(ds,n){var p=ds.split("-");var d=new Date(+p[0],+p[1]-1,+p[2]+n);return todayStr(d)}
var toastTimer=null;
function toast(msg){var t=$("#toast");t.textContent=msg;t.style.display="block";clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.style.display="none"},3200)}

/* ---------- IndexedDB ---------- */
var db=null;
function openDB(){return new Promise(function(res,rej){
  var r=indexedDB.open("photo-german",1);
  r.onupgradeneeded=function(){var d=r.result;d.createObjectStore("photos",{keyPath:"id"});d.createObjectStore("labels",{keyPath:"id"})};
  r.onsuccess=function(){db=r.result;res()};
  r.onerror=function(){rej(r.error)};
})}
function idbAll(store){return new Promise(function(res,rej){
  var q=db.transaction(store).objectStore(store).getAll();
  q.onsuccess=function(){res(q.result||[])};q.onerror=function(){rej(q.error)};
})}
function idbPut(store,val){return new Promise(function(res,rej){
  var q=db.transaction(store,"readwrite").objectStore(store).put(val);
  q.onsuccess=function(){res()};q.onerror=function(){rej(q.error)};
})}
function idbDel(store,id){return new Promise(function(res,rej){
  var q=db.transaction(store,"readwrite").objectStore(store).delete(id);
  q.onsuccess=function(){res()};q.onerror=function(){rej(q.error)};
})}

/* ---------- state ---------- */
var state={photos:[],labels:[],view:"home",photoId:null};
var INTERVALS=[1,3,7,14,30], DAILY_CAP=20;
function labelsOf(pid){return state.labels.filter(function(l){return l.photoId===pid})}
function photoById(id){return state.photos.find(function(p){return p.id===id})}
function labelById(id){return state.labels.find(function(l){return l.id===id})}
function dueLabels(){var t=todayStr();return state.labels.filter(function(l){return l.srs.due<=t}).sort(function(a,b){return a.srs.due<b.srs.due?-1:1})}
function doneToday(){try{var o=JSON.parse(localStorage.getItem("photo-german-done")||"{}");return o.date===todayStr()?o.count:0}catch(e){return 0}}
function bumpDone(){var c=doneToday()+1;try{localStorage.setItem("photo-german-done",JSON.stringify({date:todayStr(),count:c}))}catch(e){}}
function reviewLeft(){return Math.min(dueLabels().length,Math.max(0,DAILY_CAP-doneToday()))}
function newSRS(){return{due:todayStr(),stage:0,streak:0,mastered:false}}
function makeLabel(pid,w,x,y){return{id:uid(),photoId:pid,de:w[0],art:w[1],plural:w[2],zh:w[3],ex:w[4],exZh:w[5],x:x,y:y,fav:false,createdAt:Date.now(),srs:newSRS()}}

/* ---------- audio: Youdao dictvoice primary, Google TTS fallback (歌德站已验证链) ---------- */
var ttsAudio=null,ttsBtn=null,ttsGen=0;
function speak(text,btn){
  var clean=String(text||"").replace(/\s+/g," ").trim(); if(!clean)return;
  if(clean.length<=40&&!/[.!?…]$/.test(clean))clean+=".";
  if(!ttsAudio){ttsAudio=new Audio();ttsAudio.preload="auto";
    try{ttsAudio.referrerPolicy="no-referrer";ttsAudio.setAttribute("referrerpolicy","no-referrer")}catch(e){}}
  if(ttsBtn)ttsBtn.classList.remove("playing");
  ttsBtn=btn||null; if(ttsBtn)ttsBtn.classList.add("playing");
  var youdao="https://dict.youdao.com/dictvoice?audio="+encodeURIComponent(clean)+"&le=de";
  var google1="https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=de&q="+encodeURIComponent(clean);
  var google2="https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=de&q="+encodeURIComponent(clean);
  var sources=/^(der|die|das)\s+\S+\.?$/i.test(clean)?[google1,youdao,google2]:[youdao,google1,google2];
  var i=0,gen=++ttsGen;
  function tryNext(){
    if(gen!==ttsGen)return;
    if(i>=sources.length){if(ttsBtn)ttsBtn.classList.remove("playing");toast("发音没加载出来，点按钮再试一次");return}
    ttsAudio.src=sources[i++];ttsAudio.playbackRate=0.92;
    var p=ttsAudio.play(); if(p&&p.catch)p.catch(function(){if(gen===ttsGen)tryNext()});
  }
  ttsAudio.onerror=function(){if(gen===ttsGen)tryNext()};
  ttsAudio.onended=function(){if(gen===ttsGen&&ttsBtn)ttsBtn.classList.remove("playing")};
  tryNext();
}
function artHTML(l){return '<span class="c-'+l.art+'">'+l.art+'</span> '+esc(l.de)}

/* ---------- render ---------- */
function renderNav(){
  var due=reviewLeft();
  var tabs=[["home","🏠","首页"],["photos","🖼️","照片"],["fav","⭐","收藏"],["review","🗂️","复习"]];
  $("#nav").innerHTML=tabs.map(function(t){
    return '<button class="'+(state.view===t[0]||(t[0]==="photos"&&state.view==="photo")?"on":"")+'" onclick="go(\''+t[0]+'\')"><span class="ni">'+t[1]+'</span>'+t[2]+(t[0]==="review"&&due>0?'<span class="badge">'+due+'</span>':"")+"</button>";
  }).join("");
}
function go(v){state.view=v;if(v!=="photo")state.photoId=null;render();window.scrollTo(0,0)}
function statsHTML(){
  return '<div class="stats"><div class="stat"><b>'+state.photos.length+'</b><span>照片</span></div>'+
  '<div class="stat"><b>'+state.labels.length+'</b><span>单词</span></div>'+
  '<div class="stat"><b class="due">'+reviewLeft()+'</b><span>今天复习</span></div></div>';
}
function captureHTML(){
  return '<div class="bigrow"><button class="btn btn-org" onclick="document.getElementById(\'fileCam\').click()">📷 拍照学单词</button>'+
  '<button class="btn btn-ghost" onclick="document.getElementById(\'fileAlb\').click()">🖼️ 相册</button></div>'+
  '<div class="legend"><b class="c-der">der</b> 蓝　<b class="c-die">die</b> 红　<b class="c-das">das</b> 绿　冠词和单词一起记</div>';
}
function photoCard(p){
  var n=labelsOf(p.id).length;var d=new Date(p.createdAt);
  return '<button class="pcard" onclick="openPhoto(\''+p.id+'\')"><img src="'+p.dataUrl+'" alt="">'+
  '<div class="pm"><b>'+esc(p.title||"我的照片")+'</b><span>'+(d.getMonth()+1)+'月'+d.getDate()+'日 · '+n+' 个词</span></div></button>';
}
function emptyHTML(){
  return '<div class="empty"><span class="big">📷</span><b>拍第一张，开始学</b><br>拍你身边的东西：桌子、椅子、超市、街道……<br>照片里的东西会自动标上德语单词。<br>认不出的，点一下照片位置也能自己加词。</div>';
}
function footerHTML(){
  return '<footer>拍照学德语 · 照片只存在你的手机浏览器里，不上传</footer>';
}
function render(){
  renderNav();
  var app=$("#app"),h="";
  if(state.view==="home"){
    h+="<h1>拍照学德语</h1>"+statsHTML()+captureHTML();
    var due=reviewLeft();
    h+='<div class="review-card" onclick="go(\'review\')"><div><b>'+(due>0?"今天复习 "+due+" 个词":"今天没有要复习的词")+'</b><span>连对 3 次过一档，几分钟搞定</span></div><span class="ic">🗂️</span></div>';
    if(state.photos.length===0)h+=emptyHTML();
    else h+='<div class="sec">最近的照片</div><div class="grid">'+state.photos.slice().sort(function(a,b){return b.createdAt-a.createdAt}).slice(0,6).map(photoCard).join("")+"</div>";
    h+=footerHTML();
  }
  else if(state.view==="photos"){
    h+="<h1>全部照片</h1>"+captureHTML();
    if(state.photos.length===0)h+=emptyHTML();
    else h+='<div class="grid">'+state.photos.slice().sort(function(a,b){return b.createdAt-a.createdAt}).map(photoCard).join("")+"</div>";
    h+=footerHTML();
  }
  else if(state.view==="photo"){h=photoViewHTML()}
  else if(state.view==="fav"){
    h+="<h1>收藏</h1>";
    var favs=state.labels.filter(function(l){return l.fav});
    if(favs.length===0)h+='<div class="empty"><span class="big">⭐</span><b>还没有收藏的词</b><br>在单词详情里点星星，就会出现在这里。</div>';
    else h+=favs.map(wordRowHTML).join("");
    h+=footerHTML();
  }
  else if(state.view==="review"){h=reviewHTML()}
  app.innerHTML=h;
}
function wordRowHTML(l){
  return '<div class="wrow" onclick="openWord(\''+l.id+'\',true)"><div class="wmain">'+
  '<span class="wde">'+artHTML(l)+'</span><span class="wzh">'+esc(l.zh)+'</span>'+
  '<span class="wpl">复数：die '+esc(l.plural)+'</span></div>'+
  '<button class="iconbtn" aria-label="听发音" onclick="event.stopPropagation();speak(\''+l.art+" "+esc(l.de)+'\',this)">🔊</button>'+
  '<button class="iconbtn'+(l.fav?" fav":"")+'" aria-label="收藏" onclick="event.stopPropagation();toggleFav(\''+l.id+'\')">'+(l.fav?"★":"☆")+"</button></div>";
}
function photoViewHTML(){
  var p=photoById(state.photoId); if(!p)return emptyHTML();
  var ls=labelsOf(p.id);
  var h='<button class="backbtn" onclick="go(\'photos\')">‹ 全部照片</button>';
  h+='<div class="sec" style="margin-top:0">'+esc(p.title||"我的照片")+' <span style="color:var(--mut);font-weight:400;font-size:13px">'+ls.length+' 个词</span></div>';
  h+='<div class="photo-wrap" id="photoWrap"><img src="'+p.dataUrl+'" alt="" onclick="photoTap(event)">';
  ls.forEach(function(l){
    h+='<button class="tag" style="left:'+(l.x*100)+'%;top:'+(l.y*100)+'%" onclick="event.stopPropagation();openWord(\''+l.id+'\',true)"><span class="c-'+l.art+'">'+l.art+'</span> '+esc(l.de)+' <span class="spkdot">🔊</span></button>';
  });
  h+="</div>";
  h+='<div class="hintbar">点标签听发音 · 点照片任意位置，自己加一个词</div>';
  if(ls.length===0)h+='<div class="empty"><b>这张还没认出词</b><br>点照片上东西的位置，从词典里选一个加上。</div>';
  else h+=ls.map(wordRowHTML).join("");
  h+='<div class="rowbtns"><button class="btn btn-ghost btn-sm" onclick="reRecognize(\''+p.id+'\')">🔍 重新识别</button>'+
     '<button class="btn btn-danger btn-sm" onclick="deletePhoto(\''+p.id+'\')">删除这张照片</button></div>';
  h+=footerHTML();
  return h;
}
function openPhoto(id){state.photoId=id;state.view="photo";render();window.scrollTo(0,0)}

/* ---------- sheets ---------- */
function openSheet(html){$("#sheet").innerHTML=html;$("#sheetMask").classList.add("open")}
function closeSheet(){$("#sheetMask").classList.remove("open");stopRec()}
$("#sheetMask").addEventListener("click",function(e){if(e.target===this)closeSheet()});

function openWord(id,play){
  var l=labelById(id); if(!l)return;
  var p=photoById(l.photoId);
  var h='<h2>'+artHTML(l)+' <span style="font-size:16px;color:var(--mut)">'+esc(l.zh)+'</span></h2>';
  h+='<div class="sub">复数：die '+esc(l.plural)+(p?' · 来自照片「'+esc(p.title||"我的照片")+'」':"")+'</div>';
  h+='<div class="rowbtns"><button class="btn btn-org" id="wordSpeakBtn" onclick="speak(\''+l.art+" "+esc(l.de)+'\',this)">🔊 听单词</button>'+
     '<button class="btn btn-ghost" onclick="toggleFav(\''+l.id+'\',true)">'+(l.fav?"★ 已收藏":"☆ 收藏")+"</button></div>";
  h+='<div class="exbox"><div class="ex">'+esc(l.ex)+'</div><div class="exzh">'+esc(l.exZh)+'</div>'+
     '<div class="rowbtns"><button class="btn btn-ghost btn-sm" onclick="speak(this.dataset.t,this)" data-t="'+esc(l.ex)+'">🔊 听例句</button></div></div>';
  h+='<div class="exbox"><div class="ex" style="font-size:15px">🎙️ 跟读：先听单词，再录自己读一遍，对比一下</div>'+
     '<div class="rowbtns"><button class="btn btn-ghost btn-sm" id="recBtn" onclick="toggleRec()">● 开始录音</button></div>'+
     '<div id="recOut"></div></div>';
  h+='<div class="rowbtns"><button class="btn btn-ghost btn-sm" onclick="openSearch({editId:\''+l.id+'\'})">认错了？换一个词</button>'+
     '<button class="btn btn-danger btn-sm" onclick="deleteLabel(\''+l.id+'\')">删掉这个词</button></div>';
  h+='<div class="rowbtns"><button class="btn btn-ghost" onclick="closeSheet()">关闭</button></div>';
  openSheet(h);
  if(play)setTimeout(function(){speak(l.art+" "+l.de,$("#wordSpeakBtn"))},60);
}
async function toggleFav(id,reopen){
  var l=labelById(id); if(!l)return; l.fav=!l.fav;
  await idbPut("labels",l); render();
  if(reopen)openWord(id,false);
  toast(l.fav?"已收藏 ⭐":"已取消收藏");
}
async function deleteLabel(id){
  state.labels=state.labels.filter(function(l){return l.id!==id});
  await idbDel("labels",id); closeSheet(); render(); toast("这个词删掉了");
}
async function deletePhoto(id){
  if(!confirm("删掉这张照片和它上面的词？"))return;
  var ls=labelsOf(id);
  for(var i=0;i<ls.length;i++)await idbDel("labels",ls[i].id);
  state.labels=state.labels.filter(function(l){return l.photoId!==id});
  state.photos=state.photos.filter(function(p){return p.id!==id});
  await idbDel("photos",id); state.photoId=null; state.view="photos"; render(); toast("照片删掉了");
}

/* ---------- manual add / change word ---------- */
var pendingAdd=null; /* {photoId,x,y} or {editId} */
function photoTap(e){
  var wrap=$("#photoWrap"); if(!wrap)return;
  var r=wrap.getBoundingClientRect();
  var x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
  openSearch({photoId:state.photoId,x:Math.min(.97,Math.max(.03,x)),y:Math.min(.97,Math.max(.03,y))});
}
var POPULAR=["Tür","Fenster","Tisch","Stuhl","Lampe","Handy","Schlüssel","Buch","Auto","Baum","Hund","Katze","Brot","Kaffee","Wasser","Tasche","Schuh","Brille","Uhr","Bett"];
function openSearch(ctx){
  pendingAdd=ctx;
  var title=ctx.editId?"换成哪个词？":"这里是什么？选一个词";
  var h="<h2 style=\"font-size:20px\">"+title+"</h2>";
  h+='<div class="sub">输入中文或德语搜索，词典里有 '+WORDS.length+' 个日常词</div>';
  h+='<input class="search" id="searchInput" placeholder="比如：门 / Tür / 桌子" oninput="searchWords(this.value)">';
  h+='<div class="chips" id="searchChips">'+POPULAR.map(function(de){
    var w=WORDS.find(function(x){return x[0]===de});
    return '<button class="chip" onclick="pickWord(\''+de+'\')"><span class="c-'+w[1]+'">'+w[1]+'</span> '+de+" "+w[3]+"</button>";
  }).join("")+"</div>";
  h+='<div class="sres" id="searchRes"></div>';
  h+='<div class="rowbtns"><button class="btn btn-ghost" onclick="closeSheet()">取消</button></div>';
  openSheet(h);
  setTimeout(function(){var i=$("#searchInput");if(i)i.focus()},80);
}
function searchWords(q){
  q=String(q||"").trim().toLowerCase();
  var box=$("#searchRes"),chips=$("#searchChips");
  if(!q){box.innerHTML="";chips.style.display="flex";return}
  chips.style.display="none";
  var hits=WORDS.filter(function(w){return w[3].indexOf(q)>=0||w[0].toLowerCase().indexOf(q)>=0}).slice(0,30);
  if(hits.length===0){box.innerHTML='<div class="empty">词典里没找到，换个说法试试<br>比如搜「杯」能找到杯子、玻璃杯</div>';return}
  box.innerHTML=hits.map(function(w){
    return '<div class="wrow" onclick="pickWord(\''+esc(w[0])+'\')"><div class="wmain"><span class="wde"><span class="c-'+w[1]+'">'+w[1]+'</span> '+esc(w[0])+'</span><span class="wzh">'+esc(w[3])+'</span><span class="wpl">复数：die '+esc(w[2])+'</span></div></div>';
  }).join("");
}
async function pickWord(de){
  var w=WORDS.find(function(x){return x[0]===de}); if(!w||!pendingAdd)return;
  if(pendingAdd.editId){
    var l=labelById(pendingAdd.editId); if(!l)return;
    l.de=w[0];l.art=w[1];l.plural=w[2];l.zh=w[3];l.ex=w[4];l.exZh=w[5];
    await idbPut("labels",l); pendingAdd=null; render(); openWord(l.id,true); toast("换好了");
  }else{
    var nl=makeLabel(pendingAdd.photoId,w,pendingAdd.x,pendingAdd.y);
    state.labels.push(nl); await idbPut("labels",nl);
    pendingAdd=null; render(); openWord(nl.id,true); toast("加好了："+w[1]+" "+w[0]);
  }
}

/* ---------- shadowing recorder (no fake score) ---------- */
var mediaRec=null,recChunks=[],recStream=null;
function stopRec(){
  if(mediaRec&&mediaRec.state!=="inactive"){try{mediaRec.stop()}catch(e){}}
  if(recStream){recStream.getTracks().forEach(function(t){t.stop()});recStream=null}
  mediaRec=null;
}
async function toggleRec(){
  var btn=$("#recBtn"),out=$("#recOut"); if(!btn)return;
  if(mediaRec&&mediaRec.state==="recording"){mediaRec.stop();return}
  if(!navigator.mediaDevices||!window.MediaRecorder){toast("这个浏览器不支持录音");return}
  try{
    recStream=await navigator.mediaDevices.getUserMedia({audio:true});
  }catch(e){toast("没拿到麦克风权限，在浏览器设置里允许一下");return}
  recChunks=[];
  try{mediaRec=new MediaRecorder(recStream)}catch(e){toast("这个浏览器不支持录音");stopRec();return}
  mediaRec.ondataavailable=function(e){if(e.data&&e.data.size)recChunks.push(e.data)};
  mediaRec.onstop=function(){
    var blob=new Blob(recChunks,{type:mediaRec.mimeType||"audio/mp4"});
    var url=URL.createObjectURL(blob);
    if(out)out.innerHTML='<audio controls src="'+url+'"></audio><div class="sub" style="margin-top:6px">这是你读的，再点「听单词」对比一下</div>';
    if(btn){btn.textContent="● 再录一次";btn.classList.remove("rec-on")}
    if(recStream){recStream.getTracks().forEach(function(t){t.stop()});recStream=null}
    mediaRec=null;
  };
  mediaRec.start();
  btn.textContent="■ 停止录音";btn.classList.add("rec-on");
  if(out)out.innerHTML='<div class="sub">正在录…读完点停止</div>';
}

/* ---------- review ---------- */
var revSession=null; /* {queue:[ids], current, revealed, done} */
function reviewHTML(){
  if(!revSession){
    var due=dueLabels(), left=reviewLeft();
    var h="<h1>复习</h1>"+statsHTML();
    if(state.labels.length===0)h+=emptyHTML();
    else if(left===0){
      h+='<div class="empty"><span class="big">✅</span><b>'+(due.length>0?"今天的 20 个复习完了":"今天没有要复习的词")+'</b><br>'+
      (due.length>0?"剩下的自动顺延到明天，不堆积。":"明天再来，或者拍张新照片学新词。")+"</div>"+captureHTML();
    }else{
      h+='<div class="empty"><span class="big">🗂️</span><b>今天复习 '+left+' 个词</b><br>先看照片和中文，自己说出德语，再揭晓。<br>连对 3 次过一档，间隔 1→3→7→14→30 天。</div>'+
      '<div class="rowbtns"><button class="btn btn-org" onclick="startReview()">开始复习</button></div>';
    }
    return h+footerHTML();
  }
  if(revSession.queue.length===0){
    var d=revSession.done; revSession=null;
    return "<h1>复习</h1>"+statsHTML()+
    '<div class="empty"><span class="big">🎉</span><b>这一轮复习完了</b><br>过了 '+d+' 个词。明天见，或者拍张新照片。</div>'+captureHTML()+footerHTML();
  }
  var l=labelById(revSession.queue[0]);
  if(!l){revSession.queue.shift();return reviewHTML()}
  var p=photoById(l.photoId);
  var h="<h1>复习</h1>";
  h+='<div class="rev-sub">还剩 '+revSession.queue.length+' 个 · 连对 '+l.srs.streak+' / 3</div>';
  if(p)h+='<div class="rev-photo"><img src="'+p.dataUrl+'" alt=""><span class="rev-dot" style="left:'+(l.x*100)+'%;top:'+(l.y*100)+'%"></span></div>';
  if(!revSession.revealed){
    h+='<div class="rev-q">圆圈里的是：<b>'+esc(l.zh)+'</b></div>';
    h+='<div class="rev-sub">先自己说出来（记得带 der / die / das），再揭晓</div>';
    h+='<div class="rowbtns"><button class="btn btn-org" onclick="revealReview()">显示答案</button></div>';
  }else{
    h+='<div class="rev-q">'+artHTML(l)+' <span style="color:var(--mut);font-size:16px">'+esc(l.zh)+'</span></div>';
    h+='<div class="rev-sub">复数：die '+esc(l.plural)+'</div>';
    h+='<div class="exbox"><div class="ex">'+esc(l.ex)+'</div><div class="exzh">'+esc(l.exZh)+'</div></div>';
    h+='<div class="rowbtns"><button class="btn btn-ghost" onclick="speak(\''+l.art+" "+esc(l.de)+'\',this)">🔊 听发音</button></div>';
    h+='<div class="rowbtns"><button class="btn btn-danger" onclick="answerReview(false)">没说对</button>'+
       '<button class="btn btn-org" onclick="answerReview(true)">我说对了 ✓</button></div>';
  }
  h+='<div class="rowbtns"><button class="btn btn-ghost btn-sm" onclick="revSession=null;render()">先停下</button></div>';
  return h;
}
function startReview(){
  var left=reviewLeft();
  revSession={queue:dueLabels().slice(0,left).map(function(l){return l.id}),revealed:false,done:0};
  render();
}
function revealReview(){
  revSession.revealed=true; render();
  var l=labelById(revSession.queue[0]);
  if(l)setTimeout(function(){speak(l.art+" "+l.de,null)},80);
}
async function answerReview(ok){
  var id=revSession.queue.shift(); revSession.revealed=false;
  var l=labelById(id); if(!l){render();return}
  if(ok){
    l.srs.streak++;
    if(l.srs.streak>=3){
      var iv=INTERVALS[Math.min(l.srs.stage,INTERVALS.length-1)];
      l.srs.due=addDays(todayStr(),iv);
      if(l.srs.stage>=INTERVALS.length-1)l.srs.mastered=true;
      l.srs.stage=Math.min(l.srs.stage+1,INTERVALS.length);
      l.srs.streak=0; revSession.done++; bumpDone();
      toast("过了一档，"+iv+" 天后再复习");
    }else{
      revSession.queue.push(id);
    }
  }else{
    l.srs.streak=0; revSession.queue.push(id);
    toast("没关系，这个词等下再来一次");
  }
  await idbPut("labels",l); render();
}

/* ---------- capture + local recognition ---------- */
function compressImage(file){
  return new Promise(function(res,rej){
    var url=URL.createObjectURL(file); var img=new Image();
    img.onload=function(){
      var max=1280,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      var w=Math.round(img.naturalWidth*scale),h=Math.round(img.naturalHeight*scale);
      var c=document.createElement("canvas");c.width=w;c.height=h;
      c.getContext("2d").drawImage(img,0,0,w,h);
      URL.revokeObjectURL(url);
      res({dataUrl:c.toDataURL("image/jpeg",0.82),w:w,h:h});
    };
    img.onerror=function(){URL.revokeObjectURL(url);rej(new Error("图片读不出来"))};
    img.src=url;
  });
}
var detectorPromise=null;
function showOverlay(title,text,pct){
  $("#ovTitle").textContent=title; $("#ovText").textContent=text;
  $("#ovBar").style.width=(pct==null?30:pct)+"%";
  $("#overlay").classList.add("open");
}
function hideOverlay(){$("#overlay").classList.remove("open")}
function loadDetector(){
  if(detectorPromise)return detectorPromise;
  detectorPromise=(async function(){
    showOverlay("第一次用，先下载识别模型","约 13MB，只下这一次，之后缓存秒开。照片只在你的手机里认，不上传。",5);
    var mod=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
    var files={};
    var pipe=await mod.pipeline("object-detection","Xenova/yolos-tiny",{
      dtype:"q8",
      progress_callback:function(e){
        if(e.status==="progress"&&e.file){
          files[e.file]={loaded:e.loaded||0,total:e.total||0};
          var L=0,T=0; Object.keys(files).forEach(function(k){L+=files[k].loaded;T+=files[k].total});
          if(T>0)showOverlay("第一次用，先下载识别模型","已下载 "+(L/1048576).toFixed(1)+" / "+(T/1048576).toFixed(1)+" MB，之后缓存秒开。照片不上传。",Math.round(L/T*100));
        }
      }
    });
    return pipe;
  })();
  detectorPromise.catch(function(){detectorPromise=null});
  return detectorPromise;
}
async function recognize(photo){
  var pipe=await loadDetector();
  showOverlay("正在认照片里的东西…","在本机识别，照片不上传。",90);
  var out=await pipe(photo.dataUrl,{threshold:0.5});
  var best={};
  (out||[]).forEach(function(r){
    var w=COCO_MAP[r.label]; if(!w)return;
    if(!best[r.label]||r.score>best[r.label].score)best[r.label]=r;
  });
  var rows=Object.keys(best).map(function(k){return best[k]})
    .sort(function(a,b){return b.score-a.score}).slice(0,8);
  var placed=[];
  rows.forEach(function(r){
    var b=r.box,cx,cy;
    if(b.xmax>1.5){cx=(b.xmin+b.xmax)/2/photo.w;cy=(b.ymin+b.ymax)/2/photo.h}
    else{cx=(b.xmin+b.xmax)/2;cy=(b.ymin+b.ymax)/2}
    cx=Math.min(.93,Math.max(.07,cx)); cy=Math.min(.93,Math.max(.07,cy));
    placed.forEach(function(q){ /* nudge apart if too close */
      if(Math.abs(q.x-cx)<0.16&&Math.abs(q.y-cy)<0.07)cy=Math.min(.93,cy+0.09);
    });
    placed.push({x:cx,y:cy});
    r._x=cx;r._y=cy;
  });
  return rows;
}
async function handleFile(file){
  if(!file)return;
  var comp;
  try{comp=await compressImage(file)}catch(e){toast("这张图片读不出来，换一张试试");return}
  var d=new Date();
  var photo={id:uid(),dataUrl:comp.dataUrl,w:comp.w,h:comp.h,createdAt:Date.now(),
             title:(d.getMonth()+1)+"月"+d.getDate()+"日的照片"};
  state.photos.push(photo);
  await idbPut("photos",photo);
  openPhoto(photo.id);
  await runRecognition(photo,false);
}
async function runRecognition(photo,isRedo){
  try{
    var rows=await recognize(photo);
    hideOverlay();
    if(isRedo){
      var old=labelsOf(photo.id).filter(function(l){return l.auto});
      for(var i=0;i<old.length;i++){await idbDel("labels",old[i].id)}
      state.labels=state.labels.filter(function(l){return !(l.photoId===photo.id&&l.auto)});
    }
    var added=0;
    for(var j=0;j<rows.length;j++){
      var r=rows[j],w=COCO_MAP[r.label];
      if(state.labels.some(function(l){return l.photoId===photo.id&&l.de===w[0]}))continue;
      var nl=makeLabel(photo.id,w,r._x,r._y); nl.auto=true; nl.score=Math.round(r.score*100)/100;
      state.labels.push(nl); await idbPut("labels",nl); added++;
    }
    render();
    if(added>0)toast("认出了 "+added+" 个词，点标签听发音");
    else toast("没认出有把握的词，点照片位置自己加词");
  }catch(e){
    hideOverlay(); render();
    toast("自动识别没跑起来（多半是模型没下载完），点照片位置自己加词也能学");
  }
}
async function reRecognize(id){
  var p=photoById(id); if(!p)return;
  await runRecognition(p,true);
}
$("#fileCam").addEventListener("change",function(){handleFile(this.files[0]);this.value=""});
$("#fileAlb").addEventListener("change",function(){handleFile(this.files[0]);this.value=""});

/* ---------- init ---------- */
(async function init(){
  try{
    await openDB();
    state.photos=await idbAll("photos");
    state.labels=await idbAll("labels");
  }catch(e){toast("浏览器存储打不开，照片可能存不住")}
  render();
})();
window.__photoGerman={state:state,recognize:recognize,loadDetector:loadDetector,handleFile:handleFile};
