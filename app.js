
const API_URL = "https://script.google.com/macros/s/AKfycbxqbTkcq1DKby40lce9GRgBc_PM75hfPRWhlx8q4e5N9Ahcmygajc7S1GGU0CHRvgrsPw/exec";

const nominations = [
  { id: "king", name: "SLAY KING 36", icon: "👑" },
  { id: "queen", name: "SLAY QUEEN 36", icon: "👸" },
  { id: "style", name: "STYLE ICON", icon: "🕶️" },
  { id: "main", name: "MAIN CHARACTER", icon: "🎬" },
  { id: "meme", name: "MEME LEGEND", icon: "😂" },
  { id: "nerd", name: "ГЛАВНЫЙ ЗУБРИЛА ГОДА", icon: "📚" },
  { id: "talent", name: "TALENT OF THE YEAR", icon: "⭐" },
  { id: "couple", name: "COUPLE OF THE YEAR", icon: "💞" },
  { id: "friends", name: "FRIENDS OF THE YEAR", icon: "🤝" },
  { id: "event", name: "ЗАВОЗ ГОДА", icon: "🔥" }
];

const CONFIG_NOMINATIONS = nominations.map(item => item.name);

const NOMINATION_BY_ID = Object.fromEntries(
  nominations.map(item => [item.id, item.name])
);

const $ = id => document.getElementById(id);

let toastTimer;
let lastFocusedElement;
let votingData = [];

let votingStatus = {
  votingOpen: false,
  resultsPublished: false
};

const STORAGE_KEYS = {
  browser: "slayking36_browser_id",
  votes: "slayking36_voted_nominations",
  voter: "slayking36_voter"
};

/* =========================
   GENERAL
========================= */

function showToast(message) {
  const toast = $("toast");

  if (!toast) {
    console.log(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 5000);
}

function openModal(id) {
  const modal = $(id);
  if (!modal) return;

  lastFocusedElement = document.activeElement;

  modal.classList.add("open");
  document.body.style.overflow = "hidden";

  const input = modal.querySelector(
    "input:not([type='checkbox']), textarea, button"
  );

  if (input) input.focus();
}

function closeModal(id) {
  const modal = $(id);
  if (!modal) return;

  modal.classList.remove("open");
  document.body.style.overflow = "";

  if (lastFocusedElement) {
    lastFocusedElement.focus();
  }
}

function showError(id, message) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.display = message ? "block" : "none";
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => {
    const symbols = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };

    return symbols[character];
  });
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/* =========================
   API
========================= */

function getJSONP(action, extraParams = {}) {
  return new Promise((resolve, reject) => {
    const callbackName =
      "slayKingCallback_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2);

    const script = document.createElement("script");

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Сервер не ответил вовремя."));
    }, 15000);

    function cleanup() {
      clearTimeout(timeout);
      delete window[callbackName];
      script.remove();
    }

    window[callbackName] = response => {
      cleanup();

      if (!response || !response.success) {
        reject(new Error(response?.error || "Ошибка сервера."));
        return;
      }

      resolve(response.data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error("Не удалось подключиться к серверу."));
    };

    const params = new URLSearchParams({
      action,
      callback: callbackName,
      _: String(Date.now()),
      ...extraParams
    });

    script.src = API_URL + "?" + params.toString();

    document.body.appendChild(script);
  });
}

function createRequestId() {
  if (crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2) +
    Math.random().toString(36).slice(2)
  );
}

async function sendRequest(payload) {
  const requestId = createRequestId();

  await fetch(API_URL, {
    method: "POST",
    mode: "no-cors",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({
      ...payload,
      requestId
    })
  });

  // Проверяем результат обработки запроса на сервере.
  // В URL передаётся только случайный ID, без личных данных.

  for (let attempt = 0; attempt < 20; attempt++) {
    await delay(800);

    const result = await getJSONP("requestStatus", {
      id: requestId
    });

    if (result.status === "success") {
      return result;
    }

    if (result.status === "error") {
      throw new Error(
        result.message || "Сервер отклонил запрос."
      );
    }
  }

  throw new Error(
    "Сервер не подтвердил сохранение. Проверь таблицу перед повторной отправкой."
  );
}

/* =========================
   BROWSER ID
========================= */

function getBrowserId() {
  let browserId = localStorage.getItem(STORAGE_KEYS.browser);

  if (!browserId) {
    browserId = createRequestId();

    localStorage.setItem(
      STORAGE_KEYS.browser,
      browserId
    );
  }

  return browserId;
}

function getVotedNominations() {
  try {
    return JSON.parse(
      localStorage.getItem(STORAGE_KEYS.votes) || "[]"
    );
  } catch {
    return [];
  }
}

function saveVotedNomination(nomination) {
  const votes = getVotedNominations();

  if (!votes.includes(nomination)) {
    votes.push(nomination);
  }

  localStorage.setItem(
    STORAGE_KEYS.votes,
    JSON.stringify(votes)
  );
}

function getSavedVoter() {
  try {
    return JSON.parse(
      localStorage.getItem(STORAGE_KEYS.voter) || "null"
    );
  } catch {
    return null;
  }
}

/* =========================
   NOMINATIONS
========================= */

function renderNominations() {
  const grid = $("nominationGrid");
  if (!grid) return;

  grid.innerHTML = "";

  nominations.forEach((nomination, index) => {
    const card = document.createElement("article");
    card.className = "nom-card";

    const top = document.createElement("div");
    top.className = "nom-top";

    const number = document.createElement("span");
    number.className = "nom-index";
    number.textContent = String(index + 1).padStart(2, "0");

    const icon = document.createElement("span");
    icon.className = "nom-icon";
    icon.textContent = nomination.icon;

    top.append(number, icon);

    const heading = document.createElement("h3");
    heading.textContent = nomination.name;

    card.append(top, heading);

    if (nomination.id === "event") {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "event-link";
      button.textContent = "Предложить событие";

      button.addEventListener("click", () => {
        openModal("eventModal");
      });

      card.appendChild(button);
    }

    grid.appendChild(card);
  });
}

/* =========================
   REGISTRATION
========================= */

function renderChoices() {
  const container = $("registrationChoices");
  if (!container) return;

  container.innerHTML = "";

  nominations
    .filter(nomination => nomination.id !== "event")
    .forEach(nomination => {
      const label = document.createElement("label");
      label.className = "choice";

      const checkbox = document.createElement("input");

      checkbox.type = "checkbox";
      checkbox.name = "nominations";
      checkbox.value = nomination.id;

      checkbox.addEventListener("change", updateGroupFields);

      const text = document.createElement("span");
      text.textContent = `${nomination.icon} ${nomination.name}`;

      label.append(checkbox, text);
      container.appendChild(label);
    });

  updateGroupFields();
}

function selectedNominations() {
  return Array.from(
    document.querySelectorAll(
      '#registrationForm input[name="nominations"]:checked'
    )
  ).map(input => input.value);
}

function updateGroupFields() {
  const selected = selectedNominations();

  const couple = $("coupleFields");
  const friends = $("friendsFields");

  if (couple) {
    const visible = selected.includes("couple");
    couple.hidden = !visible;
    couple.style.display = visible ? "" : "none";
  }

  if (friends) {
    const visible = selected.includes("friends");
    friends.hidden = !visible;
    friends.style.display = visible ? "" : "none";
  }
}

function parsePeople(value) {
  return value
    .split(/\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const parts = line.split(/\s+[—–-]\s+/);

      return {
        fullName: parts[0]?.trim() || "",
        className: parts.slice(1).join(" — ").trim()
      };
    });
}

async function registerParticipant(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const data = new FormData(form);

  showError("registrationError", "");

  const firstName = String(data.get("firstName") || "").trim();
  const lastName = String(data.get("lastName") || "").trim();
  const className = String(data.get("className") || "").trim();

  const selectedIds = selectedNominations();

  if (!firstName || !lastName || !className) {
    showError(
      "registrationError",
      "Заполни имя, фамилию и класс."
    );
    return;
  }

  if (!selectedIds.length) {
    showError(
      "registrationError",
      "Выбери хотя бы одну номинацию."
    );
    return;
  }

  const selected = selectedIds.map(id => NOMINATION_BY_ID[id]);

  if (selected.some(name => !name)) {
    showError(
      "registrationError",
      "Обнаружена неизвестная номинация. Обнови страницу."
    );
    return;
  }

  const couple = selectedIds.includes("couple")
    ? parsePeople(String(data.get("couplePeople") || ""))
    : [];

  const friends = selectedIds.includes("friends")
    ? parsePeople(String(data.get("friendsPeople") || ""))
    : [];

  if (selectedIds.includes("couple") && couple.length !== 2) {
    showError(
      "registrationError",
      "Для пары укажи двух участников: ФИО — класс, каждого с новой строки."
    );
    return;
  }

  if (
    selectedIds.includes("friends") &&
    (friends.length < 3 || friends.length > 5)
  ) {
    showError(
      "registrationError",
      "Для компании укажи от 3 до 5 участников."
    );
    return;
  }

  if ([...couple, ...friends].some(person =>
    !person.fullName || !person.className
  )) {
    showError(
      "registrationError",
      "Укажи каждого участника в формате: ФИО — класс."
    );
    return;
  }

  const consentValue = data.get("publicationConsent");

  const payload = {
    type: "participant",
    firstName,
    lastName,
    className,
    nominations: selected,
    groupParticipants: {
      couple,
      friends
    },
    photo: String(data.get("photo") || "").trim(),
    publicationConsent:
      consentValue === "yes" ||
      consentValue === "on" ||
      consentValue === true
  };

  const submitButton = form.querySelector('[type="submit"]');
  const originalText = submitButton?.textContent;

  try {
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Отправка...";
    }

    await sendRequest(payload);

    form.reset();
    updateGroupFields();
    closeModal("registrationModal");

    showToast(
      "Заявка успешно сохранена и отправлена на рассмотрение."
    );

  } catch (error) {
    showError(
      "registrationError",
      error.message || "Не удалось подтвердить отправку заявки."
    );

    console.error(error);

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalText;
    }
  }
}

/* =========================
   EVENT SUGGESTIONS
========================= */

async function suggestEvent(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const data = new FormData(form);

  showError("eventError", "");

  const title = String(data.get("eventTitle") || "").trim();
  const description = String(
    data.get("eventDescription") || ""
  ).trim();

  if (!title || !description) {
    showError(
      "eventError",
      "Заполни название и описание события."
    );
    return;
  }

  const submitButton = form.querySelector('[type="submit"]');
  const originalText = submitButton?.textContent;

  try {
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Отправка...";
    }

    await sendRequest({
      type: "event",
      title,
      description
    });

    form.reset();
    closeModal("eventModal");

    showToast(
      "Предложение успешно сохранено и отправлено на рассмотрение."
    );

  } catch (error) {
    showError(
      "eventError",
      error.message || "Не удалось подтвердить отправку предложения."
    );

    console.error(error);

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalText;
    }
  }
}

/* =========================
   VOTING IDENTITY
========================= */

function createVoterForm(container) {
  const section = document.createElement("section");
  section.className = "voter-info";

  const heading = document.createElement("h3");
  heading.textContent = "Информация для голосования";

  const description = document.createElement("p");
  description.textContent =
    "Укажи имя, фамилию и класс. Эти данные будут сохранены вместе с голосом.";

  const firstName = document.createElement("input");
  firstName.type = "text";
  firstName.id = "voterFirstName";
  firstName.placeholder = "Имя";
  firstName.autocomplete = "given-name";

  const lastName = document.createElement("input");
  lastName.type = "text";
  lastName.id = "voterLastName";
  lastName.placeholder = "Фамилия";
  lastName.autocomplete = "family-name";

  const className = document.createElement("input");
  className.type = "text";
  className.id = "voterClass";
  className.placeholder = "Класс (например, 10А)";

  const saved = getSavedVoter();

  if (saved) {
    firstName.value = saved.firstName || "";
    lastName.value = saved.lastName || "";
    className.value = saved.className || "";
  }

  section.append(
    heading,
    description,
    firstName,
    lastName,
    className
  );

  container.appendChild(section);
}

function getVoterData() {
  const firstName = $("voterFirstName")?.value.trim() || "";
  const lastName = $("voterLastName")?.value.trim() || "";
  const className = $("voterClass")?.value.trim() || "";

  if (!firstName || !lastName || !className) {
    throw new Error(
      "Заполни имя, фамилию и класс перед голосованием."
    );
  }

  const voter = {
    firstName,
    lastName,
    className
  };

  localStorage.setItem(
    STORAGE_KEYS.voter,
    JSON.stringify(voter)
  );

  return voter;
}

/* =========================
   VOTING
========================= */

async function loadVoting() {
  const container = $("votingContainer");
  if (!container) return;

  container.innerHTML = "<p>Загружаем голосование...</p>";

  try {
    const [status, candidatesData] = await Promise.all([
      getJSONP("status"),
      getJSONP("candidates")
    ]);

    votingStatus = status;
    votingData = candidatesData.candidates || [];

    renderVoting();

  } catch (error) {
    container.innerHTML = "";

    const message = document.createElement("p");
    message.textContent =
      "Не удалось загрузить голосование. Попробуй обновить страницу.";

    container.appendChild(message);
    console.error(error);
  }
}

function renderVoting() {
  const container = $("votingContainer");
  if (!container) return;

  container.innerHTML = "";

  const statusText = document.createElement("p");
  statusText.className = "voting-status";

  statusText.textContent = votingStatus.votingOpen
    ? "Голосование открыто"
    : "Голосование пока закрыто";

  container.appendChild(statusText);

  if (!votingStatus.votingOpen) {
    const message = document.createElement("p");
    message.textContent =
      "Когда организатор откроет голосование, здесь появятся кандидаты.";

    container.appendChild(message);
    return;
  }

  createVoterForm(container);

  const voted = getVotedNominations();

  CONFIG_NOMINATIONS.forEach(nomination => {
    const candidates = votingData.filter(
      candidate => candidate.nomination === nomination
    );

    if (!candidates.length) return;

    const section = document.createElement("section");
    section.className = "voting-nomination";

    const heading = document.createElement("h3");
    heading.textContent = nomination;

    section.appendChild(heading);

    const alreadyVoted = voted.includes(nomination);

    if (alreadyVoted) {
      const notice = document.createElement("p");
      notice.textContent =
        "Вы уже отправили голос в этой номинации.";

      section.appendChild(notice);
      container.appendChild(section);
      return;
    }

    const select = document.createElement("select");
    select.className = "vote-select";
    select.dataset.nomination = nomination;

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Выбери кандидата";
    select.appendChild(placeholder);

    candidates.forEach(candidate => {
      const option = document.createElement("option");
      option.value = candidate.id;
      option.textContent =
        `${candidate.name} (${candidate.className})`;

      select.appendChild(option);
    });

    const button = document.createElement("button");
    button.type = "button";
    button.className = "vote-button";
    button.textContent = "Проголосовать";

    button.addEventListener("click", () => {
      submitVote(nomination, select, button);
    });

    section.append(select, button);
    container.appendChild(section);
  });
}

async function submitVote(nomination, select, button) {
  const participantId = select.value;

  if (!participantId) {
    showToast("Сначала выбери кандидата.");
    return;
  }

  let voter;

  try {
    voter = getVoterData();
  } catch (error) {
    showToast(error.message);
    return;
  }

  const originalText = button.textContent;

  try {
    button.disabled = true;
    button.textContent = "Отправка...";

    await sendRequest({
      type: "vote",
      nomination,
      participantId,
      browserId: getBrowserId(),
      firstName: voter.firstName,
      lastName: voter.lastName,
      className: voter.className
    });

    // Отмечаем голос только после подтверждения сервера.
    saveVotedNomination(nomination);

    showToast("Ваш голос принят. Спасибо за участие!");

    await loadVoting();

  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;

    showToast(
      error.message || "Не удалось подтвердить голосование."
    );

    console.error(error);
  }
}

/* =========================
   RESULTS
========================= */

async function loadResults() {
  const container = $("resultsContainer");
  if (!container) return;

  container.innerHTML = "<p>Загружаем результаты...</p>";

  try {
    const status = await getJSONP("status");
    votingStatus = status;

    if (!status.resultsPublished) {
      container.innerHTML = "";

      const message = document.createElement("p");
      message.textContent =
        "Результаты пока не опубликованы.";

      container.appendChild(message);
      return;
    }

    const results = await getJSONP("results");

    renderResults(results);

  } catch (error) {
    container.innerHTML = "";

    const message = document.createElement("p");
    message.textContent =
      "Не удалось загрузить результаты.";

    container.appendChild(message);
    console.error(error);
  }
}

function renderResults(results) {
  const container = $("resultsContainer");
  if (!container) return;

  container.innerHTML = "";

  results.forEach(result => {
    const section = document.createElement("section");
    section.className = "result-nomination";

    const heading = document.createElement("h3");
    heading.textContent = result.nomination;

    section.appendChild(heading);

    if (!result.candidates || !result.candidates.length) {
      const empty = document.createElement("p");
      empty.textContent = "Пока нет голосов.";
      section.appendChild(empty);

    } else {
      result.candidates.forEach((candidate, index) => {
        const row = document.createElement("div");
        row.className = "result-row";

        const name = document.createElement("span");
        name.textContent =
          `${index + 1}. ${candidate.name}`;

        const votes = document.createElement("strong");
        votes.textContent =
          `${candidate.votes} голосов`;

        row.append(name, votes);
        section.appendChild(row);
      });
    }

    container.appendChild(section);
  });
}

/* =========================
   INITIALIZATION
========================= */

document.addEventListener("DOMContentLoaded", () => {
  renderNominations();
  renderChoices();

  getBrowserId();

  $("heroRegister")?.addEventListener("click", () => {
    openModal("registrationModal");
  });

  $("bottomRegister")?.addEventListener("click", () => {
    openModal("registrationModal");
  });

  $("registrationForm")?.addEventListener(
    "submit",
    registerParticipant
  );

  $("eventForm")?.addEventListener(
    "submit",
    suggestEvent
  );

  document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();

      const modal = button.closest(".modal-backdrop");

      if (modal) {
        closeModal(modal.id);
      }
    });
  });

  document.querySelectorAll(".modal-backdrop").forEach(modal => {
    modal.addEventListener("click", event => {
      if (event.target === modal) {
        closeModal(modal.id);
      }
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      document.querySelectorAll(".modal-backdrop.open")
        .forEach(modal => closeModal(modal.id));
    }
  });

  loadVoting();
  loadResults();
});
