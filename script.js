const messageInput = document.getElementById("message");
const sendBtn = document.getElementById("sendBtn");
const chat = document.getElementById("chat");
const welcome = document.getElementById("welcome");
const sidebar = document.getElementById("sidebar");
const overlay = document.getElementById("overlay");

const plusBtn = document.getElementById("plusBtn");
const attachMenu = document.getElementById("attachMenu");
const photoInput = document.getElementById("photoInput");
const fileInput = document.getElementById("fileInput");
const attachmentPreview = document.getElementById("attachmentPreview");

let history = [];
let attachments = [];
let busy = false;

const MAX_PHOTOS = 2;
const MAX_DOCUMENTS = 3;
const MAX_FILE_SIZE = 1024 * 1024;

function closeMenu() {
  sidebar.classList.remove("open");
  overlay.classList.remove("show");
}

document.getElementById("menuBtn").onclick = () => {
  sidebar.classList.toggle("open");
  overlay.classList.toggle("show");
};

overlay.onclick = closeMenu;

document.getElementById("newChat").onclick = newChat;
document.getElementById("newChatTop").onclick = newChat;

function newChat() {
  history = [];
  attachments = [];
  chat.innerHTML = "";
  welcome.style.display = "block";
  messageInput.value = "";
  attachMenu.classList.add("hidden");
  closeMenu();
  renderAttachments();
}

plusBtn.onclick = () => {
  attachMenu.classList.toggle("hidden");
};

document.getElementById("choosePhotos").onclick = () => {
  attachMenu.classList.add("hidden");
  photoInput.click();
};

document.getElementById("chooseFiles").onclick = () => {
  attachMenu.classList.add("hidden");
  fileInput.click();
};

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Lecture du fichier impossible."));

    reader.readAsDataURL(file);
  });
}

async function compressImage(file) {
  const image = new Image();
  const url = URL.createObjectURL(file);

  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });

    const maxSide = 1200;
    const scale = Math.min(
      1,
      maxSide / Math.max(image.width, image.height)
    );

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);

    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

photoInput.addEventListener("change", async () => {
  const files = Array.from(photoInput.files || []);
  photoInput.value = "";

  const existing = attachments.filter(item => item.isImage).length;

  if (existing + files.length > MAX_PHOTOS) {
    alert("Tu peux importer 2 photos maximum par message.");
    return;
  }

  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;

    try {
      const data = await compressImage(file);

      attachments.push({
        name: file.name,
        type: "image/jpeg",
        data,
        isImage: true
      });
    } catch {
      alert("Impossible de lire la photo " + file.name);
    }
  }

  renderAttachments();
});

fileInput.addEventListener("change", async () => {
  const files = Array.from(fileInput.files || []);
  fileInput.value = "";

  const existing = attachments.filter(item => !item.isImage).length;

  if (existing + files.length > MAX_DOCUMENTS) {
    alert("Tu peux importer 3 documents maximum par message.");
    return;
  }

  for (const file of files) {
    if (file.type.startsWith("image/")) {
      alert("Pour les photos, utilise le bouton Photos.");
      continue;
    }

    if (file.size > MAX_FILE_SIZE) {
      alert(file.name + " dépasse la limite de 1 Mo.");
      continue;
    }

    try {
      const data = await fileToDataURL(file);

      attachments.push({
        name: file.name,
        type: file.type || "application/octet-stream",
        data,
        isImage: false
      });
    } catch {
      alert("Impossible de lire " + file.name);
    }
  }

  renderAttachments();
});

function renderAttachments() {
  attachmentPreview.innerHTML = "";

  attachments.forEach((item, index) => {
    const chip = document.createElement("div");
    chip.className = "attachment-chip";

    const name = document.createElement("span");
    name.textContent = (item.isImage ? "🖼️ " : "📎 ") + item.name;

    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.setAttribute("aria-label", "Retirer le fichier");

    remove.onclick = () => {
      attachments.splice(index, 1);
      renderAttachments();
    };

    chip.append(name, remove);
    attachmentPreview.appendChild(chip);
  });
}

function escapeHTML(text) {
  return text.replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatMarkdown(text) {
  let safe = escapeHTML(text);
  const blocks = [];

  safe = safe.replace(/```([\s\S]*?)```/g, (_, code) => {
    const token = `BLOCKTOKEN${blocks.length}END`;
    blocks.push("<pre><code>" + code + "</code></pre>");
    return token;
  });

  safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");
  safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
  safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
  safe = safe.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  safe = safe.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  safe = safe.replace(/^# (.*)$/gm, "<h1>$1</h1>");
  safe = safe.replace(/^- (.*)$/gm, "• $1");
  safe = safe.replace(/\n/g, "<br>");

  blocks.forEach((block, index) => {
    safe = safe.replace(`BLOCKTOKEN${index}END`, block);
  });

  return safe;
}

function addMessage(role, text, images = []) {
  const div = document.createElement("div");
  div.className = "message " + role;

  if (role === "assistant") {
    div.innerHTML = formatMarkdown(text);
  } else {
    const content = document.createElement("div");
    content.textContent = text || "Pièces jointes";
    div.appendChild(content);

    images.forEach(image => {
      const img = document.createElement("img");
      img.src = image.data;
      img.alt = image.name;
      div.appendChild(img);
    });
  }

  chat.appendChild(div);
  div.scrollIntoView({ behavior: "smooth", block: "end" });

  return div;
}

async function sendMessage() {
  const text = messageInput.value.trim();

  if ((!text && attachments.length === 0) || busy) return;

  busy = true;
  sendBtn.disabled = true;
  plusBtn.disabled = true;

  welcome.style.display = "none";

  const currentAttachments = [...attachments];
  attachments = [];
  renderAttachments();

  const images = currentAttachments.filter(item => item.isImage);
  const documents = currentAttachments.filter(item => !item.isImage);

  const visibleText = text || "Analyse les pièces jointes.";
  addMessage("user", visibleText, images);

  messageInput.value = "";

  const loading = addMessage("assistant", "ORLON AI réfléchit...");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: history,
        text: visibleText,
        attachments: currentAttachments
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Erreur de connexion.");
    }

    loading.remove();

    const answer = data.reply || "Je n'ai pas réussi à répondre.";

    const contextText = [
      visibleText,
      data.contextText || ""
    ].filter(Boolean).join("\n\n");

    const userContent = images.length
      ? [
          { type: "text", text: contextText },
          ...images.map(image => ({
            type: "image_url",
            image_url: { url: image.data }
          }))
        ]
      : contextText;

    history.push({
      role: "user",
      content: userContent
    });

    history.push({
      role: "assistant",
      content: answer
    });

    addMessage("assistant", answer);

  } catch (error) {
    loading.textContent = "Erreur : " + error.message;
  } finally {
    busy = false;
    sendBtn.disabled = false;
    plusBtn.disabled = false;
    messageInput.focus();
  }
}

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    messageInput.value = button.dataset.prompt;
    sendMessage();
  });
});
