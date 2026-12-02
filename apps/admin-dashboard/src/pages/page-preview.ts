import { PAGE_METADATA, renderPageHtml, type DriveFolderCache, type PageDocument, type PageSlug } from '@mmb/content';
import { siteOriginFor, type AdminMode } from './asset-urls';

export type PageContentSnapshot = { page: PageDocument; driveCaches: Record<string, DriveFolderCache> };

export async function openPagePreview(mode: AdminMode, slug: PageSlug, load: () => Promise<PageContentSnapshot>) {
  const origin = siteOriginFor(mode);
  const path = PAGE_METADATA[slug].path;
  const token = crypto.randomUUID();
  const tab = window.open(`${origin}${path}#mmb-preview=${token}`, '_blank');
  if (!tab) throw new Error('Allow pop-ups for the dashboard to open the preview.');

  let cleanup = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === origin && event.source === tab &&
          event.data?.type === 'mmb-preview-ready' && event.data.token === token) resolve();
    };
    const timeout = window.setTimeout(() => reject(new Error('The website preview did not load. Try again.')), 15000);
    cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timeout);
    };
    window.addEventListener('message', onMessage);
  });

  try {
    const [{ page, driveCaches }] = await Promise.all([load(), ready]);
    tab.postMessage({
      type: 'mmb-preview-content',
      token,
      path,
      seo: page.seo,
      html: renderPageHtml(page, { assetOrigin: window.location.origin, driveCaches }),
    }, origin);
  } catch (error) {
    tab.close();
    throw error;
  } finally {
    cleanup();
  }
}
