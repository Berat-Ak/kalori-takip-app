import { EATING_PLANS, MEAL_ICON_PALETTE, MEAL_PRESET_NAMES } from '../core/constants.js';
import { GeminiEngine } from '../core/gemini.js';
import { MacroEngine } from '../core/macro.js';
import { NativeBridge } from '../core/native.js';
import { StorageEngine } from '../core/storage.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

export function openSettingsModal(app, initialSub = null) {
  const id = 'modal_settings';
  const themeLbl = { dark: 'Koyu (Antrasit)', light: 'Açık', system: 'Sistem' }[app.state.theme] || 'Koyu';
  const mc = app.state.mealConfig;
  const activePlan = EATING_PLANS.find(p => p.id === app.state.plan?.id) || EATING_PLANS[0];

  ModalManager.open({
    id,
    fullscreen: true,
    html: `
      <div class="sheet-header-colored">
        <div class="row-between">
          <div class="fw-900" style="font-size:19px;">Tercihler & Ayarlar</div>
          <button type="button" class="icon-circle subtle" id="closeSettingsMain">✕</button>
        </div>
      </div>
      <div class="sheet-body-scroll">
        <div class="settings-group-label">Kişisel & Plan</div>
        <button type="button" class="settings-row" id="setRowProfile">
          <div>
            <div class="settings-row-title">Profilim & Hedef Süre Hesabı</div>
            <div class="settings-row-sub">${TimeUtil.escapeHtml(app.state.profile.name)} · ${app.state.profile.currentWeightKg} → ${app.state.profile.targetWeightKg} kg (${app.state.profile.timeframeWeeks} hafta)</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowPlans">
          <div>
            <div class="settings-row-title">Beslenme Planı (${activePlan.emoji} ${TimeUtil.escapeHtml(activePlan.name)})</div>
            <div class="settings-row-sub">P %${app.state.plan.ratios.protein} · KH %${app.state.plan.ratios.carb} · Y %${app.state.plan.ratios.fat} — rehber & özelleştirme</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowGoals">
          <div>
            <div class="settings-row-title">Manuel Kalori & Makro Hedefleri</div>
            <div class="settings-row-sub">${app.state.goals.minKcal}–${app.state.goals.maxKcal} kcal · ${app.state.goals.minProtein}g P · ${(app.state.goals.waterTargetMl / 1000).toFixed(1).replace('.', ',')}L su</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowMeals">
          <div>
            <div class="settings-row-title">Öğün Sayısı, İsim & İkonları</div>
            <div class="settings-row-sub">${mc.count} öğün · Öğün hedefi: ${mc.showPerMealTargets ? 'Açık' : 'Kapalı'}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <div class="settings-group-label">Uygulama & Özellikler</div>
        <button type="button" class="settings-row" id="setRowTheme">
          <div>
            <div class="settings-row-title">Görünüm & Tema</div>
            <div class="settings-row-sub">${themeLbl}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowDaily">
          <div>
            <div class="settings-row-title">Günlük & Ekstra Özellikler</div>
            <div class="settings-row-sub">Gün dönümü, mini hedefler, seri, şeker/sodyum...</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowNotif">
          <div>
            <div class="settings-row-title">Bildirimlerim</div>
            <div class="settings-row-sub">${app.state.notifications?.enabled ? 'Hatırlatıcılar açık' : 'Kapalı'}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <div class="settings-group-label">Yapay Zeka & Veri</div>
        <button type="button" class="settings-row" id="setRowApi">
          <div>
            <div class="settings-row-title">Gemini API & Model</div>
            <div class="settings-row-sub">${app.state.apiKey ? 'Anahtar tanımlı ✓' : 'Anahtar girilmedi'} · ${TimeUtil.escapeHtml(app.state.models.primary)}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowBackup">
          <div>
            <div class="settings-row-title">Yedekleme & Veri Yönetimi</div>
            <div class="settings-row-sub">${app.state.lastBackupAt ? `Son yedek: ${TimeUtil.formatShortTurkishDate(TimeUtil.getEffectiveDateKey(0, new Date(app.state.lastBackupAt)))}` : 'Henüz yedek alınmadı'}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        ${StorageEngine.lastError ? `<div class="notice warn mt-12 xs"><strong>Son uyarı:</strong> ${TimeUtil.escapeHtml(StorageEngine.lastError.msg)}</div>` : ''}
        <div class="xs muted mt-16" style="text-align:center;">Makro Takip Pro v10.0</div>
      </div>
    `
  });

  document.getElementById('closeSettingsMain').onclick = () => ModalManager.close(id);
  document.getElementById('setRowProfile').onclick = () => { ModalManager.close(id); app.openOnboarding({ editMode: true }); };
  document.getElementById('setRowPlans').onclick = () => openPlansHubModal(app);
  document.getElementById('setRowMeals').onclick = () => openMealConfigSheet(app);
  document.getElementById('setRowGoals').onclick = () => openManualGoalsSheet(app);
  document.getElementById('setRowTheme').onclick = () => openThemeSheet(app);
  document.getElementById('setRowDaily').onclick = () => openDailyPrefsSheet(app);
  document.getElementById('setRowNotif').onclick = () => openNotificationsSheet(app);
  document.getElementById('setRowApi').onclick = () => openApiSheet(app);
  document.getElementById('setRowBackup').onclick = () => openBackupSheet(app);

  if (initialSub === 'backup') openBackupSheet(app);
  if (initialSub === 'plans') openPlansHubModal(app);
}

// Single canonical Plans hub (removed duplicate from Profile!)
export function openPlansHubModal(app) {
  const id = 'modal_plans_hub';
  const activePlan = app.state.plan || { id: 'balanced', ratios: { protein: 30, carb: 40, fat: 30 } };
  const targetKcal = app.state.goals.targetKcal || 1800;

  ModalManager.open({
    id,
    fullscreen: true,
    html: `
      <div class="sheet-header-colored">
        <div class="row-between">
          <div>
            <div class="fw-900" style="font-size:18px;">Beslenme Planları</div>
            <div class="xs muted">${targetKcal} kcal/gün üzerinden kişisel makro hesabı</div>
          </div>
          <button type="button" class="icon-circle subtle" id="closePlansHub">✕</button>
        </div>
      </div>
      <div class="sheet-body-scroll">
        ${EATING_PLANS.map(p => {
          const isActive = p.id === activePlan.id;
          const r = isActive ? activePlan.ratios : p.ratios;
          const m = MacroEngine.macrosFromKcal(targetKcal, r, p.fiberPer1000);
          return `
            <button type="button" class="plan-card ${isActive ? 'active' : ''}" data-hub-plan="${p.id}">
              <div class="row-between">
                <div class="row" style="gap:10px;">
                  <span style="font-size:24px;">${p.emoji}</span>
                  <div>
                    <div class="fw-800" style="font-size:14.5px;">${TimeUtil.escapeHtml(p.name)}</div>
                    <div class="xs muted">${TimeUtil.escapeHtml(p.tagline)}</div>
                  </div>
                </div>
                ${isActive ? `<span class="badge green">Aktif</span>` : `<span class="settings-row-arrow">›</span>`}
              </div>
              <div class="ratio-bar">
                <div style="width:${r.protein}%;background:var(--pro);"></div>
                <div style="width:${r.carb}%;background:var(--carb);"></div>
                <div style="width:${r.fat}%;background:var(--fat);"></div>
              </div>
              <div class="xs muted mt-4">
                <span style="color:var(--pro);font-weight:700;">${m.minProtein}g P (%${r.protein})</span> ·
                <span style="color:var(--carb);font-weight:700;">${m.carbTarget}g KH (%${r.carb})</span> ·
                <span style="color:var(--fat);font-weight:700;">${m.fatTarget}g Y (%${r.fat})</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `
  });

  document.getElementById('closePlansHub').onclick = () => ModalManager.close(id);
  document.querySelectorAll('[data-hub-plan]').forEach(btn => {
    btn.onclick = () => openPlanDetailModal(app, btn.dataset.hubPlan, () => openPlansHubModal(app));
  });
}

function openPlanDetailModal(app, planId, onAppliedRefresh) {
  const planMeta = EATING_PLANS.find(p => p.id === planId) || EATING_PLANS[0];
  const isCurrent = app.state.plan?.id === planMeta.id;
  let ratios = { ...(isCurrent ? app.state.plan.ratios : planMeta.ratios) };
  const fastingEnabled = planMeta.id === 'intermittent' ? true : Boolean(app.state.plan?.fastingWindow?.enabled);
  const fastStart = app.state.plan?.fastingWindow?.start || '12:00';
  const fastEnd = app.state.plan?.fastingWindow?.end || '20:00';
  const targetKcal = app.state.goals.targetKcal || 1800;

  const id = 'modal_plan_detail';
  const mInit = MacroEngine.macrosFromKcal(targetKcal, ratios, planMeta.fiberPer1000);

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
          <button type="button" class="icon-circle subtle" id="closePlanDetail">✕</button>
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
          <div class="row-between xs fw-800"><span style="color:var(--pro);">Protein</span><span id="rpLbl">%${ratios.protein} • ${mInit.minProtein}g</span></div>
          <input type="range" id="rpSlider" min="10" max="60" step="5" value="${ratios.protein}" />
          <div class="row-between xs fw-800 mt-4"><span style="color:var(--carb);">Karbonhidrat</span><span id="rcLbl">%${ratios.carb} • ${mInit.carbTarget}g</span></div>
          <input type="range" id="rcSlider" min="5" max="70" step="5" value="${ratios.carb}" />
          <div class="row-between xs fw-800 mt-4"><span style="color:var(--fat);">Yağ</span><span id="rfLbl">%${ratios.fat} • ${mInit.fatTarget}g</span></div>
          <input type="range" id="rfSlider" min="10" max="80" step="5" value="${ratios.fat}" />
          <div class="row mt-8" style="justify-content:flex-end;">
            <button type="button" class="btn btn-xs" id="resetPlanRatiosBtn">Varsayılan %</button>
          </div>
        </div>

        ${planMeta.id === 'intermittent' ? `
          <div class="card">
            <div class="switch-row" style="padding:0;">
              <div><div class="small fw-800">Canlı Oruç Sayacı</div><div class="xs muted">Günlük üstte geri sayım rozeti</div></div>
              <label class="switch"><input type="checkbox" id="fastingToggle" ${fastingEnabled ? 'checked' : ''} /><span class="switch-slider"></span></label>
            </div>
            <div class="grid-2 mt-8">
              <div><label class="field-label">İlk Öğün</label><input type="time" id="fastStartIn" value="${fastStart}" /></div>
              <div><label class="field-label">Son Öğün</label><input type="time" id="fastEndIn" value="${fastEnd}" /></div>
            </div>
          </div>
        ` : ''}

        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="applyPlanBtn">
          ✓ Planı Uygula (${mInit.minProtein}g P · ${mInit.carbTarget}g KH · ${mInit.fatTarget}g Y)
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

  document.getElementById('closePlanDetail').onclick = () => ModalManager.close(id);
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
    onAppliedRefresh?.();
    app.render();
    Toast.show(`${planMeta.name} uygulandı`);
  };
}

function openEmojiPicker(currentEmoji, onPick) {
  const id = 'modal_emoji_pick';
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-12">Öğün İkonu Seç</div>
      <div class="emoji-palette">
        ${MEAL_ICON_PALETTE.map(em => `
          <button type="button" class="emoji-choice ${em === currentEmoji ? 'selected' : ''}" data-pick-emoji="${em}">${em}</button>
        `).join('')}
      </div>
    `
  });
  document.querySelectorAll('[data-pick-emoji]').forEach(b => {
    b.onclick = () => {
      onPick(b.dataset.pickEmoji);
      ModalManager.close(id);
    };
  });
}

function openMealConfigSheet(app) {
  const id = 'modal_meal_cfg';
  let draft = JSON.parse(JSON.stringify(app.state.mealConfig));
  const dailyTarget = Number(app.state.goals.targetKcal || 1800);

  const render = () => {
    ModalManager.open({
      id,
      fullscreen: true,
      html: `
        <div class="sheet-header-colored">
          <div class="row-between">
            <div class="fw-900" style="font-size:18px;">Öğün Sayısı, İsim & İkonları</div>
            <button type="button" class="icon-circle subtle" id="mcClose">✕</button>
          </div>
        </div>
        <div class="sheet-body-scroll">
          <div class="card">
            <div class="small fw-800 mb-8">Günlük Öğün Sayısı</div>
            <div class="seg-tabs">
              ${[2, 3, 4, 5].map(c => `<button type="button" class="seg-tab ${draft.count === c ? 'active' : ''}" data-mc-cnt="${c}">${c} Öğün</button>`).join('')}
            </div>

            <div class="switch-row mt-12">
              <div>
                <div class="small fw-800">Öğün başına kalori hedefi göster</div>
                <div class="xs muted">Kapatırsan hedef barı gizlenir</div>
              </div>
              <label class="switch"><input type="checkbox" id="mcShowTargets" ${draft.showPerMealTargets ? 'checked' : ''} /><span class="switch-slider"></span></label>
            </div>

            ${draft.showPerMealTargets ? `
              <div class="seg-tabs mt-8">
                <button type="button" class="seg-tab ${draft.targetMode === 'percent' ? 'active' : ''}" data-mc-mode="percent">Yüzde (%) ile</button>
                <button type="button" class="seg-tab ${draft.targetMode === 'kcal' ? 'active' : ''}" data-mc-mode="kcal">Sabit kcal ile</button>
              </div>
            ` : ''}
          </div>

          <div class="card">
            <div class="small fw-800 mb-8">İkon, İsim ${draft.showPerMealTargets ? `& Hedef (${dailyTarget} kcal)` : ''}</div>
            <div class="xs muted mb-8">İkonu değiştirmek için solundaki emoji kutusuna dokun.</div>
            <div class="stack" style="gap:10px;">
              ${draft.meals.map((m, idx) => `
                <div class="row" style="gap:8px;align-items:center;">
                  <button type="button" class="meal-emoji-btn" data-mc-emoji="${idx}" title="İkon değiştir">${m.emoji || '🍽️'}</button>
                  <input type="text" data-mc-name="${idx}" value="${TimeUtil.escapeHtml(m.name)}" style="flex:1;" />
                  ${draft.showPerMealTargets
                    ? (draft.targetMode === 'percent'
                      ? `<input type="number" min="5" max="90" data-mc-val="${idx}" value="${m.pct}" style="width:74px;flex-shrink:0;" />`
                      : `<input type="number" min="50" max="3000" step="10" data-mc-val="${idx}" value="${m.kcal || Math.round(dailyTarget * (m.pct / 100))}" style="width:82px;flex-shrink:0;" />`)
                    : ''}
                </div>
              `).join('')}
            </div>
            ${draft.showPerMealTargets ? `<div class="xs muted mt-8" id="mcSumNote"></div>` : ''}
          </div>

          <button type="button" class="btn btn-accent btn-block btn-pill" id="mcSaveBtn">✓ Kaydet</button>
        </div>
      `
    });

    const syncInputs = () => {
      document.querySelectorAll('[data-mc-name]').forEach(el => {
        draft.meals[Number(el.dataset.mcName)].name = el.value.trim() || `Öğün ${Number(el.dataset.mcName) + 1}`;
      });
      document.querySelectorAll('[data-mc-val]').forEach(el => {
        const i = Number(el.dataset.mcVal);
        const v = Number(el.value) || 0;
        if (draft.targetMode === 'percent') draft.meals[i].pct = Math.max(1, v);
        else draft.meals[i].kcal = Math.max(50, v);
      });
      const note = document.getElementById('mcSumNote');
      if (note) {
        if (draft.targetMode === 'percent') {
          const sum = draft.meals.reduce((s, m) => s + Number(m.pct || 0), 0);
          note.textContent = sum === 100 ? 'Toplam %100 ✓' : `Toplam %${sum} (kaydedince otomatik %100'e oranlanır)`;
        } else {
          const sum = draft.meals.reduce((s, m) => s + Number(m.kcal || 0), 0);
          note.textContent = `Toplam öğün hedefi: ${sum} kcal (günlük hedef: ${dailyTarget} kcal)`;
        }
      }
    };

    document.getElementById('mcClose').onclick = () => ModalManager.close(id);
    document.querySelectorAll('[data-mc-emoji]').forEach(b => {
      b.onclick = () => {
        syncInputs();
        const idx = Number(b.dataset.mcEmoji);
        openEmojiPicker(draft.meals[idx].emoji, chosen => {
          draft.meals[idx].emoji = chosen;
          render();
        });
      };
    });
    document.querySelectorAll('[data-mc-cnt]').forEach(b => {
      b.onclick = () => {
        const cnt = Number(b.dataset.mcCnt);
        draft.count = cnt;
        draft.meals = (MEAL_PRESET_NAMES[cnt] || MEAL_PRESET_NAMES[3]).map(m => ({ ...m, kcal: Math.round(dailyTarget * (m.pct / 100)) }));
        render();
      };
    });
    document.getElementById('mcShowTargets').onchange = e => { syncInputs(); draft.showPerMealTargets = e.target.checked; render(); };
    document.querySelectorAll('[data-mc-mode]').forEach(b => {
      b.onclick = () => {
        syncInputs();
        draft.targetMode = b.dataset.mcMode;
        if (draft.targetMode === 'kcal') {
          draft.meals.forEach(m => { if (!m.kcal) m.kcal = Math.round(dailyTarget * (m.pct / 100)); });
        }
        render();
      };
    });
    document.querySelectorAll('[data-mc-val]').forEach(el => { el.oninput = syncInputs; });
    syncInputs();

    document.getElementById('mcSaveBtn').onclick = () => {
      syncInputs();
      app.state.mealConfig = draft;
      app.save();
      ModalManager.close(id);
      app.render();
      Toast.show(`${draft.count} öğün düzeni kaydedildi`);
    };
  };

  render();
}

// Fixed bug: Changing Hedef kcal LIVE-recalculates macros from active plan ratios!
function openManualGoalsSheet(app) {
  const g = app.state.goals;
  const activePlan = EATING_PLANS.find(p => p.id === app.state.plan?.id) || EATING_PLANS[0];
  const id = 'modal_manual_goals';
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-4">Manuel Kalori & Makro Hedefleri</div>
      <div class="switch-row" style="padding:4px 0 8px;">
        <span class="xs fw-700 muted">Hedef kalori değişince makroları plan oranına göre güncelle (${activePlan.name})</span>
        <label class="switch"><input type="checkbox" id="mgAutoMacro" checked /><span class="switch-slider"></span></label>
      </div>
      <div class="grid-3">
        <div><label class="field-label">Min kcal</label><input id="mgMin" type="number" value="${g.minKcal}" /></div>
        <div><label class="field-label">Hedef kcal</label><input id="mgTarget" type="number" value="${g.targetKcal}" /></div>
        <div><label class="field-label">Max kcal</label><input id="mgMax" type="number" value="${g.maxKcal}" /></div>
      </div>
      <div class="grid-2">
        <div><label class="field-label">Protein (g)</label><input id="mgPro" type="number" value="${g.minProtein}" /></div>
        <div><label class="field-label">Karbonhidrat (g)</label><input id="mgCarb" type="number" value="${g.carbTarget}" /></div>
      </div>
      <div class="grid-3">
        <div><label class="field-label">Yağ (g)</label><input id="mgFat" type="number" value="${g.fatTarget}" /></div>
        <div><label class="field-label">Lif (g)</label><input id="mgFib" type="number" value="${g.fiberTarget}" /></div>
        <div><label class="field-label">Su (ml)</label><input id="mgWater" type="number" step="100" value="${g.waterTargetMl}" /></div>
      </div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="mgSaveBtn">✓ Kaydet</button>
    `
  });

  document.getElementById('mgTarget').oninput = () => {
    if (!document.getElementById('mgAutoMacro').checked) return;
    const t = parseInt(document.getElementById('mgTarget').value, 10);
    if (!Number.isFinite(t) || t < 800) return;
    document.getElementById('mgMin').value = Math.max(700, t - 100);
    document.getElementById('mgMax').value = t + 100;
    const m = MacroEngine.macrosFromKcal(t, app.state.plan.ratios, app.state.plan.fiberPer1000 || activePlan.fiberPer1000);
    document.getElementById('mgPro').value = m.minProtein;
    document.getElementById('mgCarb').value = m.carbTarget;
    document.getElementById('mgFat').value = m.fatTarget;
    document.getElementById('mgFib').value = m.fiberTarget;
  };

  document.getElementById('mgSaveBtn').onclick = () => {
    const targetKcal = Math.max(800, parseInt(document.getElementById('mgTarget').value, 10) || 1800);
    const minKcal = Math.max(700, parseInt(document.getElementById('mgMin').value, 10) || targetKcal - 100);
    const maxKcal = Math.max(minKcal, parseInt(document.getElementById('mgMax').value, 10) || targetKcal + 100);
    app.state.goals = {
      ...app.state.goals,
      targetKcal,
      minKcal,
      maxKcal,
      minProtein: Math.max(20, parseInt(document.getElementById('mgPro').value, 10) || 100),
      carbTarget: Math.max(0, parseInt(document.getElementById('mgCarb').value, 10) || 150),
      fatTarget: Math.max(15, parseInt(document.getElementById('mgFat').value, 10) || 60),
      fiberTarget: Math.max(10, parseInt(document.getElementById('mgFib').value, 10) || 25),
      waterTargetMl: Math.max(1000, parseInt(document.getElementById('mgWater').value, 10) || 2500)
    };
    StorageEngine.syncMealKcalTargets(app.state, targetKcal);
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show('Hedefler ve makrolar kaydedildi');
  };
}

function openThemeSheet(app) {
  const id = 'modal_theme';
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-12">Görünüm & Tema</div>
      <div class="stack" style="gap:8px;">
        ${[
          ['dark', '🌙 Koyu Antrasit', '#121212 zemin · Neon yeşil & turuncu'],
          ['light', '☀️ Açık Atletik', 'Ferah kırık beyaz zemin · Zümrüt & turuncu'],
          ['system', '📱 Sistem Ayarını İzle', 'Telefonun koyu/açık moduna uyar']
        ].map(([val, title, desc]) => `
          <button type="button" class="choice-card ${app.state.theme === val ? 'selected' : ''}" data-pick-theme="${val}">
            <div><div class="small fw-800">${title}</div><div class="xs muted">${desc}</div></div>
            ${app.state.theme === val ? `<span style="color:var(--accent);font-weight:900;">✓</span>` : ''}
          </button>
        `).join('')}
      </div>
    `
  });
  document.querySelectorAll('[data-pick-theme]').forEach(btn => {
    btn.onclick = () => {
      app.state.theme = btn.dataset.pickTheme;
      app.applyTheme();
      app.save();
      ModalManager.close(id);
      openSettingsModal(app);
      Toast.show('Tema güncellendi');
    };
  });
}

function openDailyPrefsSheet(app) {
  const id = 'modal_daily_cfg';
  const g = app.state.goals;
  const u = app.state.uiPrefs || {};
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-8">Günlük & Ekstra Özellikler</div>
      <label class="field-label">Gün Dönüm Saati (TR — Geç Uyku İçin)</label>
      <select id="dcCutoff">
        ${[0, 1, 2, 3, 4].map(h => `<option value="${h}" ${Number(g.dayCutoffHour || 0) === h ? 'selected' : ''}>0${h}:00 ${h === 0 ? '(Gece Yarısı)' : ''}</option>`).join('')}
      </select>
      <div class="switch-row mt-8"><span class="small fw-700">Harcanan kaloriyi bütçeye ekle</span><label class="switch"><input type="checkbox" id="dcBurned" ${g.addBurnedToBudget ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🏁 Aşamalı mini hedefleri göster</span><label class="switch"><input type="checkbox" id="dcMiles" ${u.showMilestones ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🏦 Haftalık kalori bankasını göster</span><label class="switch"><input type="checkbox" id="dcBank" ${u.showWeeklyBank !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🧠 Adaptif TDEE check-in göster</span><label class="switch"><input type="checkbox" id="dcAdap" ${u.showAdaptiveTdee !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🔥 Günlük seri (streak) rozetini göster</span><label class="switch"><input type="checkbox" id="dcStreak" ${u.showStreak !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🍬🧂 Şeker & Sodyum takibi (opsiyonel)</span><label class="switch"><input type="checkbox" id="dcMicros" ${u.showExtraMicros ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="dcSaveBtn">✓ Kaydet</button>
    `
  });
  document.getElementById('dcSaveBtn').onclick = () => {
    app.state.goals.dayCutoffHour = parseInt(document.getElementById('dcCutoff').value, 10) || 0;
    app.state.goals.addBurnedToBudget = document.getElementById('dcBurned').checked;
    app.state.uiPrefs = {
      ...app.state.uiPrefs,
      showMilestones: document.getElementById('dcMiles').checked,
      showWeeklyBank: document.getElementById('dcBank').checked,
      showAdaptiveTdee: document.getElementById('dcAdap').checked,
      showStreak: document.getElementById('dcStreak').checked,
      showExtraMicros: document.getElementById('dcMicros').checked
    };
    app.state.activeDateKey = TimeUtil.getEffectiveDateKey(app.state.goals.dayCutoffHour);
    app.ensureActiveDay();
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show('Tercihler kaydedildi');
  };
}

function openNotificationsSheet(app) {
  const id = 'modal_notif';
  const n = app.state.notifications || {};
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-8">Hatırlatıcı Bildirimler</div>
      <div class="switch-row">
        <div><div class="small fw-800">Bildirimleri Etkinleştir</div><div class="xs muted">Android APK içinde yerel planlanır</div></div>
        <label class="switch"><input type="checkbox" id="nfEnabled" ${n.enabled ? 'checked' : ''} /><span class="switch-slider"></span></label>
      </div>
      <div class="grid-2">
        <div><label class="field-label">Öğün 1 Saati</label><input type="time" id="nfM1" value="${n.meal1Time || '12:30'}" /></div>
        <div><label class="field-label">Öğün 2 Saati</label><input type="time" id="nfM2" value="${n.meal2Time || '19:00'}" /></div>
      </div>
      <div class="switch-row mt-4"><span class="small fw-700">💧 Su hatırlatıcısı (15:30 & 18:30)</span><label class="switch"><input type="checkbox" id="nfWater" ${n.waterReminder ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">⚖️ Haftalık tartım (Pazartesi 08:30)</span><label class="switch"><input type="checkbox" id="nfWeigh" ${n.weighInWeekly ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="nfSaveBtn">✓ Kaydet ve Planla</button>
    `
  });
  document.getElementById('nfSaveBtn').onclick = async () => {
    app.state.notifications = {
      enabled: document.getElementById('nfEnabled').checked,
      meal1Time: document.getElementById('nfM1').value,
      meal2Time: document.getElementById('nfM2').value,
      waterReminder: document.getElementById('nfWater').checked,
      weighInWeekly: document.getElementById('nfWeigh').checked
    };
    app.save();
    const res = await NativeBridge.syncNotifications(app.state.notifications);
    ModalManager.close(id);
    if (res.ok) Toast.show(app.state.notifications.enabled ? `${res.count} bildirim planlandı` : 'Bildirimler kapatıldı');
    else Toast.show(res.reason || 'Ayar kaydedildi (APK içinde aktif olur)');
  };
}

function openApiSheet(app) {
  const id = 'modal_api';
  const st = GeminiEngine.getUsageStats();
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-4">Gemini API & Model Ayarları</div>
      <div class="xs muted mb-8">Fotoğrafta <strong>Birincil</strong> (${TimeUtil.escapeHtml(app.state.models.primary)}), Akıllı Yemek ve Asistan'da kota tasarrufu için <strong>Yedek / Hızlı</strong> (${TimeUtil.escapeHtml(app.state.models.fallback)}) önce denenir.</div>

      <div class="grid-3 mb-8" style="text-align:center;">
        <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;">${st.calls}</div><div class="ws-lbl">Bugün Çağrı</div></div>
        <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;color:var(--accent);">${st.cacheHits}</div><div class="ws-lbl">⚡ Önbellek</div></div>
        <div class="ws-box" style="padding:8px 4px;"><div class="ws-val" style="font-size:15px;color:${st.err429 || st.err404 ? 'var(--orange)' : 'var(--muted)'};">${st.err429}/${st.err404}</div><div class="ws-lbl">429 / 404</div></div>
      </div>

      <label class="field-label">Gemini API Key</label>
      <input id="apiKeyIn" type="password" value="${TimeUtil.escapeHtml(app.state.apiKey || '')}" placeholder="AIza..." />
      <div class="grid-2">
        <div><label class="field-label">Birincil (Fotoğraf)</label><input id="apiPrimaryIn" type="text" value="${TimeUtil.escapeHtml(app.state.models.primary)}" /></div>
        <div><label class="field-label">Hızlı / Yedek (Metin)</label><input id="apiFallbackIn" type="text" value="${TimeUtil.escapeHtml(app.state.models.fallback)}" /></div>
      </div>
      <div class="grid-2 mt-12">
        <button type="button" class="btn" id="apiTestBtn">🔌 Bağlantıyı Test Et</button>
        <button type="button" class="btn btn-accent" id="apiSaveBtn">✓ Kaydet</button>
      </div>
      <div class="grid-2 mt-8">
        <button type="button" class="btn btn-xs" id="apiClearCacheBtn">🗑 Önbelleği Temizle</button>
        <button type="button" class="btn btn-xs" id="apiClearCooldownBtn">↻ Kota Beklemeyi Sıfırla</button>
      </div>
      <div id="apiTestStatus" class="mt-8"></div>
    `
  });
  document.getElementById('apiClearCacheBtn').onclick = () => {
    GeminiEngine.clearCache();
    Toast.show('Akıllı yemek önbelleği temizlendi');
  };
  document.getElementById('apiClearCooldownBtn').onclick = () => {
    GeminiEngine.clearCooldowns();
    Toast.show('Model bekleme süreleri sıfırlandı');
  };
  document.getElementById('apiTestBtn').onclick = async () => {
    const key = document.getElementById('apiKeyIn').value.trim();
    const model = document.getElementById('apiFallbackIn').value.trim() || 'gemini-3.5-flash-lite';
    const stEl = document.getElementById('apiTestStatus');
    stEl.innerHTML = `<div class="notice xs">Test ediliyor (${TimeUtil.escapeHtml(model)})...</div>`;
    try {
      const res = await GeminiEngine.testConnection(key, model);
      stEl.innerHTML = `<div class="notice ok xs">✓ Bağlantı başarılı! <strong>${TimeUtil.escapeHtml(res.model)}</strong> (${res.ms} ms)</div>`;
    } catch (err) {
      stEl.innerHTML = `<div class="notice err xs">${TimeUtil.escapeHtml(err.message)}</div>`;
    }
  };
  document.getElementById('apiSaveBtn').onclick = () => {
    app.state.apiKey = document.getElementById('apiKeyIn').value.trim();
    app.state.models = StorageEngine.sanitizeModels({
      primary: document.getElementById('apiPrimaryIn').value,
      fallback: document.getElementById('apiFallbackIn').value
    });
    GeminiEngine.clearCooldowns();
    app.save();
    ModalManager.close(id);
    Toast.show('API ayarları kaydedildi');
  };
}

function openBackupSheet(app) {
  const id = 'modal_backup';
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-4">Yedekleme & Veri Yönetimi</div>
      <div class="notice ok xs mb-12">Güvenlik gereği <strong>API anahtarın</strong> varsayılan olarak yedeğe dahil edilmez.</div>
      <div class="switch-row" style="padding:0 0 10px;">
        <span class="xs fw-700 muted">Yedeğe API anahtarını dahil et</span>
        <label class="switch"><input type="checkbox" id="bkIncludeKey" /><span class="switch-slider"></span></label>
      </div>
      <div class="grid-2 mb-8">
        <button type="button" class="btn btn-accent" id="bkExportBtn">⬇ Dışa Aktar / Paylaş</button>
        <button type="button" class="btn" id="bkCopyBtn">📋 Panoya Kopyala</button>
      </div>
      <button type="button" class="btn btn-block mb-12" id="bkImportBtn">⬆ JSON Yedek Yükle</button>
      <input id="bkFileIn" type="file" accept=".json,application/json" class="hidden" />
      <div class="grid-2">
        <button type="button" class="btn" id="bkSampleBtn">📋 Örnek Öğün</button>
        <button type="button" class="btn btn-danger" id="bkWipeBtn">🗑 Verileri Sil</button>
      </div>
    `
  });

  document.getElementById('bkExportBtn').onclick = async () => {
    const inc = document.getElementById('bkIncludeKey').checked;
    const json = StorageEngine.buildBackupPayload(app.state, inc);
    try {
      const stamp = `${TimeUtil.getEffectiveDateKey(0)}_${TimeUtil.getIstanbulShortClock().replace(':', '')}`;
      const mode = await NativeBridge.exportJsonFile(`makro_yedek_${stamp}.json`, json);
      app.state.lastBackupAt = Date.now();
      app.save();
      app.render();
      Toast.show(mode === 'shared' ? 'Yedek paylaşıma hazırlandı' : 'Yedek dosyası indirildi');
    } catch (err) {
      Toast.show(`Dışa aktarma hatası: ${err.message}`);
    }
  };
  document.getElementById('bkCopyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(StorageEngine.buildBackupPayload(app.state, document.getElementById('bkIncludeKey').checked));
      app.state.lastBackupAt = Date.now();
      app.save();
      app.render();
      Toast.show('Yedek JSON panoya kopyalandı');
    } catch { Toast.show('Panoya kopyalanamadı'); }
  };
  document.getElementById('bkImportBtn').onclick = () => document.getElementById('bkFileIn').click();
  document.getElementById('bkFileIn').onchange = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        const dayCount = Object.keys(parsed.days || {}).length;
        const weightCount = Object.keys(parsed.weights || {}).length;
        const ok = await ModalManager.confirm({
          title: 'Yedeği Geri Yükle?',
          message: `Bu yedekte ${dayCount} günlük kayıt ve ${weightCount} tartım bulunuyor. Mevcut verilerin üstüne yazılacak.`,
          confirmText: 'Evet, Yükle',
          danger: true
        });
        if (!ok) return;
        const keepKey = app.state.apiKey;
        app.state = StorageEngine.migrate(parsed);
        if (!app.state.apiKey && keepKey) app.state.apiKey = keepKey;
        app.applyTheme();
        app.save();
        ModalManager.close(id);
        app.render();
        Toast.show(`Yedek yüklendi (${dayCount} gün, ${weightCount} tartım)`);
      } catch { Toast.show('Geçersiz JSON yedek dosyası'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  };
  document.getElementById('bkSampleBtn').onclick = () => { app.loadSampleDay(); ModalManager.close(id); };
  document.getElementById('bkWipeBtn').onclick = async () => {
    const ok = await ModalManager.confirm({
      title: 'Tüm Verileri Sil?',
      message: 'Öğünler, tartımlar, tarifler, kayıtlı yemekler/şablonlar ve fotoğraf kuyruğu silinecek. API anahtarın ve tema ayarların korunur.',
      confirmText: 'Evet, Sil',
      danger: true
    });
    if (!ok) return;
    await app.clearAllUserData();
    ModalManager.close(id);
  };
}
