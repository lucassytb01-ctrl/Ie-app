const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const messagesEl = document.getElementById("messages");
const welcomeEl = document.getElementById("welcome");
const statusEl = document.getElementById("status");
const statusText = document.getElementById("statusText");
const sendBtn = document.getElementById("sendBtn");
const historyList = document.getElementById("historyList");

let conversations = JSON.parse(localStorage.getItem("orlon_conversations") || "[]");
let currentConversationId = null;
let isSending = false;

function saveConversations() {
  localStorage.setItem("orlon_conversations", JSON.stringify(conversations));
}

function createConversation() {
  const conversation = {
    id: Date.now().toString(),
    title: "Nouvelle discussion",
    messages: []
  };

  conversations.unshift(conversation);
  currentConversationId = conversation.id;
  saveConversations();
  renderHistory();
  renderMessages();
}

function getCurrentConversation() {
  return conversations.find(c => c.id === currentConversationId);
}

function renderHistory() {
  historyList.innerHTML = "";

  conversations.forEach(conversation => {
    const button = document.createElement("button");
    button.className = "history-item" +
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

function renderMessages() {
  const conversation = getCurrentConversation();
  messagesEl.innerHTML = "";

  if (!conversation || conversation.messages.length === 0) {
    welcomeEl.hidden = false;
    return;
  }

  welcomeEl.hidden = true;

  conversation.messages.forEach(message => {
    addMessageToDOM(message.role, message.content, message.sources || [], false);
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

function renderMarkdown(text) {
  let safe = escapeHTML(text);

  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) =>
    `<pre><code>${code.trim()}</code></pre>`
  );

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
  safe = safe.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  safe = safe.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  safe = safe.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  safe = safe.replace(/^\s*[-*] (.*)$/gm, "• $1");
  safe = safe.replace(/\n/g, "<br>");

  return safe;
}

function addMessageToDOM(role, content, sources = [], save = true) {
  const wrapper = document.createElement("div");
  wrapper.className = `message ${role}`;

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = renderMarkdown(content);
  wrapper.appendChild(bubble);

  if (role === "assistant") {
    if (sources.length) {
      const sourceBox = document.createElement("div");
      sourceBox.className = "sources";

      const title = document.createElement("div");
      title.className = "sources-title";
      title.textContent = "Sources consultées";
      sourceBox.appendChild(title);

      sources.forEach(source => {
        if (!source.url) return;

        const link = document.createElement("a");
        link.className = "source-link";
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = source.title || source.url;
        sourceBox.appendChild(link);
      });

      wrapper.appendChild(sourceBox);
    }

    const tools = document.createElement("div");
    tools.className = "message-tools";

    const copyButton = document.createElement("button");
    copyButton.textContent = "Copier";
    copyButton.addEventListener("click", async () => {
      await navigator.clipboard.writeText(content);
      copyButton.textContent = "Copié !";
      setTimeout(() => copyButton.textContent = "Copier", 1500);
    });

    const speakButton = document.createElement("button");
    speakButton.textContent = "🔊 Écouter";
    speakButton.addEventListener("click", () => speakText(content));

    tools.append(copyButton, speakButton);
    wrapper.appendChild(tools);
  }

  messagesEl.appendChild(wrapper);

  if (save) {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}

function likelyNeedsSearch(text) {
  const query = text.toLowerCase();

  const keywords = [
    "quand", "date", "actualité", "aujourd'hui", "hier",
    "demain", "récent", "dernier", "dernière", "actuellement",
    "prix", "combien coûte", "météo", "résultat", "match",
    "qui est", "où se trouve", "a été créé", "est sorti",
    "sortie", "nouveau", "nouvelle", "2026", "2025",
    "2024", "2023", "fortnite", "actualité"
  ];

  return keywords.some(word => query.includes(word)) ||
    /\b(19|20)\d{2}\b/.test(query) ||
    query.includes("sur internet") ||
    query.includes("recherche");
}

function showStatus(searchLikely) {
  statusEl.hidden = false;
  statusText.textContent = searchLikely
    ? "ORLON AI vérifie les informations sur Internet…"
    : "ORLON AI prépare une réponse…";
}

function hideStatus() {
  statusEl.hidden = true;
}

function setBusy(busy) {
  isSending = busy;
  sendBtn.disabled = busy;
  messageInput.disabled = busy;
}

async function sendMessage(text) {
  if (isSending || !text.trim()) return;

  if (!currentConversationId) createConversation();

  const conversation = getCurrentConversation();
  const cleanText = text.trim();

  conversation.messages.push({
    role: "user",
    content: cleanText
  });

  if (conversation.messages.length === 1) {
    conversation.title = cleanText.slice(0, 35);
  }

  saveConversations();
  renderHistory();
  renderMessages();

  messageInput.value = "";
  messageInput.style.height = "auto";

  setBusy(true);
  showStatus(likelyNeedsSearch(cleanText));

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
        message: cleanText,
        history
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Une erreur est survenue sur le serveur.");
    }

    const answer = data.answer || data.reply;

    if (!answer) {
      throw new Error("ORLON AI n'a pas reçu de réponse.");
    }

    const sources = Array.isArray(data.sources) ? data.sources : [];

    conversation.messages.push({
      role: "assistant",
      content: answer,
      sources
    });

    saveConversations();
    renderMessages();

  } catch (error) {
    const errorMessage = "Désolé, une erreur est survenue : " + error.message;

    conversation.messages.push({
      role: "assistant",
      content: errorMessage
    });

    saveConversations();
    renderMessages();
  } finally {
    hideStatus();
    setBusy(false);
    messageInput.focus();
  }
}

chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(messageInput.value);
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 160) + "px";
});

document.querySelectorAll(".suggestion").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

document.getElementById("newChat").addEventListener("click", createConversation);
document.getElementById("newChatTop").addEventListener("click", createConversation);

const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");

document.getElementById("menuBtn").addEventListener("click", () => {
  sidebar.classList.toggle("open");
  overlay.classList.toggle("show");
});

function closeSidebar() {
  sidebar.classList.remove("open");
  overlay.classList.remove("show");
}

overlay.addEventListener("click", closeSidebar);

document.getElementById("plusBtn").addEventListener("click", () => {
  document.getElementById("plusModal").hidden = false;
});

document.getElementById("personalizeBtn").addEventListener("click", () => {
  document.getElementById("personalizeModal").hidden = false;
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    document.getElementById(button.dataset.close).hidden = true;
  });
});

document.getElementById("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  const dark = document.body.classList.contains("dark");
  localStorage.setItem("orlon_dark", dark ? "1" : "0");
  document.getElementById("themeToggle").textContent =
    dark ? "Passer en mode clair" : "Passer en mode sombre";
});

if (localStorage.getItem("orlon_dark") === "1") {
  document.body.classList.add("dark");
  document.getElementById("themeToggle").textContent = "Passer en mode clair";
}

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    alert("La lecture vocale n'est pas disponible sur ce navigateur.");
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  utterance.rate = 1;
  window.speechSynthesis.speak(utterance);
}

const micBtn = document.getElementById("micBtn");
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = "fr-FR";
  recognition.interimResults = false;

  micBtn.addEventListener("click", () => {
    recognition.start();
    micBtn.textContent = "🔴";
  });

  recognition.onresult = event => {
    messageInput.value += (messageInput.value ? " " : "") +
      event.results[0][0].transcript;
    messageInput.dispatchEvent(new Event("input"));
  };

  recognition.onend = () => {
    micBtn.textContent = "🎙";
  };

  recognition.onerror = () => {
    micBtn.textContent = "🎙";
  };
} else {
  micBtn.addEventListener("click", () => {
    alert("La dictée vocale n'est pas prise en charge par ce navigateur. Essaie avec Chrome.");
  });
}

if (conversations.length > 0) {
  currentConversationId = conversations[0].id;
  renderHistory();
  renderMessages();
} else {
  createConversation();
}put").value = localStorage.getItem("orlon_name") || "";

if (conversations.length) {
  currentId = conversations[0].id;
  renderHistory();
  renderMessages();
} else {
  newChat();
}
