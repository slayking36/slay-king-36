const nominations = [
  {id:"king",name:"SLAY KING 36",desc:"Главный парень школы — за харизму, уверенность и индивидуальность.",icon:"♛"},
  {id:"queen",name:"SLAY QUEEN 36",desc:"Главная девушка школы — за яркость, харизму и индивидуальность.",icon:"✦"},
  {id:"style",name:"STYLE ICON",desc:"Самый стильный ученик или ученица школы.",icon:"◇"},
  {id:"main",name:"MAIN CHARACTER",desc:"Человек, который будто всегда находится в центре событий.",icon:"✧"},
  {id:"meme",name:"MEME LEGEND",desc:"Самый мемный и смешной ученик школы.",icon:"☻"},
  {id:"nerd",name:"ГЛАВНЫЙ ЗУБРИЛА ГОДА",desc:"Ученик или ученица, который всегда готовится, учится и знает ответы на самые сложные вопросы.",icon:"✎"},
  {id:"couple",name:"COUPLE OF THE YEAR",desc:"Пара года — яркий дуэт из двух человек.",icon:"♧"},
  {id:"friends",name:"FRIENDS OF THE YEAR",desc:"Друзья года — компания из 3–5 человек.",icon:"✺"},
  {id:"talent",name:"TALENT OF THE YEAR",desc:"Ученик или ученица с необычным талантом и способностями.",icon:"✹"},
  {id:"event",name:"ЗАВОЗ ГОДА",desc:"Самое яркое, смешное или запоминающееся событие школьной жизни.",icon:"⚡",special:true}
];

// Вставь сюда URL опубликованного веб-приложения Apps Script (оканчивается на /exec).
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxqbTkcq1DKby40lce9GRgBc_PM75hfPRWhlx8q4e5N9Ahcmygajc7S1GGU0CHRvgrsPw/exec";

async function sendToDatabase(payload) {
  if (!APPS_SCRIPT_URL.startsWith("https://script.google.com/macros/s/") ||
      !APPS_SCRIPT_URL.endsWith("/exec")) {
    throw new Error("Сначала нужно указать URL веб-приложения Apps Script в app.js.");
  }

  // text/plain избегает preflight-запроса; no-cors не позволяет браузеру прочитать ответ.
  // Поэтому успешность отправки дополнительно проверяется в Google Таблице.
  await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload)
  });
}

const grid = document.getElementById("nominationGrid");
const choices = document.getElementById("registrationChoices");
grid.innerHTML = nominations.map((n,i)=>`
  <article class="nom-card ${n.special?"event":""}">
    <div class="nom-top"><span class="nom-index">CATEGORY / ${(i+1).toString().padStart(2,"0")}</span><span class="nom-icon">${n.icon}</span></div>
    <h3>${n.name}</h3><p>${n.desc}</p>
    ${n.special?'<button class="event-link" id="eventSuggest">ПРЕДЛОЖИТЬ СОБЫТИЕ ↗</button>':''}
  </article>`).join("");

choices.innerHTML = nominations.filter(n=>!n.special).map(n=>`
  <label class="choice"><input type="checkbox" name="nominations" value="${n.id}"><span>${n.name}</span></label>
`).join("");

const coupleFields=document.getElementById("coupleFields");
const friendsFields=document.getElementById("friendsFields");
choices.addEventListener("change",()=>{
  const selected=[...choices.querySelectorAll('input[name="nominations"]:checked')].map(x=>x.value);
  coupleFields.hidden=!selected.includes("couple");
  friendsFields.hidden=!selected.includes("friends");
});

function openModal(id){const el=document.getElementById(id);el.classList.add("open");el.setAttribute("aria-hidden","false");document.body.style.overflow="hidden"}
function closeModal(id){const el=document.getElementById(id);el.classList.remove("open");el.setAttribute("aria-hidden","true");document.body.style.overflow=""}
document.getElementById("heroRegister").onclick=()=>openModal("registrationModal");
document.getElementById("bottomRegister").onclick=()=>openModal("registrationModal");
document.getElementById("adminOpen").onclick=()=>{updateAdmin();openModal("adminModal")};
document.addEventListener("click",e=>{
  if(e.target.matches("[data-close]"))closeModal(e.target.dataset.close);
  if(e.target.id==="eventSuggest")openModal("eventModal");
  if(e.target.classList.contains("modal-backdrop"))closeModal(e.target.id);
});
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".modal-backdrop.open").forEach(m=>closeModal(m.id))});

const photoInput=document.getElementById("participantPhoto");
photoInput.addEventListener("change",()=>{
  const file=photoInput.files[0];const preview=document.getElementById("photoPreview");
  preview.innerHTML="";
  if(!file)return;
  if(!file.type.startsWith("image/")){photoInput.value="";return}
  if(file.size>5*1024*1024){showToast("Фото должно быть меньше 5 МБ");photoInput.value="";return}
  document.getElementById("photoLabel").textContent=file.name;
  const img=document.createElement("img");img.src=URL.createObjectURL(file);preview.appendChild(img);
});

function readStore(key){try{return JSON.parse(localStorage.getItem(key)||"[]")}catch{return []}}
function writeStore(key,value){localStorage.setItem(key,JSON.stringify(value))}
function parseGroupPeople(raw){
  return raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
    const parts=line.split(/\s+[—–-]\s+/);
    if(parts.length<2)return null;
    const fullName=parts.slice(0,-1).join(" — ").trim();
    const className=parts[parts.length-1].trim();
    if(!fullName||!className)return null;
    return {fullName,className};
  });
}

document.getElementById("registrationForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const data=new FormData(form);
  const selected=[...form.querySelectorAll('input[name="nominations"]:checked')].map(x=>x.value);
  const error=document.getElementById("registrationError");
  error.textContent="";
  if(!selected.length){error.textContent="Выбери хотя бы одну номинацию.";return}

  const first=(data.get("firstName")||"").trim();
  const last=(data.get("lastName")||"").trim();
  const klass=data.get("className")||"";
  const individualSelected=selected.some(id=>!["couple","friends"].includes(id));
  if(individualSelected&&(!first||!last||!klass)){
    error.textContent="Для индивидуальных номинаций заполни имя, фамилию и класс.";return;
  }

  let couplePeople=[],friendsPeople=[];
  if(selected.includes("couple")){
    couplePeople=parseGroupPeople(data.get("couplePeople")||"");
    if(couplePeople.length!==2||couplePeople.some(p=>!p)){
      error.textContent="Для «Пары года» укажи ровно двух участников: ФИО — класс, каждый с новой строки.";return;
    }
  }
  if(selected.includes("friends")){
    friendsPeople=parseGroupPeople(data.get("friendsPeople")||"");
    if(friendsPeople.length<3||friendsPeople.length>5||friendsPeople.some(p=>!p)){
      error.textContent="Для «Друзей года» укажи от 3 до 5 участников: ФИО — класс, каждый с новой строки.";return;
    }
  }

  const file=photoInput.files[0];
  if(file){
    error.textContent="Загрузка фотографий пока не подключена. Удали фото и отправь заявку без него; подключение защищённого хранилища добавим отдельно.";
    return;
  }

  const payload={
  type:"participant",
  firstName:first,
  lastName:last,
  className:klass,
  nominations:selected,
  publicationConsent:data.get("publicationConsent")==="yes",
  groupParticipants:{couple:couplePeople,friends:friendsPeople}
};

  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  try{
    await sendToDatabase(payload);
    form.reset();
    document.getElementById("photoPreview").innerHTML="";
    document.getElementById("photoLabel").textContent="＋ Добавить фотографию";
    coupleFields.hidden=true;
    friendsFields.hidden=true;
    closeModal("registrationModal");
    showToast("Запрос отправлен. Проверь появление строки в Google Таблице.");
  }catch(err){
    error.textContent=err.message||"Не удалось отправить заявку. Проверь подключение.";
  }finally{
    submit.disabled=false;
  }
});

document.getElementById("eventForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const data=new FormData(form);
  const title=(data.get("eventTitle")||"").trim();
  const description=(data.get("eventDescription")||"").trim();
  const error=document.getElementById("eventError");
  error.textContent="";
  if(!title||!description){error.textContent="Заполни оба поля.";return}

  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  try{
    await sendToDatabase({type:"event",title,description});
    form.reset();
    closeModal("eventModal");
    showToast("Запрос отправлен. Проверь лист EventSuggestions.");
  }catch(err){
    error.textContent=err.message||"Не удалось отправить предложение.";
  }finally{
    submit.disabled=false;
  }
});
function updateAdmin(){
  document.getElementById("adminCount").textContent=readStore("sk36_demo_participants").length;
  document.getElementById("eventCount").textContent=readStore("sk36_demo_events").length;
}
let toastTimer;
function showToast(message){const toast=document.getElementById("toast");toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2800)}
