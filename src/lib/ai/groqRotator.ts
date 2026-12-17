/**
 * Groq API Key Rotator & 1-Minute Reset Token Bucket
 * 
 * Rules:
 * - Supports multiple Groq API keys: GROQ_API_KEY, GROQ_API_KEY2, GROQ_API_KEY3 (and any GROQ_API_KEY_*).
 * - Limit: Max 25 requests per 1 minute (60,000 ms) per key.
 * - 1-Minute Reset: If 12 (or any count) tokens were used, after 1 minute the bucket resets
 *   completely and all 25 tokens are fully refilled (used = 0, available = 25).
 * - Automatic Rotation: When Key 1 reaches 25 requests in its 1-min window, it automatically switches to Key 2, then Key 3.
 * - Auto-recovery on 429: If Groq returns 429, key is placed on cooldown and request retries on next key.
 */

const WINDOW_MS = 60 * 1000; // 1 minute window (60 seconds)
const MAX_REQUESTS_PER_WINDOW = 25; // Strict cap of 25 requests per minute

export interface KeySlot {
  id: string;
  envVar: string;
  key: string;
  windowStart: number; // Timestamp when current 1-minute cycle started
  tokensUsed: number;  // Requests consumed in this 1-minute cycle
  timestamps: number[];
  cooldownUntil: number;
}

interface RotatorState {
  slots: KeySlot[];
  lastUsedIndex: number;
}

// Preserve state across Next.js module reloads
const globalForRotator = globalThis as unknown as {
  __groqRotatorState?: RotatorState;
};

function initSlots(): KeySlot[] {
  const envCandidates = [
    { envVar: 'GROQ_API_KEY', val: process.env.GROQ_API_KEY },
    { envVar: 'GROQ_API_KEY2', val: process.env.GROQ_API_KEY2 },
    { envVar: 'GROQ_API_KEY3', val: process.env.GROQ_API_KEY3 },
    { envVar: 'GROQ_API_KEY4', val: process.env.GROQ_API_KEY4 },
  ];

  Object.keys(process.env).forEach((envKey) => {
    if (
      envKey.startsWith('GROQ_API_KEY') &&
      !envCandidates.some((c) => c.envVar === envKey)
    ) {
      envCandidates.push({ envVar: envKey, val: process.env[envKey] });
    }
  });

  const validSlots: KeySlot[] = [];
  const seenKeys = new Set<string>();
  const now = Date.now();

  envCandidates.forEach((candidate, index) => {
    const raw = candidate.val?.trim();
    if (raw && !seenKeys.has(raw)) {
      seenKeys.add(raw);
      validSlots.push({
        id: `Key ${index + 1} (${candidate.envVar})`,
        envVar: candidate.envVar,
        key: raw,
        windowStart: now,
        tokensUsed: 0,
        timestamps: [],
        cooldownUntil: 0,
      });
    }
  });

  return validSlots;
}

function getRotatorState(): RotatorState {
  if (!globalForRotator.__groqRotatorState) {
    globalForRotator.__groqRotatorState = {
      slots: initSlots(),
      lastUsedIndex: -1,
    };
  } else {
    const currentSlots = globalForRotator.__groqRotatorState.slots;
    const freshSlots = initSlots();
    if (currentSlots.length !== freshSlots.length) {
      const updatedSlots = freshSlots.map((fresh) => {
        const existing = currentSlots.find((s) => s.key === fresh.key);
        return existing || fresh;
      });
      globalForRotator.__groqRotatorState.slots = updatedSlots;
    }
  }

  return globalForRotator.__groqRotatorState;
}

/**
 * 1-Minute Reset:
 * If 1 minute has elapsed since this key's window started,
 * reset tokensUsed back to 0 so all 25 tokens refill completely!
 */
function checkAndResetWindow(slot: KeySlot, now: number) {
  if (now - slot.windowStart >= WINDOW_MS) {
    slot.windowStart = now;
    slot.tokensUsed = 0;
    slot.timestamps = [];
  } else {
    // Also clean up any individual timestamps older than 60s
    slot.timestamps = slot.timestamps.filter((ts) => now - ts < WINDOW_MS);
    slot.tokensUsed = slot.timestamps.length;
  }
}

/**
 * Diagnostics for all configured keys
 */
export function getRotatorStatus() {
  const state = getRotatorState();
  const now = Date.now();

  return state.slots.map((slot) => {
    checkAndResetWindow(slot, now);
    const inCooldown = slot.cooldownUntil > now;
    const cooldownSecRemaining = inCooldown ? Math.ceil((slot.cooldownUntil - now) / 1000) : 0;
    const used = slot.tokensUsed;
    const available = inCooldown ? 0 : Math.max(0, MAX_REQUESTS_PER_WINDOW - used);
    const secUntilReset = Math.max(0, Math.ceil((slot.windowStart + WINDOW_MS - now) / 1000));

    return {
      id: slot.id,
      envVar: slot.envVar,
      keyMasked: `${slot.key.slice(0, 7)}...${slot.key.slice(-4)}`,
      usedInCurrentMinute: used,
      availableTokens: available,
      maxPerMinute: MAX_REQUESTS_PER_WINDOW,
      secondsUntilFullReset: secUntilReset,
      inCooldown,
      cooldownSecRemaining,
    };
  });
}

/**
 * Acquire the next available Groq API Key.
 * Rotates round-robin to keys that have tokens remaining in their 1-minute window.
 */
export function acquireGroqKey(): {
  key: string;
  slotId: string;
  envVar: string;
  usedInWindow: number;
  availableRemaining: number;
} | null {
  const state = getRotatorState();
  const slots = state.slots;
  if (!slots || slots.length === 0) return null;

  const now = Date.now();
  const totalSlots = slots.length;

  // Check 1-minute reset for each key
  slots.forEach((s) => checkAndResetWindow(s, now));

  // Round-robin starting from the next index
  const startIndex = (state.lastUsedIndex + 1) % totalSlots;

  for (let offset = 0; offset < totalSlots; offset++) {
    const candidateIdx = (startIndex + offset) % totalSlots;
    const slot = slots[candidateIdx];

    // Check if key is currently in cooldown from a 429
    if (slot.cooldownUntil > now) {
      continue;
    }

    // Check if key has tokens available (< 25 in its 1-minute window)
    if (slot.tokensUsed < MAX_REQUESTS_PER_WINDOW) {
      slot.tokensUsed++;
      slot.timestamps.push(now);
      state.lastUsedIndex = candidateIdx;

      const usedInWindow = slot.tokensUsed;
      const availableRemaining = Math.max(0, MAX_REQUESTS_PER_WINDOW - usedInWindow);

      console.log(
        `[GroqRotator] Dispatched to ${slot.id} | Used: ${usedInWindow}/${MAX_REQUESTS_PER_WINDOW} | Tokens remaining: ${availableRemaining}`
      );

      return {
        key: slot.key,
        slotId: slot.id,
        envVar: slot.envVar,
        usedInWindow,
        availableRemaining,
      };
    }
  }

  console.warn(
    `[GroqRotator] All ${totalSlots} Groq API keys have reached their ${MAX_REQUESTS_PER_WINDOW} req/min limit.`
  );
  return null;
}

/**
 * Report 429 rate limit cooldown (default 10s instead of 60s since Groq token refills in seconds)
 */
export function reportGroqRateLimit(apiKey: string, cooldownMs: number = 10000) {
  const state = getRotatorState();
  const now = Date.now();
  const slot = state.slots.find((s) => s.key === apiKey);
  if (slot) {
    slot.cooldownUntil = now + cooldownMs;
    console.warn(
      `[GroqRotator] ${slot.id} encountered rate limit. Pausing for ${cooldownMs / 1000}s.`
    );
  }
}

/**
 * Permanently mark an invalid or unauthorized API key (HTTP 401)
 * so it is never selected again in rotation.
 */
export function reportGroqInvalidKey(apiKey: string) {
  const state = getRotatorState();
  const slot = state.slots.find((s) => s.key === apiKey);
  if (slot) {
    slot.cooldownUntil = Infinity; // permanently disabled
    console.error(
      `[GroqRotator] ${slot.id} returned HTTP 401 Unauthorized. Permanently disabled from rotation.`
    );
  }
}
