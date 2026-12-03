import { JOIN_TERMS, validateJoinSubmission } from '../../src/lib/join-form';
import { readJoinEmailConfig, sendJoinEmails, verifyJoinTurnstile, type JoinServiceEnv } from '../../src/lib/join-services';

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

export async function onRequest({ request, env }: JoinContext): Promise<Response> {
  if (request.method !== 'POST') {
    return json({ error: 'This form only accepts submissions.' }, 405, { Allow: 'POST' });
  }

  if (request.headers.get('Origin') !== new URL(request.url).origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return json({ error: 'Open the registration form on the band website to submit it.' }, 403);
  }

  const turnstileSecret = env.TURNSTILE_SECRET?.trim();
  const mail = readJoinEmailConfig(env);
  if (!JOIN_TERMS || !env.MEDIA || !turnstileSecret || !mail) {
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
  if (!await verifyJoinTurnstile(turnstileSecret, extra?.['cf-turnstile-response'], request)) {
    return json({ error: 'The spam check could not be verified. Please complete it again.' }, 403);
  }

  const id = crypto.randomUUID();
  const key = `${SUBMISSIONS_PREFIX}${id}.json`;
  const registration = {
    submittedAt: new Date().toISOString(),
    termsVersion: JOIN_TERMS.version,
    ...validation.submission,
  };
  try {
    const saved = await env.MEDIA.put(key, JSON.stringify({
      schemaVersion: 1,
      ...registration,
    }), {
      httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
      onlyIf: { etagDoesNotMatch: '*' },
    });
    if (!saved) return json({ error: 'Your registration could not be saved. Please try again.' }, 503);
  } catch {
    return json({ error: 'Your registration could not be saved. Please try again.' }, 503);
  }
  const confirmationEmailSent = await sendJoinEmails(mail, id, registration);
  if (!confirmationEmailSent) console.warn('Join registration email batch unconfirmed', { id });
  return json({ ok: true, confirmationEmailSent }, 201);
}
