import { EATING_PLANS, GOAL_TYPES } from '../core/constants.js';
import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';

// LEFT-ALIGNED weight SVG chart: single weigh-in starts on the LEFT (padL), grows rightward!
function buildWeightSvg(entriesWithTrend, targetKg) {
  const w = 360;
  const h = 198;
  const padL = 40;
  const padR = 16;
  const padT = 20;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const allVals = entriesWithTrend.flatMap(e => [e.kg, e.trend]);
  if (targetKg > 20) allVals.push(targetKg);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(2, rawMax - rawMin);
  const minK = Math.floor(rawMin - span * 0.16);
  const maxK = Math.ceil(rawMax + span * 0.16);
  const rangeK = Math.max(1, maxK - minK);

  const yOf = val => padT + plotH - ((val - minK) / rangeK) * plotH;
  const totalSlots = entriesWithTrend.length === 1 ? 1 : Math.max(entriesWithTrend.length - 1, 1);
  const xOf = idx => padL + (idx / totalSlots) * plotW;

  let gridHtml = '';
  for (let i = 0; i <= 4; i++) {
    const val = minK + (rangeK * i) / 4;
    const y = yOf(val);
    gridHtml += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" />
      <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" fill="var(--muted)" font-size="10" font-weight="700" text-anchor="end">${Math.round(val)}</text>
    `;
  }

  let goalLineHtml = '';
  let projectionHtml = '';
  if (targetKg > 20) {
    const gy = yOf(targetKg);
    goalLineHtml = `
      <line x1="${padL}" y1="${gy.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="5,4" stroke-opacity="0.85" />
      <text x="${w - padR}" y="${(gy - 5).toFixed(1)}" fill="var(--accent)" font-size="9.5" font-weight="800" text-anchor="end">Hedef ${TimeUtil.fmt(targetKg)} kg</text>
    `;
    const firstY = yOf(entriesWithTrend[0].kg);
    projectionHtml = `
      <line x1="${padL}" y1="${firstY.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="var(--muted)" stroke-width="1.2" stroke-dasharray="3,4" stroke-opacity="0.55" />
    `;
  }

  let trendHtml = '';
  if (entriesWithTrend.length >= 2) {
    const tPts = entriesWithTrend.map((e, idx) => `${xOf(idx).toFixed(1)},${yOf(e.trend).toFixed(1)}`);
    trendHtml = `<polyline fill="none" stroke="var(--orange)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${tPts.join(' ')}" />`;
  }

  const rawPts = entriesWithTrend.map((e, idx) => `${xOf(idx).toFixed(1)},${yOf(e.kg).toFixed(1)}`);
  const rawLineHtml = entriesWithTrend.length >= 2
    ? `<polyline fill="none" stroke="var(--text)" stroke-opacity="0.55" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${rawPts.join(' ')}" />`
    : '';

  const dotsHtml = entriesWithTrend.map((e, idx) => {
    const x = xOf(idx);
    const y = yOf(e.kg);
    const showVal = entriesWithTrend.length <= 7 || idx === 0 || idx === entriesWithTrend.length - 1;
    const anchor = idx === 0 ? 'start' : (idx === entriesWithTrend.length - 1 && entriesWithTrend.length > 1 ? 'end' : 'middle');
    return `
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${idx === entriesWithTrend.length - 1 ? 5 : 3.5}" fill="${idx === entriesWithTrend.length - 1 ? 'var(--accent)' : 'var(--text)'}" stroke="var(--surface-2)" stroke-width="1.5" />
      ${showVal ? `<text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" fill="var(--text)" font-size="10" font-weight="800" text-anchor="${anchor}">${TimeUtil.fmt(e.kg)}</text>` : ''}
    `;
  }).join('');

  const firstLbl = TimeUtil.formatShortTurkishDate(entriesWithTrend[0].dateKey);
  const lastLbl = entriesWithTrend.length > 1
    ? TimeUtil.formatShortTurkishDate(entriesWithTrend[entriesWithTrend.length - 1].dateKey)
    : 'Hedef';

  return `
    <svg class="svg-chart" viewBox="0 0 ${w} ${h}">
      ${gridHtml}
      ${goalLineHtml}
      ${projectionHtml}
      ${rawLineHtml}
      ${trendHtml}
      ${dotsHtml}
      <text x="${padL}" y="${h - 8}" fill="var(--muted)" font-size="10" font-weight="700" text-anchor="start">${firstLbl}</text>
      <text x="${w - padR}" y="${h - 8}" fill="var(--muted)" font-size="10" font-weight="700" text-anchor="end">${lastLbl}</text>
    </svg>
  `;
}

function renderStreakDotsCard(app) {
  const { todayKey } = app.ensureActiveDay();
  const streak = MacroEngine.computeStreak(app.state);
  let activeCount = 0;
  let cells = '';

  for (let i = 13; i >= 0; i--) {
    const dk = TimeUtil.shiftDateKey(todayKey, -i);
    const dObj = app.state.days[dk];
    const ev = MacroEngine.evaluateDayStatus(dk, dObj, todayKey, app.state.goals);
    if (dObj && MacroEngine.getDayTotals(dObj).total.kcal > 0) activeCount++;
    const cls = [
      'streak-dot-cell',
      ev.calClass || '',
      i === 0 ? 'today' : ''
    ].filter(Boolean).join(' ');
    cells += `<div class="${cls}" title="${dk}">${dk.slice(8)}</div>`;
  }

  return `
    <div class="card card-tight">
      <div class="row-between">
        <span class="small fw-800">🔥 Son 14 Gün Kayıt Çubuğu</span>
        <span class="badge ${streak >= 5 ? 'green' : (streak > 0 ? 'orange' : '')}">${streak}g seri · ${activeCount}/14</span>
      </div>
      <div class="streak-dots-grid">${cells}</div>
    </div>
  `;
}

export function renderProfileView(app) {
  const p = app.state.profile || {};
  const activePlan = EATING_PLANS.find(x => x.id === app.state.plan?.id) || EATING_PLANS[0];
  const initial = (p.name || 'M').trim().charAt(0).toLocaleUpperCase('tr-TR');
  const goalMeta = GOAL_TYPES.find(g => g.id === p.goalType) || GOAL_TYPES[0];

  const { todayKey } = app.ensureActiveDay();
  const range = app.state.weightRangeDays;
  const cutoffKey = range > 0 ? TimeUtil.shiftDateKey(todayKey, -range) : '0000-00-00';

  const allEntries = Object.entries(app.state.weights || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, kg]) => ({ dateKey, kg: Number(kg) }));

  const filteredRaw = allEntries.filter(e => e.dateKey >= cutoffKey);
  const series = MacroEngine.computeWeightTrendSeries(filteredRaw);

  const startW = allEntries.length ? allEntries[0].kg : Number(p.startWeightKg || 0);
  const currentW = allEntries.length ? allEntries[allEntries.length - 1].kg : Number(p.currentWeightKg || 0);
  const targetW = Number(p.targetWeightKg || 0);
  const diffTotal = TimeUtil.round1(currentW - startW);
  const bfInfo = MacroEngine.estimateBodyFatPct(p);

  let trendNote = '';
  if (series.length >= 2) {
    const last = series[series.length - 1];
    const prev = series[series.length - 2];
    const rawDelta = TimeUtil.round1(last.kg - prev.kg);
    const trendDelta = TimeUtil.round1(last.trend - prev.trend);
    const isLoseGoal = p.goalType !== 'gain';
    if (isLoseGoal && rawDelta > 0.1 && trendDelta <= 0.05) {
      trendNote = `Tartı son kayıtta +${TimeUtil.fmt(rawDelta)} kg oynadı ama trend çizgin dengeli/aşağı yönlü — su tutulumu olabilir.`;
    } else if (isLoseGoal && trendDelta < 0) {
      trendNote = `Trend kilon ${TimeUtil.fmt(last.trend)} kg (${TimeUtil.fmt(trendDelta)} kg) — sağlam gidiyorsun.`;
    }
  }

  const showMilestones = Boolean(app.state.uiPrefs?.showMilestones);
  const milestones = showMilestones ? MacroEngine.buildMilestones(startW, targetW) : [];

  return `
    <div class="profile-hero" style="padding-bottom:16px;">
      <div class="row-between" style="align-items:flex-start;">
        <div class="row" style="gap:13px;">
          <div class="profile-avatar">${TimeUtil.escapeHtml(initial)}</div>
          <div>
            <div class="fw-900" style="font-size:21px;line-height:1.15;">${TimeUtil.escapeHtml(p.name || 'Kullanıcı')}</div>
            <div class="xs muted mt-4">${goalMeta.emoji} ${goalMeta.label} · ${activePlan.emoji} ${TimeUtil.escapeHtml(activePlan.name)}</div>
            <div class="mt-8">
              <span class="badge green">${app.state.goals.targetKcal} kcal / gün</span>
            </div>
          </div>
        </div>
        <button type="button" class="icon-circle" id="openSettingsBtn" aria-label="Tercihler ve Ayarlar">⚙️</button>
      </div>
    </div>

    <div class="page-pad">
      ${renderStreakDotsCard(app)}

      <div class="weight-stats-3">
        <div class="ws-box">
          <div class="ws-val">${startW ? `${TimeUtil.fmt(startW)}` : '—'}<span class="xs muted"> kg</span></div>
          <div class="ws-lbl">Başlangıç</div>
        </div>
        <div class="ws-box" style="border-color:var(--accent-border);">
          <div class="ws-val" style="color:var(--accent);">${currentW ? `${TimeUtil.fmt(currentW)}` : '—'}<span class="xs muted"> kg</span></div>
          <div class="ws-lbl">Mevcut</div>
        </div>
        <div class="ws-box">
          <div class="ws-val">${targetW ? `${TimeUtil.fmt(targetW)}` : '—'}<span class="xs muted"> kg</span></div>
          <div class="ws-lbl">Hedef</div>
        </div>
      </div>

      <button type="button" class="btn btn-accent btn-block btn-pill mb-12" id="addWeightMainBtn">⚖️ Bir Tartım Ekle</button>

      ${showMilestones && milestones.length ? `
        <div class="card card-tight">
          <div class="row-between mb-8">
            <span class="small fw-800">🏁 Aşamalı Kilometre Taşları</span>
            <span class="xs muted">${TimeUtil.fmt(startW)} → ${TimeUtil.fmt(targetW)} kg</span>
          </div>
          <div class="milestone-strip">
            ${milestones.map(m => {
              const reached = targetW < startW ? currentW <= m.kg : currentW >= m.kg;
              return `
                <div class="milestone-pill ${reached ? 'done' : ''} ${m.isFinal ? 'final' : ''}">
                  <div class="xs muted fw-700">${m.isFinal ? 'Hedef' : `Aşama ${m.index}`}</div>
                  <div class="small fw-900">${TimeUtil.fmt(m.kg)} kg</div>
                  <div class="xs">${reached ? '✓ Ulaşıldı' : 'Devam'}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="row-between mb-8">
          <div>
            <div class="section-title">Ağırlık Trendi</div>
            <div class="xs muted">
              ${allEntries.length >= 2 ? `Toplam: <strong style="color:${diffTotal <= 0 ? 'var(--accent)' : 'var(--orange)'}">${diffTotal > 0 ? '+' : ''}${TimeUtil.fmt(diffTotal)} kg</strong>` : 'İlk tartım soldan başlar, yenileri sağa eklenir'}
            </div>
          </div>
          <span class="badge">~%${TimeUtil.fmt(bfInfo.pct)} yağ</span>
        </div>

        <div class="seg-tabs mb-12">
          ${[[30, '30G'], [90, '90G'], [365, '1Y'], [0, 'Tümü']].map(([val, lbl]) => `
            <button type="button" class="seg-tab ${range === val ? 'active' : ''}" data-w-range="${val}">${lbl}</button>
          `).join('')}
        </div>

        ${series.length ? buildWeightSvg(series, targetW) : `
          <div class="notice small" style="text-align:center;">
            <div>Seçili aralıkta tartım kaydı yok.</div>
            <button type="button" class="btn btn-xs btn-accent mt-8" id="emptyAddWeightBtn">⚖️ İlk Tartımını Gir</button>
          </div>
        `}
        ${series.length ? `
          <div class="xs muted mt-8" style="display:flex;flex-wrap:wrap;gap:10px;">
            <span><strong style="color:var(--text);">●</strong> Tartım</span>
            ${series.length >= 2 ? `<span><strong style="color:var(--orange);">—</strong> Trend (yumuşatılmış)</span>` : ''}
            <span><strong style="color:var(--accent);">--</strong> Hedef</span>
            <span><strong style="color:var(--muted);">···</strong> Projeksiyon</span>
          </div>
        ` : ''}
        ${trendNote ? `<div class="notice ok xs mt-8">${TimeUtil.escapeHtml(trendNote)}</div>` : ''}
      </div>

      ${allEntries.length ? `
        <div class="card">
          <div class="small fw-800 mb-8">Son Tartımlar</div>
          <div class="stack" style="gap:6px;">
            ${allEntries.slice(-8).reverse().map(e => `
              <div class="food-row">
                <div>
                  <div class="food-row-title">${TimeUtil.fmt(e.kg)} kg</div>
                  <div class="xs muted">${TimeUtil.formatLongTurkishDate(e.dateKey)}</div>
                </div>
                <button type="button" class="icon-circle subtle" data-del-weight="${e.dateKey}" style="width:30px;height:30px;color:var(--danger);border-color:var(--danger-border);background:var(--danger-soft);">🗑</button>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export function bindProfileEvents(app) {
  document.getElementById('openSettingsBtn')?.addEventListener('click', () => app.openSettingsModal());
  document.getElementById('addWeightMainBtn')?.addEventListener('click', () => app.openWeightModal());
  document.getElementById('emptyAddWeightBtn')?.addEventListener('click', () => app.openWeightModal());
  document.querySelectorAll('[data-w-range]').forEach(btn => {
    btn.addEventListener('click', () => { app.state.weightRangeDays = Number(btn.dataset.wRange); app.save(); app.render(); });
  });
  document.querySelectorAll('[data-del-weight]').forEach(btn => {
    btn.addEventListener('click', () => app.deleteWeightEntry(btn.dataset.delWeight));
  });
}
