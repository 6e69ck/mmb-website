import { useEffect, useState } from 'react';
import type { PageSlug } from '@mmb/content';
import { api } from '../api';
import { Icon, Modal } from '../ui';
import type { AdminMode } from './asset-urls';
import { openPagePreview, type PageContentSnapshot } from './page-preview';

type VersionSummary = {
  versionId: string;
  shortId: string;
  message: string;
  author: string;
  timestamp: string;
};

export default function HistoryDrawer({
  slug,
  mode,
  currentRevision,
  onClose,
  onRestored,
}: {
  slug: PageSlug;
  mode: AdminMode;
  currentRevision: number;
  onClose: () => void;
  onRestored: (result: PageContentSnapshot) => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyRestore, setBusyRestore] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ versions: VersionSummary[] }>(`/api/admin/pages/${slug}/history`)
      .then(res => {
        if (!active) return;
        setVersions(res.versions);
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load version history.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const loadPreview = async (versionId: string) => {
    setError('');
    try {
      await openPagePreview(mode, slug, () => api<PageContentSnapshot>(`/api/admin/pages/${slug}/history/${encodeURIComponent(versionId)}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load version preview.');
    }
  };

  const restore = async (versionId: string) => {
    setBusyRestore(versionId);
    setError('');
    try {
      const res = await api<PageContentSnapshot>(`/api/admin/pages/${slug}/rollback`, {
        method: 'POST',
        body: JSON.stringify({
          versionId,
          expectedRevision: currentRevision,
        }),
      });
      onRestored(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore this version.');
    } finally {
      setBusyRestore(null);
    }
  };

  return (
    <Modal
      title="Version History"
      description="Revisions saved to R2. Previews open in a new tab."
      onClose={onClose}
      busy={Boolean(busyRestore)}
    >
      <div className="history-modal-body">
        {error && <div className="form-error">{error}</div>}
        {loading ? (
          <div className="loading-state">
            <span className="loading-spinner" />
            <span>Loading versions…</span>
          </div>
        ) : !versions.length ? (
          <p className="history-empty">No saved revisions yet. Publish your first update to record history.</p>
        ) : (
          <ul className="history-list">
            {versions.map(v => (
              <li key={v.versionId}>
                <div className="history-meta">
                  <span className="history-version">{v.shortId}</span>
                  <time>{v.timestamp ? new Date(v.timestamp).toLocaleString() : ''}</time>
                </div>
                <strong>{v.message}</strong>
                <small>{v.author}</small>
                <div className="history-actions">
                  <button type="button" className="text-button" onClick={() => void loadPreview(v.versionId)}>
                    <Icon name="eye" size={14} /> Preview
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={Boolean(busyRestore)}
                    onClick={() => void restore(v.versionId)}
                  >
                    {busyRestore === v.versionId ? 'Restoring…' : 'Restore'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
