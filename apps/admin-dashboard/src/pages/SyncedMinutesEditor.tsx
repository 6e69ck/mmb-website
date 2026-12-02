import { useState } from 'react';
import type { DocumentRef, DriveFileEntry, DriveFolderCache } from '@mmb/content';
import { DocumentDialog, DocumentFileButton } from './DocumentListEditor';
import type { AdminMode } from './asset-urls';

function driveDocument(file: DriveFileEntry): DocumentRef {
  return {
    id: file.id,
    filename: file.name.slice(0, 240),
    label: file.name.slice(0, 240),
    fileType: 'link',
    externalUrl: file.webViewLink,
    sizeBytes: file.size,
  };
}

export default function SyncedMinutesEditor({ cache, edits, mode, onChange }: {
  cache: DriveFolderCache;
  edits: DocumentRef[];
  mode: AdminMode;
  onChange: (edits: DocumentRef[]) => void;
}) {
  const [selected, setSelected] = useState<DriveFileEntry | null>(null);
  const byId = new Map(edits.map(document => [document.id, document]));
  const fileCount = cache.rootFiles.length + cache.subfolders.reduce((total, folder) => total + folder.files.length, 0);
  const rows = (files: DriveFileEntry[]) => (
    <div className="document-editor-list">
      {files.map(file => (
        <div className="document-editor-row" key={file.id}>
          <DocumentFileButton document={byId.get(file.id) || driveDocument(file)} onClick={() => setSelected(file)} />
        </div>
      ))}
    </div>
  );

  return (
    <div className="drive-cache-summary">
      <details>
        <summary><strong>Synced Drive files ({fileCount})</strong></summary>
        <p>Changes here apply to the website. The original stays in Google Drive.</p>
        {cache.subfolders.filter(folder => folder.files.length).map(folder => (
          <div className="synced-minute-group" key={folder.id}>
            <strong>{folder.name} ({folder.files.length})</strong>
            {rows(folder.files)}
          </div>
        ))}
        {rows(cache.rootFiles)}
      </details>
      {selected && (
        <DocumentDialog key={selected.id} document={byId.get(selected.id) || driveDocument(selected)} mode={mode}
          onClose={() => setSelected(null)}
          onSave={document => {
            onChange([...edits.filter(edit => edit.id !== document.id), document]);
            setSelected(null);
          }}
          onReset={byId.has(selected.id) ? () => {
            onChange(edits.filter(edit => edit.id !== selected.id));
            setSelected(null);
          } : undefined}
        />
      )}
    </div>
  );
}
