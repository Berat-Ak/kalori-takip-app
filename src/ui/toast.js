import { TimeUtil } from '../core/time.js';

let toastTimer = null;
let pendingUndoFn = null;

export const Toast = {
  show(message, { undoFn = null, duration = 3600 } = {}) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    pendingUndoFn = undoFn;

    root.innerHTML = `
      <div class="toast show" role="status">
        <span>${TimeUtil.escapeHtml(message)}</span>
        ${undoFn ? `<button type="button" class="btn btn-xs btn-accent" id="toastUndoBtn">↶ Geri Al</button>` : ''}
      </div>
    `;

    const undoBtn = document.getElementById('toastUndoBtn');
    if (undoBtn && undoFn) {
      undoBtn.onclick = () => {
        const fn = pendingUndoFn;
        pendingUndoFn = null;
        this.hide();
        fn?.();
      };
    }

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => this.hide(), duration);
  },

  hide() {
    clearTimeout(toastTimer);
    pendingUndoFn = null;
    const root = document.getElementById('toastRoot');
    if (root) {
      const el = root.querySelector('.toast');
      if (el) el.classList.remove('show');
    }
  }
};
