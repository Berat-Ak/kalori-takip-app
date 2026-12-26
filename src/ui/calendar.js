import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';

export function openCalendarPopup(app) {
  const { todayKey } = app.ensureActiveDay();
  const id = 'modal_calendar_popup';

  const render = () => {
    const activeKey = app.state.activeDateKey;
    const year = app.state.calYear;
    const month = app.state.calMonth;
    const monthTitle = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'UTC',
      month: 'long',
      year: 'numeric'
    }).format(new Date(Date.UTC(year, month, 1)));

    const firstDow = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    let hitCount = 0;
    let loggedCount = 0;
    let kcalSum = 0;
    let cellsHtml = '';

    ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].forEach(d => {
      cellsHtml += `<div class="cal-dow">${d}</div>`;
    });
    for (let i = 0; i < firstDow; i++) cellsHtml += `<div class="cal-cell empty"></div>`;

    for (let day = 1; day <= daysInMonth; day++) {
      const dk = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dObj = app.state.days[dk];
      const ev = MacroEngine.evaluateDayStatus(dk, dObj, todayKey, app.state.goals);
      const { total } = MacroEngine.getDayTotals(dObj);

      if (!dObj?.isException && total.kcal > 0) {
        loggedCount++;
        kcalSum += total.kcal;
      }
      if (ev.isHit) hitCount++;

      const cls = [
        'cal-cell',
        ev.calClass || '',
        dk === activeKey ? 'selected' : '',
        dk === todayKey ? 'today' : ''
      ].filter(Boolean).join(' ');

      cellsHtml += `
        <button type="button" class="${cls}" data-cal-pick="${dk}">
          <span class="cal-num">${day}</span>
          <span class="cal-kcal">${dObj?.isException ? 'İst.' : total.kcal > 0 ? TimeUtil.roundInt(total.kcal) : ''}</span>
        </button>
      `;
    }

    const avgKcal = loggedCount > 0 ? Math.round(kcalSum / loggedCount) : 0;

    ModalManager.open({
      id,
      html: `
        <div class="sheet-handle"></div>
        <div class="row-between mb-12">
          <div class="fw-900" style="font-size:17px;text-transform:capitalize;">${monthTitle}</div>
          <div class="row" style="gap:5px;">
            <button type="button" class="icon-circle subtle" id="cpPrev">‹</button>
            <button type="button" class="btn btn-xs" id="cpToday">Bugün</button>
            <button type="button" class="icon-circle subtle" id="cpNext">›</button>
          </div>
        </div>

        <div class="grid-3 mb-12" style="text-align:center;">
          <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;">${loggedCount}</div><div class="ws-lbl">Kayıtlı</div></div>
          <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;color:var(--accent);">${hitCount}</div><div class="ws-lbl">Hedef İçi</div></div>
          <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;">${avgKcal || '—'}</div><div class="ws-lbl">Ort. kcal</div></div>
        </div>

        <div class="cal-grid">${cellsHtml}</div>

        <div class="row mt-12" style="flex-wrap:wrap;gap:6px;justify-content:center;">
          <span class="badge green">Hedef İçi</span>
          <span class="badge amber">Sınır / Düşük P</span>
          <span class="badge danger">Aşıldı / Eksik</span>
          <span class="badge indigo">İstisna</span>
        </div>
      `
    });

    document.getElementById('cpPrev').onclick = () => {
      app.shiftCalMonth(-1);
      render();
    };
    document.getElementById('cpNext').onclick = () => {
      app.shiftCalMonth(1);
      render();
    };
    document.getElementById('cpToday').onclick = () => {
      app.jumpToToday();
      app.state.calYear = Number(todayKey.slice(0, 4));
      app.state.calMonth = Number(todayKey.slice(5, 7)) - 1;
      ModalManager.close(id);
    };
    document.querySelectorAll('[data-cal-pick]').forEach(btn => {
      btn.onclick = () => {
        app.state.activeDateKey = btn.dataset.calPick;
        app.ensureActiveDay();
        app.save();
        ModalManager.close(id);
        app.render();
      };
    });
  };

  render();
}
