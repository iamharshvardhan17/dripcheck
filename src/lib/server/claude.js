// Server-only. Imported by route handlers in src/app/api/ai, never by client components,
// so ANTHROPIC_API_KEY stays on the server.
import Anthropic from '@anthropic-ai/sdk';

// Haiku 5.5 is the cheapest Claude model and plenty for tagging photos and matching outfits.
// Set ANTHROPIC_MODEL (e.g. claude-sonnet-5-5) in Vercel to use a stronger one.
export const AI_MODEL = (process.env.ANTHROPIC_MODEL || '').trim() || 'claude-haiku-5-5';

// Models that accept server-side fallbacks when a request is declined.
const FALLBACK_MODELS = new Set([
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
  'claude-fable-5-1',
  'claude-fable-5-2',
]);

export class AIUnavailableError extends Error {}
export class AIBadOutputError extends Error {}

let client = null;

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function getClient() {
  if (!aiConfigured()) throw new AIUnavailableError('ANTHROPIC_API_KEY is not set');
  if (!client) client = new Anthropic({ timeout: 55_000, maxRetries: 1 });
  return client;
}

/**
 * One Claude call that must answer with JSON matching `schema`.
 * Returns the parsed object, or throws AIBadOutputError / an Anthropic.APIError.
 */
export async function askClaudeJSON({ system, content, schema, effort = 'medium' }) {
  const useFallback = FALLBACK_MODELS.has(AI_MODEL);
  const response = await getClient().beta.messages.create({
    model: AI_MODEL,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort, format: { type: 'json_schema', schema } },
    ...(useFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
  });

  if (response.stop_reason === 'refusal') {
    throw new AIBadOutputError(`declined (${response.stop_details?.category ?? 'unknown'})`);
  }
  if (response.stop_reason === 'max_tokens') {
    throw new AIBadOutputError('answer was cut off');
  }

  const text = response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  try {
    return JSON.parse(text);
  } catch {
    throw new AIBadOutputError('answer was not valid JSON');
  }
}

/** Maps an error from askClaudeJSON to a status code and a short public message. */
export function aiErrorResponse(err) {
  if (err instanceof AIUnavailableError) return { status: 503, error: 'ai_unavailable' };
  if (err instanceof AIBadOutputError) return { status: 502, error: 'ai_bad_output' };
  if (err instanceof Anthropic.RateLimitError) return { status: 429, error: 'ai_busy' };
  if (err instanceof Anthropic.AuthenticationError) return { status: 503, error: 'ai_unavailable' };
  if (err instanceof Anthropic.APIConnectionError) return { status: 504, error: 'ai_timeout' };
  if (err instanceof Anthropic.APIError) return { status: 502, error: 'ai_error' };
  return { status: 500, error: 'server_error' };
}
