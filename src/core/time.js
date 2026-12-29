export const TimeUtil = {
  getEffectiveDateKey(cutoffHour = 0, now = new Date()) {
    const shifted = new Date(now.getTime() - Number(cutoffHour || 0) * 3600 * 1000);
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Istanbul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(shifted);
    const y = parts.find(p => p.type === 'year')?.value;
    const m = parts.find(p => p.type === 'month')?.value;
    const d = parts.find(p => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  },

  getIstanbulShortClock(now = new Date()) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(now);
  },

  formatShortTurkishDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short'
    }).format(new Date(Date.UTC(y, m - 1, d)));
  },

  formatLongTurkishDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'long',
      weekday: 'short'
    }).format(new Date(Date.UTC(y, m - 1, d)));
  },

  shiftDateKey(dateKey, deltaDays) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  },

  toTitleCaseTR(str = '') {
    return String(str)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR'))
      .join(' ');
  },

  round1(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 10) / 10;
  },

  roundInt(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n);
  },

  fmt(v) {
    const n = TimeUtil.round1(v);
    return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
  },

  uid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return 'id_' + crypto.randomUUID().slice(0, 12);
    }
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  },

  escapeHtml(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};
