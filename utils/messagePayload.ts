export const WHISPER_PREFIX = 'whisper:v1:';
export const REPLY_PREFIX = 'reply:v1:';

export interface ReplyQuote {
  id: string;
  senderName: string;
  snippet: string;
}

export interface ParsedMessagePayload {
  body: string;
  isWhisper: boolean;
  replyTo: ReplyQuote | null;
}

export function encodeMessagePayload(params: {
  text: string;
  isWhisper?: boolean;
  replyTo?: ReplyQuote | null;
}): string {
  const cleanText = params.text.trim();
  if (params.replyTo) {
    return `${REPLY_PREFIX}${JSON.stringify({
      r: {
        id: params.replyTo.id,
        s: params.replyTo.senderName,
        t: params.replyTo.snippet.slice(0, 90),
      },
      w: Boolean(params.isWhisper),
      b: cleanText,
    })}`;
  }
  if (params.isWhisper) {
    return `${WHISPER_PREFIX}${cleanText}`;
  }
  return cleanText;
}

export function parseMessagePayload(raw?: string | null): ParsedMessagePayload {
  if (!raw) {
    return { body: '', isWhisper: false, replyTo: null };
  }
  if (raw.startsWith(REPLY_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(REPLY_PREFIX.length));
      if (parsed && typeof parsed.b === 'string') {
        return {
          body: parsed.b,
          isWhisper: Boolean(parsed.w),
          replyTo: parsed.r
            ? {
                id: String(parsed.r.id || ''),
                senderName: String(parsed.r.s || 'Partner'),
                snippet: String(parsed.r.t || ''),
              }
            : null,
        };
      }
    } catch {
      // fall through
    }
  }
  if (raw.startsWith(WHISPER_PREFIX)) {
    return {
      body: raw.slice(WHISPER_PREFIX.length),
      isWhisper: true,
      replyTo: null,
    };
  }
  return {
    body: raw,
    isWhisper: false,
    replyTo: null,
  };
}

export function getPlainMessagePreview(raw?: string | null): string {
  const parsed = parseMessagePayload(raw);
  if (parsed.isWhisper) return 'Whisper message';
  return parsed.body;
}
