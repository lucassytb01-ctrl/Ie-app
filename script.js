
"use strict";

// ==========================================
// ORLON AI + ORLON PLUS
// SCRIPT PRINCIPAL CORRIGÉ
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
// SAUVEGARDE LOCALE
// ==========================================

try {
  conversations = JSON.parse(
    localStorage.getItem("orlon_conversations") || "[]"
  );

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
    console.error("Erreur sauvegarde :", error);
  }
}

function currentChat() {
  return conversations.find(chat => chat.id === currentId);
}

// ==========================================
// SÉCURITÉ ET FORMATAGE
// ==========================================

function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g, char => ({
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
// LECTURE VOCALE
// ==========================================

function speak(text) {
  if (!("speechSynthesis" in window)) {
    alert("La lecture vocale n'est pas disponible.");
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = 1;

  window.speechSynthesis.speak(utterance);
}

// ==========================================
// AFFICHAGE DES MESSAGES
// ==========================================

function displayMessage(message) {
  const article = document.createElement("article");
  article.className = "message " + message.role;

  const bubble = document.createElement("div");
  bubble.className = "message-content";
  bubble.innerHTML = formatText(message.content);

  article.appendChild(bubble);

  if (message.role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copyButton = document.createElement("button");
    copyButton.type = "button";
    copyButton.textContent = "Copier";

    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copyButton.textContent = "Copié !";
      } catch (error) {
        copyButton.textContent = "Copie impossible";
      }
    });

    const speakButton = document.createElement("button");
    speakButton.type = "button";
    speakButton.textContent = "🔊 Écouter";

    speakButton.addEventListener("click", () => {
      speak(message.content);
    });

    actions.append(copyButton, speakButton);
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
          console.warn("Source ignorée.");
        }
      });

      article.appendChild(sourceBox);
    }
  }

  messages.appendChild(article);
}

// ==========================================
// AFFICHER LES MESSAGES
// ==========================================

function renderMessages() {
  if (!messages || !welcome) return;

  const chat = currentChat();
  messages.innerHTML = "";

  if (!chat || !Array.isArray(chat.messages) || chat.messages.length === 0) {
    welcome.hidden = false;
    return;
  }

  welcome.hidden = true;

  chat.messages.forEach(displayMessage);

  messages.scrollTop = messages.scrollHeight;
}

// ==========================================
// HISTORIQUE
// ==========================================

function renderHistory() {
  const historyList = $("historyList");
  if (!historyList) return;

  historyList.innerHTML = "";

  conversations.forEach(chat => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";

    if (chat.id === currentId) {
      button.classList.add("selected");
    }

    button.textContent = chat.title || "Nouvelle discussion";

    button.addEventListener("click", () => {
      currentId = chat.id;
      renderHistory();
      renderMessages();
      showPage("chat");
      closeSidebar();
    });

    historyList.appendChild(button);
  });
}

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

$("closeSidebar")?.addEventListener("click", closeSidebar);
$("overlay")?.addEventListener("click", closeSidebar);

// ==========================================
// NOUVELLE DISCUSSION
// ==========================================

function newChat() {
  if (sending) return;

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
  showPage("chat");
  closeSidebar();

  input?.focus();
}

$("newChat")?.addEventListener("click", newChat);
$("newChatTop")?.addEventListener("click", newChat);

// ==========================================
// NAVIGATION
// ==========================================

function showPage(page) {
  const chatPage = $("chatPage");
  const plusPage = $("plusPage");

  chatPage?.classList.toggle("active", page === "chat");
  plusPage?.classList.toggle("active", page === "plus");

  document.querySelectorAll("[data-page]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  document.title = page === "plus" ? "ORLON PLUS" : "ORLON AI";

  if (page === "chat") {
    renderMessages();
  }

  closeSidebar();
}

document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

// ==========================================
// CHARGEMENT
// ==========================================

function loading(active) {
  if (status) status.hidden = !active;

  if (statusText && active) {
    statusText.textContent = "ORLON AI réfléchit...";
  }

  if (sendBtn) sendBtn.disabled = active;
}

// ==========================================
// ENVOI DES MESSAGES À L'API
// ==========================================

async function sendMessage(rawText) {
  const text = String(rawText || "").trim();

  if (!text || sending) return;

  let chat = currentChat();

  if (!chat) {
    chat = {
      id: Date.now().toString(),
      title: text.slice(0, 38),
      messages: []
    };

    conversations.unshift(chat);
    currentId = chat.id;
  }

  sending = true;

  const userMessage = {
    role: "user",
    content: text
  };

  chat.messages.push(userMessage);

  if (chat.messages.length === 1) {
    chat.title = text.slice(0, 38);
  }

  if (input) {
    input.value = "";
    input.style.height = "auto";
  }

  showPage("chat");

  if (welcome) welcome.hidden = true;

  displayMessage(userMessage);

  if (messages) {
    messages.scrollTop = messages.scrollHeight;
  }

  save();
  renderHistory();
  loading(true);

  try {
    const history = chat.messages.slice(-20).map(item => ({
      role: item.role,
      content: item.content
    }));

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        history: history
      })
    });

    let data;

    try {
      data = await response.json();
    } catch (error) {
      throw new Error("Le serveur a envoyé une réponse invalide.");
    }

    if (!response.ok) {
      throw new Error(
        data.error ||
        data.message ||
        "Erreur serveur : " + response.status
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
    sending = false;

    save();
    renderMessages();
    renderHistory();
    loading(false);

    input?.focus();
  }
}

// ==========================================
// FORMULAIRE DE CHAT
// ==========================================

if (chatForm && input) {
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(input.value);
  });
}

if (input) {
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 150) + "px";
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      if (typeof chatForm.requestSubmit === "function") {
        chatForm.requestSubmit();
      } else {
        sendMessage(input.value);
      }
    }
  });
}

// ==========================================
// SUGGESTIONS
// ==========================================

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

// ==========================================
// MODALES
// ==========================================

function openModal(id) {
  const modal = $(id);

  if (modal) {
    modal.hidden = false;
  }
}

function closeModal(id) {
  const modal = $(id);

  if (modal) {
    modal.hidden = true;
  }
}

$("personalizeBtn")?.addEventListener("click", () => {
  openModal("personalizeModal");
  closeSidebar();
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.hidden = true;
    }
  });
});

// ==========================================
// MODE SOMBRE
// ==========================================

function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  document.body.classList.toggle("dark-mode", dark);

  localStorage.setItem("orlon_dark", dark ? "1" : "0");

  const themeToggle = $("themeToggle");

  if (themeToggle) {
    themeToggle.textContent = dark
      ? "Activer le mode clair"
      : "Activer le mode sombre";
  }
}

applyTheme(localStorage.getItem("orlon_dark") === "1");

$("themeToggle")?.addEventListener("click", () => {
  applyTheme(!document.body.classList.contains("dark"));
});

// ==========================================
// ORLON PLUS
// ==========================================

$("subscribeBtn")?.addEventListener("click", () => {
  openModal("plusModal");
});

$("manageSubscription")?.addEventListener("click", () => {
  openModal("plusModal");
});

// Le paiement n'est pas encore connecté.

// ==========================================
// MICROPHONE
// ==========================================

const SpeechRecognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

const micBtn = $("micBtn");
const micStatus = $("micStatus");

function micMessage(text) {
  if (micStatus) {
    micStatus.textContent = text;
  }
}

if (micBtn && SpeechRecognition && input) {
  const recognition = new SpeechRecognition();

  recognition.lang = "fr-FR";
  recognition.continuous = false;
  recognition.interimResults = false;

  micBtn.addEventListener("click", () => {
    try {
      recognition.start();
    } catch (error) {
      micMessage("Le microphone est déjà actif.");
    }
  });

  recognition.onstart = () => {
    micBtn.textContent = "🔴";
    micBtn.classList.add("listening");
    micMessage("Je t'écoute...");
  };

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    input.value = (
      input.value.trim() + " " + transcript
    ).trim();

    input.dispatchEvent(new Event("input", { bubbles: true }));
    micMessage("Texte reconnu ! Tu peux envoyer.");
  };

  recognition.onerror = event => {
    micMessage("Erreur microphone : " + event.error);
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙️";
    micBtn.classList.remove("listening");
  };

} else if (micBtn) {
  micBtn.addEventListener("click", () => {
    micMessage("Essaie avec Google Chrome pour utiliser la dictée vocale.");
  });
}

// ==========================================
// INITIALISATION
// ==========================================

if (conversations.length > 0) {
  currentId = conversations[0].id;
} else {
  const firstChat = {
    id: Date.now().toString(),
    title: "Nouvelle discussion",
    messages: []
  };

  conversations.push(firstChat);
  currentId = firstChat.id;
}

renderHistory();
renderMessages();
loading(false);

console.log("ORLON AI et ORLON PLUS sont chargés !");
ar);

// ==========================================
// PERSONNALISATION
// ==========================================

function openModal(id) {
  const modal = $(id);

  if (modal) {
    modal.hidden = false;
  }
}

function closeModal(id) {
  const modal = $(id);

  if (modal) {
    modal.hidden = true;
  }
}

$("personalizeBtn")?.addEventListener("click", () => {
  openModal("personalizeModal");
  closeSidebar();
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    closeModal(button.dataset.close);
  });
});

// Fermer une fenêtre en cliquant à l'extérieur
document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.hidden = true;
    }
  });
});

// ==========================================
// MODE SOMBRE
// ==========================================

function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);

  localStorage.setItem("orlon_dark", dark ? "1" : "0");

  $("themeToggle").textContent = dark
    ? "Activer le mode clair"
    : "Activer le mode sombre";
}

applyTheme(localStorage.getItem("orlon_dark") === "1");

$("themeToggle")?.addEventListener("click", () => {
  applyTheme(!document.body.classList.contains("dark"));
});

// ==========================================
// ORLON PLUS
// ==========================================

// Présentation de l'offre
$("subscribeBtn")?.addEventListener("click", () => {
  openModal("plusModal");
});

// Le paiement n'est pas encore connecté
$("manageSubscription")?.addEventListener("click", () => {
  openModal("plusModal");
});

// ==========================================
// LECTURE VOCALE
// ==========================================

function speak(text) {
  if (!("speechSynthesis" in window)) {
    alert("La lecture vocale n'est pas disponible.");
    return;
  }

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
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

const micBtn = $("micBtn");
const micStatus = $("micStatus");

function micMessage(text) {
  if (micStatus) {
    micStatus.textContent = text;
  }
}

if (micBtn && SpeechRecognition) {
  const recognition = new SpeechRecognition();

  recognition.lang = "fr-FR";
  recognition.continuous = false;
  recognition.interimResults = false;

  micBtn.addEventListener("click", () => {
    try {
      recognition.start();
    } catch {
      micMessage("Le microphone est déjà actif.");
    }
  });

  recognition.onstart = () => {
    micBtn.textContent = "🔴";
    micMessage("Je t'écoute...");
  };

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    input.value = (
      input.value.trim() + " " + transcript
    ).trim();

    input.dispatchEvent(new Event("input"));
    micMessage("Texte reconnu !");
  };

  recognition.onerror = event => {
    micMessage("Erreur microphone : " + event.error);
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙️";
  };

} else if (micBtn) {
  micBtn.addEventListener("click", () => {
    micMessage("Essaie avec Google Chrome pour utiliser la dictée vocale.");
  });
}

// ==========================================
// INITIALISATION
// ==========================================

if (conversations.length > 0) {
  currentId = conversations[0].id;
} else {
  const firstChat = {
    id: Date.now().toString(),
    title: "Nouvelle discussion",
    messages: []
  };

  conversations.push(firstChat);
  currentId = firstChat.id;
}

renderHistory();
renderMessages();
loading(false);

console.log("✦ ORLON AI et ORLON PLUS sont chargés !");
ener("click", () => {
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
