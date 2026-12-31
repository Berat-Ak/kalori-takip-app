import { EATING_PLANS, PORTION_MAP } from './core/constants.js';
import { GeminiEngine } from './core/gemini.js';
import { MacroEngine } from './core/macro.js';
import { NativeBridge } from './core/native.js';
import { StorageEngine } from './core/storage.js';
import { TimeUtil } from './core/time.js';
import { openAddFoodModal } from './ui/addFood.js';
import { bindAssistantEvents, renderAssistantView } from './ui/assistant.js';
import { bindDailyEvents, renderDailyView } from './ui/daily.js';
import { openEditFoodModal } from './ui/editFood.js';
import { openExerciseModal } from './ui/exercise.js';
import { ModalManager } from './ui/modals.js';
import { openOnboardingWizard } from './ui/onboarding.js';
import { bindProfileEvents, renderProfileView } from './ui/profile.js';
import { bindReportsEvents, renderReportsView } from './ui/reports.js';
import { openSettingsModal } from './ui/settings.js';
import { Toast } from './ui/toast.js';

const NAV_ICONS = {
  daily: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>`,
  assistant: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.6L18.5 9.4l-4.7 1.8L12 15.8l-1.8-4.6L5.5 9.4l4.7-1.8L12 3z"/><path d="M19 16l.8 2 .8-2 2-.8-2-.8-.8-2-.8 2-2 .8 2 .8z"/></svg>`,
  reports: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><rect x="6" y="10" width="3" height="6" rx="1"/><rect x="11" y="6" width="3" height="10" rx="1"/><rect x="16" y="12" width="3" height="4" rx="1"/></svg>`,
  profile: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`
};

export const App = {
  state: StorageEngine.loadSync(),
  activeTab: 'daily',
  profileSubTab: 'weight',
  offlineQueueCount: 0,
  isProcessingQueue: false,
  collapsedMealSlots: new Set(),
  assistantMessages: null,
  assistantBusy: false,

  async init() {
    this.applyTheme();
    const newer = await StorageEngine.loadNewerFromIDB(this.state);
    if (newer) {
      this.state = newer;
      this.applyTheme();
    }
    this.state.activeDateKey = TimeUtil.getEffectiveDateKey(this.state.goals.dayCutoffHour || 0);
    this.ensureActiveDay();
    await this.refreshQueueCount();
    this.save();

    NativeBridge.bindBackButton(() => {
      if (ModalManager.closeTop()) return true;
      if (this.activeTab !== 'daily') {
        this.switchTab('daily');
        return true;
      }
      return false;
    });

    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (this.state.theme === 'system') this.applyTheme();
    });

    this.render();

    setInterval(() => {
      const el = document.getElementById('istanbulClockBadge');
      if (el) el.textContent = `TR ${TimeUtil.getIstanbulShortClock()}`;
      const fEl = document.getElementById('fastingLiveBadge');
      if (fEl) {
        const fs = MacroEngine.getFastingStatus(this.state.plan?.fastingWindow);
        if (fs) {
          fEl.className = `badge ${fs.inWindow ? 'green' : 'amber'}`;
          fEl.textContent = `⏱️ ${fs.label}`;
        }
      }
    }, 15000);

    if (!this.state.onboardingCompleted) {
      this.openOnboarding({ editMode: false });
    }
  },

  applyTheme() {
    const mode = this.state.theme || 'dark';
    const resolved = mode === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : mode;
    document.documentElement.setAttribute('data-theme', resolved);
    NativeBridge.syncStatusBar(resolved);
  },

  save() {
    StorageEngine.save(this.state);
  },

  async refreshQueueCount() {
    const jobs = await StorageEngine.getAllMediaJobs();
    this.offlineQueueCount = jobs.length;
  },

  ensureDay(dateKey) {
    if (!this.state.days[dateKey]) {
      this.state.days[dateKey] = {
        dateKey,
        isException: false,
        waterMl: 0,
        burnedKcal: 0,
        exercises: [],
        note: '',
        moods: [],
        meals: { 1: [], 2: [], 3: [], 4: [], 5: [] }
      };
    } else {
      const d = this.state.days[dateKey];
      if (!d.meals) d.meals = { 1: [], 2: [], 3: [], 4: [], 5: [] };
      for (let s = 1; s <= 5; s++) { if (!Array.isArray(d.meals[s])) d.meals[s] = []; }
      if (!Array.isArray(d.exercises)) d.exercises = [];
      if (!Array.isArray(d.moods)) d.moods = [];
      if (typeof d.note !== 'string') d.note = '';
      if (d.waterMl === undefined) d.waterMl = 0;
      if (d.burnedKcal === undefined) d.burnedKcal = 0;
    }
    return this.state.days[dateKey];
  },

  ensureActiveDay() {
    const todayKey = TimeUtil.getEffectiveDateKey(this.state.goals.dayCutoffHour || 0);
    this.ensureDay(todayKey);
    if (!this.state.activeDateKey) this.state.activeDateKey = todayKey;
    this.ensureDay(this.state.activeDateKey);
    return { todayKey, activeKey: this.state.activeDateKey };
  },

  getMealContext(dateKey, mealNum) {
    const d = this.ensureDay(dateKey);
    const { total, burned } = MacroEngine.getDayTotals(d);
    const budget = MacroEngine.getEffectiveBudget(this.state.goals, burned);
    const planMeta = EATING_PLANS.find(p => p.id === this.state.plan?.id) || EATING_PLANS[0];
    const mealDef = (this.state.mealConfig.meals || []).find(m => m.slot === mealNum);
    return {
      dateKey,
      mealNum,
      mealLabel: mealDef?.name || `Öğün ${mealNum}`,
      planName: planMeta.name,
      goals: {
        minKcal: budget.effectiveMin,
        maxKcal: budget.effectiveMax,
        minProtein: budget.proTarget
      },
      currentDayKcal: total.kcal,
      currentDayProtein: total.protein,
      neededForMinKcal: TimeUtil.round1(Math.max(0, budget.effectiveMin - total.kcal)),
      roomToMaxKcal: TimeUtil.round1(budget.effectiveMax - total.kcal)
    };
  },

  // Explicit save to Kayıtlı Yemeklerim (NO auto-saving!)
  addSavedFood(item) {
    const cleanName = TimeUtil.toTitleCaseTR(item.name || '');
    if (!cleanName) return;
    if (!Array.isArray(this.state.savedFoods)) this.state.savedFoods = [];
    this.state.savedFoods = this.state.savedFoods.filter(x => TimeUtil.toTitleCaseTR(x.name) !== cleanName);
    this.state.savedFoods.unshift({ ...item, id: TimeUtil.uid(), name: cleanName });
    this.save();
  },

  toggleSaveFoodById(dayKey, mealNum, itemId) {
    const item = this.state.days[dayKey]?.meals?.[mealNum]?.find(x => x.id === itemId);
    if (!item) return;
    const cleanName = TimeUtil.toTitleCaseTR(item.name || '');
    const exists = (this.state.savedFoods || []).some(x => TimeUtil.toTitleCaseTR(x.name) === cleanName);
    if (exists) {
      this.state.savedFoods = this.state.savedFoods.filter(x => TimeUtil.toTitleCaseTR(x.name) !== cleanName);
      this.save();
      this.render();
      Toast.show('Kayıtlı yemeklerden çıkarıldı');
    } else {
      this.addSavedFood(item);
      this.render();
      Toast.show(`"${cleanName}" kayıtlı yemeklere eklendi`);
    }
  },

  saveMealAsTemplate(slot) {
    const { activeKey } = this.ensureActiveDay();
    const items = this.state.days[activeKey].meals[slot] || [];
    if (!items.length) return Toast.show('Kaydetmek için öğünde en az 1 yemek olmalı');
    const mealDef = (this.state.mealConfig.meals || []).find(m => m.slot === slot);
    const id = 'modal_save_tpl';
    ModalManager.open({
      id,
      html: `
        <div class="sheet-handle"></div>
        <div class="section-title mb-4">Öğünü Şablon Olarak Kaydet</div>
        <div class="xs muted mb-8">${items.length} kalem tek tıkla eklenecek şekilde kaydedilecek.</div>
        <label class="field-label">Şablon Adı</label>
        <input id="tplNameIn" type="text" value="Standart ${TimeUtil.escapeHtml(mealDef?.name || 'Öğün')}" placeholder="Örn: Hafta İçi Kahvaltım" />
        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="tplSaveBtn">✓ Şablonu Kaydet</button>
      `
    });
    document.getElementById('tplSaveBtn').onclick = () => {
      const name = document.getElementById('tplNameIn').value.trim();
      if (!name) return Toast.show('Şablon adı gir');
      this.state.mealTemplates.unshift({
        id: TimeUtil.uid(),
        name: TimeUtil.toTitleCaseTR(name),
        items: items.map(it => ({ ...it, id: TimeUtil.uid() }))
      });
      this.save();
      ModalManager.close(id);
      Toast.show(`"${name}" şablon olarak kaydedildi`);
    };
  },

  openQuickCalorieModal() {
    const { activeKey } = this.ensureActiveDay();
    const meals = this.state.mealConfig.meals || [];
    const id = 'modal_quick_kcal';
    ModalManager.open({
      id,
      html: `
        <div class="sheet-handle"></div>
        <div class="section-title mb-4">⚡ 5 Saniyelik Hızlı Kalori</div>
        <div class="xs muted mb-8">Dışarıda yemek yendiğinde veya tek tek uğraşmak istemediğinde yaklaşık değer gir.</div>
        <label class="field-label">Kısa Açıklama</label>
        <input id="qkName" type="text" value="Dışarıda Yemek" placeholder="Örn: Akşam Yemeği Tahmini" />
        <div class="grid-2">
          <div><label class="field-label">Kalori (kcal)</label><input id="qkVal" type="number" step="10" placeholder="650" /></div>
          <div>
            <label class="field-label">Öğün</label>
            <select id="qkSlot">
              ${meals.map(m => `<option value="${m.slot}">${TimeUtil.escapeHtml(m.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid-3 mt-8">
          ${[300, 500, 750].map(v => `<button type="button" class="btn btn-xs" data-qk-preset="${v}">${v} kcal</button>`).join('')}
        </div>
        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="qkAddBtn">✓ Hızlı Ekle</button>
      `
    });
    document.querySelectorAll('[data-qk-preset]').forEach(b => {
      b.onclick = () => { document.getElementById('qkVal').value = b.dataset.qkPreset; };
    });
    document.getElementById('qkAddBtn').onclick = () => {
      const kcal = parseFloat(document.getElementById('qkVal').value);
      if (!Number.isFinite(kcal) || kcal <= 0) return Toast.show('Geçerli bir kalori gir');
      const slot = Number(document.getElementById('qkSlot').value) || 1;
      this.appendFoodToSlot(activeKey, slot, {
        id: TimeUtil.uid(),
        name: document.getElementById('qkName').value.trim() || 'Hızlı Kalori',
        grams: null,
        portionLabel: 'Tahmini',
        kcal: TimeUtil.round1(kcal),
        protein: 0, carb: 0, fat: 0, fiber: 0
      });
      ModalManager.close(id);
      Toast.show(`+${Math.round(kcal)} kcal eklendi`);
    };
  },

  switchTab(tab, sub = null) {
    this.activeTab = tab;
    if (tab === 'profile' && sub) this.profileSubTab = sub;
    this.render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  },

  stepActiveDate(delta) {
    const { activeKey } = this.ensureActiveDay();
    const next = TimeUtil.shiftDateKey(activeKey, delta);
    this.ensureDay(next);
    this.state.activeDateKey = next;
    this.save();
    this.render();
  },

  jumpToToday() {
    const todayKey = TimeUtil.getEffectiveDateKey(this.state.goals.dayCutoffHour || 0);
    this.state.activeDateKey = todayKey;
    this.ensureActiveDay();
    this.save();
    this.render();
  },

  shiftCalMonth(delta) {
    const dt = new Date(Date.UTC(this.state.calYear, this.state.calMonth + delta, 1));
    this.state.calYear = dt.getUTCFullYear();
    this.state.calMonth = dt.getUTCMonth();
  },

  toggleExceptionDay() {
    const { activeKey } = this.ensureActiveDay();
    this.state.days[activeKey].isException = !this.state.days[activeKey].isException;
    this.save();
    this.render();
  },

  addWater(deltaMl) {
    const { activeKey } = this.ensureActiveDay();
    const d = this.state.days[activeKey];
    d.waterMl = Math.max(0, Math.min(10000, Number(d.waterMl || 0) + deltaMl));
    this.save();
    this.render();
  },

  appendFoodToSlot(dateKey, mealNum, item) {
    const d = this.ensureDay(dateKey);
    d.meals[mealNum].push({
      ...item,
      time: item.time || TimeUtil.getIstanbulShortClock(),
      name: TimeUtil.toTitleCaseTR(item.name || 'Yemek'),
      fiber: TimeUtil.round1(item.fiber || 0),
      sugar: TimeUtil.round1(item.sugar || 0),
      sodium: TimeUtil.round1(item.sodium || 0)
    });
    // NO automatic saving to savedFoods — explicit user action only!
    this.save();
    this.render();
  },

  toggleDailyMood(moodId) {
    const { activeKey } = this.ensureActiveDay();
    const d = this.state.days[activeKey];
    const set = new Set(d.moods || []);
    if (set.has(moodId)) set.delete(moodId);
    else set.add(moodId);
    d.moods = [...set];
    this.save();
    this.render();
  },

  openDailyNoteModal() {
    const { activeKey } = this.ensureActiveDay();
    const d = this.state.days[activeKey];
    const id = 'modal_daily_note';
    ModalManager.open({
      id,
      html: `
        <div class="sheet-handle"></div>
        <div class="section-title mb-4">📝 Günlük Not (${TimeUtil.formatShortTurkishDate(activeKey)})</div>
        <div class="xs muted mb-8">Enerjin, uykun, dışarıdaki öğünler veya gözlemlerin için kısa bir not bırak.</div>
        <textarea id="dnTextIn" rows="4" placeholder="Örn: Bugün antrenman çok iyi geçti, akşam dışarıda yedim...">${TimeUtil.escapeHtml(d.note || '')}</textarea>
        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="dnSaveBtn">✓ Notu Kaydet</button>
      `
    });
    document.getElementById('dnSaveBtn').onclick = () => {
      d.note = document.getElementById('dnTextIn').value.trim();
      this.save();
      ModalManager.close(id);
      this.render();
      Toast.show('Not kaydedildi');
    };
  },

  deleteFoodItem(dateKey, mealNum, itemId) {
    const list = this.state.days[dateKey]?.meals?.[mealNum];
    if (!list) return;
    const idx = list.findIndex(x => x.id === itemId);
    if (idx === -1) return;
    const [removed] = list.splice(idx, 1);
    this.save();
    this.render();
    Toast.show(`"${removed.name}" silindi`, {
      undoFn: () => {
        this.ensureDay(dateKey).meals[mealNum].splice(idx, 0, removed);
        this.save();
        this.render();
      }
    });
  },

  async clearActiveDay() {
    const ok = await ModalManager.confirm({
      title: 'Günü Sıfırla?',
      message: 'Bu gündeki tüm öğün kayıtları silinecek. Emin misin? (Onayladıktan sonra kısa süre geri alabilirsin.)',
      confirmText: 'Evet, Sıfırla',
      danger: true
    });
    if (!ok) return;
    const { activeKey } = this.ensureActiveDay();
    const d = this.state.days[activeKey];
    const snapshot = JSON.parse(JSON.stringify(d.meals));
    d.meals = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    this.save();
    this.render();
    Toast.show('Günün öğünleri sıfırlandı', {
      duration: 6500,
      undoFn: () => {
        this.ensureDay(activeKey).meals = snapshot;
        this.save();
        this.render();
      }
    });
  },

  copyPreviousDayMealSlot(targetDateKey, mealSlot) {
    const prevKey = TimeUtil.shiftDateKey(targetDateKey, -1);
    const items = this.state.days[prevKey]?.meals?.[mealSlot] || [];
    if (!items.length) return 0;
    const target = this.ensureDay(targetDateKey);
    const nowTime = TimeUtil.getIstanbulShortClock();
    items.forEach(it => {
      target.meals[mealSlot].push({ ...it, id: TimeUtil.uid(), time: nowTime });
    });
    this.save();
    this.render();
    return items.length;
  },

  copyPreviousDayMeals() {
    const { activeKey } = this.ensureActiveDay();
    const prevKey = TimeUtil.shiftDateKey(activeKey, -1);
    const prevDay = this.state.days[prevKey];
    const hasItems = prevDay && [1, 2, 3, 4, 5].some(s => (prevDay.meals?.[s] || []).length > 0);
    if (!hasItems) return Toast.show('Bir önceki günde kopyalanacak öğün yok');

    const target = this.ensureDay(activeKey);
    const maxSlot = this.state.mealConfig.count || 3;
    let added = 0;
    [1, 2, 3, 4, 5].forEach(slot => {
      const dst = Math.min(slot, maxSlot);
      (prevDay.meals?.[slot] || []).forEach(it => {
        target.meals[dst].push({ ...it, id: TimeUtil.uid() });
        added++;
      });
    });
    this.save();
    this.render();
    Toast.show(`Dünden ${added} kalem kopyalandı`);
  },

  openWeightModal(initialDateKey = null) {
    const { todayKey, activeKey } = this.ensureActiveDay();
    const defDate = initialDateKey || activeKey || todayKey;
    const existing = this.state.weights[defDate] ?? this.state.profile.currentWeightKg ?? '';
    const id = 'modal_weight';
    ModalManager.open({
      id,
      html: `
        <div class="sheet-handle"></div>
        <div class="section-title mb-8">Tartım Kaydı</div>
        <label class="field-label">Tarih</label>
        <input id="wtDateIn" type="date" max="${todayKey}" value="${defDate}" />
        <label class="field-label">Ağırlık (kg)</label>
        <input id="wtInput" type="number" step="0.1" value="${existing}" placeholder="Örn: 82.4" />
        <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="wtSaveBtn">✓ Tartımı Kaydet</button>
      `
    });
    document.getElementById('wtDateIn').onchange = e => {
      const dk = e.target.value;
      if (dk && this.state.weights[dk] !== undefined) {
        document.getElementById('wtInput').value = this.state.weights[dk];
      }
    };
    document.getElementById('wtSaveBtn').onclick = () => {
      const dk = document.getElementById('wtDateIn').value || todayKey;
      const val = parseFloat(document.getElementById('wtInput').value);
      if (!Number.isFinite(val) || val < 25 || val > 350) return Toast.show('Geçerli bir kilo değeri gir');
      this.state.weights[dk] = TimeUtil.round1(val);
      const sorted = Object.keys(this.state.weights).sort();
      if (sorted.length) {
        this.state.profile.startWeightKg = Number(this.state.weights[sorted[0]]);
        this.state.profile.currentWeightKg = Number(this.state.weights[sorted[sorted.length - 1]]);
      }
      this.save();
      ModalManager.close(id);
      this.render();
      Toast.show(`${TimeUtil.formatShortTurkishDate(dk)}: ${TimeUtil.fmt(val)} kg kaydedildi`);
    };
  },

  deleteWeightEntry(dateKey) {
    const oldVal = this.state.weights[dateKey];
    if (oldVal === undefined) return;
    delete this.state.weights[dateKey];
    const sorted = Object.keys(this.state.weights).sort();
    if (sorted.length) {
      this.state.profile.startWeightKg = Number(this.state.weights[sorted[0]]);
      this.state.profile.currentWeightKg = Number(this.state.weights[sorted[sorted.length - 1]]);
    }
    this.save();
    this.render();
    Toast.show('Tartım silindi', {
      undoFn: () => {
        this.state.weights[dateKey] = oldVal;
        this.save();
        this.render();
      }
    });
  },

  openExerciseModal() {
    openExerciseModal(this);
  },

  deleteExercise(exId) {
    const { activeKey } = this.ensureActiveDay();
    const d = this.state.days[activeKey];
    d.exercises = (d.exercises || []).filter(e => e.id !== exId);
    d.burnedKcal = TimeUtil.round1(d.exercises.reduce((s, x) => s + Number(x.kcal || 0), 0));
    this.save();
    this.render();
  },

  async processOfflineQueue() {
    if (this.isProcessingQueue) return;
    const apiKey = (this.state.apiKey || '').trim();
    if (!apiKey) return Toast.show('Kuyruktaki fotoğraflar için Ayarlar → Gemini API Key gir');
    const jobs = await StorageEngine.getAllMediaJobs();
    if (!jobs.length) { this.offlineQueueCount = 0; this.render(); return; }

    this.isProcessingQueue = true;
    Toast.show(`${jobs.length} bekleyen fotoğraf işleniyor...`);
    let ok = 0; let fail = 0;
    for (const job of jobs) {
      try {
        const targetKey = job.targetDateKey || TimeUtil.getEffectiveDateKey(this.state.goals.dayCutoffHour || 0);
        const mealNum = Number(job.mealNum || 1);
        this.ensureDay(targetKey);
        const ctx = this.getMealContext(targetKey, mealNum);
        const res = await GeminiEngine.analyzeImage(apiKey, this.state.models, job.photoBase64, job.hintText || '', ctx);
        const mapped = GeminiEngine.applyLocalNoteOverrides(
          (res.items || []).map(it => ({
            ...it,
            name: TimeUtil.toTitleCaseTR(it.name || 'Yemek'),
            portionKey: PORTION_MAP[it.defaultPortion] ? it.defaultPortion : 'tam'
          })),
          job.hintText || ''
        );
        mapped.forEach(it => {
          const mult = PORTION_MAP[it.portionKey]?.mult ?? 1;
          if (mult <= 0) return;
          const grams = it.baseGrams ? TimeUtil.round1(it.baseGrams * mult) : null;
          this.appendFoodToSlot(targetKey, mealNum, {
            id: TimeUtil.uid(),
            name: it.name,
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : 'Tam',
            kcal: TimeUtil.round1((it.fullKcal || 0) * mult),
            protein: TimeUtil.round1((it.fullProtein || 0) * mult),
            carb: TimeUtil.round1((it.fullCarb || 0) * mult),
            fat: TimeUtil.round1((it.fullFat || 0) * mult),
            fiber: TimeUtil.round1((it.fullFiber || 0) * mult)
          });
        });
        await StorageEngine.removeMediaJob(job.id);
        ok++;
      } catch (err) {
        StorageEngine.logError('processOfflineQueue', err);
        fail++;
      }
    }
    await this.refreshQueueCount();
    this.isProcessingQueue = false;
    this.render();
    Toast.show(`${ok} fotoğraf işlendi${fail ? `, ${fail} hata` : ''}`);
  },

  loadSampleDay() {
    const { activeKey } = this.ensureActiveDay();
    this.state.days[activeKey].meals[1] = [
      { id: TimeUtil.uid(), isSample: true, name: 'Izgara Tavuk Göğsü', grams: 170, portionLabel: '170g', kcal: 280.5, protein: 52.7, carb: 0, fat: 6.1, fiber: 0 },
      { id: TimeUtil.uid(), isSample: true, name: 'Bulgur Pilavı', grams: 150, portionLabel: '150g', kcal: 178.5, protein: 5.4, carb: 35.1, fat: 1.8, fiber: 3.4 },
      { id: TimeUtil.uid(), isSample: true, name: 'Mevsim Salata (Zeytinyağlı)', grams: 140, portionLabel: '140g', kcal: 96.2, protein: 1.6, carb: 7.4, fat: 6.8, fiber: 2.5 }
    ];
    this.save();
    this.render();
    Toast.show('Örnek öğün yüklendi');
  },

  async clearAllUserData() {
    const keepKey = this.state.apiKey;
    const keepModels = this.state.models;
    const keepTheme = this.state.theme;
    const keepGoals = this.state.goals;
    const keepMealCfg = this.state.mealConfig;
    const fresh = StorageEngine.defaultState();
    fresh.apiKey = keepKey;
    fresh.models = keepModels;
    fresh.theme = keepTheme;
    fresh.goals = keepGoals;
    fresh.mealConfig = keepMealCfg;
    fresh.onboardingCompleted = true;
    this.state = fresh;
    await StorageEngine.clearMediaQueue();
    await this.refreshQueueCount();
    this.ensureActiveDay();
    this.save();
    this.render();
    Toast.show('Tüm kayıtlar ve kuyruk temizlendi');
  },

  openAddFoodModal(mealNum, initialTab = 'saved') { openAddFoodModal(this, mealNum, initialTab); },
  openEditFoodModal(dayKey, mealNum, itemId) { openEditFoodModal(this, dayKey, mealNum, itemId); },
  openSettingsModal(initialSub = null) { openSettingsModal(this, initialSub); },
  openOnboarding(opts) { openOnboardingWizard(this, opts); },

  render() {
    const root = document.getElementById('appRoot');
    if (!root) return;

    let pageHtml = '';
    if (this.activeTab === 'daily') pageHtml = renderDailyView(this);
    else if (this.activeTab === 'assistant') pageHtml = renderAssistantView(this);
    else if (this.activeTab === 'reports') pageHtml = renderReportsView(this);
    else pageHtml = renderProfileView(this);

    root.innerHTML = `
      <div class="app-shell page-enter">${pageHtml}</div>
      <nav class="bottom-nav">
        <div class="bottom-nav-inner">
          ${[
            ['daily', 'Günlük'],
            ['assistant', 'Asistan'],
            ['reports', 'Raporlar'],
            ['profile', 'Profil']
          ].map(([id, lbl]) => `
            <button type="button" class="nav-item ${this.activeTab === id ? 'active' : ''}" data-nav="${id}">
              ${NAV_ICONS[id]}
              <span>${lbl}</span>
            </button>
          `).join('')}
        </div>
      </nav>
    `;

    root.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.nav));
    });

    if (this.activeTab === 'daily') bindDailyEvents(this);
    else if (this.activeTab === 'assistant') bindAssistantEvents(this);
    else if (this.activeTab === 'reports') bindReportsEvents(this);
    else bindProfileEvents(this);
  }
};
