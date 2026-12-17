import crypto from 'crypto';

export type AIActionType =
  | 'OUTWARD_CHALLAN'
  | 'OUTWARD_INVOICE'
  | 'SALES_ESTIMATE'
  | 'INWARD_STOCK'
  | 'CREATE_PARTY'
  | 'RECORD_PAYMENT'
  | 'CREATE_ITEM';

export interface PendingActionPayload {
  draftId: string;
  actionType: AIActionType;
  data: any;
  userId?: string;
  createdAt?: number;
  expiresAt: number;
}

// In-memory registry to ensure one-time execution and prevent replay attacks
const consumedTokens = new Set<string>();

// Get secret key for HMAC
function getSecretKey(): string {
  return (
    process.env.FINANCE_SUPABASE_SERVICE_ROLE_KEY ||
    'floor-book-secure-ai-action-salt-2026'
  );
}

/**
 * Generate a cryptographically signed action token for a validated draft.
 * Token expires in 10 minutes.
 */
export function createActionToken(
  actionType: AIActionType,
  data: any,
  userId?: string
): { token: string; draftId: string; expiresAt: number } {
  const now = Date.now();
  const draftId = `draft_${now}_${crypto.randomBytes(4).toString('hex')}`;
  const expiresAt = now + 10 * 60 * 1000; // 10 minutes

  const payload: PendingActionPayload = {
    draftId,
    actionType,
    data,
    userId,
    createdAt: now,
    expiresAt,
  };

  const payloadStr = JSON.stringify(payload);
  const payloadBase64 = Buffer.from(payloadStr).toString('base64url');

  const signature = crypto
    .createHmac('sha256', getSecretKey())
    .update(payloadBase64)
    .digest('base64url');

  const token = `${payloadBase64}.${signature}`;
  return { token, draftId, expiresAt };
}

/**
 * Verify and unpack an action token.
 * Ensures the token was signed by our server, has not expired, and has not been replayed.
 */
export function verifyActionToken(token: string): {
  valid: boolean;
  error?: string;
  payload?: PendingActionPayload;
} {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: 'Token missing or invalid format' };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { valid: false, error: 'Malformed token structure' };
  }

  const [payloadBase64, signature] = parts;

  // 1. Verify HMAC Signature
  const expectedSignature = crypto
    .createHmac('sha256', getSecretKey())
    .update(payloadBase64)
    .digest('base64url');

  if (signature !== expectedSignature) {
    return { valid: false, error: 'Tampered token signature' };
  }

  // 2. Decode Payload
  let payload: PendingActionPayload;
  try {
    const jsonStr = Buffer.from(payloadBase64, 'base64url').toString('utf-8');
    payload = JSON.parse(jsonStr);
  } catch {
    return { valid: false, error: 'Invalid token payload' };
  }

  // 3. Expiry Check (Strict 10 minutes)
  const now = Date.now();
  if (now > payload.expiresAt) {
    return {
      valid: false,
      error: 'Draft expire ho chuka hai (10 min timeout). Kripya naya draft generate karein.',
    };
  }

  // 4. Replay Check
  if (consumedTokens.has(payload.draftId)) {
    return { valid: false, error: 'Yeh document pehle hi ban chuka hai (double-submission prevented).' };
  }

  return { valid: true, payload };
}

/**
 * Mark an action token as consumed so it cannot be executed again.
 */
export function markTokenConsumed(draftId: string): void {
  consumedTokens.add(draftId);

  // Periodic cleanup of consumed set to prevent memory growth (keep max 1000 items)
  if (consumedTokens.size > 1000) {
    const items = Array.from(consumedTokens);
    items.slice(0, 500).forEach((id) => consumedTokens.delete(id));
  }
}
