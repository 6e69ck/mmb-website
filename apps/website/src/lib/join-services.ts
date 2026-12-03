import { isJoinEmail, JOIN_TURNSTILE_ACTION, type JoinSubmission } from './join-form.ts';

const joinHostname = 'mmb.nickly.me';

type SiteVerification = { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
export type JoinVerification =
  | { ok: true }
  | { ok: false; code: 'invalid-token' | 'expired-token' | 'unexpected-hostname' | 'unexpected-action' | 'verification-unavailable' };

export async function siteVerify(secret: string, token: string) {
  const body = JSON.stringify({ secret, response: token, idempotency_key: crypto.randomUUID() });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(5000),
        redirect: 'manual',
      });
      const result = await response.json().catch(() => null) as SiteVerification | null;
      if (!response.ok || !result) console.warn('Turnstile Siteverify response unavailable', { status: response.status });
      if (result && response.status < 500 && !result['error-codes']?.includes('internal-error')) {
        return response.ok ? result : { success: false, 'error-codes': result['error-codes'] };
      }
    } catch (error) {
      // Retry an interrupted verification using the same idempotency key.
      console.warn('Turnstile Siteverify request failed', { type: error instanceof Error ? error.name : 'UnknownError' });
    }
  }
  return null;
}

export async function verifyJoinTurnstile(secret: string, token: unknown, request: Request): Promise<JoinVerification> {
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return { ok: false, code: 'invalid-token' };
  if (new URL(request.url).hostname !== joinHostname) return { ok: false, code: 'unexpected-hostname' };
  // The optional client IP can change between the browser challenge and the form POST.
  const result = await siteVerify(secret, token);
  const errors = result?.['error-codes'] || [];
  const configurationError = errors.find(error => ['invalid-input-secret', 'missing-input-secret', 'bad-request'].includes(error));
  if (configurationError) console.warn('Turnstile Siteverify configuration rejected', { code: configurationError });
  if (!result || configurationError) {
    return { ok: false, code: 'verification-unavailable' };
  }
  if (errors.includes('timeout-or-duplicate')) return { ok: false, code: 'expired-token' };
  if (result.success !== true) return { ok: false, code: 'invalid-token' };
  if (result.hostname !== joinHostname) return { ok: false, code: 'unexpected-hostname' };
  if (result.action !== JOIN_TURNSTILE_ACTION) return { ok: false, code: 'unexpected-action' };
  return { ok: true };
}

export interface JoinServiceEnv {
  TURNSTILE_SECRET?: string;
  RESEND_API_KEY?: string;
  FORM_RECIEVE_EMAIL?: string;
  FORM_FROM_EMAIL?: string;
  FORM_SEND_EMAIL?: string;
}

export function readJoinEmailConfig(env: JoinServiceEnv) {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.FORM_SEND_EMAIL?.trim() || env.FORM_FROM_EMAIL?.trim();
  const receive = env.FORM_RECIEVE_EMAIL?.trim();
  if (!apiKey || !from || !receive || !isJoinEmail(from) || !isJoinEmail(receive)) return null;
  return { apiKey, from, receive };
}

export type JoinRegistration = JoinSubmission & { submittedAt: string; termsVersion: string };

export async function sendJoinEmails(
  { apiKey, from, receive }: NonNullable<ReturnType<typeof readJoinEmailConfig>>,
  id: string,
  registration: JoinRegistration,
): Promise<boolean> {
  const { fullName, discordUsername, email, year, program, section, instrument, ownsInstrument, termsVersion, submittedAt } = registration;
  const sender = `McMaster Marching Band <${from}>`;
  const payload = [
    {
      from: sender,
      to: [receive],
      reply_to: email,
      subject: `[JOIN FORM] Submission (${fullName})`,
      text: [
        `Full name: ${fullName}`,
        `Discord username: ${discordUsername}`,
        `Email address: ${email}`,
        `Year: ${year}`,
        `Program: ${program}`,
        `Section: ${section}`,
        `Instrument: ${instrument ?? 'Not applicable'}`,
        `Own instrument: ${ownsInstrument === null ? 'Not applicable' : ownsInstrument ? 'Yes' : 'No'}`,
        `Agreed to the terms and conditions: Yes (${termsVersion})`,
        `Submitted at: ${submittedAt}`,
        `Registration ID: ${id}`,
      ].join('\n'),
    },
    {
      from: sender,
      to: [email],
      reply_to: receive,
      subject: 'McMaster Marching Band registration received',
      text: `Hi ${fullName},\n\nWe received your registration for the McMaster Marching Band. You selected ${section}${instrument ? ` (${instrument})` : ''}.\n\nWe’ll be in touch with more information. You can reply to this email if you have any questions.\n\nMcMaster Marching Band`,
    },
  ];
  const body = JSON.stringify(payload);

  // An ambiguous network failure can be retried safely with the same batch key.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `mmb-join/${id}`,
          'x-batch-validation': 'strict',
        },
        body,
        signal: AbortSignal.timeout(6000),
        redirect: 'manual',
      });
      if (response.ok) {
        const result = await response.json() as { data?: { id?: string }[] };
        if (result.data?.length === payload.length && result.data.every(item => typeof item.id === 'string')) return true;
      } else {
        await response.body?.cancel();
        if (response.status < 500) break;
      }
    } catch {
      // The provider may have accepted the batch before the connection failed.
    }
  }
  return false;
}
