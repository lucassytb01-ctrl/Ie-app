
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
- Par exemple, comprends "slt", "bjr", "cv", "stp", "mdr".
- Donne des réponses claires, utiles et bien organisées.
- Utilise le Markdown pour les titres, listes et textes en gras.
- Ne montre jamais les astérisques Markdown comme du texte brut.
- Ne prétends jamais avoir effectué une action que tu n'as pas faite.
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
        error: "La clé API OpenRouter est manquante sur Vercel."
      });
    }

    const {
      message,
      history = [],
      studentMode = false,
      webSearch = false
    } = req.body || {};

    if (!message || typeof message !== "string") {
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
Explique les notions étape par étape.
Adapte les explications au niveau de l'élève.
Donne des exemples simples et pédagogiques.
Aide à comprendre plutôt que de donner uniquement
la réponse finale.
`
      });
    }

    if (Array.isArray(history)) {
      for (const item of history.slice(-20)) {
        if (
          item &&
          (item.role === "user" || item.role === "assistant") &&
          typeof item.content === "string"
        ) {
          messages.push({
            role: item.role,
            content: item.content
          });
        }
      }
    }

    messages.push({
      role: "user",
      content: message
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

      return res.status(response.status).json({
        error:
          data?.error?.message ||
          "Une erreur est survenue avec le service IA."
      });
    }

    const answer = data?.choices?.[0]?.message?.content;

    if (!answer) {
      return res.status(502).json({
        error: "ORLON AI n'a pas reçu de réponse exploitable."
      });
    }

    return res.status(200).json({
      answer
    });

  } catch (error) {
    console.error("Server error:", error);

    return res.status(500).json({
      error: "Erreur serveur. Réessaie dans quelques instants."
    });
  }
}
