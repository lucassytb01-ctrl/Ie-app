
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Méthode non autorisée."
    });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Clé API absente du serveur."
    });
  }

  try {
    const messages = req.body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Aucun message reçu."
      });
    }

    if (messages.length > 20) {
      return res.status(400).json({
        error: "Trop de messages."
      });
    }

    const safeMessages = messages.map(message => {
      if (
        !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" ||
        message.content.length > 5000
      ) {
        throw new Error("Message invalide.");
      }

      return {
        role: message.role,
        content: message.content
      };
    });

    const systemPrompt = {
      role: "system",
      content: `Tu es ORLON AI, un assistant intelligent,
      sérieux, sympathique et drôle quand le contexte s'y prête.
      Tu réponds toujours en français sauf demande contraire.
      Tu expliques clairement, tu aides à programmer,
      tu écris et tu réfléchis avec l'utilisateur.
      Tu ne prétends pas connaître une information
      lorsque tu n'en es pas certain.`
    };

    const apiResponse = await fetch(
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
          messages: [systemPrompt, ...safeMessages],
          temperature: 0.7,
          max_tokens: 1200
        })
      }
    );

    const result = await apiResponse.json();

    if (!apiResponse.ok) {
      console.error("OpenRouter error:", result);

      return res.status(502).json({
        error: "Le service IA est momentanément indisponible."
      });
    }

    const reply = result.choices?.[0]?.message?.content;

    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({
        error: "Aucune réponse reçue du modèle."
      });
    }

    return res.status(200).json({ reply });

  } catch (error) {
    console.error("ORLON error:", error);

    return res.status(500).json({
      error: "Impossible de traiter cette demande."
    });
  }
}
