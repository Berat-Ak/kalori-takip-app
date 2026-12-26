import { EATING_PLANS, GOAL_TYPES } from '../core/constants.js';
import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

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

  // Always anchor first weigh-in on the LEFT (padL).
  // When only 1 entry exists, plot grows toward target on the RIGHT edge.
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

    // Projection guide line from FIRST weigh-in (left) toward target weight (right)
    const firstY = yOf(entriesWithTrend[0].kg);
    projectionHtml = `
      <line x1="${padL}" y1="${firstY.toFixed(1)}" x2="${w - padR}" y2="${gy.toFixed(1)}" stroke="var(--muted)" stroke-width="1.2" stroke-dasharray="3,4" stroke-opacity="0.55" />
    `;
  }

  // Smoothed Trend EMA line
  let trendHtml = '';
  if (entriesWithTrend.length >= 2) {
    const tPts = entriesWithTrend.map((e, idx) => `${xOf(idx).toFixed(1)},${yOf(e.trend).toFixed(1)}`);
    trendHtml = `<polyline fill="none" stroke="var(--orange)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="${tPts.join(' ')}" />`;
  }

  // Raw scale line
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

function renderWeightPane(app) {
  const { todayKey } = app.ensureActiveDay();
  const range = app.state.weightRangeDays;
  const cutoffKey = range > 0 ? TimeUtil.shiftDateKey(todayKey, -range) : '0000-00-00';

  const allEntries = Object.entries(app.state.weights || {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, kg]) => ({ dateKey, kg: Number(kg) }));

  const filteredRaw = allEntries.filter(e => e.dateKey >= cutoffKey);
  const series = MacroEngine.computeWeightTrendSeries(filteredRaw);

  const startW = allEntries.length ? allEntries[0].kg : Number(app.state.profile.startWeightKg || 0);
  const currentW = allEntries.length ? allEntries[allEntries.length - 1].kg : Number(app.state.profile.currentWeightKg || 0);
  const targetW = Number(app.state.profile.targetWeightKg || 0);
  const diffTotal = TimeUtil.round1(currentW - startW);
  const bfInfo = MacroEngine.estimateBodyFatPct(app.state.profile);

  // Calming trend note
  let trendNote = '';
  if (series.length >= 2) {
    const last = series[series.length - 1];
    const prev = series[series.length - 2];
    const rawDelta = TimeUtil.round1(last.kg - prev.kg);
    const trendDelta = TimeUtil.round1(last.trend - prev.trend);
    const isLoseGoal = app.state.profile.goalType !== 'gain';
    if (isLoseGoal && rawDelta > 0.1 && trendDelta <= 0.05) {
      trendNote = `Tartı son kayıtta +${TimeUtil.fmt(rawDelta)} kg oynadı ama trend çizgin hâlâ dengeli/aşağı yönlü — su tutulumu olabilir.`;
    } else if (isLoseGoal && trendDelta < 0) {
      trendNote = `Trend kilon ${TimeUtil.fmt(last.trend)} kg (${TimeUtil.fmt(trendDelta)} kg) — sağlam gidiyorsun.`;
    }
  }

  // Optional Milestones (user-togglable!)
  const showMilestones = Boolean(app.state.uiPrefs?.showMilestones);
  const milestones = showMilestones ? MacroEngine.buildMilestones(startW, targetW) : [];

  return `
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

      ${series.length ? buildWeightSvg(series, targetW) : `<div class="notice small">Seçili aralıkta tartım kaydı yok.</div>`}
      ${series.length ? `
        <div class="xs muted mt-8" style="display:flex;flex-wrap:wrap;gap:10px;">
          <span><strong style="color:var(--text);">●</strong> Gerçek tartım</span>
          ${series.length >= 2 ? `<span><strong style="color:var(--orange);">—</strong> Trend (EMA)</span>` : ''}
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
  `;
}

function renderPlanPane(app) {
  const activePlan = app.state.plan || { id: 'balanced', ratios: { protein: 30, carb: 40, fat: 30 } };
  const targetKcal = app.state.goals.targetKcal || 1800;
  const activeMeta = EATING_PLANS.find(p => p.id === activePlan.id) || EATING_PLANS[0];
  const macros = MacroEngine.macrosFromKcal(targetKcal, activePlan.ratios, activePlan.fiberPer1000 || activeMeta.fiberPer1000);
  const prog = MacroEngine.calculateProgram(app.state.profile, activePlan);

  return `
    <div class="card">
      <div class="row-between">
        <div>
          <span class="badge green">Aktif Plan</span>
          <div class="fw-900 mt-8" style="font-size:17px;">${activeMeta.emoji} ${TimeUtil.escapeHtml(activeMeta.name)}</div>
          <div class="xs muted mt-4">${targetKcal} kcal/gün · ${prog.weeks} hf (${prog.finishDateLabel})</div>
        </div>
        <button type="button" class="btn btn-xs btn-accent" id="pfEditPaceBtn">⚡ Hedef / Süre</button>
      </div>
      <div class="ratio-bar">
        <div style="width:${activePlan.ratios.protein}%;background:var(--pro);"></div>
        <div style="width:${activePlan.ratios.carb}%;background:var(--carb);"></div>
        <div style="width:${activePlan.ratios.fat}%;background:var(--fat);"></div>
      </div>
      <div class="grid-3 mt-12" style="text-align:center;">
        <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--pro);">${macros.minProtein}g</div><div class="ws-lbl">Protein %${activePlan.ratios.protein}</div></div>
        <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--carb);">${macros.carbTarget}g</div><div class="ws-lbl">Karb %${activePlan.ratios.carb}</div></div>
        <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--fat);">${macros.fatTarget}g</div><div class="ws-lbl">Yağ %${activePlan.ratios.fat}</div></div>
      </div>
    </div>

    <div class="settings-group-label">Tüm Beslenme Planları (Rehber & Ayar)</div>
    ${EATING_PLANS.map(p => {
      const isActive = p.id === activePlan.id;
      const r = isActive ? activePlan.ratios : p.ratios;
      return `
        <button type="button" class="plan-card ${isActive ? 'active' : ''}" data-open-plan="${p.id}">
          <div class="row-between">
            <div class="row" style="gap:10px;">
              <span style="font-size:24px;">${p.emoji}</span>
              <div>
                <div class="fw-800" style="font-size:14.5px;">${TimeUtil.escapeHtml(p.name)}</div>
                <div class="xs muted">${TimeUtil.escapeHtml(p.tagline)}</div>
              </div>
            </div>
            ${isActive ? `<span class="badge green">Seçili</span>` : `<span class="settings-row-arrow">›</span>`}
          </div>
          <div class="ratio-bar">
            <div style="width:${r.protein}%;background:var(--pro);"></div>
            <div style="width:${r.carb}%;background:var(--carb);"></div>
            <div style="width:${r.fat}%;background:var(--fat);"></div>
          </div>
        </button>
      `;
    }).join('')}
  `;
}

export function openPlanDetailModal(app, planId) {
  const planMeta = EATING_PLANS.find(p => p.id === planId) || EATING_PLANS[0];
  const isCurrent = app.state.plan?.id === planMeta.id;
  let ratios = { ...(isCurrent ? app.state.plan.ratios : planMeta.ratios) };
  const fastingEnabled = planMeta.id === 'intermittent' ? true : Boolean(app.state.plan?.fastingWindow?.enabled);
  const fastStart = app.state.plan?.fastingWindow?.start || '12:00';
  const fastEnd = app.state.plan?.fastingWindow?.end || '20:00';
  const targetKcal = app.state.goals.targetKcal || 1800;

  const id = 'modal_plan_detail';
  const macrosInit = MacroEngine.macrosFromKcal(targetKcal, ratios, planMeta.fiberPer1000);

  ModalManager.open({
    id,
    fullscreen: true,
    html: `
      <div class="sheet-header-colored">
        <div class="row-between">
          <div class="row" style="gap:10px;">
            <span style="font-size:26px;">${planMeta.emoji}</span>
            <div>
              <div class="fw-900" style="font-size:18px;">${TimeUtil.escapeHtml(planMeta.name)}</div>
              <div class="xs muted">${TimeUtil.escapeHtml(planMeta.tagline)}</div>
            </div>
          </div>
          <button type="button" class="icon-circle subtle" id="closePlanModal">✕</button>
        </div>
      </div>
      <div class="sheet-body-scroll">
        <div class="card">
          <div class="small fw-800 mb-8">📖 Nasıl Uygulanır?</div>
          <p class="small muted" style="margin:0 0 10px;">${TimeUtil.escapeHtml(planMeta.summary)}</p>
          <div class="stack" style="gap:6px;">
            ${planMeta.howTo.map((h, i) => `<div class="xs" style="color:var(--text-dim);"><strong style="color:var(--accent);">${i + 1}.</strong> ${TimeUtil.escapeHtml(h)}</div>`).join('')}
          </div>
          ${planMeta.tips ? `<div class="notice warn xs mt-12"><strong>💡 İlk Hafta İpucu:</strong> ${TimeUtil.escapeHtml(planMeta.tips)}</div>` : ''}
        </div>

        ${(planMeta.sampleDay || []).length ? `
          <div class="card">
            <div class="small fw-800 mb-8">🍽️ Örnek 1 Gün</div>
            <div class="stack" style="gap:5px;">
              ${planMeta.sampleDay.map(line => `<div class="xs" style="color:var(--text-dim);">• ${TimeUtil.escapeHtml(line)}</div>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="grid-2 mb-12">
          <div class="card card-tight" style="margin:0;">
            <div class="xs fw-800" style="color:var(--accent);margin-bottom:5px;">✓ Tercih Et</div>
            ${(planMeta.prefer || []).map(g => `<div class="xs muted" style="margin-bottom:3px;">• ${TimeUtil.escapeHtml(g)}</div>`).join('')}
          </div>
          <div class="card card-tight" style="margin:0;">
            <div class="xs fw-800" style="color:var(--orange);margin-bottom:5px;">! Sınırla</div>
            ${(planMeta.limit || []).map(g => `<div class="xs muted" style="margin-bottom:3px;">• ${TimeUtil.escapeHtml(g)}</div>`).join('')}
          </div>
        </div>

        ${(planMeta.faq || []).length ? `
          <div class="card">
            <div class="small fw-800 mb-8">❓ Sık Sorulanlar</div>
            <div class="stack" style="gap:8px;">
              ${planMeta.faq.map(item => `<div><div class="xs fw-800">${TimeUtil.escapeHtml(item.q)}</div><div class="xs muted mt-4">${TimeUtil.escapeHtml(item.a)}</div></div>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="card">
          <div class="row-between mb-8">
            <div class="small fw-800">🎛️ Makro Oranlarını Kişiselleştir</div>
            <span class="badge green" id="ratioSumBadge">Toplam %${ratios.protein + ratios.carb + ratios.fat}</span>
          </div>
          <div class="ratio-bar mb-12" id="planLiveRatioBar">
            <div style="width:${ratios.protein}%;background:var(--pro);"></div>
            <div style="width:${ratios.carb}%;background:var(--carb);"></div>
            <div style="width:${ratios.fat}%;background:var(--fat);"></div>
          </div>
          <div class="row-between xs fw-800"><span style="color:var(--pro);">Protein</span><span id="rpLbl">%${ratios.protein} • ${macrosInit.minProtein}g</span></div>
          <input type="range" id="rpSlider" min="10" max="60" step="5" value="${ratios.protein}" />
          <div class="row-between xs fw-800 mt-4"><span style="color:var(--carb);">Karbonhidrat</span><span id="rcLbl">%${ratios.carb} • ${macrosInit.carbTarget}g</span></div>
          <input type="range" id="rcSlider" min="5" max="70" step="5" value="${ratios.carb}" />
          <div class="row-between xs fw-800 mt-4"><span style="color:var(--fat);">Yağ</span><span id="rfLbl">%${ratios.fat} • ${macrosInit.fatTarget}g</span></div>
          <input type="range" id="rfSlider" min="10" max="80" step="5" value="${ratios.fat}" />
          <div class="row mt-8" style="justify-content:flex-end;">
            <button type="button" class="btn btn-xs" id="resetPlanRatiosBtn">Varsayılan %</button>
          </div>
        </div>

        ${planMeta.id === 'intermittent' ? `
          <div class="card">
            <div class="switch-row" style="padding:0;">
              <div>
                <div class="small fw-800">Canlı Oruç Sayacı</div>
                <div class="xs muted">Günlük ekranında geri sayım rozeti gösterir</div>
              </div>
              <label class="switch"><input type="checkbox" id="fastingToggle" ${fastingEnabled ? 'checked' : ''} /><span class="switch-slider"></span></label>
            </div>
            <div class="grid-2 mt-8">
              <div><label class="field-label">İlk Öğün</label><input type="time" id="fastStartIn" value="${fastStart}" /></div>
              <div><label class="field-label">Son Öğün</label><input type="time" id="fastEndIn" value="${fastEnd}" /></div>
            </div>
          </div>
        ` : ''}

        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="applyPlanBtn">
          ✓ Planı Uygula (${macrosInit.minProtein}g P · ${macrosInit.carbTarget}g KH · ${macrosInit.fatTarget}g Y)
        </button>
      </div>
    `
  });

  const upd = () => {
    const s = ratios.protein + ratios.carb + ratios.fat;
    const m = MacroEngine.macrosFromKcal(targetKcal, ratios, planMeta.fiberPer1000);
    const badge = document.getElementById('ratioSumBadge');
    badge.className = `badge ${s === 100 ? 'green' : 'amber'}`;
    badge.textContent = s === 100 ? 'Toplam %100' : `Toplam %${s} (normalize)`;
    document.getElementById('rpLbl').textContent = `%${ratios.protein} • ${m.minProtein}g`;
    document.getElementById('rcLbl').textContent = `%${ratios.carb} • ${m.carbTarget}g`;
    document.getElementById('rfLbl').textContent = `%${ratios.fat} • ${m.fatTarget}g`;
    const norm = Math.max(1, s);
    document.getElementById('planLiveRatioBar').innerHTML = `
      <div style="width:${(ratios.protein / norm) * 100}%;background:var(--pro);"></div>
      <div style="width:${(ratios.carb / norm) * 100}%;background:var(--carb);"></div>
      <div style="width:${(ratios.fat / norm) * 100}%;background:var(--fat);"></div>
    `;
    document.getElementById('applyPlanBtn').textContent = `✓ Planı Uygula (${m.minProtein}g P · ${m.carbTarget}g KH · ${m.fatTarget}g Y)`;
  };

  document.getElementById('closePlanModal').onclick = () => ModalManager.close(id);
  document.getElementById('rpSlider').oninput = e => { ratios.protein = Number(e.target.value); upd(); };
  document.getElementById('rcSlider').oninput = e => { ratios.carb = Number(e.target.value); upd(); };
  document.getElementById('rfSlider').oninput = e => { ratios.fat = Number(e.target.value); upd(); };
  document.getElementById('resetPlanRatiosBtn').onclick = () => {
    ratios = { ...planMeta.ratios };
    document.getElementById('rpSlider').value = ratios.protein;
    document.getElementById('rcSlider').value = ratios.carb;
    document.getElementById('rfSlider').value = ratios.fat;
    upd();
  };
  document.getElementById('applyPlanBtn').onclick = () => {
    const sum = Math.max(1, ratios.protein + ratios.carb + ratios.fat);
    const normP = Math.round((ratios.protein / sum) * 100);
    const normC = Math.round((ratios.carb / sum) * 100);
    const normF = Math.max(0, 100 - normP - normC);
    const fe = document.getElementById('fastingToggle');
    const fs = document.getElementById('fastStartIn');
    const fend = document.getElementById('fastEndIn');
    app.state.plan = {
      id: planMeta.id,
      ratios: { protein: normP, carb: normC, fat: normF },
      fiberPer1000: planMeta.fiberPer1000,
      fastingWindow: {
        enabled: fe ? fe.checked : (planMeta.id === 'intermittent'),
        start: fs ? fs.value : fastStart,
        end: fend ? fend.value : fastEnd
      }
    };
    const m = MacroEngine.macrosFromKcal(app.state.goals.targetKcal, app.state.plan.ratios, planMeta.fiberPer1000);
    app.state.goals.minProtein = m.minProtein;
    app.state.goals.carbTarget = m.carbTarget;
    app.state.goals.fatTarget = m.fatTarget;
    app.state.goals.fiberTarget = m.fiberTarget;
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show(`${planMeta.name} uygulandı`);
  };
}

export function renderProfileView(app) {
  const p = app.state.profile || {};
  const sub = app.profileSubTab || 'weight';
  const activePlan = EATING_PLANS.find(x => x.id === app.state.plan?.id) || EATING_PLANS[0];
  const initial = (p.name || 'M').trim().charAt(0).toLocaleUpperCase('tr-TR');
  const goalMeta = GOAL_TYPES.find(g => g.id === p.goalType) || GOAL_TYPES[0];

  return `
    <div class="profile-hero">
      <div class="row-between" style="align-items:flex-start;margin-bottom:14px;">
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
        <button type="button" class="icon-circle" id="openSettingsBtn" aria-label="Ayarlar">⚙️</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0;">
        <button type="button" class="btn btn-ghost" data-profile-sub="weight"
          style="border-radius:0;border-bottom:3px solid ${sub === 'weight' ? 'var(--accent)' : 'transparent'};color:${sub === 'weight' ? 'var(--text)' : 'var(--muted)'};">
          Ağırlık
        </button>
        <button type="button" class="btn btn-ghost" data-profile-sub="plan"
          style="border-radius:0;border-bottom:3px solid ${sub === 'plan' ? 'var(--accent)' : 'transparent'};color:${sub === 'plan' ? 'var(--text)' : 'var(--muted)'};">
          Beslenme Planı
        </button>
      </div>
    </div>

    <div class="page-pad">
      ${sub === 'weight' ? renderWeightPane(app) : renderPlanPane(app)}
    </div>
  `;
}

export function bindProfileEvents(app) {
  document.getElementById('openSettingsBtn')?.addEventListener('click', () => app.openSettingsModal());
  document.querySelectorAll('[data-profile-sub]').forEach(btn => {
    btn.addEventListener('click', () => { app.profileSubTab = btn.dataset.profileSub; app.render(); });
  });
  document.getElementById('addWeightMainBtn')?.addEventListener('click', () => app.openWeightModal());
  document.getElementById('pfEditPaceBtn')?.addEventListener('click', () => app.openOnboarding({ editMode: true }));
  document.querySelectorAll('[data-w-range]').forEach(btn => {
    btn.addEventListener('click', () => { app.state.weightRangeDays = Number(btn.dataset.wRange); app.save(); app.render(); });
  });
  document.querySelectorAll('[data-del-weight]').forEach(btn => {
    btn.addEventListener('click', () => app.deleteWeightEntry(btn.dataset.delWeight));
  });
  document.querySelectorAll('[data-open-plan]').forEach(btn => {
    btn.addEventListener('click', () => openPlanDetailModal(app, btn.dataset.openPlan));
  });
}
