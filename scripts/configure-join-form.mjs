import { accountId, cloudflare } from './cloudflare-client.mjs';
import { readJoinEmailConfig } from '../apps/website/src/lib/join-services.ts';

const secret = process.env.TURNSTILE_SECRET?.trim();
const mail = readJoinEmailConfig(process.env);
if (!secret || !mail) {
  console.error('Set TURNSTILE_SECRET, RESEND_API_KEY, FORM_RECIEVE_EMAIL, and FORM_SEND_EMAIL in the ignored root .env.');
  process.exit(1);
}

const projectPath = `/accounts/${accountId}/pages/projects/mmb-website`;
try {
  const project = await cloudflare(projectPath);
  const production = project.deployment_configs?.production;
  if (project.name !== 'mmb-website' || !production) throw new Error('Website production environment missing.');
  const values = {
    TURNSTILE_SECRET: secret,
    RESEND_API_KEY: mail.apiKey,
    FORM_RECIEVE_EMAIL: mail.receive,
    FORM_SEND_EMAIL: mail.from,
  };
  const env_vars = Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, { type: 'secret_text', value }]),
  );
  const updated = await cloudflare(projectPath, {
    method: 'PATCH',
    body: { deployment_configs: { production: { env_vars, wrangler_config_hash: production.wrangler_config_hash } } },
  });
  const bindings = updated.deployment_configs?.production?.env_vars;
  if (!Object.keys(values).every(name => bindings?.[name]?.type === 'secret_text')) {
    throw new Error('Bindings not confirmed.');
  }
  console.log('Configured the Join form bindings for mmb-website production. Redeploy the website to use them.');
} catch (error) {
  const status = error?.status;
  console.error(`Could not configure the Join form production bindings${status ? ` (HTTP ${status})` : ''}.`);
  process.exitCode = 1;
}
