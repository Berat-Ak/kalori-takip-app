import { TimeUtil } from '../core/time.js';

export const ModalManager = {
  stack: [],

  open({ id, html, fullscreen = false, onClose = null }) {
    this.close(id, true);
    const root = document.getElementById('modalRoot');
    const backdrop = document.createElement('div');
    backdrop.id = id;
    backdrop.className = `modal-backdrop open${fullscreen ? ' fullscreen' : ''}`;
    backdrop.innerHTML = `<div class="modal-sheet${fullscreen ? ' fullscreen' : ''}" data-sheet>${html}</div>`;

    if (!fullscreen) {
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) this.close(id);
      });
    }

    root.appendChild(backdrop);
    this.stack.push({ id, onClose });
    return backdrop;
  },

  close(id, silent = false) {
    const el = document.getElementById(id);
    if (el) el.remove();
    const idx = this.stack.findIndex(x => x.id === id);
    if (idx !== -1) {
      const [entry] = this.stack.splice(idx, 1);
      if (!silent) entry.onClose?.();
    }
  },

  closeTop() {
    if (!this.stack.length) return false;
    const top = this.stack[this.stack.length - 1];
    this.close(top.id);
    return true;
  },

  confirm({ title, message, confirmText = 'Onayla', cancelText = 'Vazgeç', danger = false }) {
    return new Promise(resolve => {
      const id = 'modal_confirm';
      this.open({
        id,
        onClose: () => resolve(false),
        html: `
          <div class="sheet-handle"></div>
          <div class="section-title" style="font-size:17px;">${TimeUtil.escapeHtml(title)}</div>
          <p class="muted small mt-8" style="margin-bottom:16px;">${TimeUtil.escapeHtml(message)}</p>
          <div class="grid-2">
            <button type="button" class="btn" id="cfmCancel">${TimeUtil.escapeHtml(cancelText)}</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-accent'}" id="cfmOk">${TimeUtil.escapeHtml(confirmText)}</button>
          </div>
        `
      });
      document.getElementById('cfmCancel').onclick = () => {
        this.close(id, true);
        resolve(false);
      };
      document.getElementById('cfmOk').onclick = () => {
        this.close(id, true);
        resolve(true);
      };
    });
  },

  alert({ title, message, okText = 'Tamam' }) {
    return new Promise(resolve => {
      const id = 'modal_alert';
      this.open({
        id,
        onClose: () => resolve(),
        html: `
          <div class="sheet-handle"></div>
          <div class="section-title" style="font-size:17px;">${TimeUtil.escapeHtml(title)}</div>
          <p class="muted small mt-8" style="margin-bottom:16px;">${TimeUtil.escapeHtml(message)}</p>
          <button type="button" class="btn btn-accent btn-block" id="alrtOk">${TimeUtil.escapeHtml(okText)}</button>
        `
      });
      document.getElementById('alrtOk').onclick = () => {
        this.close(id, true);
        resolve();
      };
    });
  }
};
