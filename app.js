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

const $ = id => document.getElementById(id);

let toastTimer;
let lastFocusedElement;

function showToast(message) {
  const toast = $("toast");
  if (!toast) return;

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

function renderNominations() {
  const grid = $("nominationGrid");
  if (!grid) return;

  grid.innerHTML = "";

  nominations.forEach((nomination, index) => {
    const card = document.createElement("article");
    card.className = "nom-card";

    card.innerHTML = `
      <div class="nom-top">
        <span class="nom-index">
          ${String(index + 1).padStart(2, "0")}
        </span>
        <span class="nom-icon">${nomination.icon}</span>
      </div>
      <h3>${nomination.name}</h3>
    `;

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

function renderChoices() {
  const container = $("registrationChoices");
  if (!container) return;

  container.innerHTML = "";

  nominations
    .filter(n => n.id !== "event")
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
    couple.hidden = !selected.includes("couple");
    couple.style.display = selected.includes("couple")
      ? ""
      : "none";
  }

  if (friends) {
    friends.hidden = !selected.includes("friends");
    friends.style.display = selected.includes("friends")
      ? ""
      : "none";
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

function showError(id, message) {
  const element = $(id);
  if (!element) return;

  element.textContent = message;
  element.style.display = message ? "block" : "none";
}

async function sendRequest(payload) {
  await fetch(API_URL, {
    method: "POST",
    mode: "no-cors",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(payload)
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

  const selected = selectedNominations();

  if (!firstName || !lastName || !className) {
    showError("registrationError", "Заполни имя, фамилию и класс.");
    return;
  }

  if (!selected.length) {
    showError("registrationError", "Выбери хотя бы одну номинацию.");
    return;
  }

  const couple = selected.includes("couple")
    ? parsePeople(String(data.get("couplePeople") || ""))
    : [];

  const friends = selected.includes("friends")
    ? parsePeople(String(data.get("friendsPeople") || ""))
    : [];

  if (selected.includes("couple") && couple.length !== 2) {
    showError(
      "registrationError",
      "Для пары укажи двух участников: ФИО — класс, каждого с новой строки."
    );
    return;
  }

  if (
    selected.includes("friends") &&
    (friends.length < 3 || friends.length > 5)
  ) {
    showError(
      "registrationError",
      "Для компании укажи от 3 до 5 участников."
    );
    return;
  }

  if ([...couple, ...friends].some(p => !p.fullName || !p.className)) {
    showError(
      "registrationError",
      "Укажи каждого участника в формате: ФИО — класс."
    );
    return;
  }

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
    publicationConsent: data.get("publicationConsent") === "yes"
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
      "Запрос отправлен. Регистрация будет проверена организатором."
    );
  } catch (error) {
    showError(
      "registrationError",
      "Не удалось отправить заявку. Проверь интернет и попробуй снова."
    );
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalText;
    }
  }
}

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
    showError("eventError", "Заполни название и описание события.");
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

    showToast("Предложение отправлено на рассмотрение.");
  } catch (error) {
    showError(
      "eventError",
      "Не удалось отправить предложение. Попробуй ещё раз."
    );
  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = originalText;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderNominations();
  renderChoices();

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
});
