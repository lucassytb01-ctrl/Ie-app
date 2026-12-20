
const messagesElement = document.getElementById("messages");
const promptInput = document.getElementById("prompt");
const sendButton = document.getElementById("sendButton");
const welcome = document.getElementById("welcome");
const historyElement = document.getElementById("history");

let conversations = JSON.parse(
  localStorage.getItem("orlon_conversations") || "[]"
);

let currentId = null;
let busy = false;

function save() {
  localStorage.setItem(
    "orlon_conversations",
    JSON.stringify(conversations)
  );
}

function newChat() {
  currentId = Date.now().toString();
  conversations.unshift({
    id: currentId,
    title: "Nouvelle conversation",
    messages: []
  });

  save();
  renderHistory();
  renderMessages();
}

function currentChat() {
  return conversations.find(c => c.id === currentId);
}

function renderHistory() {
  historyElement.replaceChildren();

  conversations.forEach(chat => {
    const button = document.createElement("button");
    button.textContent = "💬 " + chat.title;
    button.addEventListener("click", () => {
      currentId = chat.id;
      renderMessages();
      document.getElementById("sidebar").classList.remove("open");
    });
    historyElement.appendChild(button);
  });
}

function addMessage(role, content) {
  const wrapper = document.createElement("div");
  wrapper.className = "message " + role;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "U" : "O";

  const body = document.createElement("div");

  const name = document.createElement("div");
  name.className = "message-name";
  name.textContent = role === "user" ? "VOUS" : "ORLON AI";

  const text = document.createElement("div");
  text.className = "message-content";
  text.textContent = content;

  body.append(name, text);
  wrapper.append(avatar, body);
  messagesElement.appendChild(wrapper);

  return text;
}

function renderMessages() {
  messagesElement.replaceChildren();

  const chat = currentChat();
  const hasMessages = chat && chat.messages.length > 0;

  welcome.style.display = hasMessages ? "none" : "block";

  if (!chat) return;

  chat.messages.forEach(message => {
    addMessage(message.role === "assistant" ? "assistant" : "user",
      message.content);
  });

  scrollBottom();
}

function scrollBottom() {
  const area = document.getElementById("conversation");
  area.scrollTop = area.scrollHeight;
}

async function sendMessage() {
  const text = promptInput.value.trim();

  if (!text || busy) return;

  if (!currentChat()) newChat();

  const chat = currentChat();

  if (chat.messages.length >= 40) {
    alert("Cette conversation est trop longue. Crée une nouvelle discussion.");
    return;
  }

  busy = true;
  sendButton.disabled = true;
  promptInput.value = "";
  promptInput.style.height = "42px";

  chat.messages.push({
    role: "user",
    content: text
  });

  if (chat.messages.length === 1) {
    chat.title = text.slice(0, 35);
    renderHistory();
  }

  welcome.style.display = "none";
  addMessage("user", text);

  const responseElement = addMessage("assistant", "ORLON réfléchit...");

  scrollBottom();

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: chat.messages.slice(-20)
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Erreur du serveur.");
    }

    if (!data.reply) {
      throw new Error("Le modèle n'a pas fourni de réponse.");
    }

    responseElement.textContent = data.reply;

    chat.messages.push({
      role: "assistant",
      content: data.reply
    });

    save();

  } catch (error) {
    responseElement.textContent =
      "Une erreur est survenue : " + error.message;
    responseElement.classList.add("error");
  }

  busy = false;
  sendButton.disabled = false;
  promptInput.focus();
  scrollBottom();
}

sendButton.addEventListener("click", sendMessage);

promptInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

promptInput.addEventListener("input", () => {
  promptInput.style.height = "42px";
  promptInput.style.height =
    Math.min(promptInput.scrollHeight, 150) + "px";
});

document.getElementById("newChat").addEventListener("click", () => {
  newChat();
  document.getElementById("sidebar").classList.remove("open");
});

document.getElementById("menuButton").addEventListener("click", () => {
  document.getElementById("sidebar").classList.add("open");
});

document.getElementById("closeMenu").addEventListener("click", () => {
  document.getElementById("sidebar").classList.remove("open");
});

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    promptInput.value = button.dataset.prompt;
    sendMessage();
  });
});

renderHistory();

if (conversations.length > 0) {
  currentId = conversations[0].id;
  renderMessages();
} else {
  welcome.style.display = "block";
}
