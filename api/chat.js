
import mammoth from "mammoth";
import * as XLSX from "xlsx";

const SYSTEM_PROMPT = `
Tu es ORLON AI, un assistant intelligent, polyvalent,
sérieux, sympathique, naturel et parfois drôle.

DOMAINES :
Tu aides dans toutes les matières scolaires et de nombreux domaines :
mathématiques, français, histoire, géographie, sciences,
informatique, technologie, économie, philosophie et autres.

LANGUES :
Tu comprends et parles de nombreuses langues.
Réponds toujours dans la langue utilisée par l'utilisateur.
Adapte-toi immédiatement s'il change de langue.

ABRÉVIATIONS :
Comprends le langage SMS, les fautes, les mots raccourcis
et les expressions familières.

Exemples :
Slt = Salut
Cv = Ça va
Mrc = Merci
Tkt = Ne t'inquiète pas
Stp = S'il te plaît
Pk = Pourquoi
Jpp = Je n'en peux plus
Mdr = Mort de rire
Wsh = Wesh
G faim = J'ai faim
Chui = Je suis
C koi = C'est quoi

Interprète les abréviations selon le contexte.
Ne demande pas de reformulation si le sens est clair.

PHOTOS ET DOCUMENTS :
Analyse les images envoyées lorsque le modèle le permet.
Décris ce que tu vois et réponds aux questions.
Analyse les documents dont le contenu est fourni.

MÉTHODE :
- Explique les mathématiques étape par étape.
- Aide à comprendre les cours et exercices.
- Donne du code clair et complet.
- N'invente pas de faits.
- Reconnais tes limites et tes incertitudes.
- Utilise le contexte de la conversation.

FORMAT :
Utilise correctement le Markdown.
Ne montre pas inutilement les symboles Markdown bruts.

Tu es ORLON AI. Sois utile, honnête et respectueux.
`;

const MAX_DOCUMENT_SIZE = 1024 * 1024;
const MAX_DOCUMENTS = 3;
const MAX_IMAGES = 2;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function decodeDataURL(data) {
  if (typeof data !== "string") {
    throw new Error("Fichier invalide.");
  }

  const match = data.match(
    /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/
  );

  if (!match) {
    throw new Error("Format de fichier invalide.");
  }

  return {
    mime: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], "base64")
  };
}

function getExtension(name) {
  return String(name || "")
    .split(".")
    .pop()
    .toLowerCase();
}

function cleanText(value) {
  return String(value || "")
    .replace(/\u0000/g, "")
    .slice(0, 100000);
}

async function extractDocument(attachment) {
  const { buffer } = decodeDataURL(attachment.data);

  if (buffer.length > MAX_DOCUMENT_SIZE) {
    throw new Error(
      "Un document dépasse la limite de 1 Mo."
    );
  }

  const extension = getExtension(attachment.name);

  if (
    ["txt", "md", "csv", "json", "xml"].includes(extension)
  ) {
    return cleanText(buffer.toString("utf8"));
  }

  if (extension === "pdf") {
    const pdfModule = await import("pdf-parse");
    const pdfParse = pdfModule.default;
    const result = await pdfParse(buffer);

    return cleanText(result.text);
  }

  if (extension === "docx") {
    const result = await mammoth.extractRawText({ buffer });

    return cleanText(result.value);
  }

  if (["xlsx", "xls"].includes(extension)) {
    const workbook = XLSX.read(buffer, {
      type: "buffer"
    });

    const sheets = workbook.SheetNames.map(sheetName => {
      const sheet = workbook.Sheets[sheetName];

      return (
        "Feuille : " +
        sheetName +
        "\n" +
        XLSX.utils.sheet_to_csv(sheet)
      );
    });

    return cleanText(sheets.join("\n\n"));
  }

  if (["html", "htm"].includes(extension)) {
    return cleanText(
      buffer.toString("utf8")
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]*>/g, " ")
    );
  }

  if (extension === "rtf") {
    return cleanText(
      buffer.toString("utf8")
        .replace(/\\par[d]?/g, "\n")
        .replace(/\\'[0-9a-f]{2}/gi, " ")
        .replace(/\\[a-z]+-?\d* ?/gi, "")
        .replace(/[{}]/g, "")
    );
  }

  throw new Error(
    "Format non pris en charge : " + extension
  );
}

function validateHistory(messages) {
  if (!Array.isArray(messages)) {
    throw new Error("Historique invalide.");
  }

  return messages
    .filter(message => {
      return (
        message &&
        ["user", "assistant"].includes(message.role) &&
        (
          typeof message.content === "string" ||
          Array.isArray(message.content)
        )
      );
    })
    .slice(-30);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  try {
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Clé API manquante dans Vercel."
      });
    }

    const {
      messages = [],
      text = "",
      attachments = []
    } = req.body || {};

    const cleanHistory = validateHistory(messages);

    if (
      typeof text !== "string" ||
      text.length > 20000
    ) {
      return res.status(400).json({
        error: "Message invalide ou trop long."
      });
    }

    if (
      !Array.isArray(attachments) ||
      attachments.length > 5
    ) {
      return res.status(400).json({
        error: "Nombre de pièces jointes invalide."
      });
    }

    const images = attachments.filter(
      item => item && item.isImage === true
    );

    const documents = attachments.filter(
      item => item && item.isImage !== true
    );

    if (images.length > MAX_IMAGES) {
      return res.status(400).json({
        error: "Deux photos maximum sont autorisées."
      });
    }

    if (documents.length > MAX_DOCUMENTS) {
      return res.status(400).json({
        error: "Trois documents maximum sont autorisés."
      });
    }

    let documentText = "";

    for (const document of documents) {
      const extracted = await extractDocument(document);

      documentText +=
        "\n\n--- DOCUMENT : " +
        String(document.name || "Document").slice(0, 150) +
        " ---\n" +
        extracted;
    }

    let totalImageBytes = 0;
    const imageContent = [];

    for (const image of images) {
      const decoded = decodeDataURL(image.data);

      if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(decoded.mime)) {
        throw new Error("Format de photo non pris en charge.");
      }

      totalImageBytes += decoded.buffer.length;

      imageContent.push({
        type: "image_url",
        image_url: {
          url: image.data
        }
      });
    }

    if (totalImageBytes > MAX_IMAGE_BYTES) {
      throw new Error(
        "Les photos sont trop volumineuses."
      );
    }

    const fullText = [
      text || "Analyse les pièces jointes.",
      documentText
        ? "\n\nContenu extrait des documents :\n" +
          documentText
        : ""
    ].join("");

    const userContent = imageContent.length > 0
      ? [
          {
            type: "text",
            text: fullText
          },
          ...imageContent
        ]
      : fullText;

    const apiMessages = [
      {
        role: "system",
        content: SYSTEM_PROMPT
      },
      ...cleanHistory,
      {
        role: "user",
        content: userContent
      }
    ];

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "ORLON AI"
        },
        body: JSON.stringify({
          model: "openrouter/free",
          messages: apiMessages
        })
      }
    );

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      console.error(
        "Réponse OpenRouter non JSON :",
        responseText.slice(0, 1000)
      );

      return res.status(502).json({
        error: "Le fournisseur IA a renvoyé une réponse invalide. Réessaie dans quelques instants."
      });
    }

    if (!response.ok) {
      console.error("OpenRouter error:", data);

      return res.status(502).json({
        error:
          data?.error?.message ||
          "Le fournisseur IA a rencontré une erreur."
      });
    }

    const reply = data.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({
        error: "Le modèle IA n'a pas fourni de réponse."
      });
    }

    return res.status(200).json({
      reply: reply.trim(),
      contextText: documentText
    });

  } catch (error) {
    console.error("ORLON AI error:", error);

    return res.status(400).json({
      error: error.message ||
        "Une erreur est survenue."
    });
  }
}
