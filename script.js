
"use strict";

// ==========================================
// ORLON AI - SCRIPT PRINCIPAL
// ==========================================

const $ = id => document.getElementById(id);

const chatForm = $("chatForm");
const input = $("messageInput");
const messages = $("messages");
const welcome = $("welcome");
const status = $("status");
const statusText = $("statusText");
const sendBtn = $("sendBtn");

let conversations = [];
let currentId = null;
let sending = false;

// ==========================================
// HISTORIQUE
// ==========================================

try {
  const saved = localStorage.getItem("orlon_conversations");
  conversations = saved ? JSON.parse(saved) : [];

  if (!Array.isArray(conversations)) conversations = [];
} catch (error) {
  conversations = [];
}

function save() {
  try {
    localStorage.setItem(
      "orlon_conversations",
      JSON.stringify(conversations)
    );
  } catch (error) {
    console.error("Erreur de sauvegarde :", error);
  }
}

function current() {
  return conversations.find(chat => chat.id === currentId);
}

// ==========================================
// NOUVELLE DISCUSSION
// ==========================================

function newChat() {
  const chat = {
    id: Date.now().toString() + Math.random().toString(36).slice(2),
    title: "Nouvelle discussion",
    messages: []
  };

  conversations.unshift(chat);
  currentId = chat.id;

  save();
  renderHistory();
  renderMessages();
  closeSidebar();
}

// ==========================================
// SÉCURITÉ ET FORMATAGE
// ==========================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatText(text) {
  let safe = escapeHTML(text);
  const blocks = [];

  safe = safe.replace(/```([\s\S]*?)```/g, (match, code) => {
    const index = blocks.length;
    blocks.push("<pre><code>" + code + "</code></pre>");
    return "%%BLOCK" + index + "%%";
  });

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\n/g, "<br>");

  safe = safe.replace(/%%BLOCK(\d+)%%/g, (match, index) => {
    return blocks[Number(index)] || "";
  });

  return safe;
}

// ==========================================
// AFFICHAGE DES MESSAGES
// ==========================================

function displayMessage(message) {
  if (!messages) return;

  const article = document.createElement("article");
  article.className = "message " + message.role;

  const bubble = document.createElement("div");
  bubble.className = "message-content";
  bubble.innerHTML = formatText(message.content);

  article.appendChild(bubble);

  if (message.role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copier";

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copy.textContent = "Copié !";
      } catch {
        copy.textContent = "Copie impossible";
      }
    });

    const listen = document.createElement("button");
    listen.type = "button";
    listen.textContent = "🔊 Écouter";
    listen.addEventListener("click", () => speak(message.content));

    actions.append(copy, listen);
    article.appendChild(actions);

    if (Array.isArray(message.sources) && message.sources.length) {
      const sourceBox = document.createElement("div");
      sourceBox.className = "sources";
      sourceBox.textContent = "Sources : ";

      message.sources.forEach(source => {
        try {
          const url = new URL(source.url);

          if (!["http:", "https:"].includes(url.protocol)) return;

          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title || url.hostname;

          sourceBox.appendChild(link);
        } catch (error) {
          console.warn("Source ignorée :", error);
        }
      });

      article.appendChild(sourceBox);
    }
  }

  messages.appendChild(article);
}

// ==========================================
// AFFICHER TOUTE LA CONVERSATION
// ==========================================

function renderMessages() {
  if (!messages) return;

  const chat = current();
  messages.innerHTML = "";

  if (!chat || chat.messages.length === 0) {
    if (welcome) welcome.hidden = false;
    return;
  }

  if (welcome) welcome.hidden = true;

  chat.messages.forEach(message => {
    displayMessage(message);
  });

  messages.scrollTop = messages.scrollHeight;
}

// ==========================================
// HISTORIQUE LATÉRAL
// ==========================================

function renderHistory() {
  const list = $("historyList");
  if (!list) return;

  list.innerHTML = "";

  conversations.forEach(chat => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";
    button.textContent = chat.title || "Nouvelle discussion";

    button.addEventListener("click", () => {
      currentId = chat.id;
      renderHistory();
      renderMessages();
      closeSidebar();
    });

    list.appendChild(button);
  });
}

// ==========================================
// CHARGEMENT
// ==========================================

function loading(active) {
  if (status) status.hidden = !active;
  if (statusText) statusText.textContent = "✦ ORLON AI réfléchit...";
  if (sendBtn) sendBtn.disabled = active;
}

// ==========================================
// ENVOI DU MESSAGE
// ==========================================

async function sendMessage(raw) {
  const text = String(raw || "").trim();

  if (!text || sending) return;

  if (!input || !messages) {
    console.error("Zone de conversation introuvable.");
    return;
  }

  sending = true;

  let chat = current();

  if (!chat) {
    chat = {
      id: Date.now().toString(),
      title: text.slice(0, 38),
      messages: []
    };

    conversations.unshift(chat);
    currentId = chat.id;
  }

  // Ajouter immédiatement le message utilisateur
  const userMessage = {
    role: "user",
    content: text
  };

  chat.messages.push(userMessage);

  if (chat.messages.length === 1) {
    chat.title = text.slice(0, 38);
  }

  // Vider le champ après avoir récupéré le texte
  input.value = "";
  input.style.height = "auto";

  // Afficher immédiatement le message
  if (welcome) welcome.hidden = true;

  displayMessage(userMessage);
  messages.scrollTop = messages.scrollHeight;

  save();
  renderHistory();
  loading(true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        history: chat.messages.slice(-20).map(message => ({
          role: message.role,
          content: message.content
        }))
      })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Réponse du serveur invalide.");
    }

    if (!response.ok) {
      throw new Error(
        data.error || data.message || "Erreur serveur : " + response.status
      );
    }

    const answer = data.answer || data.reply;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("ORLON AI n'a pas reçu de réponse.");
    }

    chat.messages.push({
      role: "assistant",
      content: answer,
      sources: Array.isArray(data.sources) ? data.sources : []
    });

  } catch (error) {
    console.error("Erreur ORLON AI :", error);

    chat.messages.push({
      role: "assistant",
      content: "Désolé, une erreur est survenue : " + error.message
    });

  } finally {
    save();
    renderMessages();
    renderHistory();

    sending = false;
    loading(false);

    input.focus();
  }
}

// ==========================================
// FORMULAIRE
// ==========================================

if (chatForm && input) {
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(input.value);
  });
} else {
  console.error("Formulaire ou champ de message introuvable.");
}

// Agrandir automatiquement la zone de texte
if (input) {
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 150) + "px";
  });
}

// ==========================================
// SUGGESTIONS
// ==========================================

document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || button.textContent);
  });
});

// ==========================================
// MENU LATÉRAL
// ==========================================

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("overlay")?.classList.remove("active");
}

$("menuBtn")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
  $("overlay")?.classList.toggle("active");
});

$("overlay")?.addEventListener("click", closeSidebar);

$("newChat")?.addEventListener("click", newChat);
$("newChatTop")?.addEventListener("click", newChat);

// ==========================================
// MODALES
// ==========================================

function openModal(id) {
  const modal = $(id);
  if (modal) {
    modal.hidden = false;
    modal.classList.add("active");
  }
}

function closeModal(id) {
  const modal = $(id);
  if (modal) {
    modal.classList.remove("active");
    modal.hidden = true;
  }
}

$("plusBtn")?.addEventListener("click", () => {
  openModal("plusModal");
  closeSidebar();
});

$("personalizeBtn")?.addEventListener("click", () => {
  openModal("personalizeModal");
  closeSidebar();
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

// ==========================================
// THÈME SOMBRE
// ==========================================

function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  document.body.classList.toggle("dark-mode", dark);

  localStorage.setItem("orlon_dark", dark ? "1" : "0");

  if ($("themeToggle")) {
    $("themeToggle").textContent = dark
      ? "Activer le mode clair"
      : "Activer le mode sombre";
  }
}

applyTheme(localStorage.getItem("orlon_dark") === "1");

$("themeToggle")?.addEventListener("click", () => {
  applyTheme(!document.body.classList.contains("dark"));
});

// ==========================================
// LECTURE VOCALE
// ==========================================

function speak(text) {
  if (!("speechSynthesis" in window)) return;

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = 1;

  speechSynthesis.speak(utterance);
}

// ==========================================
// MICROPHONE
// ==========================================

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

const mic = $("micBtn");
const micStatus = $("micStatus");

function micMessage(text) {
  if (micStatus) micStatus.textContent = text;
}

if (mic && SpeechRecognition && input) {
  const recognition = new SpeechRecognition();

  recognition.lang = "fr-FR";
  recognition.continuous = false;
  recognition.interimResults = false;

  mic.addEventListener("click", () => {
    try {
      recognition.start();
      micMessage("Je t'écoute...");
    } catch {
      micMessage("Le microphone est déjà actif.");
    }
  });

  recognition.onstart = () => {
    mic.textContent = "🔴";
    mic.classList.add("listening");
  };

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    input.value = (
      input.value.trim() + " " + transcript
    ).trim();

    input.dispatchEvent(new Event("input"));
    micMessage("Texte reconnu ! Tu peux envoyer.");
  };

  recognition.onerror = event => {
    micMessage("Erreur microphone : " + event.error);
  };

  recognition.onend = () => {
    mic.textContent = "🎙️";
    mic.classList.remove("listening");
  };

} else if (mic) {
  mic.addEventListener("click", () => {
    micMessage("Essaie avec Google Chrome pour la dictée vocale.");
  });
}

// ==========================================
// INITIALISATION
// ==========================================

if (conversations.length > 0) {
  currentId = conversations[0].id;
} else {
  newChat();
}

renderHistory();
renderMessages();
loading(false);

console.log("ORLON AI : script chargé correctement.");
