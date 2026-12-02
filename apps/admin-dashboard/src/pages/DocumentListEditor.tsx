import { useRef, useState } from 'react';
import {
  documentDownloadUrl,
  isSafeDocumentFilename,
  newBlockId,
  type DocumentFileType,
  type DocumentRef,
} from '@mmb/content';
import { uploadContentAsset } from '../api';
import { Icon, Modal } from '../ui';
import { resolveDocumentUrl, type AdminMode } from './asset-urls';

const documentAccept = '.pdf,.xlsx,.xls,.csv,.docx';

function inferDocType(filename: string, mime: string): DocumentFileType {
  if (mime === 'application/pdf') return 'pdf';
  if (mime.includes('spreadsheetml') || /\.xlsx$/i.test(filename)) return 'xlsx';
  if (mime === 'application/vnd.ms-excel' || /\.xls$/i.test(filename)) return 'xls';
  if (mime === 'text/csv' || /\.csv$/i.test(filename)) return 'csv';
  if (mime.includes('wordprocessingml') || /\.docx$/i.test(filename)) return 'docx';
  return 'pdf';
}

async function uploadDocument(file: File): Promise<DocumentRef> {
  const uploaded = await uploadContentAsset(file);
  return {
    id: newBlockId(),
    label: uploaded.filename,
    filename: uploaded.filename,
    assetKey: uploaded.assetKey,
    sizeBytes: uploaded.sizeBytes,
    fileType: inferDocType(uploaded.filename, uploaded.contentType),
  };
}

function DocumentFilePicker({ label, disabled, onFile, primary = false }: {
  label: string;
  disabled: boolean;
  onFile: (file: File) => void;
  primary?: boolean;
}) {
  return (
    <label className={`button button-${primary ? 'primary' : 'secondary'} button-sm file-picker document-upload-button`} aria-disabled={disabled}>
      <Icon name="upload" size={14} />
      <span>{label}</span>
      <input type="file" accept={documentAccept} disabled={disabled} onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) onFile(file);
      }} />
    </label>
  );
}

export function DocumentDialog({ document: original, mode, onClose, onSave, onReset }: {
  document: DocumentRef;
  mode: AdminMode;
  onClose: () => void;
  onSave: (document: DocumentRef) => void;
  onReset?: () => void;
}) {
  const [document, setDocument] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const href = resolveDocumentUrl(document, mode);

  const replace = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      const uploaded = await uploadDocument(file);
      setDocument(current => ({
        ...uploaded,
        id: current.id,
        label: current.label === current.filename ? uploaded.filename : current.label,
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not replace the file.');
    } finally {
      setBusy(false);
    }
  };

  const filename = document.filename.trim();
  const extension = document.fileType === 'link' ? '' : `.${document.fileType}`;
  const saveName = extension && !filename.toLowerCase().endsWith(extension) && filename !== original.filename
    ? `${filename}${extension}` : filename;
  const valid = document.label.trim() && isSafeDocumentFilename(filename) && isSafeDocumentFilename(saveName);
  const downloadSource = mode === 'local' && !document.assetKey && document.legacyPath?.startsWith('/original/')
    ? document.legacyPath : href;
  const downloadHref = downloadSource && valid
    ? documentDownloadUrl({ ...document, filename: saveName }, downloadSource) : downloadSource;

  return (
    <Modal title="Edit document" onClose={onClose} busy={busy}>
      <form className="editor-form document-editor-form" onSubmit={event => {
        event.preventDefault();
        if (valid && !busy) onSave({ ...document, label: document.label.trim(), filename: saveName });
      }}>
        <label>
          <span>Display title</span>
          <input value={document.label} maxLength={240} required disabled={busy}
            onChange={event => setDocument({ ...document, label: event.target.value })} />
        </label>
        <label>
          <span>File name</span>
          <input value={document.filename} maxLength={240} required disabled={busy}
            onChange={event => setDocument({ ...document, filename: event.target.value })} />
          {filename && !isSafeDocumentFilename(saveName) && (
            <span className="inline-error">Enter a single file name without special characters such as slashes or colons.</span>
          )}
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <div className="document-dialog-tools">
          {href && <a className="button button-secondary button-sm" href={href} target="_blank" rel="noopener noreferrer">
            <Icon name="arrow" size={13} /> {document.fileType === 'link' ? 'Open link' : 'View file'}
          </a>}
          {downloadHref && document.fileType !== 'link' && (
            <a className="button button-secondary button-sm" href={downloadHref} download={valid ? saveName : undefined}>Download</a>
          )}
          <DocumentFilePicker label={busy ? 'Replacing…' : 'Replace file'} disabled={busy} onFile={file => void replace(file)} />
          {onReset && <button type="button" className="text-button" onClick={onReset} disabled={busy}>Use Drive original</button>}
        </div>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={!valid || busy}>Apply changes</button>
        </div>
      </form>
    </Modal>
  );
}

export function DocumentFileButton({ document, onClick }: { document: DocumentRef; onClick: () => void }) {
  return (
    <button type="button" className="document-editor-file" aria-haspopup="dialog" aria-label={`Edit ${document.filename}`} title={document.filename} onClick={onClick}>
      <span className="document-type">{document.fileType.toUpperCase()}</span>
      <span className="document-filename">{document.filename}</span>
      <Icon name="edit" size={14} />
    </button>
  );
}

export default function DocumentListEditor({ documents, mode, onChange }: {
  documents: DocumentRef[];
  mode: AdminMode;
  onChange: (documents: DocumentRef[]) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef({ documents, onChange });
  latest.current = { documents, onChange };
  const editing = documents.find(document => document.id === editingId);

  const add = async (file: File) => {
    setBusy(true);
    setError('');
    try {
      const uploaded = await uploadDocument(file);
      latest.current.onChange([...latest.current.documents, uploaded]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Document upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, to: number) => {
    const updated = [...documents];
    [updated[index], updated[to]] = [updated[to], updated[index]];
    onChange(updated);
  };

  return (
    <div className="document-editor">
      <div className="sublist-header document-editor-header">
        <strong>Documents ({documents.length})</strong>
        <DocumentFilePicker label={busy ? 'Uploading…' : 'Upload PDF / XLSX / DOCX'} disabled={busy || documents.length >= 100} onFile={file => void add(file)} primary />
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="document-editor-list">
        {documents.map((document, index) => (
          <div className="document-editor-row" key={document.id}>
            <DocumentFileButton document={document} onClick={() => setEditingId(document.id)} />
            <div className="nested-actions">
              <button type="button" className="icon-button" aria-label="Move document up" disabled={index === 0} onClick={() => move(index, index - 1)}><Icon name="up" size={15} /></button>
              <button type="button" className="icon-button" aria-label="Move document down" disabled={index === documents.length - 1} onClick={() => move(index, index + 1)}><Icon name="down" size={15} /></button>
              <button type="button" className="icon-button danger" aria-label={`Remove ${document.filename}`} onClick={() => onChange(documents.filter(item => item.id !== document.id))}><Icon name="trash" size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      {editing && <DocumentDialog key={editing.id} document={editing} mode={mode} onClose={() => setEditingId(null)} onSave={result => {
        onChange(documents.map(document => document.id === result.id ? result : document));
        setEditingId(null);
      }} />}
    </div>
  );
}
