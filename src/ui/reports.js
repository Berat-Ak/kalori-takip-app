import { MacroEngine } from '../core/macro.js';
import { StorageEngine } from '../core/storage.js';
import { TimeUtil } from '../core/time.js';
import { Toast } from './toast.js';

function renderPeriodSwitch(attr, active) {
  return `
    <div class="seg-tabs mb-12">
      ${[7, 30, 90].map(d => `<button type="button" class="seg-tab ${active === d ? 'active' : ''}" data-${attr}="${d}">${d} gün</button>`).join('')}
    </div>
  `;
}

const _reportRowsMemo = new Map();

function getCachedReportRows(state, daysCount) {
  const key = `${state.updatedAt || 0}:${daysCount}:${state.goals.minKcal}:${state.goals.maxKcal}`;
  if (_reportRowsMemo.has(key)) return _reportRowsMemo.get(key);
  if (_reportRowsMemo.size > 16) _reportRowsMemo.clear();
  const rows = MacroEngine.collectReportDays(state, daysCount);
  _reportRowsMemo.set(key, rows);
  return rows;
}

export function renderReportsView(app) {
  const goals = app.state.goals;
  const weekRows = getCachedReportRows(app.state, 7);
  const weekHits = weekRows.filter(r => MacroEngine.classifyKcalBand(r.total.kcal, r.budget) !== 'danger').length;
  const weekProAvg = weekRows.length ? Math.round(weekRows.reduce((s, r) => s + r.total.protein, 0) / weekRows.length) : 0;
  const weekBurnedAvg = weekRows.length ? Math.round(weekRows.reduce((s, r) => s + r.burned, 0) / weekRows.length) : 0;
  const patterns = MacroEngine.computePatterns(app.state);
  const adaptive = app.state.uiPrefs?.showAdaptiveTdee !== false ? MacroEngine.estimateAdaptiveTDEE(app.state) : null;

  // Natural un-capped calorie trend + smart round-number reference lines (only when actually near that level!)
  const trendRows = getCachedReportRows(app.state, app.state.calTrendDays);
  let trendHtml = `
    <div class="notice small" style="text-align:center;">
      <div>Seçili dönemde tamamlanmış kalori kaydı yok.</div>
      <button type="button" class="btn btn-xs btn-accent mt-8" data-go-daily>🍽️ İlk Öğününü Ekle</button>
    </div>
  `;
  if (trendRows.length) {
    const maxRaw = Math.max(...trendRows.map(r => r.total.kcal), 0);
    const displayMax = Math.max(goals.maxKcal * 1.15, maxRaw * 1.12, 500);
    const minPct = Math.min(92, Math.max(6, (goals.minKcal / displayMax) * 100));
    const maxPct = Math.min(94, Math.max(10, (goals.maxKcal / displayMax) * 100));
    const labelStep = trendRows.length <= 10 ? 1 : (trendRows.length <= 32 ? 5 : 15);

    // Dynamic 1000-kcal lines (2000, 3000, 4000...) ONLY if clearly above maxKcal AND reached/relevant in this period!
    const refLines = [];
    for (let v = 1000; v <= 6000; v += 1000) {
      if (v > goals.maxKcal + 180 && v <= maxRaw + 150) {
        refLines.push({ val: v, pct: Math.min(96, (v / displayMax) * 100) });
      }
    }

    trendHtml = `
      <div class="trend-chart">
        ${refLines.map(ln => `
          <div class="trend-line" style="bottom:${ln.pct}%;border-top-color:var(--border-strong);color:var(--muted);">${ln.val >= 1000 ? `${ln.val / 1000}k` : ln.val}</div>
        `).join('')}
        <div class="trend-line" style="bottom:${minPct}%">${goals.minKcal}</div>
        <div class="trend-line max" style="bottom:${maxPct}%">${goals.maxKcal}</div>
        ${trendRows.map((r, idx) => {
          const h = Math.max(4, Math.min(100, (r.total.kcal / displayMax) * 100));
          const band = MacroEngine.classifyKcalBand(r.total.kcal, r.budget);
          const col = band === 'green' ? 'var(--accent)' : (band === 'amber' ? 'var(--amber)' : 'var(--danger)');
          const showDayLbl = idx % labelStep === 0 || idx === trendRows.length - 1;
          return `
            <div class="t-col" title="${r.dateKey}: ~${TimeUtil.fmt(r.total.kcal)} kcal">
              <div class="t-bar" style="height:${h}%;background:${col};"></div>
              ${showDayLbl ? `<span class="t-lbl">${r.dateKey.slice(8)}</span>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // Donut
  const donutRows = getCachedReportRows(app.state, app.state.donutDays);
  const sumM = donutRows.reduce((a, r) => {
    a.p += r.total.protein; a.c += r.total.carb; a.f += r.total.fat; return a;
  }, { p: 0, c: 0, f: 0 });
  const pk = sumM.p * 4;
  const ck = sumM.c * 4;
  const fk = sumM.f * 9;
  const mSum = pk + ck + fk;
  const pPct = mSum > 0 ? Math.round((pk / mSum) * 100) : 0;
  const cPct = mSum > 0 ? Math.round((ck / mSum) * 100) : 0;
  const fPct = mSum > 0 ? Math.max(0, 100 - pPct - cPct) : 0;
  const donutBg = mSum > 0
    ? `conic-gradient(var(--pro) 0% ${pPct}%, var(--carb) ${pPct}% ${pPct + cPct}%, var(--fat) ${pPct + cPct}% 100%)`
    : 'var(--surface-3)';

  // Averages
  const avgRows = getCachedReportRows(app.state, app.state.avgDays);
  const n = avgRows.length;
  const avgK = n ? avgRows.reduce((s, r) => s + r.total.kcal, 0) / n : 0;
  const avgP = n ? avgRows.reduce((s, r) => s + r.total.protein, 0) / n : 0;
  const avgC = n ? avgRows.reduce((s, r) => s + r.total.carb, 0) / n : 0;
  const avgF = n ? avgRows.reduce((s, r) => s + r.total.fat, 0) / n : 0;
  const avgFib = n ? avgRows.reduce((s, r) => s + r.total.fiber, 0) / n : 0;
  const avgWater = n ? avgRows.reduce((s, r) => s + r.waterMl, 0) / n : 0;
  const maxG = Math.max(avgP, avgC, avgF, avgFib, 20);

  return `
    <div class="page-pad" style="padding-top:calc(14px + var(--safe-top));">
      <div class="row-between mb-12">
        <div>
          <div class="section-title" style="font-size:21px;">Raporlar & Analiz</div>
          <div class="xs muted">Haftalık uyum, alışkanlıklar ve adaptif metabolizma</div>
        </div>
      </div>

      <div class="card">
        <div class="row-between mb-8">
          <div class="small fw-800">Son 7 Gün Uyum Özeti</div>
          <span class="badge ${weekHits >= 5 ? 'green' : (weekHits >= 3 ? 'amber' : '')}">${weekHits} / ${weekRows.length || 0} hedef</span>
        </div>
        <div class="grid-3" style="text-align:center;">
          <div class="ws-box"><div class="ws-val" style="font-size:16px;color:var(--accent);">${weekRows.length ? Math.round((weekHits / weekRows.length) * 100) : 0}%</div><div class="ws-lbl">Uyum</div></div>
          <div class="ws-box"><div class="ws-val" style="font-size:16px;color:var(--pro);">${weekProAvg}g</div><div class="ws-lbl">Ort. Protein</div></div>
          <div class="ws-box"><div class="ws-val" style="font-size:16px;color:var(--orange);">${weekBurnedAvg}</div><div class="ws-lbl">Ort. Aktivite</div></div>
        </div>
      </div>

      ${adaptive ? (adaptive.ready ? `
        <div class="card" style="border-color:var(--accent-border);">
          <div class="row-between mb-8">
            <div class="small fw-800">🧠 Adaptif TDEE Check-in</div>
            <span class="badge ${adaptive.confidence.badge}">Güven: ${adaptive.confidence.level}</span>
          </div>
          <div class="xs muted">
            Son <strong>${adaptive.spanDays} günde</strong> (${adaptive.weighInsInSpan} tartım, ${adaptive.loggedDays} kayıtlı gün) ort. <strong>${adaptive.avgIntake} kcal</strong> alıp
            <strong>${adaptive.weightChangeKg > 0 ? '+' : ''}${TimeUtil.fmt(adaptive.weightChangeKg)} kg</strong> değiştin.
          </div>
          <div class="grid-2 mt-8" style="text-align:center;">
            <div class="ws-box"><div class="ws-val" style="font-size:16px;">${adaptive.estimatedTdee}</div><div class="ws-lbl">Gerçek TDEE (kcal)</div></div>
            <div class="ws-box"><div class="ws-val" style="font-size:16px;color:var(--accent);">${adaptive.suggestedTarget}</div><div class="ws-lbl">Önerilen Hedef</div></div>
          </div>
          <div class="xs muted mt-8">Formül TDEE (günlük tahmini harcama): ${adaptive.formulaTdee} kcal (${adaptive.diff > 0 ? '+' : ''}${adaptive.diff} kcal fark).</div>
          <button type="button" class="btn btn-accent btn-block btn-sm mt-8" id="applyAdaptiveBtn" data-new-target="${adaptive.suggestedTarget}">
            ✓ Hedefimi ${adaptive.suggestedTarget} kcal olarak güncelle
          </button>
        </div>
      ` : `
        <div class="card card-tight">
          <div class="small fw-800 mb-8">🧠 Adaptif TDEE (Gerçek Harcama Hesabı)</div>
          <div class="stack" style="gap:5px;">
            ${(adaptive.checklist || []).map(item => `
              <div class="xs" style="color:${item.ok ? 'var(--accent)' : 'var(--muted)'};font-weight:${item.ok ? '700' : '600'};">
                ${item.ok ? '✓' : '○'} ${TimeUtil.escapeHtml(item.label)}
              </div>
            `).join('')}
          </div>
          ${adaptive.note ? `<div class="notice warn xs mt-8">${TimeUtil.escapeHtml(adaptive.note)}</div>` : ''}
        </div>
      `) : ''}

      ${patterns.length ? `
        <div class="card">
          <div class="small fw-800 mb-8">🔍 Alışkanlık Örüntülerin (30 Gün)</div>
          <div class="stack" style="gap:7px;">
            ${patterns.map(p => `<div class="notice small" style="color:var(--text-dim);">${p.emoji} ${TimeUtil.escapeHtml(p.text)}</div>`).join('')}
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="section-title mb-8">Günlük Kalori Trendi</div>
        ${renderPeriodSwitch('trend-days', app.state.calTrendDays)}
        ${trendHtml}
      </div>

      <div class="card">
        <div class="section-title mb-8">Makro Kalori Dağılımı (%)</div>
        ${renderPeriodSwitch('donut-days', app.state.donutDays)}
        <div class="donut-wrap">
          <div class="donut" style="background:${donutBg};">
            <div class="donut-hole">
              <span class="fw-900" style="font-size:20px;color:var(--pro);">${pPct}%</span>
              <span class="xs muted">Protein · ${donutRows.length}g</span>
            </div>
          </div>
          <div class="stack" style="gap:8px;">
            <div class="small fw-700"><span style="color:var(--pro);">●</span> Protein: <strong>${pPct}%</strong></div>
            <div class="small fw-700"><span style="color:var(--carb);">●</span> Karbonhidrat: <strong>${cPct}%</strong></div>
            <div class="small fw-700"><span style="color:var(--fat);">●</span> Yağ: <strong>${fPct}%</strong></div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="row-between mb-8">
          <div class="section-title">Ortalama Değerler</div>
          ${n ? `<span class="badge green">~${TimeUtil.roundInt(avgK)} kcal/gün</span>` : ''}
        </div>
        ${renderPeriodSwitch('avg-days', app.state.avgDays)}
        <div class="grid-2 mb-8" style="gap:8px;">
          ${[
            ['Protein', avgP, 'var(--pro)'],
            ['Karbonhidrat', avgC, 'var(--carb)'],
            ['Yağ', avgF, 'var(--fat)'],
            ['Lif', avgFib, 'var(--fiber)']
          ].map(([lbl, val, col]) => `
            <div class="ws-box" style="text-align:left;padding:10px 12px;">
              <div class="xs muted fw-700">${lbl}</div>
              <div class="fw-900" style="font-size:17px;color:${col};">${TimeUtil.fmt(val)}g</div>
              <div class="mini-track mt-4"><div class="mini-fill" style="width:${Math.min(100, (val / maxG) * 100)}%;background:${col};"></div></div>
            </div>
          `).join('')}
        </div>
        ${avgWater > 0 ? `<div class="notice ok small fw-700">💧 Günlük ortalama su: ${(avgWater / 1000).toFixed(2).replace('.', ',')} L</div>` : ''}
      </div>
    </div>
  `;
}

export function bindReportsEvents(app) {
  document.querySelectorAll('[data-go-daily]').forEach(btn => {
    btn.addEventListener('click', () => app.switchTab('daily'));
  });
  document.getElementById('applyAdaptiveBtn')?.addEventListener('click', e => {
    const newTarget = Number(e.currentTarget.dataset.newTarget);
    if (!Number.isFinite(newTarget) || newTarget < 1000) return;
    const macros = MacroEngine.macrosFromKcal(newTarget, app.state.plan.ratios, app.state.plan.fiberPer1000 || 14);
    app.state.goals = {
      ...app.state.goals,
      targetKcal: newTarget,
      minKcal: Math.max(900, newTarget - 100),
      maxKcal: newTarget + 100,
      ...macros
    };
    StorageEngine.syncMealKcalTargets(app.state, newTarget);
    app.save();
    app.render();
    Toast.show(`Hedefin ${newTarget} kcal olarak güncellendi`);
  });

  document.querySelectorAll('[data-trend-days]').forEach(btn => {
    btn.addEventListener('click', () => { app.state.calTrendDays = Number(btn.dataset.trendDays); app.save(); app.render(); });
  });
  document.querySelectorAll('[data-donut-days]').forEach(btn => {
    btn.addEventListener('click', () => { app.state.donutDays = Number(btn.dataset.donutDays); app.save(); app.render(); });
  });
  document.querySelectorAll('[data-avg-days]').forEach(btn => {
    btn.addEventListener('click', () => { app.state.avgDays = Number(btn.dataset.avgDays); app.save(); app.render(); });
  });
}
