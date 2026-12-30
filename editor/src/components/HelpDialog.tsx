/** Quick guide to the editor: navigation, selection, shortcuts and the 3D preview. */
export function HelpDialog({ onClose, onContact }: { onClose: () => void; onContact?: () => void }) {
  const keys: [string, string][] = [
    ["Ctrl + Z / Ctrl + Y", "Undo / redo"],
    ["Ctrl + C / Ctrl + V", "Copy / paste items (also between Outside and Inside)"],
    ["Ctrl + V", "Paste an image or PDF copied from another app"],
    ["Ctrl + D", "Duplicate the selection"],
    ["Ctrl + A", "Select everything on this side"],
    ["Delete", "Remove the selection"],
    ["Arrow keys", "Nudge 1 mm (Shift: 10 mm)"],
    ["Space + drag", "Move the sheet with any tool"],
    ["Ctrl + S", "Save"],
    ["Esc", "Deselect"],
  ];
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal help-modal">
        <header className="modal-head">
          <h2 id="help-title">Using the editor</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close help">✕</button>
        </header>
        <div className="modal-body">
          <ul className="help-list">
            <li><strong>Move around the dieline:</strong> drag empty space (or hold Space and drag), scroll to zoom, and use the frame button to fit the sheet.</li>
            <li><strong>Select artwork:</strong> click it. Shift+click adds an item; the Select-area tool (or Shift+drag) draws a box around several items to move them together.</li>
            <li><strong>Select a panel:</strong> click it on the dieline or the 3D box — new artwork goes to the selected panel.</li>
            <li><strong>Add artwork fast:</strong> drop a file onto any panel, or copy a logo and press Ctrl+V.</li>
            <li><strong>Check the print:</strong> the eye button hides guides and labels to show the artwork as printed.</li>
            <li><strong>3D preview:</strong> drag to rotate, scroll to zoom; Closed, Open and Flat show the lid and the unfolded sheet. Download a mockup image, pick a background, or add a second box in another pose.</li>
            <li><strong>Your work is kept:</strong> it saves automatically in this browser. Save gives you a private link, and Open lets you download or reopen a design file.</li>
          </ul>
          <h3>Keyboard shortcuts</h3>
          <dl className="help-keys">
            {keys.map(([k, v]) => (
              <div key={k}>
                <dt><kbd>{k}</kbd></dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <footer className="modal-foot">
            {onContact && (
              <button className="btn" onClick={onContact}>
                Need help with your box? Contact us
              </button>
            )}
            <button className="btn primary" onClick={onClose}>Got it</button>
          </footer>
        </div>
      </div>
    </div>
  );
}
