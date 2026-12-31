import { EATING_PLANS } from '../core/constants.js';
import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';
import { openCalendarPopup } from './calendar.js';
import { openPlansHubModal } from './settings.js';

function getBackupReminderInfo(state) {
  const loggedDays = Object.values(state.days || {}).filter(d => MacroEngine.getDayTotals(d).total.kcal > 0).length;
  if (loggedDays < 5) return null;
  const now = Date.now();
  const dismissedAt = Number(state.backupReminderDismissedAt || 0);
  if (dismissedAt && now - dismissedAt < 7 * 86400000) return null;
  const lastBk = Number(state.lastBackupAt || 0);
  if (!lastBk) return { text: 'Verilerini korumak için henüz yedek almadın.' };
  const daysAgo = Math.floor((now - lastBk) / 86400000);
  if (daysAgo >= 30) return { text: `${daysAgo} gündür yedek almadın.` };
  return null;
}

export function renderDailyView(app) {
  const { todayKey, activeKey } = app.ensureActiveDay();
  const dayObj = app.state.days[activeKey];
  const { bySlot, total, burned, waterMl } = MacroEngine.getDayTotals(dayObj);
  const budget = MacroEngine.getEffectiveBudget(app.state.goals, burned);
  const { bmr } = MacroEngine.calculateTDEE(app.state.profile);
  const mealConfig = app.state.mealConfig;
  const uiPrefs = app.state.uiPrefs || {};

  // Burned display mode cycling: total (BMR+Exercise) -> exercise -> bmr
  const burnedMode = ['total', 'exercise', 'bmr'].includes(uiPrefs.burnedDisplayMode) ? uiPrefs.burnedDisplayMode : 'total';
  const burnedDispVal = burnedMode === 'bmr' ? bmr : (burnedMode === 'exercise' ? TimeUtil.roundInt(burned) : Math.round(bmr + burned));
  const burnedDispLbl = burnedMode === 'bmr' ? 'Bazal (BMR) ↻' : (burnedMode === 'exercise' ? 'Egzersiz ↻' : 'Toplam Harc. ↻');

  const remaining = Math.round(budget.effectiveTarget - total.kcal);
  const isOver = remaining < 0;
  const pct = Math.min(1, Math.max(0, total.kcal / Math.max(1, budget.effectiveTarget)));
  const circ = 2 * Math.PI * 56;
  const dashOffset = TimeUtil.round1(circ * (1 - pct));

  const evalRes = MacroEngine.evaluateDayStatus(activeKey, dayObj, todayKey, app.state.goals);

  // Ring stroke color directly reflects the exact symmetric band (Green / Yellow / Red)
  let ringColor = 'var(--accent)';
  if (dayObj.isException) ringColor = 'var(--indigo)';
  else if (total.kcal > 0) {
    if (evalRes.calClass === 'green') ringColor = 'var(--accent)';
    else if (evalRes.calClass === 'amber') ringColor = 'var(--amber)';
    else if (evalRes.calClass === 'danger') ringColor = 'var(--danger)';
  }

  const streak = uiPrefs.showStreak !== false ? MacroEngine.computeStreak(app.state) : 0;
  const activePlan = EATING_PLANS.find(p => p.id === app.state.plan?.id) || EATING_PLANS[0];
  const fastingStatus = MacroEngine.getFastingStatus(app.state.plan?.fastingWindow);
  const weeklyBank = uiPrefs.showWeeklyBank !== false ? MacroEngine.computeWeeklyBank(app.state) : null;
  const backupRem = getBackupReminderInfo(app.state);
  const showMicros = Boolean(uiPrefs.showExtraMicros);
  const showNetCarb = activePlan.id === 'keto' || activePlan.id === 'low_carb';
  const netCarb = Math.max(0, TimeUtil.round1(total.carb - total.fiber));

  const dateLabel = activeKey === todayKey
    ? `Bugün, ${TimeUtil.formatShortTurkishDate(activeKey)}`
    : TimeUtil.formatShortTurkishDate(activeKey);

  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, budget.waterTargetMl)) * 100));
  const savedNames = new Set((app.state.savedFoods || []).map(f => TimeUtil.toTitleCaseTR(f.name)));

  const renderMacroMini = (label, cur, target, color) => {
    const w = Math.min(100, (cur / Math.max(1, target)) * 100);
    return `
      <div class="macro-mini">
        <div class="macro-mini-lbl"><span>${label}</span></div>
        <div class="macro-mini-val" style="color:${color}">${TimeUtil.fmt(cur)}<span class="muted fw-700">/${Math.round(target)}g</span></div>
        <div class="mini-track"><div class="mini-fill" style="width:${w}%;background:${color};"></div></div>
      </div>
    `;
  };

  const renderFoodRow = (it, slot) => {
    const isSaved = savedNames.has(TimeUtil.toTitleCaseTR(it.name));
    return `
      <div class="food-row" data-edit-item="${it.id}" data-edit-meal="${slot}" data-edit-day="${activeKey}">
        <div style="min-width:0;flex:1;">
          <div class="food-row-title">${TimeUtil.escapeHtml(TimeUtil.toTitleCaseTR(it.name))}</div>
          <div class="food-row-meta">
            <span>${TimeUtil.escapeHtml(it.grams ? `${TimeUtil.fmt(it.grams)}g` : (it.portionLabel || 'Tam'))}</span>
            <span class="macro-inline-k">~${TimeUtil.fmt(it.kcal)} kcal</span>
            <span class="macro-inline-p">${TimeUtil.fmt(it.protein)}g P</span>
            <span class="macro-inline-c">${TimeUtil.fmt(it.carb)}g KH</span>
            <span class="macro-inline-f">${TimeUtil.fmt(it.fat)}g Y</span>
          </div>
        </div>
        <div class="row" style="gap:4px;">
          <button type="button" class="icon-circle subtle" data-save-food="${it.id}" data-save-meal="${slot}" data-save-day="${activeKey}" title="Kayıtlı Yemeklere Ekle" style="width:30px;height:30px;font-size:13px;${isSaved ? 'color:var(--amber);border-color:var(--amber-border);background:var(--amber-soft);' : ''}">${isSaved ? '★' : '☆'}</button>
          <button type="button" class="icon-circle subtle" data-del-item="${it.id}" data-del-meal="${slot}" data-del-day="${activeKey}" aria-label="Sil" style="width:30px;height:30px;font-size:12px;color:var(--danger);border-color:var(--danger-border);background:var(--danger-soft);">🗑</button>
        </div>
      </div>
    `;
  };

  const renderMealCard = mealDef => {
    const slot = mealDef.slot;
    const items = dayObj.meals[slot] || [];
    const summary = bySlot[slot] || { kcal: 0, protein: 0, carb: 0, fat: 0 };
    const mealTarget = MacroEngine.getMealTargetForSlot(
      { ...app.state.goals, targetKcal: budget.effectiveTarget },
      mealConfig,
      mealDef
    );
    const barPct = mealTarget ? Math.min(100, (summary.kcal / Math.max(1, mealTarget)) * 100) : 0;
    const over = mealTarget ? summary.kcal > mealTarget * 1.1 : false;
    const isCollapsible = items.length >= 3;
    const isCollapsed = isCollapsible && app.collapsedMealSlots?.has(`${activeKey}:${slot}`);

    return `
      <section class="meal-card animate-in">
        <div class="meal-head">
          <div class="meal-icon">${mealDef.emoji || '🍽️'}</div>
          <div class="meal-info">
            <div class="row-between">
              <span class="meal-title">${TimeUtil.escapeHtml(mealDef.name)}</span>
              <span class="xs fw-800 ${over ? '' : 'muted'}" style="${over ? 'color:var(--orange)' : ''}">
                ${mealTarget ? `${TimeUtil.roundInt(summary.kcal)} / ${mealTarget} kcal` : `${TimeUtil.roundInt(summary.kcal)} kcal`}
              </span>
            </div>
            ${mealTarget ? `<div class="meal-bar-track"><div class="meal-bar-fill ${over ? 'over' : ''}" style="width:${barPct}%"></div></div>` : ''}
            <div class="meal-sub mt-4 row-between">
              <span>
                <span class="macro-inline-p">${TimeUtil.fmt(summary.protein)}g P</span> ·
                <span class="macro-inline-c">${TimeUtil.fmt(summary.carb)}g KH</span> ·
                <span class="macro-inline-f">${TimeUtil.fmt(summary.fat)}g Y</span>
              </span>
              <span class="row" style="gap:4px;">
                ${isCollapsible ? `<button type="button" class="btn btn-xs btn-ghost" data-toggle-meal="${slot}" style="padding:2px 6px;color:var(--muted);">${items.length} kalem ${isCollapsed ? '▸' : '▾'}</button>` : ''}
                ${items.length ? `<button type="button" class="btn btn-xs btn-ghost" data-save-tpl="${slot}" style="padding:2px 6px;color:var(--muted);">💾 Şablon</button>` : ''}
              </span>
            </div>
          </div>
          <button type="button" class="icon-circle accent" data-add-meal="${slot}" aria-label="${mealDef.name} ekle">+</button>
        </div>
        ${items.length && !isCollapsed ? `<div class="food-list">${items.map(it => renderFoodRow(it, slot)).join('')}</div>` : ''}
      </section>
    `;
  };

  return `
    <header class="daily-hero">
      <div class="hero-top-row">
        <button type="button" class="brand-pill" id="heroPlanPill" style="border-color:var(--border);color:var(--text);">
          <span class="brand-dot"></span>
          <span>${TimeUtil.escapeHtml(activePlan.emoji)} ${TimeUtil.escapeHtml(activePlan.name)}</span>
        </button>
        <div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          ${weeklyBank && weeklyBank.loggedDays > 0 ? `<span class="badge ${weeklyBank.bankDelta >= 0 ? 'green' : 'orange'}" title="Haftalık esnek bütçe (${weeklyBank.loggedDays} kayıtlı gün)">🏦 ${weeklyBank.bankDelta >= 0 ? `+${weeklyBank.bankDelta}` : weeklyBank.bankDelta}</span>` : ''}
          ${streak > 0 ? `<span class="badge orange">🔥 ${streak}g</span>` : ''}
          <span class="badge" id="istanbulClockBadge">TR ${TimeUtil.getIstanbulShortClock()}</span>
        </div>
      </div>

      ${fastingStatus ? `
        <div class="row" style="justify-content:center;margin-bottom:8px;">
          <span class="badge ${fastingStatus.inWindow ? 'green' : 'amber'}" id="fastingLiveBadge">
            ⏱️ ${fastingStatus.label}
          </span>
        </div>
      ` : ''}

      <div class="hero-metrics">
        <button type="button" class="hero-stat-btn" id="heroConsumedBtn">
          <div class="hero-stat-val accent">${TimeUtil.roundInt(total.kcal)}</div>
          <div class="hero-stat-lbl">Tüketilen</div>
        </button>

        <div class="ring-wrap">
          <svg class="ring-svg" viewBox="0 0 138 138">
            <circle class="ring-track" cx="69" cy="69" r="56"></circle>
            <circle class="ring-progress" cx="69" cy="69" r="56"
              stroke-dasharray="${circ.toFixed(1)}"
              stroke-dashoffset="${dashOffset}"
              style="stroke:${ringColor};"></circle>
          </svg>
          <div class="ring-center">
            <div class="ring-number" style="color:${isOver ? 'var(--danger)' : 'var(--text)'}">${Math.abs(remaining)}</div>
            <div class="ring-label">${isOver ? 'kcal fazla' : 'kcal kalan'}</div>
            <div class="ring-sub" style="color:${ringColor};">Hedef ${budget.effectiveTarget}</div>
          </div>
        </div>

        <button type="button" class="hero-stat-btn" id="heroBurnedBtn" title="Toplam / Egzersiz / BMR arasında geçiş yap">
          <div class="hero-stat-val orange">${burnedDispVal}</div>
          <div class="hero-stat-lbl">${burnedDispLbl}</div>
        </button>
      </div>

      <div class="macro-strip">
        ${renderMacroMini('Protein', total.protein, budget.proTarget, 'var(--pro)')}
        ${renderMacroMini('Karb', total.carb, budget.carbTarget, 'var(--carb)')}
        ${renderMacroMini('Yağ', total.fat, budget.fatTarget, 'var(--fat)')}
        ${renderMacroMini('Lif', total.fiber, budget.fiberTarget, 'var(--fiber)')}
      </div>

      ${showNetCarb ? `
        <div class="row mt-8" style="justify-content:center;">
          <span class="badge indigo">🥑 Net KH: ${TimeUtil.fmt(netCarb)}g <span class="muted" style="font-weight:600;">(Karb − Lif)</span></span>
        </div>
      ` : ''}

      ${showMicros ? `
        <div class="grid-2 mt-8" style="gap:8px;">
          <div class="macro-mini" style="display:flex;justify-content:space-between;align-items:center;">
            <span class="xs muted fw-700">🍬 Şeker</span>
            <span class="xs fw-800" style="color:var(--amber);">${TimeUtil.fmt(total.sugar)}g</span>
          </div>
          <div class="macro-mini" style="display:flex;justify-content:space-between;align-items:center;">
            <span class="xs muted fw-700">🧂 Sodyum</span>
            <span class="xs fw-800" style="color:var(--water);">${TimeUtil.roundInt(total.sodium)}mg</span>
          </div>
        </div>
      ` : ''}
    </header>

    <main class="daily-sheet">
      <div class="date-bar" style="${activeKey !== todayKey ? 'grid-template-columns:36px 1fr auto 36px;' : ''}">
        <button type="button" class="icon-circle subtle" id="datePrevBtn" aria-label="Önceki gün">‹</button>
        <button type="button" class="date-center-pill" id="dateOpenCalBtn">
          <span>📅</span>
          <span>${dateLabel}</span>
          <span class="xs muted">▼</span>
        </button>
        ${activeKey !== todayKey ? `<button type="button" class="btn btn-xs btn-accent btn-pill" id="jumpTodayBtn" style="height:36px;padding:0 12px;">Bugün</button>` : ''}
        <button type="button" class="icon-circle subtle" id="dateNextBtn" aria-label="Sonraki gün">›</button>
      </div>

      ${backupRem ? `
        <div class="status-strip amber">
          <span class="xs">💾 ${TimeUtil.escapeHtml(backupRem.text)}</span>
          <div class="row" style="gap:4px;">
            <button type="button" class="btn btn-xs btn-accent" id="bkRemGoBtn">Yedekle</button>
            <button type="button" class="btn btn-xs btn-ghost" id="bkRemDismissBtn">✕</button>
          </div>
        </div>
      ` : ''}

      ${evalRes.text ? `<div class="status-strip ${evalRes.bannerClass || ''}"><span>${TimeUtil.escapeHtml(evalRes.text)}</span></div>` : ''}

      <div class="chip-row">
        <button type="button" class="chip-btn" id="quickCalChip">⚡ Hızlı Kalori</button>
        <button type="button" class="chip-btn" id="addExerciseChip">🔥 Egzersiz</button>
        <button type="button" class="chip-btn ${dayObj.isException ? 'active' : ''}" id="toggleExcChip">🛡️ İstisna</button>
        ${app.offlineQueueCount > 0
          ? `<button type="button" class="chip-btn alert" id="processQueueChip">⏳ ${app.offlineQueueCount} Bekleyen</button>`
          : (total.kcal > 0 ? `<button type="button" class="chip-btn" id="clearDayChip">🧹 Günü Sıfırla</button>` : '')}
      </div>

      <div class="water-card">
        <div style="flex:1;min-width:0;">
          <div class="row-between">
            <span class="small fw-800" style="color:var(--water);">💧 Su Takibi</span>
            <span class="xs fw-700 muted">${(waterMl / 1000).toFixed(2).replace('.', ',')} / ${(budget.waterTargetMl / 1000).toFixed(1).replace('.', ',')} L</span>
          </div>
          <div class="water-progress"><div class="water-progress-fill" style="width:${waterPct}%"></div></div>
        </div>
        <div class="row" style="gap:5px;">
          <button type="button" class="btn btn-xs" id="waterMinusBtn">−250</button>
          <button type="button" class="btn btn-xs" id="waterPlusBtn" style="background:var(--water-soft);border-color:rgba(34,211,238,0.4);color:var(--water);">+250</button>
          <button type="button" class="btn btn-xs" id="waterHalfBtn" style="background:var(--water-soft);border-color:rgba(34,211,238,0.4);color:var(--water);">+500</button>
        </div>
      </div>

      ${(mealConfig.meals || []).map(renderMealCard).join('')}

      ${(dayObj.exercises || []).length ? `
        <section class="card card-tight animate-in">
          <div class="row-between mb-8">
            <span class="small fw-800" style="color:var(--orange);">🔥 Bugünkü Aktiviteler</span>
            <button type="button" class="btn btn-xs" id="addExerciseChip2">+ Ekle</button>
          </div>
          <div class="stack" style="gap:6px;">
            ${dayObj.exercises.map(ex => `
              <div class="food-row">
                <div>
                  <div class="food-row-title">${TimeUtil.escapeHtml(ex.name)}</div>
                  <div class="food-row-meta">
                    ${ex.minutes ? `<span>${ex.minutes} dk</span>` : ''}
                    ${ex.steps ? `<span>${ex.steps.toLocaleString('tr-TR')} adım</span>` : ''}
                    <span style="color:var(--orange);font-weight:800;">−${TimeUtil.fmt(ex.kcal)} kcal</span>
                  </div>
                </div>
                <button type="button" class="icon-circle subtle" data-del-ex="${ex.id}" style="width:30px;height:30px;color:var(--danger);border-color:var(--danger-border);background:var(--danger-soft);">✕</button>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}
    </main>
  `;
}

export function bindDailyEvents(app) {
  document.getElementById('heroPlanPill')?.addEventListener('click', () => openPlansHubModal(app));
  document.getElementById('datePrevBtn')?.addEventListener('click', () => app.stepActiveDate(-1));
  document.getElementById('dateNextBtn')?.addEventListener('click', () => app.stepActiveDate(1));
  document.getElementById('dateOpenCalBtn')?.addEventListener('click', () => openCalendarPopup(app));
  document.getElementById('jumpTodayBtn')?.addEventListener('click', () => app.jumpToToday());

  document.getElementById('bkRemGoBtn')?.addEventListener('click', () => app.openSettingsModal('backup'));
  document.getElementById('bkRemDismissBtn')?.addEventListener('click', () => {
    app.state.backupReminderDismissedAt = Date.now();
    app.save();
    app.render();
  });

  document.getElementById('heroBurnedBtn')?.addEventListener('click', () => {
    const order = ['total', 'exercise', 'bmr'];
    const cur = app.state.uiPrefs.burnedDisplayMode || 'total';
    app.state.uiPrefs.burnedDisplayMode = order[(order.indexOf(cur) + 1) % order.length];
    app.save();
    app.render();
  });

  document.getElementById('quickCalChip')?.addEventListener('click', () => app.openQuickCalorieModal());
  document.getElementById('toggleExcChip')?.addEventListener('click', () => app.toggleExceptionDay());
  document.getElementById('clearDayChip')?.addEventListener('click', () => app.clearActiveDay());
  document.getElementById('processQueueChip')?.addEventListener('click', () => app.processOfflineQueue());
  document.getElementById('addExerciseChip')?.addEventListener('click', () => app.openExerciseModal());
  document.getElementById('addExerciseChip2')?.addEventListener('click', () => app.openExerciseModal());
  document.getElementById('heroConsumedBtn')?.addEventListener('click', () => app.switchTab('reports'));

  document.getElementById('waterMinusBtn')?.addEventListener('click', () => app.addWater(-250));
  document.getElementById('waterPlusBtn')?.addEventListener('click', () => app.addWater(250));
  document.getElementById('waterHalfBtn')?.addEventListener('click', () => app.addWater(500));

  document.querySelectorAll('[data-add-meal]').forEach(btn => {
    btn.addEventListener('click', () => app.openAddFoodModal(Number(btn.dataset.addMeal)));
  });
  document.querySelectorAll('[data-toggle-meal]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!app.collapsedMealSlots) app.collapsedMealSlots = new Set();
      const key = `${app.state.activeDateKey}:${btn.dataset.toggleMeal}`;
      if (app.collapsedMealSlots.has(key)) app.collapsedMealSlots.delete(key);
      else app.collapsedMealSlots.add(key);
      app.render();
    });
  });
  document.querySelectorAll('[data-save-tpl]').forEach(btn => {
    btn.addEventListener('click', () => app.saveMealAsTemplate(Number(btn.dataset.saveTpl)));
  });
  document.querySelectorAll('[data-save-food]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      app.toggleSaveFoodById(btn.dataset.saveDay, Number(btn.dataset.saveMeal), btn.dataset.saveFood);
    });
  });
  document.querySelectorAll('[data-del-item]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      app.deleteFoodItem(btn.dataset.delDay, Number(btn.dataset.delMeal), btn.dataset.delItem);
    });
  });
  document.querySelectorAll('[data-edit-item]').forEach(row => {
    row.addEventListener('click', () => {
      app.openEditFoodModal(row.dataset.editDay, Number(row.dataset.editMeal), row.dataset.editItem);
    });
  });
  document.querySelectorAll('[data-del-ex]').forEach(btn => {
    btn.addEventListener('click', () => app.deleteExercise(btn.dataset.delEx));
  });
}
