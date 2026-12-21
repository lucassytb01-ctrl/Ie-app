
const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const messages = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const statusBox = document.getElementById("status");
const statusText = document.getElementById("statusText");
const sendBtn = document.getElementById("sendBtn");
const historyList = document.getElementById("historyList");

const micBtn = document.getElementById("micBtn");
const micStatus = document.getElementById("micStatus");

let conversations = JSON.parse(localStorage.getItem("orlon_conversations") || "[]");
let currentConversation = [];
let isSending = false;
let recognition = null;
let isListening = false;

function saveConversations() {
  localStorage.setItem("orlon_conversations", JSON.stringify(conversations));
}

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

  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\n/g, "<br>");

  return safe;
}

function displayMessage(role, text, sources = []) {
  const message = document.createElement("div");
  message.className = "message " + role;

  const content = document.createElement("div");
  content.className = "message-content";
  content.innerHTML = formatText(text);

  message.appendChild(content);

  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.textContent = "Copier";
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copié !";
        setTimeout(() => copyBtn.textContent = "Copier", 1500);
      } catch {
        copyBtn.textContent = "Impossible de copier";
      }
    };

    const speakBtn = document.createElement("button");
    speakBtn.type = "button";
    speakBtn.textContent = "Lire";
    speakBtn.onclick = () => {
      if (!("speechSynthesis" in window)) return;
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "fr-FR";
      speechSynthesis.speak(utterance);
    };

    actions.appendChild(copyBtn);
    actions.appendChild(speakBtn);
    message.appendChild(actions);

    if (sources.length) {
      const sourceBox = document.createElement("div");
      sourceBox.className = "sources";
      sourceBox.innerHTML = "<strong>Sources :</strong>";

      sources.forEach(source => {
        if (!source.url) return;

        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || source.url;
        sourceBox.appendChild(link);
      });

      message.appendChild(sourceBox);
    }
  }

  messages.appendChild(message);
  messages.scrollTop = messages.scrollHeight;
}

function renderHistory() {
  if (!historyList) return;

  historyList.innerHTML = "";

  conversations.forEach((conversation, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-item";
    button.textContent = conversation.title || "Nouvelle discussion";

    button.onclick = () => {
      currentConversation = conversation.messages || [];
      renderMessages();
      closeSidebar();
    };

    historyList.appendChild(button);
  });
}

function renderMessages() {
  messages.innerHTML = "";

  if (welcome) {
    welcome.style.display = currentConversation.length ? "none" : "block";
  }

  currentConversation.forEach(item => {
    displayMessage(item.role, item.content);
  });
}

function newConversation() {
  currentConversation = [];
  messages.innerHTML = "";

  if (welcome) welcome.style.display = "block";

  if (messageInput) messageInput.value = "";

  if (speechSynthesis) speechSynthesis.cancel();

  closeSidebar();
}

function showLoading(text = "ORLON AI réfléchit...") {
  if (statusBox) statusBox.hidden = false;
  if (statusText) statusText.textContent = text;
}

function hideLoading() {
  if (statusBox) statusBox.hidden = true;
}

async function sendMessage(text) {
  text = text.trim();

  if (!text || isSending) return;

  isSending = true;

  currentConversation.push({
    role: "user",
    content: text
  });

  if (welcome) welcome.style.display = "none";

  displayMessage("user", text);

  messageInput.value = "";
  messageInput.style.height = "auto";

  if (sendBtn) sendBtn.disabled = true;

  showLoading("✦ ORLON AI réfléchit...");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        history: currentConversation.slice(-20)
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || data.message || "Erreur du serveur.");
    }

    const answer = data.answer || data.reply;

    if (!answer) {
      throw new Error("ORLON AI n'a pas reçu de réponse.");
    }

    currentConversation.push({
      role: "assistant",
      content: answer
    });

    displayMessage("assistant", answer, data.sources || []);

    if (!conversations.length || conversations[conversations.length - 1].messages !== currentConversation) {
      conversations.push({
        title: text.substring(0, 40),
        messages: currentConversation
      });
    } else {
      conversations[conversations.length - 1].messages = currentConversation;
    }

    saveConversations();
    renderHistory();

  } catch (error) {
    displayMessage(
      "assistant",
      "Désolé, une erreur est survenue : " + error.message
    );
  } finally {
    hideLoading();
    isSending = false;
    if (sendBtn) sendBtn.disabled = false;
    messageInput.focus();
  }
}

if (chatForm) {
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });
}

if (messageInput) {
  messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = messageInput.scrollHeight + "px";
  });
}

// SUGGESTIONS
document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    const prompt = button.dataset.prompt || button.textContent.trim();
    sendMessage(prompt);
  });
});

// SIDEBAR
const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");

function openSidebar() {
  if (sidebar) sidebar.classList.add("open");
  if (overlay) overlay.classList.add("show");
}

function closeSidebar() {
  if (sidebar) sidebar.classList.remove("open");
  if (overlay) overlay.classList.remove("show");
}

document.getElementById("menuBtn")?.addEventListener("click", openSidebar);
overlay?.addEventListener("click", closeSidebar);

document.getElementById("newChat")?.addEventListener("click", newConversation);
document.getElementById("newChatTop")?.addEventListener("click", newConversation);

// PERSONALISATION
const personalizeModal = document.getElementById("personalizeModal");
const plusModal = document.getElementById("plusModal");

document.getElementById("personalizeBtn")?.addEventListener("click", () => {
  if (personalizeModal) personalizeModal.hidden = false;
});

document.getElementById("plusBtn")?.addEventListener("click", () => {
  if (plusModal) plusModal.hidden = false;
});

document.querySelectorAll("[data-close-modal]").forEach(button => {
  button.addEventListener("click", () => {
    if (personalizeModal) personalizeModal.hidden = true;
    if (plusModal) plusModal.hidden = true;
  });
});

const themeToggle = document.getElementById("themeToggle");

if (themeToggle) {
  themeToggle.checked = localStorage.getItem("orlon_dark") === "true";

  document.body.classList.toggle("dark-mode", themeToggle.checked);

  themeToggle.addEventListener("change", () => {
    document.body.classList.toggle("dark-mode", themeToggle.checked);
    localStorage.setItem("orlon_dark", themeToggle.checked);
  });
}

// MICROPHONE
function showMicMessage(message) {
  if (micStatus) micStatus.textContent = message;
}

function stopListening() {
  isListening = false;

  if (micBtn) {
    micBtn.classList.remove("listening");
    micBtn.textContent = "🎙️";
  }
}

async function startVoice() {
  if (isListening) {
    if (recognition) recognition.stop();
    stopListening();
    showMicMessage("");
    return;
  }

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showMicMessage("La dictée vocale n'est pas disponible dans ce navigateur. Essaie Chrome.");
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    showMicMessage("L'accès au microphone n'est pas disponible ici.");
    return;
  }

  try {
    showMicMessage("Demande d'autorisation du microphone...");

    // Demande l'autorisation du microphone
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    // Libère immédiatement le microphone.
    stream.getTracks().forEach(track => track.stop());

    recognition = new SpeechRecognition();
    recognition.lang = "fr-FR";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      if (micBtn) {
        micBtn.classList.add("listening");
        micBtn.textContent = "🔴";
      }
      showMicMessage("Je t'écoute... Parle maintenant !");
    };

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
