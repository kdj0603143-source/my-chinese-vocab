const $ = (id) => document.getElementById(id);
let words = [];
let currentIndex = 0;
let toastTimer;
const hiddenText = "••••••";

async function api(path, options={}) {
  const response = await fetch(`/api/${path}`, {
    ...options,
    headers: {"Content-Type":"application/json", ...(options.headers||{})},
    credentials:"same-origin"
  });
  const data = await response.json().catch(()=>({error:"서버 응답을 읽을 수 없습니다."}));
  if (!response.ok) throw new Error(data.error || "요청을 처리하지 못했습니다.");
  return data;
}
function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>$("toast").classList.remove("show"),2200);
}
function showApp() {
  $("loginView").classList.add("hidden");
  $("appView").classList.remove("hidden");
  $("logoutBtn").classList.remove("hidden");
}
function showLogin() {
  $("appView").classList.add("hidden");
  $("loginView").classList.remove("hidden");
  $("logoutBtn").classList.add("hidden");
}
async function loadWords() {
  const result = await api("words");
  words = result.words || [];
  render();
}
function activeWord() { return words[currentIndex] || null; }
function renderStudy() {
  const w = activeWord();
  if (!w) {
    $("studyHanzi").textContent="단어를 추가해 주세요";
    $("studyPinyin").textContent="병음";
    $("studyMeaning").textContent="한국어 뜻";
    $("studyIndex").textContent="";
    $("studyCard").classList.add("empty");
    $("learnedBtn").disabled=true; $("favoriteBtn").disabled=true;
    return;
  }
  $("studyCard").classList.remove("empty");
  $("studyHanzi").textContent=$("hideHanzi").checked?hiddenText:w.hanzi;
  $("studyPinyin").textContent=$("hidePinyin").checked?hiddenText:w.pinyin;
  $("studyMeaning").textContent=$("hideMeaning").checked?hiddenText:w.meaning;
  $("studyIndex").textContent=`${currentIndex+1} / ${words.length}`;
  $("learnedBtn").disabled=false; $("favoriteBtn").disabled=false;
  $("learnedBtn").textContent=w.learned?"암기 완료 해제":"암기 완료로 표시";
  $("favoriteBtn").textContent=w.favorite?"★ 즐겨찾기 해제":"☆ 즐겨찾기";
}
function render() {
  if (currentIndex>=words.length) currentIndex=Math.max(0,words.length-1);
  $("totalCount").textContent=words.length;
  $("learnedCount").textContent=words.filter(w=>w.learned).length;
  $("favoriteCount").textContent=words.filter(w=>w.favorite).length;
  $("listCount").textContent=`${words.length}개`;
  renderStudy();
  const q=$("searchInput").value.trim().toLowerCase();
  const filter=$("filterMode").value;
  const filtered=words.filter(w=>{
    const matches=[w.hanzi,w.pinyin,w.meaning].some(v=>v.toLowerCase().includes(q));
    return matches && (filter==="all" || (filter==="learned"&&w.learned) || (filter==="unlearned"&&!w.learned) || (filter==="favorite"&&w.favorite));
  });
  const mode=$("viewMode").value;
  $("wordCards").classList.toggle("hidden",mode==="list");
  $("wordTableWrap").classList.toggle("hidden",mode==="cards");
  $("emptyWords").classList.toggle("hidden",filtered.length!==0);
  $("wordCards").innerHTML=filtered.map(w=>`
    <article class="word-item">
      <div class="word-item-top"><div><h3>${esc(w.hanzi)}</h3><div class="pinyin">${esc(w.pinyin)}</div><div class="meaning">${esc(w.meaning)}</div></div><span>${w.favorite?"★":""}</span></div>
      <div class="item-actions"><button data-action="study" data-id="${w.id}">학습</button><button data-action="edit" data-id="${w.id}">수정</button><button data-action="learn" data-id="${w.id}">${w.learned?"암기 해제":"암기 완료"}</button><button data-action="delete" data-id="${w.id}">삭제</button></div>
    </article>`).join("");
  $("wordTable").innerHTML=filtered.map(w=>`<tr><td>${esc(w.hanzi)}</td><td>${esc(w.pinyin)}</td><td>${esc(w.meaning)}</td><td>${w.learned?"암기 완료":"미암기"}</td><td><div class="table-actions"><button data-action="edit" data-id="${w.id}">수정</button><button data-action="delete" data-id="${w.id}">삭제</button></div></td></tr>`).join("");
}
function esc(value) { return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function resetForm() {
  $("wordForm").reset(); $("wordId").value=""; $("formTitle").textContent="새 단어 추가";
  $("saveWordBtn").textContent="단어 저장"; $("cancelEditBtn").classList.add("hidden");
}
async function saveWord(e) {
  e.preventDefault();
  const id=$("wordId").value;
  const payload={hanzi:$("hanzi").value.trim(),pinyin:$("pinyin").value.trim(),meaning:$("meaning").value.trim()};
  if(!payload.hanzi||!payload.pinyin||!payload.meaning) return;
  try {
    if(id) await api(`words/${encodeURIComponent(id)}`,{method:"PUT",body:JSON.stringify(payload)});
    else await api("words",{method:"POST",body:JSON.stringify(payload)});
    resetForm(); $("wordMessage").textContent="저장되었습니다."; await loadWords(); toast("단어가 안전하게 저장됐어요.");
  } catch(err) { $("wordMessage").textContent=err.message; }
}
function editWord(id) {
  const w=words.find(x=>x.id===id); if(!w)return;
  $("wordId").value=w.id;$("hanzi").value=w.hanzi;$("pinyin").value=w.pinyin;$("meaning").value=w.meaning;
  $("formTitle").textContent="단어 수정";$("saveWordBtn").textContent="수정 저장";$("cancelEditBtn").classList.remove("hidden");
  $("hanzi").focus();window.scrollTo({top:0,behavior:"smooth"});
}
async function action(id,kind) {
  const w=words.find(x=>x.id===id); if(!w)return;
  try {
    if(kind==="edit"){editWord(id);return;}
    if(kind==="study"){currentIndex=words.findIndex(x=>x.id===id);renderStudy();$("studyCard").scrollIntoView({behavior:"smooth",block:"center"});return;}
    if(kind==="delete"){if(!confirm(`'${w.hanzi}' 단어를 삭제할까요?`))return;await api(`words/${encodeURIComponent(id)}`,{method:"DELETE"});toast("삭제했습니다.");}
    if(kind==="learn") await api(`words/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify({learned:!w.learned})});
    await loadWords();
  } catch(err){toast(err.message);}
}
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();$("loginMessage").textContent="";
  try {await api("login",{method:"POST",body:JSON.stringify({password:$("passwordInput").value})});$("passwordInput").value="";showApp();await loadWords();}
  catch(err){$("loginMessage").textContent=err.message;}
});
$("logoutBtn").addEventListener("click",async()=>{try{await api("logout",{method:"POST",body:"{}"});}catch{}showLogin();});
$("wordForm").addEventListener("submit",saveWord);
$("cancelEditBtn").addEventListener("click",resetForm);
["hideHanzi","hidePinyin","hideMeaning"].forEach(id=>$(id).addEventListener("change",renderStudy));
$("revealBtn").addEventListener("click",()=>{["hideHanzi","hidePinyin","hideMeaning"].forEach(id=>$(id).checked=false);renderStudy();});
$("nextBtn").addEventListener("click",()=>{if(words.length){currentIndex=(currentIndex+1)%words.length;renderStudy();}});
$("prevBtn").addEventListener("click",()=>{if(words.length){currentIndex=(currentIndex-1+words.length)%words.length;renderStudy();}});
$("randomBtn").addEventListener("click",()=>{if(words.length){currentIndex=Math.floor(Math.random()*words.length);renderStudy();}});
$("learnedBtn").addEventListener("click",async()=>{const w=activeWord();if(w){await api(`words/${w.id}`,{method:"PATCH",body:JSON.stringify({learned:!w.learned})});await loadWords();}});
$("favoriteBtn").addEventListener("click",async()=>{const w=activeWord();if(w){await api(`words/${w.id}`,{method:"PATCH",body:JSON.stringify({favorite:!w.favorite})});await loadWords();}});
$("searchInput").addEventListener("input",render);
$("viewMode").addEventListener("change",render);
$("filterMode").addEventListener("change",render);
document.addEventListener("click",e=>{const b=e.target.closest("[data-action]");if(b)action(b.dataset.id,b.dataset.action);});
$("qrBtn").addEventListener("click",()=>{
  $("qrcode").innerHTML="";
  $("qrUrl").textContent=location.origin;
  if(window.QRCode) new QRCode($("qrcode"),{text:location.origin,width:190,height:190,colorDark:"#202a25",colorLight:"#ffffff"});
  else $("qrcode").textContent="QR 라이브러리를 불러오지 못했습니다. 주소를 복사해 이용하세요.";
  $("qrDialog").showModal();
});
$("closeQrBtn").addEventListener("click",()=>$("qrDialog").close());
$("copyUrlBtn").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.origin);toast("주소를 복사했습니다.");}catch{toast("주소를 길게 눌러 복사해 주세요.");}});
(async()=>{try{await api("me");showApp();await loadWords();}catch{showLogin();}})();
