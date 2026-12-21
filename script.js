
const $ = id => document.getElementById(id);

let conversations = [];
try {
  conversations = JSON.parse(localStorage.getItem("orlon_chats") || "[]");
  if (!Array.isArray(conversations)) conversations = [];
} catch {
  conversations = [];
}

let currentId = null;
let studentEnabled = false;
let webEnabled = false;
let sending = false;
let recognition = null;

function save() {
  localStorage.setItem("orlon_chats", JSON.stringify(conversations));
}

function currentChat() {
  return conversations.find(c => c.id === currentId);
}

function newChat() {
  const chat = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title: "Nouvelle conversation",
    messages: []
  };

  conversations.unshift(chat);
  currentId = chat.id;
  save();
  renderHistory();
  renderMessages();
  closeSidebar();
  $("messageInput").focus();
}

function deleteChat(id) {
  conversations = conversations.filter(c => c.id !== id);

  if (currentId === id) {
    currentId = conversations[0]?.id || null;
  }

  if (!currentId) newChat();

  save();
  renderHistory();
  renderMessages();
}

function renderHistory() {
  const list = $("historyList");
  list.replaceChildren();

  conversations.forEach(chat => {
    const row = document.createElement("div");
    row.className =
      "history-item" + (chat.id === currentId ? " active" : "");

    const title = document.createElement("button");
    title.className = "history-title";
    title.textContent = "▤ " + chat.title;

    title.onclick = () => {
      currentId = chat.id;
      renderHistory();
      renderMessages();
      closeSidebar();
    };

    const del = document.createElement("button");
    del.className = "delete-chat";
    del.textContent = "×";
    del.title = "Supprimer";
    del.onclick = () => deleteChat(chat.id);

    row.append(title, del);
    list.append(row);
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function formatMarkdown(text) {
  let s = escapeHTML(text);
  const blocks = [];

  s = s.replace(/```([\s\S]*?)```/g, (_, code) => {
    blocks.push("<pre><code>" + code.trim() + "</code></pre>");
    return "%%CODE" + (blocks.length - 1) + "%%";
  });

  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*(.*?)\*/g, "<em>$1</em>");
  s = s.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  s = s.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  s = s.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  s = s.replace(/^\- (.*)$/gm, "• $1");
  s = s.replace(/\n/g, "<br>");

  return s.replace(/%%CODE(\d+)%%/g, (_, i) => blocks[Number(i)]);
}

function addMessage(role, content) {
  const chat = currentChat();
  if (!chat) return;

  chat.messages.push({ role, content });

  if (role === "user" && chat.title === "Nouvelle conversation") {
    chat.title = content.slice(0, 38);
  }

  save();
  renderHistory();
  renderMessages();
}

function renderMessages() {
  const chat = currentChat();
  const messages = $("messages");

  messages.replaceChildren();

  if (!chat || chat.messages.length === 0) {
    $("welcome").hidden = false;
    return;
  }

  $("welcome").hidden = true;

  chat.messages.forEach(message => {
    const item = document.createElement("article");
    item.className = "message " + message.role;

    const content = document.createElement("div");
    content.className = "message-content";
    content.innerHTML = formatMarkdown(message.content);

    item.append(content);

    if (message.role === "assistant") {
      const tools = document.createElement("div");
      tools.className = "message-tools";

      const copy = document.createElement("button");
      copy.textContent = "Copier";

      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(message.content);
          copy.textContent = "Copié ✓";
          setTimeout(() => copy.textContent = "Copier", 1500);
        } catch {
          alert("La copie n'est pas disponible.");
        }
      };

      const listen = document.createElement("button");
      listen.textContent = "🔊 Écouter";
      listen.onclick = () => speak(message.content);

      tools.append(copy, listen);
      item.append(tools);
    }

    messages.append(item);
  });

  $("chatArea").scrollTop = $("chatArea").scrollHeight;
}

function closeSidebar() {
  $("sidebar").classList.remove("open");
  $("overlay").classList.remove("show");
}

function showModal(id) {
  $(id).classList.remove("hidden");
}

function closeModals() {
  $("settingsModal").classList.add("hidden");
  $("plusModal").classList.add("hidden");
}

function speak(text) {
  if (!("speechSynthesis" in window)) {
    alert("La lecture vocale n'est pas disponible sur cet appareil.");
    return;
  }

  speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  speechSynthesis.speak(utterance);
}

function startVoiceInput() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("La dictée vocale n'est pas prise en charge. Essaie Chrome.");
    return;
  }

  if (recognition) {
    recognition.stop();
    recognition = null;
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "fr-FR";
  recognition.interimResults = true;
  recognition.continuous = false;

  $("voiceButton").textContent = "⏹";

  recognition.onresult = event => {
    let transcript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    $("messageInput").value = transcript;
    $("messageInput").dispatchEvent(new Event("input"));
  };

  recognition.onerror = () => {
    alert("Impossible de reconnaître ta voix. Vérifie l'autorisation du micro.");
  };

  recognition.onend = () => {
    recognition = null;
    $("voiceButton").textContent = "🎙";
  };

  recognition.start();
}

async function sendMessage(text) {
  if (sending || !text.trim()) return;

  if (!currentChat()) newChat();

  sending = true;
  $("sendButton").disabled = true;

  const chat = currentChat();

  addMessage("user", text);

  const history = chat.messages.slice(0, -1).slice(-20);

  const loading = document.createElement("div");
  loading.className = "message assistant";
  loading.textContent = "ORLON AI réfléchit...";

  $("messages").append(loading);
  $("welcome").hidden = true;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: text,
        history: history,
        studentMode: studentEnabled,
        webSearch: webEnabled
      })
    });

    const raw = await response.text();

    let data;

    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(
        "Réponse serveur invalide. Vérifie le déploiement Vercel."
      );
    }

    if (!response.ok) {
      throw new Error(data.error || "Erreur du serveur.");
    }

    // Le serveur renvoie "answer".
    // "reply" reste accepté pour compatibilité.
    const answer = data.answer || data.reply;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error(
        "Le serveur a répondu, mais le texte de la réponse est vide."
      );
    }

    loading.remove();
    addMessage("assistant", answer);

  } catch (error) {
    loading.remove();

    addMessage(
      "assistant",
      "Désolé, une erreur est survenue : " + error.message
    );

  } finally {
    sending = false;
    $("sendButton").disabled = false;
    $("messageInput").focus();
  }
}

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();

  const input = $("messageInput");
  const text = input.value.trim();

  if (!text) return;

  input.value = "";
  input.style.height = "auto";

  sendMessage(text);
});

$("messageInput").addEventListener("input", event => {
  event.target.style.height = "auto";
  event.target.style.height =
    Math.min(event.target.scrollHeight, 150) + "px";
});

$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("chatForm").requestSubmit();
  }
});

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

$("newChat").onclick = newChat;

$("openSidebar").onclick = () => {
  $("sidebar").classList.add("open");
  $("overlay").classList.add("show");
};

$("closeSidebar").onclick = closeSidebar;
$("overlay").onclick = closeSidebar;

$("studentMode").onclick = () => {
  studentEnabled = !studentEnabled;

  $("studentMode").classList.toggle("active", studentEnabled);

  $("studentMode").textContent =
    "🎓 Mode étudiant : " + (studentEnabled ? "ON" : "OFF");
};

$("webMode").onclick = () => {
  webEnabled = !webEnabled;

  $("webMode").classList.toggle("active", webEnabled);

  $("webMode").textContent =
    "🌐 Recherche : " + (webEnabled ? "ON" : "OFF");
};

$("voiceButton").onclick = startVoiceInput;

$("settingsButton").onclick = () => showModal("settingsModal");
$("topSettings").onclick = () => showModal("settingsModal");
$("plusButton").onclick = () => showModal("plusModal");

document.querySelectorAll(".close-modal").forEach(button => {
  button.onclick = closeModals;
});

$("saveSettings").onclick = () => {
  const theme = $("themeSelect").value;

  document.body.classList.toggle("dark", theme === "dark");

  localStorage.setItem("orlon_theme", theme);
  localStorage.setItem("orlon_name", $("nameInput").value);

  closeModals();
};

const savedTheme = localStorage.getItem("orlon_theme") || "light";

document.body.classList.toggle("dark", savedTheme === "dark");

$("themeSelect").value = savedTheme;
$("nameInput").value = localStorage.getItem("orlon_name") || "";

if (conversations.length) {
  currentId = conversations[0].id;
  renderHistory();
  renderMessages();
} else {
  newChat();
}
