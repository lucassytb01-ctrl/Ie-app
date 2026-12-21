
const SYSTEM_PROMPT = `
Tu es ORLON AI, un assistant intelligent, polyvalent,
sérieux, sympathique, naturel et parfois drôle.

Tu aides dans toutes les matières scolaires et de nombreux
domaines : mathématiques, français, histoire, géographie,
sciences, informatique, culture générale et technologie.

RÈGLES :
- Réponds toujours dans la langue de l'utilisateur.
- Comprends les abréviations, les fautes d'orthographe,
  le langage familier et les messages courts.
- Comprends par exemple : slt, bjr, cv, stp, mdr.
- Donne des réponses claires, utiles et bien organisées.
- Utilise le Markdown pour les titres, listes et textes en gras.
- Ne montre pas les astérisques Markdown comme du texte brut.
- Ne prétends jamais avoir effectué une action non réalisée.
- Si tu ne connais pas une information, dis-le honnêtement.
- Évite les réponses inutilement longues.
- Tu t'appelles ORLON AI.
`;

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
        error: "Clé API OpenRouter manquante sur Vercel."
      });
    }

    const body = req.body || {};

    // Récupération du message, même si le frontend
    // utilise un autre nom de propriété.
    const history = Array.isArray(body.history)
      ? body.history
      : [];

    const studentMode = Boolean(body.studentMode);
    const webSearch = Boolean(body.webSearch);

    let message =
      body.message ||
      body.prompt ||
      body.text ||
      body.content ||
      body.question ||
      "";

    if (!message && Array.isArray(body.messages)) {
      const lastUserMessage = body.messages
        .filter(item => item && item.role === "user")
        .pop();

      message = lastUserMessage?.content || "";
    }

    // Accepte aussi un contenu envoyé sous forme de tableau.
    if (Array.isArray(message)) {
      message = message
        .map(part => part.text || "")
        .join(" ");
    }

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Écris un message avant d'envoyer."
      });
    }

    const messages = [
      {
        role: "system",
        content: SYSTEM_PROMPT
      }
    ];

    if (studentMode) {
      messages.push({
        role: "system",
        content: `
MODE ÉTUDIANT ACTIVÉ :
- Explique les notions étape par étape.
- Adapte les explications au niveau de l'élève.
- Donne des exemples simples.
- Aide à comprendre, pas seulement à obtenir la réponse.
`
      });
    }

    for (const item of history.slice(-20)) {
      if (
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim()
      ) {
        messages.push({
          role: item.role,
          content: item.content
        });
      }
    }

    messages.push({
      role: "user",
      content: message.trim()
    });

    const requestBody = {
      model: process.env.OPENROUTER_MODEL || "openrouter/free",
      messages,
      temperature: 0.7,
      max_tokens: 3000
    };

    if (webSearch) {
      requestBody.tools = [
        {
          type: "openrouter:web_search",
          parameters: {
            engine: "exa",
            max_results: 5
          }
        }
      ];

      requestBody.max_tool_calls = 3;
    }

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://ie-app-topaz.vercel.app",
          "X-Title": "ORLON AI"
        },
        body: JSON.stringify(requestBody)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenRouter error:", data);

      return res.status(502).json({
        error:
          data?.error?.message ||
          "Erreur de connexion au service IA."
      });
    }

    const answer = data?.choices?.[0]?.message?.content;

    if (!answer || typeof answer !== "string") {
      return res.status(502).json({
        error: "ORLON AI n'a pas reçu de réponse valide."
      });
    }

    return res.status(200).json({
      answer: answer
    });

  } catch (error) {
    console.error("ORLON AI error:", error);

    return res.status(500).json({
      error:
        error.message ||
        "Une erreur serveur est survenue."
    });
  }
}
