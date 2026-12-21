
const $ = id => document.getElementById(id);

const chatForm = $("chatForm");
const messageInput = $("messageInput");
const messagesEl = $("messages");
const welcomeEl = $("welcome");
const statusEl = $("status");
const statusText = $("statusText");
const sendBtn = $("sendBtn");
const historyList = $("historyList");

let conversations = [];
let currentConversationId = null;
let isSending = false;

// Vérification des éléments essentiels
if (!chatForm || !messageInput || !messagesEl || !sendBtn) {
  console.error("ORLON AI : un élément HTML essentiel est introuvable.");
} else {

// Historique
try {
  conversations = JSON.parse(
    localStorage.getItem("orlon_conversations") || "[]"
  );
  if (!Array.isArray(conversations)) conversations = [];
} catch {
  conversations = [];
}

function save() {
  localStorage.setItem(
    "orlon_conversations",
    JSON.stringify(conversations)
  );
}

function currentConversation() {
  return conversations.find(
    item => item.id === currentConversationId
  );
}

function newConversation() {
  const conversation = {
    id: Date.now().toString(),
    title: "Nouvelle discussion",
    messages: []
  };

  conversations.unshift(conversation);
  currentConversationId = conversation.id;

  save();
  renderHistory();
  renderMessages();

  closeSidebar();
  messageInput.focus();
}

function renderHistory() {
  if (!historyList) return;

  historyList.innerHTML = "";

  conversations.forEach(conversation => {
    const button = document.createElement("button");

    button.className =
      "history-item" +
      (conversation.id === currentConversationId ? " active" : "");

    button.textContent = conversation.title;

    button.addEventListener("click", () => {
      currentConversationId = conversation.id;
      renderHistory();
      renderMessages();
      closeSidebar();
    });

    historyList.appendChild(button);
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

function markdownToHTML(text) {
  let safe = escapeHTML(text);
  const codeBlocks = [];

  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) => {
    const index = codeBlocks.length;
    codeBlocks.push(`<pre><code>${code.trim()}</code></pre>`);
    return `@@CODEBLOCK${index}@@`;
  });

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
  safe = safe.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  safe = safe.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  safe = safe.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  safe = safe.replace(/^\s*[-*] (.*)$/gm, "• $1");
  safe = safe.replace(/\n/g, "<br>");

  safe = safe.replace(/@@CODEBLOCK(\d+)@@/g, (_, index) => {
    return codeBlocks[Number(index)] || "";
  });

  return safe;
}

// Affichage des messages
function renderMessages() {
  const conversation = currentConversation();

  messagesEl.innerHTML = "";

  if (!conversation || conversation.messages.length === 0) {
    welcomeEl.hidden = false;
    return;
  }

  welcomeEl.hidden = true;

  conversation.messages.forEach(message => {
    displayMessage(message, false);
  });

  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function displayMessage(message, scroll = true) {
  const wrapper = document.createElement("article");
  wrapper.className = `message ${message.role}`;

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = markdownToHTML(message.content);

  wrapper.appendChild(bubble);

  if (message.role === "assistant") {
    if (message.searched) {
      const badge = document.createElement("div");
      badge.className = "search-badge";
      badge.textContent = "🌐 Recherche Internet effectuée";
      wrapper.appendChild(badge);
    }

    if (Array.isArray(message.sources) && message.sources.length) {
      const sourceBox = document.createElement("div");
      sourceBox.className = "sources";

      const title = document.createElement("div");
      title.className = "sources-title";
      title.textContent = "Sources consultées";

      sourceBox.appendChild(title);

      message.sources.forEach(source => {
        if (!source.url) return;

        try {
          const url = new URL(source.url);

          if (!["http:", "https:"].includes(url.protocol)) return;

          const link = document.createElement("a");
          link.className = "source-link";
          link.href = url.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = source.title || url.hostname;

          sourceBox.appendChild(link);
        } catch {
          // URL invalide ignorée
        }
      });

      wrapper.appendChild(sourceBox);
    }

    const tools = document.createElement("div");
    tools.className = "message-tools";

    const copy = document.createElement("button");
    copy.textContent = "Copier";

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(message.content);
        copy.textContent = "Copié !";
        setTimeout(() => copy.textContent = "Copier", 1500);
      } catch {
        copy.textContent = "Copie impossible";
      }
    });

    const listen = document.createElement("button");
    listen.textContent = "🔊 Écouter";
    listen.addEventListener("click", () => speak(message.content));

    tools.append(copy, listen);
    wrapper.appendChild(tools);
  }

  messagesEl.appendChild(wrapper);

  if (scroll) {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}

// Indicateur de chargement
function showLoading() {
  if (statusText) {
    statusText.textContent =
      "ORLON AI analyse ta question et recherche si nécessaire…";
  }

  if (statusEl) statusEl.hidden = false;
  sendBtn.disabled = true;
}

function hideLoading() {
  if (statusEl) statusEl.hidden = true;
  sendBtn.disabled = false;
}

// ENVOI DU MESSAGE
async function sendMessage(rawText) {
  const text = String(rawText || "").trim();

  if (!text || isSending) return;

  isSending = true;
  sendBtn.disabled = true;

  if (!currentConversationId) {
    const conversation = {
      id: Date.now().toString(),
      title: "Nouvelle discussion",
      messages: []
    };

    conversations.unshift(conversation);
    currentConversationId = conversation.id;
  }

  const conversation = currentConversation();

  if (!conversation) {
    isSending = false;
    hideLoading();
    return;
  }

  // Afficher immédiatement le message utilisateur
  conversation.messages.push({
    role: "user",
    content: text
  });

  if (conversation.messages.length === 1) {
    conversation.title = text.slice(0, 38);
  }

  messageInput.value = "";
  messageInput.style.height = "auto";

  save();
  renderHistory();
  renderMessages();

  messageInput.disabled = true;
  showLoading();

  try {
    const history = conversation.messages
      .slice(-20)
      .map(item => ({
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
        history
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.error || `Erreur serveur (${response.status}).`
      );
    }

    const answer = data.answer || data.reply;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error("ORLON AI n'a pas reçu de réponse.");
    }

    conversation.messages.push({
      role: "assistant",
      content: answer,
      sources: Array.isArray(data.sources) ? data.sources : [],
      searched: data.searched === true
    });

  } catch (error) {
    console.error("Erreur ORLON AI :", error);

    conversation.messages.push({
      role: "assistant",
      content:
        "Désolé, une erreur est survenue : " +
        (error.message || "Erreur inconnue.")
    });

  } finally {
    save();
    renderMessages();
    renderHistory();

    isSending = false;
    messageInput.disabled = false;
    hideLoading();
    messageInput.focus();
  }
}

// Bouton Envoyer et touche Entrée
chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(messageInput.value);
});

// Sécurité si le bouton n'est pas configuré comme bouton submit
sendBtn.addEventListener("click", event => {
  event.preventDefault();
  sendMessage(messageInput.value);
});

// Redimensionnement de la zone de texte
messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height =
    Math.min(messageInput.scrollHeight, 150) + "px";
});

// Suggestions
document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt || button.textContent);
  });
});

// Nouvelle discussion
if ($("newChat")) {
  $("newChat").addEventListener("click", newConversation);
}

if ($("newChatTop")) {
  $("newChatTop").addEventListener("click", newConversation);
}

// Menu latéral
function openSidebar() {
  $("sidebar")?.classList.add("open");
  $("overlay")?.classList.add("show");
}

function closeSidebar() {
  $("sidebar")?.classList.remove("open");
  $("overlay")?.classList.remove("show");
}

$("menuBtn")?.addEventListener("click", () => {
  if ($("sidebar")?.classList.contains("open")) {
    closeSidebar();
  } else {
    openSidebar();
  }
});

$("overlay")?.addEventListener("click", closeSidebar);

// Modales
$("plusBtn")?.addEventListener("click", () => {
  $("plusModal").hidden = false;
  closeSidebar();
});

$("personalizeBtn")?.addEventListener("click", () => {
  $("personalizeModal").hidden = false;
  closeSidebar();
});

document.querySelectorAll("[data-close]").forEach(button => {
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
