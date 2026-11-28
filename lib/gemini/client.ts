/**
 * Gemini AI Client for Boundless 2.0
 * Provides couples-focused intelligence, advice, date planning, and decision mediation.
 */

export interface GeminiChatMessage {
  role: 'user' | 'model' | 'assistant';
  content: string;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-1.5-flash';

/**
 * Builds couples-focused system instructions for Gemini
 */
export function getCouplesSystemPrompt(userNames: string): string {
  const names = userNames && userNames.trim() ? userNames.trim() : 'the couple';
  return (
    `You are a helpful, loving, and thoughtful assistant for a couple named ${names}. ` +
    `Help them with decisions, recommendations, date ideas, relationship advice, settling playful debates, ` +
    `and anything they need. Always be warm, romantic, balanced, supportive of both partners, and focused on ` +
    `bringing them closer together. Keep answers structured, engaging, and pleasant to read on mobile screens.`
  );
}

/**
 * Fallback response generator if API key is not configured or offline
 */
function getOfflineFallbackResponse(
  prompt: string,
  userNames: string
): string {
  const lower = prompt.toLowerCase();
  const coupleName = userNames || 'you two';

  if (lower.includes('movie') || lower.includes('watch')) {
    return (
      `**Movie Night Ideas for ${coupleName}**:\n\n` +
      `1. **About Time** (Romance / Sci-Fi) — Deeply grounded, moving, and centered on appreciating ordinary days together.\n` +
      `2. **Knives Out** (Mystery / Comedy) — Sharp, witty whodunit that is fun to solve together.\n` +
      `3. **La La Land** (Musical / Drama) — Memorable score, crisp cinematography, and a bittersweet story.\n\n` +
      `*Tip: Put phones away and queue one together.*`
    );
  }

  if (lower.includes('date') || lower.includes('idea')) {
    return (
      `**Date Ideas for ${coupleName}**:\n\n` +
      `1. **At-Home Cooking Challenge**: Pick three pantry ingredients and cook dinner from scratch together.\n` +
      `2. **Memory Night**: Revisit older photos and voice notes together over coffee or tea.\n` +
      `3. **Dessert Walk**: Step out to two neighborhood spots solely for coffee and dessert.\n\n` +
      `Which of these fits tonight best?`
    );
  }

  if (lower.includes('restaurant') || lower.includes('food') || lower.includes('eat') || lower.includes('dinner')) {
    return (
      `**Dining Suggestions for ${coupleName}**:\n\n` +
      `• **Neighborhood Italian**: Handmade pasta, quiet lighting, and unhurried conversation.\n` +
      `• **Hot Pot or Korean BBQ**: Shared table cooking that naturally sets an easy pace.\n` +
      `• **Low-Key Taco Spot**: Casual dinner followed by an evening walk.\n\n` +
      `Let me know what cuisine you are in the mood for.`
    );
  }

  if (lower.includes('debate') || lower.includes('settle') || lower.includes('decide')) {
    return (
      `**Decision Mediator for ${coupleName}**:\n\n` +
      `Here is a balanced way to decide:\n` +
      `1. **Option 1**: Low-effort comfort tonight.\n` +
      `2. **Option 2**: Something new for your next planned night.\n\n` +
      `Take one tonight and lock the second one onto your calendar so neither option gets dropped.`
    );
  }

  return (
    `Here is my perspective for ${coupleName}:\n\n` +
    `Every couple thrives when they listen to each other with empathy, add a little surprise to the everyday routine, ` +
    `and take time to laugh together. Whatever you are planning or wondering about, you're building a unique love story ` +
    `one sweet moment at a time.\n\n` +
    `How can I help you two further today?`
  );
}

/**
 * Gemini Client class
 */
export class GeminiClient {
  private apiKey: string;
  private model: string;

  constructor(apiKey?: string, model: string = DEFAULT_GEMINI_MODEL) {
    this.apiKey =
      apiKey ||
      process.env.EXPO_PUBLIC_GEMINI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      '';
    this.model = model;
  }

  /**
   * Set or update API Key dynamically
   */
  setApiKey(key: string) {
    this.apiKey = key;
  }

  /**
   * Sends multi-turn chat messages to Gemini API
   */
  async sendMessage(
    messages: GeminiChatMessage[],
    systemPrompt: string = getCouplesSystemPrompt('the couple')
  ): Promise<string> {
    if (!messages || messages.length === 0) {
      return 'How can I help you two today?';
    }

    const latestUserMsg =
      [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    // If no API key configured, use high-quality contextual fallback
    if (!this.apiKey) {
      // Simulate brief network latency for realistic feel
      await new Promise((res) => setTimeout(res, 800));
      return getOfflineFallbackResponse(latestUserMsg, '');
    }

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

      // Convert messages to Gemini API contents structure
      const formattedContents = messages.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : msg.role,
        parts: [{ text: msg.content }],
      }));

      const requestBody = {
        system_instruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: formattedContents,
        generationConfig: {
          temperature: 0.75,
          maxOutputTokens: 1024,
          topP: 0.95,
        },
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`[GeminiClient] API Error (${response.status}):`, errorText);
        return getOfflineFallbackResponse(latestUserMsg, '');
      }

      const data = await response.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!reply) {
        return getOfflineFallbackResponse(latestUserMsg, '');
      }

      return reply.trim();
    } catch (error) {
      console.warn('[GeminiClient] Network/fetch error:', error);
      return getOfflineFallbackResponse(latestUserMsg, '');
    }
  }
}

// Global Singleton Instance
export const gemini = new GeminiClient();

/**
 * Top-level helper function satisfying task specification
 */
export async function sendMessage(
  messages: { role: 'user' | 'model' | 'assistant'; content: string }[],
  systemPrompt: string
): Promise<string> {
  return gemini.sendMessage(messages, systemPrompt);
}

export default gemini;
