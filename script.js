
const $ = id => document.getElementById(id);

// ÉLÉMENTS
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

// HISTORIQUE
try {
  conversations = JSON.parse(
    localStorage.getItem("orlon_conversations") || "[]"
  );

  if (!Array.isArray(conversations)) conversations = [];
} catch {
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

function current() {
  return conversations.find(c => c.id === currentId);
}

// NOUVELLE DISCUSSION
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

// PROTECTION HTML
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[c]);
}

// FORMATAGE DES MESSAGES
function formatText(text) {
  let safe = escapeHTML(text);
  const blocks = [];

  safe = safe.replace(/```([\s\S]*?)```/g, (match, code) => {
    const index = blocks.length;
    blocks.push("<pre><code>" + code + "</code></pre>");
    return "%%CODEBLOCK" + index + "%%";
  });

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\n/g, "<br>");

  safe = safe.replace(/%%CODEBLOCK(\d+)%%/g, (match, index) => {
    return blocks[Number(index)] || "";
  });

  return safe;
}

// AFFICHER UN MESSAGE
function displayMessage(message) {
  if (!messages) return;

  const article = document.createElement("article");
  article.className = "message " + message.role;

  const bubble = document.createElement("div");
  bubble.className = "message-content";
  bubble.innerHTML = formatText(message.content);

  article.appendChild(bubble);

  if (message.role === "assistant") {
    const tools = document.createElement("div");
    tools.className = "message-actions";

    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copier";

    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copy.textContent = "Copié !";
      } catch {
        copy.textContent = "Impossible de copier";
      }
    };

    const listen = document.createElement("button");
    listen.type = "button";
    listen.textContent = "🔊 Écouter";
    listen.onclick = () => speak(message.content);

    tools.append(copy, listen);
    article.appendChild(tools);

    if (Array.isArray(message.sources) && message.sources.length) {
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

// AFFICHER LA CONVERSATION
function renderMessages() {
  if (!messages) return;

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

// HISTORIQUE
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

// INDICATEUR DE CHARGEMENT
function loading(active) {
  if (status) status.hidden = !active;

  if (statusText) {
    statusText.textContent = "✦ ORLON AI réfléchit...";
  }

  if (sendBtn) sendBtn.disabled = active;
}

// ENVOYER UN MESSAGE
async function sendMessage(raw) {
  const text = String(raw || "").trim();

  if (!text || sending) return;

  if (!input || !messages) {
    console.error("Éléments de conversation introuvables.");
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

  // AJOUT IMMÉDIAT DU MESSAGE UTILISATEUR
  chat.messages.push({
    role: "user",
    content: text
  });

  if (chat.messages.length === 1) {
    chat.title = text.slice(0, 38);
  }

  input.value = "";
  input.style.height = "auto";

  save();
  renderHistory();
  renderMessages();
  loading(true);

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        history: chat.messages.slice(-20).map(m => ({
          role: m.role,
          content: m.content
        }))
      })
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error("Le serveur n'a pas renvoyé une réponse valide.");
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

// FORMULAIRE D'ENVOI
if (chatForm) {
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(input ? input.value : "");
  });
}

// AGRANDIR LA ZONE DE TEXTE
if (input) {
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height =
      Math.min(input.scrollHeight, 150) + "px";
  });
}

// SUGGESTIONS
document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || button.textContent);
  });
});

// MENU LATÉRAL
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

// FENÊTRES
function openModal(id) {
  const modal = $(id);
  if (modal) modal.classList.add("active");
}

function closeModal(id) {
  const modal = $(id);
  if (modal) modal.classList.remove("active");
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

// THÈME
function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  document.body.classList.toggle("dark-mode", dark);

  localStorage.setItem("orlon_dark", dark ? "1" : "0");
}

const theme = $("themeToggle");

applyTheme(localStorage.getItem("orlon_dark") === "1");

if (theme) {
  theme.onclick = () => {
    applyTheme(!document.body.classList.contains("dark"));
  };
}

// LECTURE VOCALE
function speak(text) {
  if (!("speechSynthesis" in window)) return;

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = 1;

  speechSynthesis.speak(utterance);
}

// MICROPHONE
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

const mic = $("micBtn");
const micStatus = $("micStatus");

function micMessage(text) {
  if (micStatus) micStatus.textContent = text;
}

if (mic && SpeechRecognition && input) {
  const rec = new SpeechRecognition();

  rec.lang = "fr-FR";
  rec.continuous = false;
  rec.interimResults = false;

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
    const transcript = event.results[0][0].transcript;

    input.value = (
      input.value.trim() + " " + transcript
    ).trim();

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
  mic.onclick = () => {
    micMessage("Essaie avec Google Chrome pour la dictée vocale.");
  };
}

// DÉMARRAGE
if (conversations.length > 0) {
  currentId = conversations[0].id;
} else {
  newChat();
}

renderHistory();
renderMessages();
loading(false);
cBtn")) {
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
