// app.js
// Зависит от config.js (SLAY_CONFIG)

const API_URL = SLAY_CONFIG.API_URL;

// ---------- Утилиты ----------
const $ = id => document.getElementById(id);
let toastTimer;

function showToast(message) {
  const toast = $("toast");
  if (!toast) { console.log(message); return; }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 5000);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- JSONP ----------
function getJSONP(action, params = {}) {
  return new Promise((resolve, reject) => {
    const callbackName = "slayKingCallback_" + Date.now() + "_" + Math.random().toString(36).slice(2);
    const script = document.createElement("script");
    const timeout = setTimeout(() => { cleanup(); reject(new Error("Сервер не ответил вовремя.")); }, 15000);
    function cleanup() {
      clearTimeout(timeout);
      delete window[callbackName];
      script.remove();
    }
    window[callbackName] = response => {
      cleanup();
      if (!response) { reject(new Error("Пустой ответ сервера.")); return; }
      if (response.error) { reject(new Error(response.error)); return; }
      resolve(response);
    };
    const query = new URLSearchParams({ action, ...params, callback: callbackName });
    script.src = API_URL + "?" + query.toString();
    script.onerror = () => { cleanup(); reject(new Error("Ошибка сети.")); };
    document.body.appendChild(script);
  });
}

// ---------- Номинации ----------
// Централизованный список (дублируется на сервере, но клиент использует для отображения)
const NOMINATIONS = [
  { id: "king", name: "KING", icon: "👑", description: "Король года" },
  { id: "queen", name: "QUEEN", icon: "👸", description: "Королева года" },
  { id: "meme", name: "MEME", icon: "😂", description: "Мем года" },
  { id: "nerd", name: "NERD", icon: "🤓", description: "Умняха года"},
  { id: "couple", name: "COUPLE", icon: "💑", description: "Пара года" },
  { id: "friends", name: "FRIENDS", icon: "🤝", description: "Компания года" }
];
const NOMINATION_BY_ID = Object.fromEntries(NOMINATIONS.map(n => [n.id, n]));
const EVENT_NOMINATION = { id: "event", name: "Завоз года", icon: "🎪", description: "Предложение мероприятия" };

// ---------- Состояние ----------
let votingStatus = { votingOpen: false, resultsPublished: false };
let participants = [];
let currentFilter = "all";

// ---------- Инициализация ----------
document.addEventListener("DOMContentLoaded", async () => {
  renderNominations();
  renderRegistrationNominations();
  setupEventListeners();
  await loadStatus();
  await loadParticipants();
});

// ---------- Рендер номинаций ----------
function renderNominations() {
  const grid = $("nominationGrid");
  if (!grid) return;
  grid.innerHTML = NOMINATIONS.map(n => `
    <div class="nomination-card">
      <span class="icon">${n.icon}</span>
      <h3>${escapeHTML(n.name)}</h3>
      <p>${escapeHTML(n.description)}</p>
    </div>
  `).join("");
}

function renderRegistrationNominations() {
  const container = $("registrationNominations");
  if (!container) return;
  container.innerHTML = NOMINATIONS.map(n => `
    <label>
      <input type="checkbox" name="nomination" value="${n.id}">
      ${escapeHTML(n.name)}
    </label>
  `).join("");
}

// ---------- Статус сайта ----------
async function loadStatus() {
  try {
    const res = await getJSONP("getStatus");
    votingStatus = res;
    updateVisibility();
  } catch (e) {
    console.warn("Не удалось получить статус:", e.message);
    $("votingStatusMessage").textContent = "Не удалось проверить статус голосования.";
  }
}

function updateVisibility() {
  const navVoting = $("navVoting");
  const navResults = $("navResults");
  const votingSection = $("voting");
  const resultsSection = $("results");
  const heroVoteBtn = $("heroVoteBtn");

  if (votingStatus.votingOpen) {
    navVoting?.removeAttribute("hidden");
    votingSection?.removeAttribute("hidden");
    heroVoteBtn?.removeAttribute("hidden");
    loadVoting();
  } else {
    navVoting?.setAttribute("hidden", "");
    votingSection?.setAttribute("hidden", "");
    heroVoteBtn?.setAttribute("hidden", "");
  }

  if (votingStatus.resultsPublished) {
    navResults?.removeAttribute("hidden");
    resultsSection?.removeAttribute("hidden");
    loadResults();
  } else {
    navResults?.setAttribute("hidden", "");
    resultsSection?.setAttribute("hidden", "");
  }
}

// ---------- Участники ----------
async function loadParticipants() {
  try {
    const res = await getJSONP("getParticipants");
    participants = res.participants || [];
    renderParticipantFilters();
    renderParticipants();
  } catch (e) {
    $("participantsGrid").innerHTML = `<p class="error-text">Не удалось загрузить участников: ${escapeHTML(e.message)}</p>`;
  }
}

function renderParticipantFilters() {
  const container = $("participantFilters");
  if (!container) return;
  const usedNominations = new Set();
  participants.forEach(p => (p.nominations || []).forEach(n => usedNominations.add(n)));
  const filterButtons = ["all", ...Array.from(usedNominations)];
  container.innerHTML = filterButtons.map(id => {
    const name = id === "all" ? "Все" : (NOMINATION_BY_ID[id]?.name || id);
    return `<button class="filter-btn ${currentFilter === id ? "active" : ""}" data-filter="${id}">${escapeHTML(name)}</button>`;
  }).join("");
  container.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      currentFilter = btn.dataset.filter;
      renderParticipantFilters();
      renderParticipants();
    });
  });
}

function renderParticipants() {
  const grid = $("participantsGrid");
  if (!grid) return;
  let list = participants;
  if (currentFilter !== "all") {
    list = participants.filter(p => (p.nominations || []).includes(currentFilter));
  }
  if (!list.length) {
    grid.innerHTML = `<p class="loading-text">Пока нет одобренных участников.</p>`;
    return;
  }
  grid.innerHTML = list.map(p => {
    // Дополнительные участники пары / компании
    let extraHtml = "";
    if (p.coupleData && p.coupleData.partnerName) {
      extraHtml += `
        <div class="participant-extra">
          <div class="extra-label">В паре с:</div>
          <div class="extra-member">${escapeHTML(p.coupleData.partnerName)}${p.coupleData.partnerGrade ? " (" + escapeHTML(p.coupleData.partnerGrade) + ")" : ""}</div>
        </div>`;
    }
    if (p.friendsData && Array.isArray(p.friendsData.members) && p.friendsData.members.length) {
      extraHtml += `
        <div class="participant-extra">
          <div class="extra-label">Компания:</div>
          ${p.friendsData.members.map(m => `<div class="extra-member">${escapeHTML(m.name)}${m.grade ? " (" + escapeHTML(m.grade) + ")" : ""}</div>`).join("")}
        </div>`;
    }
    return `
      <div class="participant-card">
        ${p.photoUrl ? `<img class="participant-photo" src="${escapeHTML(p.photoUrl)}" alt="${escapeHTML(p.firstName)}">` : `<div class="participant-photo" style="display:flex;align-items:center;justify-content:center;color:var(--muted)">Нет фото</div>`}
        <div class="participant-info">
          <h4>${escapeHTML(p.firstName)} ${escapeHTML(p.lastName)}</h4>
          <div class="grade">${escapeHTML(p.grade)} класс</div>
          ${extraHtml}
          <div class="participant-nominations">
            ${(p.nominations || []).map(id => `<span class="nomination-tag">${escapeHTML(NOMINATION_BY_ID[id]?.name || id)}</span>`).join("")}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// ---------- Голосование ----------
async function loadVoting() {
  const container = $("votingFormContainer");
  const statusMsg = $("votingStatusMessage");
  if (!votingStatus.votingOpen) {
    statusMsg.textContent = "Голосование закрыто.";
    container.hidden = true;
    return;
  }
  statusMsg.textContent = "Голосование открыто. Выберите кандидатов.";
  container.hidden = false;

  try {
    const res = await getJSONP("getVotingCandidates");
    const candidates = res.candidates || [];
    renderVotingGrid(candidates);
  } catch (e) {
    statusMsg.textContent = "Ошибка загрузки кандидатов: " + e.message;
  }
}

function renderVotingGrid(candidates) {
  const grid = $("votingGrid");
  if (!grid) return;
  const byNomination = {};
  candidates.forEach(c => {
    if (!byNomination[c.nominationId]) byNomination[c.nominationId] = [];
    byNomination[c.nominationId].push(c);
  });

  grid.innerHTML = NOMINATIONS.map(n => {
    const list = byNomination[n.id] || [];
    if (!list.length) return "";
    return `
      <div class="voting-nomination" data-nomination="${n.id}">
        <h3>${n.icon} ${escapeHTML(n.name)}</h3>
        <div class="voting-candidates">
          ${list.map(c => `
            <label class="vote-candidate">
              <input type="radio" name="vote_${n.id}" value="${c.participantId}">
              <span>${escapeHTML(c.firstName)} ${escapeHTML(c.lastName)} (${escapeHTML(c.grade)})${
  c.coupleData && c.coupleData.partnerName ? `<br><small style="color:var(--muted)">Пара: ${escapeHTML(c.coupleData.partnerName)}${c.coupleData.partnerGrade ? " (" + escapeHTML(c.coupleData.partnerGrade) + ")" : ""}</small>` : ""
}${
  c.friendsData && c.friendsData.members && c.friendsData.members.length
    ? `<br><small style="color:var(--muted)">Компания: ${c.friendsData.members.map(m => escapeHTML(m.name) + (m.grade ? " (" + escapeHTML(m.grade) + ")" : "")).join(", ")}</small>`
    : ""
}</span>
            </label>
          `).join("")}
        </div>
      </div>
    `;
  }).join("");
}

async function submitVotes() {
  const firstName = $("voterFirstName").value.trim();
  const lastName = $("voterLastName").value.trim();
  const grade = $("voterGrade").value.trim();
  const errorEl = $("votingError");
  errorEl.textContent = "";

  if (!firstName || !lastName || !grade) {
    errorEl.textContent = "Укажите имя, фамилию и класс.";
    return;
  }

  const votes = [];
  NOMINATIONS.forEach(n => {
    const selected = document.querySelector(`input[name="vote_${n.id}"]:checked`);
    if (selected) {
      votes.push({ nominationId: n.id, candidateId: selected.value });
    }
  });

  if (!votes.length) {
    errorEl.textContent = "Выберите хотя бы одного кандидата.";
    return;
  }

  const browserId = getBrowserId();
  const btn = $("submitVoteBtn");
  btn.disabled = true;
  btn.textContent = "Отправка...";

  try {
    const res = await getJSONP("submitVote", {
      firstName, lastName, grade,
      browserId,
      votes: JSON.stringify(votes)
    });
    if (res.success) {
      showToast(res.message || "Голос принят!");
      markVoted(votes);
    } else {
      errorEl.textContent = res.error || "Ошибка голосования.";
    }
  } catch (e) {
    errorEl.textContent = e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Отправить голоса";
  }
}

function markVoted(votes) {
  votes.forEach(v => {
    const input = document.querySelector(`input[name="vote_${v.nominationId}"][value="${v.candidateId}"]`);
    if (input) input.closest(".vote-candidate")?.classList.add("voted");
  });
}

// ---------- Результаты ----------
async function loadResults() {
  try {
    const res = await getJSONP("getPublishedResults");
    renderResults(res.results || []);
  } catch (e) {
    $("resultsContainer").innerHTML = `<p class="error-text">Не удалось загрузить результаты: ${escapeHTML(e.message)}</p>`;
  }
}

function renderResults(results) {
  const container = $("resultsContainer");
  if (!container) return;
  if (!results.length) {
    container.innerHTML = `<p class="loading-text">Результаты пока не опубликованы.</p>`;
    return;
  }
  container.innerHTML = results.map(group => `
    <div class="results-nomination">
      <h3>${escapeHTML(group.nominationName)}</h3>
      ${group.candidates.map(c => `
        <div class="result-row">
          <span><span class="place">${c.place}</span>${escapeHTML(c.name)}</span>
          <span class="votes">${c.votes} голосов</span>
        </div>
      `).join("")}
    </div>
  `).join("");
}

// ---------- Регистрация ----------
function setupEventListeners() {
  // Меню
  $("menuToggle")?.addEventListener("click", () => $("mainNav")?.classList.toggle("open"));

  // Регистрация
  $("registrationForm")?.addEventListener("submit", handleRegistration);
  $("eventSuggestionForm")?.addEventListener("submit", handleEventSuggestion);

  // Динамические поля
  document.querySelectorAll('input[name="nomination"]').forEach(cb => {
    cb.addEventListener("change", updateDynamicFields);
  });

  // Добавление участника компании
  $("addFriendBtn")?.addEventListener("click", addFriendField);

  // Голосование
  $("submitVoteBtn")?.addEventListener("click", submitVotes);
}

function updateDynamicFields() {
  const selected = Array.from(document.querySelectorAll('input[name="nomination"]:checked')).map(cb => cb.value);
  const coupleFields = $("coupleFields");
  const friendsFields = $("friendsFields");
  if (coupleFields) coupleFields.hidden = !selected.includes("couple");
  if (friendsFields) friendsFields.hidden = !selected.includes("friends");
  if (selected.includes("friends") && !$("friendsMembersContainer").children.length) {
    addFriendField(); // минимум один дополнительный участник
  }
}

function addFriendField() {
  const container = $("friendsMembersContainer");
  if (!container) return;
  const count = container.children.length;
  if (count >= 4) { showToast("Максимум 5 участников компании."); return; }
  const div = document.createElement("div");
  div.className = "friend-field";
  div.innerHTML = `
    <input type="text" class="friend-name" placeholder="ФИО участника ${count + 2}">
    <input type="text" class="friend-grade" placeholder="Класс">
  `;
  container.appendChild(div);
}

async function handleRegistration(e) {
  e.preventDefault();
  const btn = $("registrationSubmitBtn");
  const msg = $("registrationFormMessage");
  msg.textContent = "";

  const firstName = $("firstName").value.trim();
  const lastName = $("lastName").value.trim();
  const grade = $("grade").value.trim();
  const nominations = Array.from(document.querySelectorAll('input[name="nomination"]:checked')).map(cb => cb.value);
  const consent = $("consentCheckbox").checked;

  if (!firstName || !lastName || !grade || !nominations.length || !consent) {
    msg.textContent = "Заполните все обязательные поля и дайте согласие.";
    msg.style.color = "var(--accent)";
    return;
  }

  // Данные пары / компании
  let coupleData = null;
  if (nominations.includes("couple")) {
    const partnerName = $("couplePartnerName").value.trim();
    const partnerGrade = $("couplePartnerGrade").value.trim();
    if (!partnerName || !partnerGrade) {
      msg.textContent = "Укажите данные второго участника пары.";
      msg.style.color = "var(--accent)";
      return;
    }
    coupleData = { partnerName, partnerGrade };
  }

  let friendsData = null;
  if (nominations.includes("friends")) {
    const members = [];
    document.querySelectorAll("#friendsMembersContainer .friend-field").forEach(f => {
      const name = f.querySelector(".friend-name").value.trim();
      const gr = f.querySelector(".friend-grade").value.trim();
      if (name && gr) members.push({ name, grade: gr });
    });
    if (members.length < 2) {
      msg.textContent = "Для компании укажите минимум двух других участников (всего от 3 человек).";
      msg.style.color = "var(--accent)";
      return;
    }
    friendsData = { members };
  }

  // Фото (пока не загружается на сервер — см. инструкцию)
  // При необходимости можно реализовать загрузку через Google Drive API отдельно.

  btn.disabled = true;
  btn.textContent = "Отправка...";

  try {
    const res = await getJSONP("submitRegistration", {
      firstName, lastName, grade,
      nominations: JSON.stringify(nominations),
      coupleData: coupleData ? JSON.stringify(coupleData) : "",
      friendsData: friendsData ? JSON.stringify(friendsData) : "",
      consent: consent ? "true" : "false"
    });
    if (res.success) {
      msg.textContent = "Заявка отправлена! Статус: На рассмотрении.";
      msg.style.color = "var(--text)";
      $("registrationForm").reset();
      updateDynamicFields();
      $("friendsMembersContainer").innerHTML = "";
      showToast("Заявка успешно отправлена.");
    } else {
      msg.textContent = res.error || "Ошибка отправки.";
      msg.style.color = "var(--accent)";
    }
  } catch (e) {
    msg.textContent = e.message;
    msg.style.color = "var(--accent)";
  } finally {
    btn.disabled = false;
    btn.textContent = "Отправить заявку ↗";
  }
}

// ---------- Предложения мероприятий ----------
async function handleEventSuggestion(e) {
  e.preventDefault();
  const btn = $("eventSubmitBtn");
  const msg = $("eventFormMessage");
  msg.textContent = "";

  const title = $("eventTitle").value.trim();
  const description = $("eventDescription").value.trim();
  if (!title || !description) {
    msg.textContent = "Заполните название и описание.";
    msg.style.color = "var(--accent)";
    return;
  }

  btn.disabled = true;
  btn.textContent = "Отправка...";

  try {
    const res = await getJSONP("submitEventSuggestion", { title, description });
    if (res.success) {
      msg.textContent = "Предложение отправлено! Статус: На рассмотрении.";
      msg.style.color = "var(--text)";
      $("eventSuggestionForm").reset();
      showToast("Предложение отправлено.");
    } else {
      msg.textContent = res.error || "Ошибка отправки.";
      msg.style.color = "var(--accent)";
    }
  } catch (e) {
    msg.textContent = e.message;
    msg.style.color = "var(--accent)";
  } finally {
    btn.disabled = false;
    btn.textContent = "Отправить предложение ↗";
  }
}

// ---------- Идентификатор браузера ----------
function getBrowserId() {
  const key = "slayking36_browser_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = "br_" + Date.now() + "_" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    localStorage.setItem(key, id);
  }
  return id;
}
