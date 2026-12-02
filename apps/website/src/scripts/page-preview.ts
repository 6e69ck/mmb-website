const token = location.hash.match(/^#mmb-preview=([a-f0-9-]{36})$/)?.[1];
const content = document.getElementById('wsite-content');

if (token && content) {
  const opener: Window | null = window.opener;
  const adminOrigins = import.meta.env.DEV
    ? ['http://127.0.0.1:5174', 'http://localhost:5174']
    : ['https://admin.mmb.nickly.me'];
  const path = location.pathname.replace(/\/$/, '');
  const showMessage = (message: string) => {
    const section = document.createElement('p');
    section.className = 'container';
    section.setAttribute('role', 'status');
    section.textContent = message;
    content.replaceChildren(section);
    document.documentElement.classList.remove('page-preview-loading');
  };

  if (opener) {
    document.title = 'Loading preview…';
    showMessage('Loading preview…');
    const receive = (event: MessageEvent) => {
      const data = event.data;
      if (event.source !== opener || !adminOrigins.includes(event.origin) ||
          data?.type !== 'mmb-preview-content' || data.token !== token || data.path !== path ||
          typeof data.html !== 'string' || typeof data.seo?.title !== 'string') return;
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      window.opener = null;
      document.title = `Preview · ${data.seo.title}`;
      document.querySelector('meta[name="description"]')?.setAttribute('content', data.seo.description || '');
      content.innerHTML = data.html;
    };
    const timeout = window.setTimeout(() => {
      window.removeEventListener('message', receive);
      window.opener = null;
      showMessage('This preview expired. Open it again from the dashboard.');
    }, 20000);
    window.addEventListener('message', receive);
    for (const origin of adminOrigins) opener.postMessage({ type: 'mmb-preview-ready', token }, origin);
  } else {
    document.title = 'Preview expired';
    showMessage('This preview expired. Open it again from the dashboard.');
  }
}
