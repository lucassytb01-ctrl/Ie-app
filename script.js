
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

try {
  conversations = JSON.parse(localStorage.getItem("orlon_conversations") || "[]");
  if (!Array.isArray(conversations)) conversations = [];
} catch {
  conversations = [];
}

function save() {
  localStorage.setItem("orlon_conversations", JSON.stringify(conversations));
}

function current() {
  return conversations.find(c => c.id === currentId);
}

function newChat() {
  const chat = {
    id: Date.now().toString(),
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

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[c]);
}

function formatText(text) {
  let safe = escapeHTML(text);
  safe = safe.replace(/```([\s\S]*?)```/g, "<pre><code>$1</code></pre>");
  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\n/g, "<br>");
  return safe;
}

function displayMessage(message) {
  const article = document.createElement("article");
  article.className = "message " + message.role;

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = formatText(message.content);
  article.appendChild(bubble);

  if (message.role === "assistant") {
    const tools = document.createElement("div");
    tools.className = "message-tools";

    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copier";
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copy.textContent = "Copié !";
      } catch {
        copy.textContent = "Erreur";
      }
    };

    const listen = document.createElement("button");
    listen.type = "button";
    listen.textContent = "🔊 Écouter";
    listen.onclick = () => speak(message.content);

    tools.append(copy, listen);
    article.appendChild(tools);

    if (message.sources?.length) {
      const box = document.createElement("div");
      box.className = "sources";
      box.textContent = "Sources : ";

      message.sources.forEach(source => {
        try {
          const url = new URL(source.url);
          if (!["http:", "https:"].includes(url.protocol)) return;
          const link = document.createElement("a");
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title || url.hostname;
          box.appendChild(link);
        } catch {}
      });

      article.appendChild(box);
    }
  }

  messages.appendChild(article);
}

function renderMessages() {
  const chat = current();
  messages.innerHTML = "";

  if (!chat || !chat.messages.length) {
    if (welcome) welcome.hidden = false;
    return;
  }

  if (welcome) welcome.hidden = true;
  chat.messages.forEach(displayMessage);
  messages.scrollTop = messages.scrollHeight;
}

function renderHistory() {
  const list = $("historyList");
  if (!list) return;

  list.innerHTML = "";

  conversations.forEach(chat => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    button.textContent = chat.title;

    button.onclick = () => {
      currentId = chat.id;
      renderHistory();
      renderMessages();
      closeSidebar();
    };

    list.appendChild(button);
  });
}

function loading(active) {
  if (status) status.hidden = !active;
  if (statusText) statusText.textContent = "✦ ORLON AI réfléchit...";
  sendBtn.disabled = active;
}

async function sendMessage(raw) {
  const text = String(raw || "").trim();
  if (!text || sending) return;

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

  chat.messages.push({ role: "user", content: text });
  if (chat.messages.length === 1) chat.title = text.slice(0, 38);

  input.value = "";
  input.style.height = "auto";

  save();
  renderHistory();
  renderMessages();
  loading(true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        history: chat.messages.slice(-20).map(m => ({
          role: m.role,
          content: m.content
        }))
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "Erreur serveur " + response.status);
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
    console.error(error);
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

chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
});

document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || button.textContent);
  });
});

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("overlay")?.classList.remove("show");
}

$("menuBtn")?.addEventListener("click", () => {
  $("sidebar")?.classList.toggle("open");
  $("overlay")?.classList.toggle("show");
});

$("overlay")?.addEventListener("click", closeSidebar);
$("newChat")?.addEventListener("click", newChat);
$("newChatTop")?.addEventListener("click", newChat);

$("plusBtn")?.addEventListener("click", () => {
  if ($("plusModal")) $("plusModal").hidden = false;
  closeSidebar();
});

$("personalizeBtn")?.addEventListener("click", () => {
  if ($("personalizeModal")) $("personalizeModal").hidden = false;
  closeSidebar();
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    const modal = $(button.dataset.close);
    if (modal) modal.hidden = true;
  });
});

function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  document.body.classList.toggle("dark-mode", dark);
  localStorage.setItem("orlon_dark", dark ? "1" : "0");
}

const theme = $("themeToggle");
if (theme) {
  applyTheme(localStorage.getItem("orlon_dark") === "1");
  theme.onclick = () => applyTheme(!document.body.classList.contains("dark"));
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  speechSynthesis.speak(utterance);
}

// MICROPHONE
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = $("micBtn");
const micStatus = $("micStatus");

function micMessage(text) {
  if (micStatus) micStatus.textContent = text;
}

if (mic && SpeechRecognition) {
  const rec = new SpeechRecognition();
  rec.lang = "fr-FR";
  rec.continuous = false;

  mic.onclick = () => {
    try {
      rec.start();
      micMessage("Je t'écoute...");
    } catch {
      micMessage("Le microphone est déjà actif.");
    }
  };

  rec.onstart = () => {
    mic.textContent = "🔴";
    mic.classList.add("listening");
  };

  rec.onresult = event => {
    input.value = (input.value + " " + event.results[0][0].transcript).trim();
    input.dispatchEvent(new Event("input"));
    micMessage("Texte reconnu ! Tu peux envoyer.");
  };

  rec.onerror = event => {
    micMessage("Erreur microphone : " + event.error);
  };

  rec.onend = () => {
    mic.textContent = "🎙️";
    mic.classList.remove("listening");
  };
} else if (mic) {
  mic.onclick = () => micMessage("Essaie avec Google Chrome pour la dictée vocale.");
}

// DÉMARRAGE
if (conversations.length) {
  currentId = conversations[0].id;
} else {
  newChat();
}

renderHistory();
renderMessages();
loading(false);
button => {
  button.addEventListener("click", () => {
    const modal = $(button.dataset.close);
    if (modal) modal.hidden = true;
  });
});

// Thème
$("themeToggle")?.addEventListener("click", () => {
  document.body.classList.toggle("dark");

  const dark = document.body.classList.contains("dark");

  localStorage.setItem("orlon_dark", dark ? "1" : "0");

  $("themeToggle").textContent = dark
    ? "Activer le mode clair"
    : "Activer le mode sombre";
});

if (localStorage.getItem("orlon_dark") === "1") {
  document.body.classList.add("dark");

  if ($("themeToggle")) {
    $("themeToggle").textContent = "Activer le mode clair";
  }
}

// Lecture vocale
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

// Dictée vocale
const Recognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (Recognition && $("micBtn")) {
  const recognition = new Recognition();

  recognition.lang = "fr-FR";
  recognition.interimResults = false;

  $("micBtn").addEventListener("click", () => {
    try {
      recognition.start();
      $("micBtn").textContent = "🔴";
    } catch (error) {
      console.log("Microphone déjà actif.");
    }
  });

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    messageInput.value +=
      (messageInput.value ? " " : "") + transcript;

    messageInput.dispatchEvent(new Event("input"));
  };

  recognition.onend = () => {
    $("micBtn").textContent = "🎙️";
  };

  recognition.onerror = () => {
    $("micBtn").textContent = "🎙️";
  };
} else if ($("micBtn")) {
  $("micBtn").addEventListener("click", () => {
    alert("Essaie avec Google Chrome pour utiliser la dictée vocale.");
  });
}

// Initialisation
hideLoading();

if (conversations.length > 0) {
  currentConversationId = conversations[0].id;
  renderHistory();
  renderMessages();
} else {
  newConversation();
}

}
    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript;

      if (messageInput) {
        messageInput.value = (
          messageInput.value.trim() + " " + transcript
        ).trim();

        messageInput.dispatchEvent(new Event("input"));
      }

      showMicMessage("Texte reconnu ! Tu peux l'envoyer.");
    };

    recognition.onerror = event => {
      const errors = {
        "not-allowed": "Autorisation du microphone refusée. Vérifie les paramètres de Chrome.",
        "service-not-allowed": "Le service de reconnaissance vocale est bloqué.",
        "no-speech": "Je n'ai rien entendu. Réessaie.",
        "audio-capture": "Aucun microphone détecté.",
        "network": "Problème de connexion pour la reconnaissance vocale.",
        "aborted": "Écoute interrompue."
      };

      showMicMessage(errors[event.error] || "Erreur du microphone : " + event.error);
      stopListening();
    };

    recognition.onend = () => {
      stopListening();
    };

    recognition.start();

  } catch (error) {
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      showMicMessage("Autorisation refusée. Autorise le microphone dans les paramètres de Chrome.");
    } else if (error.name === "NotFoundError") {
      showMicMessage("Aucun microphone détecté sur ton téléphone.");
    } else {
      showMicMessage("Impossible d'activer le microphone. Réessaie.");
    }

    stopListening();
  }
}

if (micBtn) {
  micBtn.addEventListener("click", startVoice);
}

// INITIALISATION
renderHistory();
renderMessages();
hideLoading();
button => {
  button.addEventListener("click", () => {
    const modal = $(button.dataset.close);
    if (modal) modal.hidden = true;
  });
});

// Thème
$("themeToggle")?.addEventListener("click", () => {
  document.body.classList.toggle("dark");

  const dark = document.body.classList.contains("dark");

  localStorage.setItem("orlon_dark", dark ? "1" : "0");

  $("themeToggle").textContent = dark
    ? "Activer le mode clair"
    : "Activer le mode sombre";
});

if (localStorage.getItem("orlon_dark") === "1") {
  document.body.classList.add("dark");

  if ($("themeToggle")) {
    $("themeToggle").textContent = "Activer le mode clair";
  }
}

// Lecture vocale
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

// Dictée vocale
const Recognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (Recognition && $("micBtn")) {
  const recognition = new Recognition();

  recognition.lang = "fr-FR";
  recognition.interimResults = false;

  $("micBtn").addEventListener("click", () => {
    try {
      recognition.start();
      $("micBtn").textContent = "🔴";
    } catch (error) {
      console.log("Microphone déjà actif.");
    }
  });

  recognition.onresult = event => {
    const transcript = event.results[0][0].transcript;

    messageInput.value +=
      (messageInput.value ? " " : "") + transcript;

    messageInput.dispatchEvent(new Event("input"));
  };

  recognition.onend = () => {
    $("micBtn").textContent = "🎙️";
  };

  recognition.onerror = () => {
    $("micBtn").textContent = "🎙️";
  };
} else if ($("micBtn")) {
  $("micBtn").addEventListener("click", () => {
    alert("Essaie avec Google Chrome pour utiliser la dictée vocale.");
  });
}

// Initialisation
hideLoading();

if (conversations.length > 0) {
  currentConversationId = conversations[0].id;
  renderHistory();
  renderMessages();
} else {
  newConversation();
}

}
