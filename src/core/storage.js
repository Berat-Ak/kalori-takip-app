import {
  MASTER_KEY,
  LEGACY_KEYS,
  IDB_NAME,
  LEGACY_IDB_NAME,
  IDB_STORE_STATE,
  IDB_STORE_MEDIA,
  DEFAULT_PRIMARY_MODEL,
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_PRESETS,
  MEAL_PRESET_NAMES,
  SAMPLE_SIGNATURES
} from './constants.js';
import { TimeUtil } from './time.js';

export const StorageEngine = {
  lastError: null,

  logError(ctx, err) {
    const msg = `${ctx}: ${err?.message || String(err)}`;
    this.lastError = { at: Date.now(), msg };
    console.warn('[MakroStorage]', msg);
  },

  defaultMealsConfig(count = 3) {
    const list = MEAL_PRESET_NAMES[count] || MEAL_PRESET_NAMES[3];
    return list.map(m => ({ ...m }));
  },

  defaultState() {
    const todayKey = TimeUtil.getEffectiveDateKey(0);
    return {
      schemaVersion: 9,
      updatedAt: Date.now(),
      theme: 'dark',
      onboardingCompleted: false,
      apiKey: '',
      models: { primary: DEFAULT_PRIMARY_MODEL, fallback: DEFAULT_FALLBACK_MODEL },
      profile: {
        name: '',
        gender: 'male',
        age: 26,
        heightCm: 178,
        startWeightKg: 85,
        currentWeightKg: 85,
        targetWeightKg: 78,
        activityId: 'light',
        goalType: 'lose', // 'lose' | 'gain' | 'recomp' | 'maintain'
        timeframeWeeks: 14,
        knowsMeasurements: false,
        bodyTypeId: 'm4',
        waistCm: null,
        neckCm: null,
        hipCm: null
      },
      plan: {
        id: 'balanced',
        ratios: { protein: 30, carb: 40, fat: 30 },
        fiberPer1000: 14,
        fastingWindow: { enabled: false, start: '12:00', end: '20:00' }
      },
      mealConfig: {
        count: 3,
        showPerMealTargets: true,
        targetMode: 'percent', // 'percent' | 'kcal'
        meals: this.defaultMealsConfig(3)
      },
      uiPrefs: {
        showMilestones: false, // optional per user request
        showStreak: true,
        showWeeklyBank: true,
        showAdaptiveTdee: true,
        showExtraMicros: false, // sugar & sodium (optional)
        burnedDisplayMode: 'total', // 'total' | 'exercise' | 'bmr'
        dailyViewMode: 'cards' // 'cards' | 'timeline'
      },
      lastBackupAt: null,
      backupReminderDismissedAt: null,
      goals: {
        targetKcal: 1800,
        minKcal: 1700,
        maxKcal: 1900,
        minProtein: 135,
        carbTarget: 180,
        fatTarget: 60,
        fiberTarget: 25,
        waterTargetMl: 2500,
        dayCutoffHour: 0,
        addBurnedToBudget: true
      },
      notifications: {
        enabled: false,
        meal1Time: '12:30',
        meal2Time: '19:00',
        waterReminder: false,
        weighInWeekly: false
      },
      adaptiveDismissedAt: null,
      activeDateKey: todayKey,
      calTrendDays: 7,
      donutDays: 7,
      avgDays: 7,
      weightRangeDays: 30,
      calYear: Number(todayKey.slice(0, 4)),
      calMonth: Number(todayKey.slice(5, 7)) - 1,
      days: {},
      weights: {},
      recipes: [],
      presets: DEFAULT_PRESETS.map(p => ({ ...p })),
      // Explicit user-saved foods (NO auto-saving!)
      savedFoods: [],
      // Multi-item meal templates ("Standart Kahvaltım")
      mealTemplates: [],
      // Saved favorite exercises
      favoriteExercises: []
    };
  },

  // Keep mealConfig fixed kcal targets automatically synced whenever daily targetKcal changes
  syncMealKcalTargets(stateObj, newTargetKcal) {
    const mc = stateObj?.mealConfig;
    if (!mc || !Array.isArray(mc.meals) || !mc.meals.length) return;
    const totalPct = Math.max(1, mc.meals.reduce((s, m) => s + Number(m.pct || 0), 0));
    const currentKcalSum = mc.meals.reduce((s, m) => s + Number(m.kcal || 0), 0);
    if (mc.targetMode === 'kcal' && currentKcalSum > 0) {
      mc.meals.forEach(m => {
        const share = Number(m.kcal || 0) / currentKcalSum;
        m.kcal = Math.round(newTargetKcal * share);
      });
    } else {
      mc.meals.forEach(m => {
        m.kcal = Math.round(newTargetKcal * (Number(m.pct || 0) / totalPct));
      });
    }
  },

  sanitizeModels(modelsObj) {
    let primary = String(modelsObj?.primary || DEFAULT_PRIMARY_MODEL).trim() || DEFAULT_PRIMARY_MODEL;
    let fallback = String(modelsObj?.fallback || DEFAULT_FALLBACK_MODEL).trim() || DEFAULT_FALLBACK_MODEL;
    // Migrate non-existent/legacy defaults to the verified active models shown in AI Studio
    if (primary === 'gemini-2.5-flash' || primary === 'gemini-3.5-flash') primary = DEFAULT_PRIMARY_MODEL;
    if (fallback === 'gemini-2.5-flash-lite') fallback = DEFAULT_FALLBACK_MODEL;
    if (fallback === primary) fallback = primary === DEFAULT_FALLBACK_MODEL ? DEFAULT_PRIMARY_MODEL : DEFAULT_FALLBACK_MODEL;
    return { primary, fallback };
  },

  isAutoSeededSampleDay(dayObj) {
    const m1 = dayObj?.meals?.[1] || [];
    const m2 = dayObj?.meals?.[2] || [];
    const m3 = dayObj?.meals?.[3] || [];
    if (m2.length !== 0 || m3.length !== 0 || m1.length !== 4) return false;
    return m1.every(it => SAMPLE_SIGNATURES.has(TimeUtil.toTitleCaseTR(it.name || '')));
  },

  migrate(rawObj) {
    const base = this.defaultState();
    if (!rawObj || typeof rawObj !== 'object') return base;

    const prevVer = Number(rawObj.schemaVersion || 0);
    const rawGoals = rawObj.goals || {};
    const minKcal = Number(rawGoals.minKcal ?? base.goals.minKcal);
    const maxKcal = Number(rawGoals.maxKcal ?? Math.max(minKcal, base.goals.maxKcal));
    const targetKcal = Number(rawGoals.targetKcal ?? Math.round((minKcal + maxKcal) / 2));

    const days = {};
    Object.entries(rawObj.days || {}).forEach(([dk, d]) => {
      if (!d || typeof d !== 'object') return;
      const clonedMeals = { 1: [], 2: [], 3: [], 4: [], 5: [] };
      if (!this.isAutoSeededSampleDay(d)) {
        Object.keys(d.meals || {}).forEach(slotKey => {
          const sNum = Number(slotKey);
          if (sNum >= 1 && sNum <= 5) {
            clonedMeals[sNum] = (d.meals[slotKey] || []).map(it => ({
              ...it,
              name: TimeUtil.toTitleCaseTR(it.name || 'Yemek'),
              fiber: TimeUtil.round1(it.fiber || 0)
            }));
          }
        });
      }
      days[dk] = {
        dateKey: dk,
        isException: Boolean(d.isException),
        waterMl: Math.max(0, Number(d.waterMl || 0)),
        burnedKcal: Math.max(0, TimeUtil.round1(d.burnedKcal || 0)),
        exercises: Array.isArray(d.exercises) ? d.exercises : [],
        note: typeof d.note === 'string' ? d.note : '',
        moods: Array.isArray(d.moods) ? d.moods : [],
        meals: clonedMeals
      };
    });

    const weights = rawObj.weights && typeof rawObj.weights === 'object' ? { ...rawObj.weights } : {};
    const hasExistingHistory = Object.keys(days).length > 0 || Object.keys(weights).length > 0 || Boolean(rawObj.apiKey);

    const sortedW = Object.keys(weights).sort();
    const firstW = sortedW.length ? Number(weights[sortedW[0]]) : null;
    const latestW = sortedW.length ? Number(weights[sortedW[sortedW.length - 1]]) : null;

    // Migrate old bodyTypeId (lean/average/soft/high) to 8-tier IDs
    const oldBodyMap = {
      lean: rawObj.profile?.gender === 'female' ? 'f2' : 'm2',
      average: rawObj.profile?.gender === 'female' ? 'f4' : 'm4',
      soft: rawObj.profile?.gender === 'female' ? 'f6' : 'm6',
      high: rawObj.profile?.gender === 'female' ? 'f8' : 'm8'
    };
    const incomingBodyId = rawObj.profile?.bodyTypeId;
    const bodyTypeId = oldBodyMap[incomingBodyId] || incomingBodyId || (rawObj.profile?.gender === 'female' ? 'f4' : 'm4');

    // Migrate timeframeDays -> timeframeWeeks
    const timeframeWeeks = Number(
      rawObj.profile?.timeframeWeeks ??
      (rawObj.profile?.timeframeDays ? Math.max(2, Math.round(Number(rawObj.profile.timeframeDays) / 7)) : base.profile.timeframeWeeks)
    );

    // Migrate ONLY explicit favorites into savedFoods (stop auto-dumping history!)
    let savedFoods = Array.isArray(rawObj.savedFoods) ? rawObj.savedFoods : [];
    if (!savedFoods.length && Array.isArray(rawObj.favorites) && rawObj.foodCatalog) {
      savedFoods = rawObj.favorites
        .map(name => rawObj.foodCatalog[name])
        .filter(Boolean)
        .map(it => ({ ...it, id: it.id || TimeUtil.uid() }));
    }

    // Meal config migration
    const mealCfg = rawObj.mealConfig && Array.isArray(rawObj.mealConfig.meals) && rawObj.mealConfig.meals.length >= 2
      ? {
          count: rawObj.mealConfig.meals.length,
          showPerMealTargets: rawObj.mealConfig.showPerMealTargets !== false,
          targetMode: rawObj.mealConfig.targetMode === 'kcal' ? 'kcal' : 'percent',
          meals: rawObj.mealConfig.meals.map((m, i) => ({
            slot: i + 1,
            name: m.name || `Öğün ${i + 1}`,
            emoji: m.emoji || '🍽️',
            pct: Number(m.pct || Math.round(100 / rawObj.mealConfig.meals.length)),
            kcal: m.kcal !== undefined ? Number(m.kcal) : null
          }))
        }
      : {
          ...base.mealConfig,
          meals: rawObj.showSnackSlot ? this.defaultMealsConfig(3) : this.defaultMealsConfig(2)
        };
    if (!rawObj.mealConfig && !rawObj.showSnackSlot) {
      mealCfg.count = 2;
    }

    const merged = {
      ...base,
      ...rawObj,
      schemaVersion: 9,
      updatedAt: Number(rawObj.updatedAt || Date.now()),
      theme: ['dark', 'light', 'system'].includes(rawObj.theme) ? rawObj.theme : 'dark',
      onboardingCompleted: rawObj.onboardingCompleted !== undefined ? Boolean(rawObj.onboardingCompleted) : (prevVer < 8 && hasExistingHistory),
      models: this.sanitizeModels(rawObj.models),
      profile: {
        ...base.profile,
        ...(rawObj.profile || {}),
        bodyTypeId,
        timeframeWeeks,
        startWeightKg: Number(rawObj.profile?.startWeightKg ?? firstW ?? base.profile.startWeightKg),
        currentWeightKg: Number(rawObj.profile?.currentWeightKg ?? latestW ?? base.profile.currentWeightKg)
      },
      plan: {
        ...base.plan,
        ...(rawObj.plan || {}),
        ratios: { ...base.plan.ratios, ...(rawObj.plan?.ratios || {}) },
        fastingWindow: { ...base.plan.fastingWindow, ...(rawObj.plan?.fastingWindow || {}) }
      },
      mealConfig: mealCfg,
      uiPrefs: { ...base.uiPrefs, ...(rawObj.uiPrefs || {}) },
      goals: {
        ...base.goals,
        ...rawGoals,
        minKcal,
        maxKcal: Math.max(minKcal, maxKcal),
        targetKcal
      },
      notifications: { ...base.notifications, ...(rawObj.notifications || {}) },
      days,
      weights,
      recipes: Array.isArray(rawObj.recipes)
        ? rawObj.recipes.map(r => ({
            ...r,
            name: TimeUtil.toTitleCaseTR(r.name || 'Tarif'),
            totalFiber: TimeUtil.round1(r.totalFiber || 0)
          }))
        : [],
      presets: Array.isArray(rawObj.presets) ? rawObj.presets.filter(p => !String(p.id || '').startsWith('p_')) : [],
      savedFoods,
      mealTemplates: Array.isArray(rawObj.mealTemplates) ? rawObj.mealTemplates : [],
      favoriteExercises: Array.isArray(rawObj.favoriteExercises) ? rawObj.favoriteExercises : []
    };

    delete merged.offlineQueue;
    delete merged.foodCatalog;
    delete merged.favorites;
    delete merged.showSnackSlot;
    merged.activeDateKey = TimeUtil.getEffectiveDateKey(merged.goals.dayCutoffHour || 0);
    return merged;
  },

  loadSync() {
    try {
      const current = localStorage.getItem(MASTER_KEY);
      if (current) return this.migrate(JSON.parse(current));
      for (const k of LEGACY_KEYS) {
        const legacy = localStorage.getItem(k);
        if (legacy) {
          const migrated = this.migrate(JSON.parse(legacy));
          localStorage.setItem(MASTER_KEY, JSON.stringify(migrated));
          return migrated;
        }
      }
    } catch (err) {
      this.logError('loadSync', err);
    }
    return this.defaultState();
  },

  save(stateObj) {
    stateObj.updatedAt = Date.now();
    try {
      localStorage.setItem(MASTER_KEY, JSON.stringify(stateObj));
    } catch (err) {
      this.logError('localStorage.save', err);
    }
    this.saveStateIDB(stateObj).catch(err => this.logError('idb.save', err));
  },

  openIDB(dbName = IDB_NAME) {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB desteklenmiyor'));
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_STATE)) db.createObjectStore(IDB_STORE_STATE);
        if (!db.objectStoreNames.contains(IDB_STORE_MEDIA)) db.createObjectStore(IDB_STORE_MEDIA, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async saveStateIDB(data) {
    const db = await this.openIDB(IDB_NAME);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_STATE, 'readwrite');
      tx.objectStore(IDB_STORE_STATE).put(data, MASTER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async loadNewerFromIDB(localState) {
    try {
      const db = await this.openIDB(IDB_NAME);
      const idbData = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_STATE, 'readonly');
        const req = tx.objectStore(IDB_STORE_STATE).get(MASTER_KEY);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (idbData && Number(idbData.updatedAt || 0) > Number(localState.updatedAt || 0)) {
        return this.migrate(idbData);
      }
      if (!Object.keys(localState.days || {}).length) {
        const legacyDb = await this.openIDB(LEGACY_IDB_NAME);
        const leg = await new Promise((resolve, reject) => {
          const tx = legacyDb.transaction(IDB_STORE_STATE, 'readonly');
          const req = tx.objectStore(IDB_STORE_STATE).get('makro_takip_master_v7');
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        if (leg) return this.migrate(leg);
      }
    } catch (err) {
      this.logError('loadNewerFromIDB', err);
    }
    return null;
  },

  async enqueueMedia(job) {
    const db = await this.openIDB(IDB_NAME);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_MEDIA, 'readwrite');
      tx.objectStore(IDB_STORE_MEDIA).put(job);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getAllMediaJobs() {
    try {
      const db = await this.openIDB(IDB_NAME);
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_MEDIA, 'readonly');
        const req = tx.objectStore(IDB_STORE_MEDIA).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      this.logError('getAllMediaJobs', err);
      return [];
    }
  },

  async removeMediaJob(id) {
    const db = await this.openIDB(IDB_NAME);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE_MEDIA, 'readwrite');
      tx.objectStore(IDB_STORE_MEDIA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async clearMediaQueue() {
    try {
      const db = await this.openIDB(IDB_NAME);
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_MEDIA, 'readwrite');
        tx.objectStore(IDB_STORE_MEDIA).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      this.logError('clearMediaQueue', err);
    }
  },

  buildBackupPayload(stateObj, includeApiKey = false) {
    const copy = JSON.parse(JSON.stringify(stateObj));
    if (!includeApiKey) delete copy.apiKey;
    copy.exportedAt = new Date().toISOString();
    copy.exportApp = 'Makro Takip Pro v8';
    return JSON.stringify(copy, null, 2);
  }
};
