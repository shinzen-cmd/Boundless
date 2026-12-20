export type ErrorCategory =
  | 'network'
  | 'auth'
  | 'database'
  | 'storage'
  | 'realtime'
  | 'permission'
  | 'media'
  | 'validation'
  | 'crypto'
  | 'unknown';

export interface FormattedAppError {
  category: ErrorCategory;
  message: string;
  retryable: boolean;
  code?: string;
}

const MAX_ERROR_MESSAGE_LENGTH = 140;
const MAX_CAUSE_DEPTH = 3;

function safeToText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

function safeExtractCode(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string' || typeof value === 'number') {
    const s = String(value).trim();
    return s || undefined;
  }
  return undefined;
}

function extractRawErrorInfo(err: unknown): {
  raw: string;
  code?: string;
  status?: number;
  cause?: unknown;
} {
  if (!err) {
    return { raw: '' };
  }
  if (typeof err === 'string') {
    return { raw: err.trim() };
  }
  if (typeof err === 'number' || typeof err === 'boolean') {
    return { raw: String(err) };
  }
  if (typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    let code: string | undefined;
    let status: number | undefined;
    let raw = '';
    let cause: unknown;

    try {
      code =
        safeExtractCode(obj.code) ??
        safeExtractCode(obj.error_code) ??
        safeExtractCode(obj.statusCode);
    } catch {
      code = undefined;
    }

    try {
      if (typeof obj.status === 'number') status = obj.status;
      else if (typeof obj.statusCode === 'number') status = obj.statusCode;
    } catch {
      status = undefined;
    }

    try {
      cause = obj.cause;
    } catch {
      cause = undefined;
    }

    const candidateKeys = [
      'message',
      'error_description',
      'msg',
      'error',
      'details',
      'hint',
    ] as const;
    for (const key of candidateKeys) {
      try {
        const text = safeToText(obj[key]);
        if (text && text !== '[object Object]') {
          raw = text;
          break;
        }
      } catch {
        // Ignore throwing getters / prototypes
      }
    }

    return { raw, code, status, cause };
  }
  return { raw: '' };
}

function clampMessage(msg: string): string {
  const singleLine = msg.replace(/\s+/g, ' ').trim();
  if (!singleLine) return 'Something went wrong. Please try again.';
  if (singleLine.length <= MAX_ERROR_MESSAGE_LENGTH) return singleLine;
  return `${singleLine.slice(0, MAX_ERROR_MESSAGE_LENGTH - 3).trimEnd()}...`;
}

function containsUnsafeTechnicalDetails(text: string): boolean {
  if (!text) return true;
  if (text === '[object Object]') return true;
  if (text.length > MAX_ERROR_MESSAGE_LENGTH) return true;
  if (text.startsWith('{') || text.startsWith('[')) return true;
  if (/PGRST\d+/i.test(text)) return true;
  if (/JWS(Error|InvalidSignature)/i.test(text)) return true;
  if (/invalid input syntax/i.test(text)) return true;
  if (
    /\b(SELECT|INSERT|UPDATE|DELETE|ALTER|CREATE|DROP)\b/i.test(text) &&
    /\b(FROM|INTO|TABLE|WHERE|SET)\b/i.test(text)
  ) {
    return true;
  }
  if (
    /\b(SQL|postgres|postgrest|syntax error|stack|trace|TypeError:|ReferenceError:)\b/i.test(
      text
    )
  ) {
    return true;
  }
  if (/\bat\s+[A-Za-z0-9_$.]+\s*\(/.test(text)) {
    return true;
  }
  return false;
}

export function isMissingSchemaError(err: unknown): boolean {
  const { raw, code } = extractRawErrorInfo(err);
  const lower = `${code || ''} ${raw}`.toLowerCase();
  return (
    lower.includes('pgrst205') ||
    lower.includes('pgrst204') ||
    lower.includes('pgrst202') ||
    lower.includes('42p01') ||
    lower.includes('42703') ||
    lower.includes('schema cache') ||
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('could not find the function') ||
    (lower.includes('could not find the') && lower.includes('column'))
  );
}

function classifyAppErrorInternal(
  err: unknown,
  context: string | undefined,
  depth: number,
  visited: Set<object>
): FormattedAppError {
  if (err && typeof err === 'object') {
    if (visited.has(err)) {
      return {
        category: 'unknown',
        message: 'Something went wrong. Please try again.',
        retryable: true,
      };
    }
    visited.add(err);
  }

  const { raw, code, status, cause } = extractRawErrorInfo(err);
  const lower = raw.toLowerCase();
  const codeLower = (code || '').toLowerCase();
  const combined =
    `${codeLower} ${lower} ${context ? context.toLowerCase() : ''}`.trim();

  // 1. Network / Offline / Timeout
  if (
    lower.includes('failed to fetch') ||
    lower.includes('network request failed') ||
    lower.includes('unable to resolve host') ||
    lower.includes('enotfound') ||
    lower.includes('getaddrinfo') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('network error') ||
    lower.includes('fetch failed') ||
    lower.includes('offline') ||
    lower.includes('internet connection') ||
    (lower.includes('timeout') && !lower.includes('channel')) ||
    lower.includes('aborted')
  ) {
    return {
      category: 'network',
      message:
        'Could not reach Boundless right now. Check your internet connection and try again.',
      retryable: true,
      code,
    };
  }

  // 2. Realtime
  if (
    lower.includes('channel_error') ||
    lower.includes('timed_out') ||
    lower.includes('websocket') ||
    lower.includes('realtime') ||
    (lower.includes('subscription') && !lower.includes('push'))
  ) {
    return {
      category: 'realtime',
      message: 'Live sync paused briefly. Reconnecting automatically.',
      retryable: true,
      code,
    };
  }

  // 3. Auth (including PGRST301 / JWSError / JWSInvalidSignature)
  if (
    codeLower === 'pgrst301' ||
    lower.includes('pgrst301') ||
    lower.includes('jwserror') ||
    lower.includes('jws') ||
    lower.includes('session_not_found') ||
    lower.includes('refresh_token') ||
    lower.includes('jwt') ||
    lower.includes('unauthorized') ||
    status === 401 ||
    codeLower === '401'
  ) {
    return {
      category: 'auth',
      message: 'Your session expired. Please sign in again to continue.',
      retryable: false,
      code: code || '401',
    };
  }
  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider')
  ) {
    return {
      category: 'auth',
      message:
        'Google Sign-In is currently unavailable. Please try email sign-in.',
      retryable: false,
      code,
    };
  }
  if (
    lower.includes('access_denied') ||
    lower.includes('cancelled') ||
    lower.includes('canceled')
  ) {
    return {
      category: 'auth',
      message: 'Sign-in was cancelled.',
      retryable: true,
      code,
    };
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('for security purposes') ||
    lower.includes('over_email_send_rate_limit') ||
    lower.includes('too many requests') ||
    status === 429 ||
    codeLower === '429'
  ) {
    return {
      category: 'auth',
      message: 'Please wait a moment before requesting another code.',
      retryable: true,
      code: code || '429',
    };
  }
  if (
    lower.includes('token has expired') ||
    lower.includes('otp_expired') ||
    lower.includes('invalid token') ||
    lower.includes('invalid_otp') ||
    lower.includes('expired or invalid') ||
    lower.includes('verification code')
  ) {
    return {
      category: 'auth',
      message:
        'That code is invalid or expired. Request a fresh one and try again.',
      retryable: true,
      code,
    };
  }
  if (
    lower.includes('error sending') ||
    lower.includes('smtp') ||
    lower.includes('unexpected_failure') ||
    (lower.includes('mail') && lower.includes('send'))
  ) {
    return {
      category: 'auth',
      message:
        'We could not deliver the verification email right now. Check your address or try Google.',
      retryable: true,
      code,
    };
  }
  if (
    lower.includes('invalid email') ||
    lower.includes('unable to validate email')
  ) {
    return {
      category: 'validation',
      message: 'Please enter a valid email address.',
      retryable: false,
      code,
    };
  }
  if (lower.includes('invalid login credentials')) {
    return {
      category: 'auth',
      message:
        'Email or verification credentials did not match. Please try again.',
      retryable: true,
      code,
    };
  }
  if (lower.includes('email not confirmed')) {
    return {
      category: 'auth',
      message: 'Please confirm your email code before signing in.',
      retryable: true,
      code,
    };
  }
  if (lower.includes('already registered')) {
    return {
      category: 'auth',
      message:
        'An account with this email already exists. Try signing in instead.',
      retryable: false,
      code,
    };
  }

  // 4. Device Permissions & Biometrics
  if (
    lower.includes('biometric') ||
    lower.includes('not enrolled') ||
    lower.includes('passcode not set') ||
    lower.includes('localauthentication')
  ) {
    return {
      category: 'permission',
      message:
        'Biometric unlock is unavailable on this device. Set an App PIN in Settings instead.',
      retryable: false,
      code,
    };
  }
  if (
    lower.includes('camera') ||
    lower.includes('microphone') ||
    lower.includes('photo library') ||
    lower.includes('media library') ||
    lower.includes('notification permission') ||
    (lower.includes('permission') &&
      !lower.includes('42501') &&
      !lower.includes('row-level'))
  ) {
    return {
      category: 'permission',
      message:
        'Please allow device permission in your phone settings to use this feature.',
      retryable: false,
      code,
    };
  }

  // 5. Media (Audio / Camera / Image Picker)
  if (
    lower.includes('recording') ||
    lower.includes('playback') ||
    lower.includes('audio') ||
    lower.includes('image picker') ||
    lower.includes('image manipulator') ||
    (context && context.toLowerCase().includes('media'))
  ) {
    return {
      category: 'media',
      message:
        'Could not process that photo or voice note right now. Please try again.',
      retryable: true,
      code,
    };
  }

  // 6. Storage
  if (
    lower.includes('bucket not found') ||
    lower.includes('object not found') ||
    lower.includes('payload too large') ||
    lower.includes('mime') ||
    lower.includes('storage') ||
    status === 413 ||
    codeLower === '413'
  ) {
    return {
      category: 'storage',
      message:
        'Could not upload that file. Try a smaller photo or check your connection.',
      retryable: true,
      code,
    };
  }

  // 7. Crypto / E2EE
  if (
    lower.includes('x25519') ||
    lower.includes('decrypt') ||
    lower.includes('encrypt') ||
    lower.includes('nacl') ||
    lower.includes('key exchange') ||
    lower.includes('safety number') ||
    lower.includes('key length') ||
    lower.includes('base64')
  ) {
    return {
      category: 'crypto',
      message:
        'Your private space is still syncing with your partner. Re-open the app together to refresh.',
      retryable: true,
      code,
    };
  }

  // 8. Database / PostgREST / RLS / Concurrency
  if (isMissingSchemaError(err)) {
    return {
      category: 'database',
      message:
        'This feature is syncing with your database schema. Changes are saved locally.',
      retryable: false,
      code,
    };
  }
  if (codeLower === '22p02' || lower.includes('invalid input syntax')) {
    return {
      category: 'validation',
      message:
        'The requested record reference is not valid. Please refresh and try again.',
      retryable: false,
      code: code || '22P02',
    };
  }
  if (codeLower === '23505' || lower.includes('duplicate key')) {
    return {
      category: 'database',
      message: 'That item has already been saved.',
      retryable: false,
      code: code || '23505',
    };
  }
  if (codeLower === '23503' || lower.includes('foreign key')) {
    return {
      category: 'database',
      message:
        'That linked partner record could not be found. Refresh and try again.',
      retryable: true,
      code: code || '23503',
    };
  }
  if (
    codeLower === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      category: 'database',
      message:
        'Your session expired or lacks access. Please sign in again to continue.',
      retryable: false,
      code: code || '42501',
    };
  }
  if (
    codeLower === 'pgrst116' ||
    lower.includes('multiple (or no) rows')
  ) {
    return {
      category: 'database',
      message: 'That record was updated or removed. Refreshing now.',
      retryable: true,
      code: code || 'PGRST116',
    };
  }
  if (
    lower.includes('stale move') ||
    lower.includes('already moved') ||
    lower.includes('not your turn') ||
    lower.includes('turn changed')
  ) {
    return {
      category: 'database',
      message:
        'Your partner just made a move. Refreshing the latest board for you.',
      retryable: true,
      code,
    };
  }

  // 9. Validation / Pairing Rules
  if (
    lower.includes('pairing') ||
    lower.includes('already linked') ||
    lower.includes('cannot pair') ||
    lower.includes('must be') ||
    lower.includes('required') ||
    lower.includes('too short') ||
    lower.includes('too long') ||
    combined.includes('validation')
  ) {
    const cleaned = raw
      .replace(
        /^(AuthApiError|PostgrestError|StorageApiError|FunctionsHttpError|Error):\s*/i,
        ''
      )
      .trim();
    if (!containsUnsafeTechnicalDetails(cleaned)) {
      return {
        category: 'validation',
        message: clampMessage(cleaned),
        retryable: false,
        code,
      };
    }
    return {
      category: 'validation',
      message: 'Please check your entry and try again.',
      retryable: false,
      code,
    };
  }

  // 10. Unwrap Error.cause (depth guard <= 3) before falling back to 'unknown'
  if (cause !== undefined && cause !== null && depth < MAX_CAUSE_DEPTH) {
    const inner = classifyAppErrorInternal(
      cause,
      context,
      depth + 1,
      visited
    );
    if (inner.category !== 'unknown') {
      return inner;
    }
  }

  // 11. Clean fallback
  const cleaned = raw
    .replace(
      /^(AuthApiError|PostgrestError|StorageApiError|FunctionsHttpError|Error):\s*/i,
      ''
    )
    .trim();

  if (containsUnsafeTechnicalDetails(cleaned)) {
    return {
      category: 'unknown',
      message: 'Something went wrong. Please try again.',
      retryable: true,
      code,
    };
  }

  return {
    category: 'unknown',
    message: clampMessage(cleaned),
    retryable: true,
    code,
  };
}

export function classifyAppError(
  err: unknown,
  context?: string
): FormattedAppError {
  return classifyAppErrorInternal(err, context, 0, new Set<object>());
}

export function formatAppError(err: unknown, context?: string): string {
  return classifyAppError(err, context).message;
}

export function formatSupabaseError(err: unknown): string {
  return formatAppError(err);
}
