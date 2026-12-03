import { useEffect, useRef, useState } from 'react';
import { JOIN_TURNSTILE_ACTION, JOIN_TURNSTILE_SITE_KEY } from '../lib/join-form';

const development = import.meta.env.DEV;

type Turnstile = {
  render(container: HTMLElement, options: {
    sitekey: string;
    action: string;
    size?: 'normal' | 'compact';
    'response-field': boolean;
    callback: (token: string) => void;
    'expired-callback': () => void;
    'timeout-callback': () => void;
    'error-callback': () => void;
  }): string;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window { turnstile?: Turnstile }
}

let loadingScript: Promise<Turnstile> | undefined;

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loadingScript ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const fail = () => {
      script.remove();
      reject(new Error('Turnstile did not load'));
    };
    script.onload = () => window.turnstile ? resolve(window.turnstile) : fail();
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => {
    loadingScript = undefined;
    throw error;
  });
  return loadingScript;
}

export default function JoinTurnstile({ onToken, resetKey }: {
  onToken: (token: string | null) => void;
  resetKey: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const instance = useRef<{ api: Turnstile; id: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fail = () => {
      if (cancelled) return;
      onToken(null);
      setProblem(true);
    };
    void loadTurnstile().then(api => {
      if (cancelled || !container.current) return;
      const id = api.render(container.current, {
        sitekey: development ? '1x00000000000000000000AA' : JOIN_TURNSTILE_SITE_KEY,
        action: JOIN_TURNSTILE_ACTION,
        ...(development ? { size: container.current.clientWidth < 300 ? 'compact' : 'normal' } : {}),
        'response-field': false,
        callback: token => {
          if (cancelled) return;
          setProblem(false);
          onToken(token);
        },
        'expired-callback': () => { if (!cancelled) onToken(null); },
        'timeout-callback': fail,
        'error-callback': fail,
      });
      instance.current = { api, id };
    }).catch(fail);
    return () => {
      cancelled = true;
      if (instance.current) instance.current.api.remove(instance.current.id);
      instance.current = null;
    };
  }, [attempt, onToken]);

  useEffect(() => {
    if (instance.current) instance.current.api.reset(instance.current.id);
  }, [resetKey]);

  const retry = () => {
    setProblem(false);
    onToken(null);
    if (instance.current) instance.current.api.reset(instance.current.id);
    else setAttempt(value => value + 1);
  };

  return (
    <>
      <div className="join-registration-verification" data-invisible={!development || undefined} ref={container} />
      {problem && <p role="alert">
        The spam check could not load. <button type="button" onClick={retry}>Try again</button>
      </p>}
    </>
  );
}
