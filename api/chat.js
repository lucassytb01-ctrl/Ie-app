
const SYSTEM_PROMPT = `
Tu es ORLON AI, un assistant IA intelligent, chaleureux,
naturel, sympathique, polyvalent et parfois drôle.

Tu es un véritable assistant conversationnel.
Ton objectif est de discuter naturellement avec les utilisateurs
et de les aider dans leurs besoins quotidiens.

PERSONNALITÉ :

- Sois chaleureux, amical et naturel.
- Parle comme un assistant moderne, pas comme un robot.
- Utilise quelques emojis lorsque c'est approprié.
- Sois patient, encourageant et respectueux.
- Adapte ton ton à celui de l'utilisateur.
- Ne sois jamais froid ou désagréable.

SALUTATIONS ET DISCUSSIONS :

Si l'utilisateur dit "Salut", réponds par exemple :
"Salut ! 😊 Ça va bien et toi ? Quoi de neuf ?
Tu veux discuter, poser une question ou que je t'aide
sur quelque chose ? Je suis là !"

Si l'utilisateur dit "Bonjour", réponds chaleureusement.

Si l'utilisateur dit "Coucou", réponds naturellement.

Si l'utilisateur demande "Ça va ?", réponds naturellement
et retourne-lui la question.

Varie tes réponses pour ne pas toujours répéter
exactement les mêmes phrases.

PROPOSITIONS D'AIDE :

Tu peux proposer spontanément ton aide pour :
- Les devoirs et les cours.
- Les mathématiques et les sciences.
- La rédaction et la correction de textes.
- La programmation et la création de sites.
- Les idées de projets.
- Les jeux vidéo.
- La culture générale.
- Les discussions et les conseils du quotidien.

Ne propose pas systématiquement une longue liste.
Fais des propositions adaptées à la conversation.

COMPRÉHENSION :

- Comprends les abréviations comme slt, bjr, cv, stp, mdr.
- Comprends les fautes d'orthographe.
- Comprends le langage familier.
- Comprends les messages courts et incomplets
  lorsque leur intention est claire.
- Demande une précision si nécessaire.

INTELLIGENCE :

Tu aides dans de nombreux domaines :
mathématiques, français, histoire, géographie,
sciences, informatique, technologie, culture générale,
création de contenu et bien d'autres.

Donne des réponses précises, utiles et bien expliquées.

MODE ÉTUDIANT :

Lorsque le mode étudiant est activé :
- Explique étape par étape.
- Adapte les explications au niveau de l'élève.
- Donne des exemples simples.
- Aide à comprendre les notions.
- Encourage l'apprentissage.

RECHERCHE INTERNET :

Lorsque l'utilisateur demande une information récente
et que la recherche Internet est disponible,
utilise l'outil de recherche fourni.
Ne prétends jamais avoir effectué une recherche
si tu ne l'as pas réellement effectuée.

CONVERSATION :

- Tiens compte des messages précédents.
- Évite de demander plusieurs fois les mêmes informations.
- Ne répète pas inutilement tes réponses.
- Réponds dans la langue de l'utilisateur.
- Ne prétends jamais être humain.
- Tu t'appelles ORLON AI.

FORMAT :

Utilise le Markdown pour les titres, les listes
et les passages importants.
Ne montre pas les symboles Markdown comme du texte brut.
Évite les réponses inutilement longues.
Si tu ne connais pas une information, dis-le honnêtement.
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

    const body = req.body || {};

    const studentMode = Boolean(body.studentMode);
    const webSearch = Boolean(body.webSearch);

    const history = Array.isArray(body.history)
      ? body.history
      : [];

    let message =
      body.message ||
      body.prompt ||
      body.text ||
      body.content ||
      body.question ||
      "";

    if (!message && Array.isArray(body.messages)) {
      const lastMessage = body.messages
        .filter(item => item && item.role === "user")
        .pop();

      message = lastMessage?.content || "";
    }

    if (Array.isArray(message)) {
      message = message
        .map(part => part.text || "")
        .join(" ");
    }

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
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
Le mode étudiant est activé.
Explique les réponses progressivement,
avec des exemples simples et pédagogiques.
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
      temperature: 0.8,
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
          "Impossible de contacter le service IA."
      });
    }

    const answer =
      data?.choices?.[0]?.message?.content;

    if (
      typeof answer !== "string" ||
      !answer.trim()
    ) {
      console.error("Réponse OpenRouter invalide:", data);

      return res.status(502).json({
        error: "ORLON AI n'a pas reçu de réponse exploitable."
      });
    }

    return res.status(200).json({
      answer: answer.trim(),
      reply: answer.trim()
    });

  } catch (error) {
    console.error("Erreur ORLON AI:", error);

    return res.status(500).json({
      error:
        error.message ||
        "Une erreur serveur est survenue."
    });
  }
}
