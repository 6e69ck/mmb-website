import { JOIN_TERMS, validateJoinSubmission } from '../../src/lib/join-form.ts';
import { readJoinEmailConfig, sendJoinEmails, verifyJoinTurnstile, type JoinRegistration, type JoinServiceEnv, type JoinVerification } from '../../src/lib/join-services.ts';

const MAX_BODY_BYTES = 4096;
const SUBMISSIONS_PREFIX = 'join-form/v1/submissions/';

interface JoinContext {
  request: Request;
  env: JoinServiceEnv & {
    MEDIA?: {
      put(key: string, value: string, options: {
        httpMetadata: { contentType: string; cacheControl: string };
        onlyIf: { etagDoesNotMatch: string };
      }): Promise<unknown>;
    };
  };
}

interface JoinServices {
  verify(token: unknown): Promise<JoinVerification>;
  save(key: string, body: string): Promise<unknown>;
  notify?(id: string, registration: JoinRegistration): Promise<boolean>;
}

function json(body: object, status: number, headers?: HeadersInit): Response {
  const merged = new Headers(headers);
  merged.set('Cache-Control', 'no-store');
  merged.set('X-Content-Type-Options', 'nosniff');
  return Response.json(body, { status, headers: merged });
}

class BodyTooLarge extends Error {}

async function readJson(request: Request): Promise<unknown> {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) throw new BodyTooLarge();
  if (!request.body) throw new Error('Missing body');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new BodyTooLarge();
      body += decoder.decode(next.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } catch (caught) {
    void reader.cancel().catch(() => {});
    throw caught;
  } finally {
    reader.releaseLock();
  }
}

export function onRequest({ request, env }: JoinContext): Promise<Response> {
  const turnstileSecret = env.TURNSTILE_SECRET?.trim();
  const mail = readJoinEmailConfig(env);
  const bucket = env.MEDIA;
  return handleJoinRequest(request, turnstileSecret && mail && bucket ? {
    verify: token => verifyJoinTurnstile(turnstileSecret, token, request),
    save: (key, body) => bucket.put(key, body, {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      onlyIf: { etagDoesNotMatch: '*' },
    }),
    notify: (id, registration) => sendJoinEmails(mail, id, registration),
  } : null);
}

export async function handleJoinRequest(request: Request, services: JoinServices | null): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'This form only accepts submissions.' }, 405, { Allow: 'POST' });
  }

  if (request.headers.get('Origin') !== new URL(request.url).origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return json({ error: 'Open the registration form on the band website to submit it.' }, 403);
  }

  if (!JOIN_TERMS || !services) {
    return json({ error: 'Registration is not accepting submissions yet.' }, 503);
  }

  const type = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (type !== 'application/json') {
    return json({ error: 'Send the registration as JSON.' }, 415);
  }

  let input: unknown;
  try {
    input = await readJson(request);
  } catch (caught) {
    return caught instanceof BodyTooLarge
      ? json({ error: 'The registration is too large.' }, 413)
      : json({ error: 'The registration could not be read.' }, 400);
  }

  const validation = validateJoinSubmission(input);
  const extra = input as { termsVersion?: unknown; website?: unknown; 'cf-turnstile-response'?: unknown } | null;
  if (extra?.website) return json({ error: 'The registration could not be submitted.' }, 400);
  if (!validation.ok) {
    return json({ error: validation.error, field: validation.field }, 400);
  }
  if (extra?.termsVersion !== JOIN_TERMS.version) {
    return json({ error: 'The registration terms have changed. Reload the form and review them again.' }, 409);
  }
  const verification = await services.verify(extra?.['cf-turnstile-response']);
  if (!verification.ok) {
    const { code } = verification;
    if (code === 'verification-unavailable') {
      return json({ error: 'The spam check is temporarily unavailable. Please try again shortly.', code }, 503);
    }
    return json({
      error: code === 'expired-token' ? 'The spam check expired. Select Submit to try again.' : 'The spam check could not be verified. Please try again.',
      code,
    }, 403);
  }

  const id = crypto.randomUUID();
  const key = `${SUBMISSIONS_PREFIX}${id}.json`;
  const registration = {
    submittedAt: new Date().toISOString(),
    termsVersion: JOIN_TERMS.version,
    ...validation.submission,
  };
  try {
    const saved = await services.save(key, JSON.stringify({
      schemaVersion: 1,
      ...registration,
    }));
    if (!saved) return json({ error: 'Your registration could not be saved. Please try again.' }, 503);
  } catch {
    return json({ error: 'Your registration could not be saved. Please try again.' }, 503);
  }
  const confirmationEmailSent = await services.notify?.(id, registration) ?? false;
  if (services.notify && !confirmationEmailSent) console.warn('Join registration email batch unconfirmed', { id });
  return json({ ok: true, confirmationEmailSent }, 201);
}
