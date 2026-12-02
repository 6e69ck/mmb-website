import { useState } from 'react';
import { isHexColor, sectionBackgroundColor, type SectionBackground } from '@mmb/content';
import { Icon, Modal } from '../ui';

const presets: Array<{ value: SectionBackground; label: string }> = [
  { value: 'white', label: 'White' },
  { value: '#f5f5f5', label: 'Mist' },
  { value: 'gray', label: 'Light gray' },
  { value: '#cccccc', label: 'Silver' },
  { value: '#666666', label: 'Slate' },
  { value: '#292929', label: 'Charcoal' },
  { value: '#7a003c', label: 'Maroon' },
  { value: '#58002b', label: 'Deep maroon' },
  { value: '#faf5f7', label: 'Blush' },
  { value: '#fdbf57', label: 'Gold' },
];

function presetFor(value: SectionBackground) {
  return presets.find(preset => sectionBackgroundColor(preset.value) === sectionBackgroundColor(value));
}

export default function SectionColorPicker({ value = 'white', onChange, label = 'Section background' }: {
  value?: SectionBackground;
  onChange: (value: SectionBackground) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState('');
  const current = sectionBackgroundColor(value);
  const normalized = hex.trim().toLowerCase();
  const selected = isHexColor(normalized) ? normalized : null;
  const close = () => setOpen(false);
  const name = presetFor(value)?.label || current.toUpperCase();

  return (
    <>
      <button type="button" className="section-color-trigger" aria-label={`${label}: ${name}`} aria-haspopup="dialog"
        title={`${label}: ${name}`} onClick={() => { setHex(current); setOpen(true); }}>
        <span className="section-color-swatch" style={{ backgroundColor: current }} aria-hidden="true" />
        <span>Color</span>
      </button>
      {open && <Modal title={label} onClose={close}>
        <form className="editor-form section-color-form" onSubmit={event => {
          event.preventDefault();
          if (!selected) return;
          onChange(presetFor(selected)?.value || selected);
          close();
        }}>
          <div className="section-color-palette" role="group" aria-label="Preset colors">
            {presets.map(preset => {
              const color = sectionBackgroundColor(preset.value);
              const active = color === selected;
              return (
                <button key={preset.value} type="button" className="section-color-option" aria-pressed={active} onClick={() => setHex(color)}>
                  <span className="section-color-tile" style={{ backgroundColor: color }} aria-hidden="true">
                    {active && <span><Icon name="check" size={15} /></span>}
                  </span>
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
          <label>
            <span>Custom hex color</span>
            <div className="section-color-custom">
              <input value={hex} onChange={event => setHex(event.target.value)} maxLength={7} pattern="#[a-fA-F0-9]{6}"
                placeholder="#7A003C" autoComplete="off" spellCheck={false} aria-invalid={!selected} />
              <span className="section-color-swatch" style={{ backgroundColor: selected || 'transparent' }} aria-hidden="true" />
            </div>
          </label>
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={close}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={!selected}>Apply color</button>
          </div>
        </form>
      </Modal>}
    </>
  );
}
