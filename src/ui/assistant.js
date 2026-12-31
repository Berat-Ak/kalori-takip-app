import { EATING_PLANS, EXERCISE_LIBRARY } from '../core/constants.js';
import { GeminiEngine } from '../core/gemini.js';
import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';
import { Toast } from './toast.js';

const HISTORY_KEY = 'makro_assistant_history_v1';
const DAILY_ADVICE_CACHE_KEY = 'makro_assistant_daily_cache_v1';
const MAX_MESSAGES = 30;

export function loadAssistantHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-MAX_MESSAGES) : [];
  } catch {
    return [];
  }
}

function saveAssistantHistory(messages) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify((messages || []).slice(-MAX_MESSAGES)));
  } catch {}
}

function getDailyCachedAnswer(cacheKey) {
  try {
    const raw = localStorage.getItem(DAILY_ADVICE_CACHE_KEY);
    const store = raw ? JSON.parse(raw) : {};
    const hit = store[cacheKey];
    return hit || null;
  } catch {
    return null;
  }
}

function setDailyCachedAnswer(cacheKey, text, model) {
  try {
    const raw = localStorage.getItem(DAILY_ADVICE_CACHE_KEY);
    const store = raw ? JSON.parse(raw) : {};
    const today = TimeUtil.getEffectiveDateKey(0);
    // Prune older days
    Object.keys(store).forEach(k => {
      if (!k.startsWith(today + '|')) delete store[k];
    });
    store[cacheKey] = { text, model };
    localStorage.setItem(DAILY_ADVICE_CACHE_KEY, JSON.stringify(store));
  } catch {}
}

function tryLocalAnswer(app, questionRaw) {
  const q = String(questionRaw || '').toLocaleLowerCase('tr-TR').trim();
  const { activeKey } = app.ensureActiveDay();
  const dayObj = app.state.days[activeKey];
  const { total, burned, waterMl } = MacroEngine.getDayTotals(dayObj);
  const budget = MacroEngine.getEffectiveBudget(app.state.goals, burned);
  const { bmr, tdee } = MacroEngine.calculateTDEE(app.state.profile);
  const remKcal = Math.round(budget.effectiveTarget - total.kcal);
  const remPro = Math.max(0, TimeUtil.round1(budget.proTarget - total.protein));
  const remCarb = Math.max(0, TimeUtil.round1(budget.carbTarget - total.carb));
  const remFat = Math.max(0, TimeUtil.round1(budget.fatTarget - total.fat));
  const userWeight = Number(app.state.profile.currentWeightKg || 75);

  // 1) "40 dk yürüyüş kaç kalori yakar?" — 0 API call + one-tap log action!
  const minMatch = q.match(/(\d+)\s*(dk|dakika|saat)\b/);
  if (minMatch && (q.includes('yakar') || q.includes('kalori') || q.includes('spor') || q.includes('yaktı') || q.includes('yaktim'))) {
    const mins = minMatch[2].startsWith('saat') ? Number(minMatch[1]) * 60 : Number(minMatch[1]);
    let matchedEx = null;
    for (const ex of EXERCISE_LIBRARY) {
      const exKey = ex.name.toLocaleLowerCase('tr-TR').split(' ')[0];
      if (q.includes(exKey)) {
        matchedEx = ex;
        break;
      }
    }
    if (!matchedEx && q.includes('yürü')) matchedEx = EXERCISE_LIBRARY.find(e => e.id === 'walk_brisk');
    if (!matchedEx && q.includes('koş')) matchedEx = EXERCISE_LIBRARY.find(e => e.id === 'run_jog');
    if (!matchedEx && q.includes('ağırlık')) matchedEx = EXERCISE_LIBRARY.find(e => e.id === 'weights_mod');
    if (!matchedEx && q.includes('bisiklet')) matchedEx = EXERCISE_LIBRARY.find(e => e.id === 'cycling_light');
    if (!matchedEx && q.includes('yüz')) matchedEx = EXERCISE_LIBRARY.find(e => e.id === 'swim_mod');
    if (matchedEx) {
      const kcal = MacroEngine.calculateExerciseKcal(matchedEx.met, userWeight, mins, 1);
      return {
        text: `${TimeUtil.fmt(userWeight)} kg ağırlığınla **${mins} dk ${matchedEx.name}** yaklaşık **${kcal} kcal** yakar (MET ${matchedEx.met}).`,
        action: { type: 'addExercise', name: matchedEx.name, minutes: mins, kcal, done: false }
      };
    }
  }

  // 2) "Sporda kaç kalori yaktım?"
  if ((q.includes('spor') || q.includes('egzersiz') || q.includes('yaktım') || q.includes('yaktim')) && !q.includes('yemeli') && !q.includes('yesem')) {
    const list = dayObj.exercises || [];
    if (!list.length) {
      return {
        text: `Bugün kayıtlı egzersiz yok (BMR bazal harcaman **${bmr} kcal**, günlük toplam tahminin **~${tdee} kcal**).`,
        action: { type: 'openExercise', done: false }
      };
    }
    const itemsTxt = list.map(e => `${e.name} (−${Math.round(e.kcal)} kcal)`).join(', ');
    return {
      text: `Bugünkü aktivitelerin: ${itemsTxt}. Toplam egzersiz harcaman **${Math.round(burned)} kcal** (BMR dahil toplam: **${Math.round(bmr + burned)} kcal**).`
    };
  }

  // 3) "Ne kadar kaldı?" / "Kalan kalori" / "Makrolarım"
  if (/(kalan|kaç kalori|ne kadar.*kald|durumum|makro)/.test(q) && !q.includes('yesem') && !q.includes('öner') && !q.includes('ne yiy')) {
    return {
      text: `Bugün **${Math.round(total.kcal)} / ${budget.effectiveTarget} kcal** aldın (${remKcal >= 0 ? `**${remKcal} kcal** kaldı` : `**${Math.abs(remKcal)} kcal** fazla`}). Kalan makroların: **${TimeUtil.fmt(remPro)}g Protein**, **${TimeUtil.fmt(remCarb)}g Karb**, **${TimeUtil.fmt(remFat)}g Yağ**.`
    };
  }

  // 4) Water status
  if (/\bsu\b/.test(q) && !q.includes('yemeli')) {
    const remW = Math.max(0, budget.waterTargetMl - waterMl);
    return {
      text: `Bugün **${(waterMl / 1000).toFixed(2).replace('.', ',')} L** su içtin. Hedefe (${(budget.waterTargetMl / 1000).toFixed(1).replace('.', ',')} L) **${(remW / 1000).toFixed(2).replace('.', ',')} L** kaldı.`,
      action: remW > 0 ? { type: 'addWater', ml: 250, done: false } : null
    };
  }

  // 5) Weekly summary
  if (/(hafta|rapor|özet|nasıl gid)/.test(q) && !q.includes('yesem')) {
    const rows = MacroEngine.collectReportDays(app.state, 7);
    if (!rows.length) {
      return { text: 'Son 7 günde tamamlanmış gün kaydı yok. Birkaç gün ekledikten sonra özetini buradan okuyabilirsin.' };
    }
    const hits = rows.filter(r => MacroEngine.classifyKcalBand(r.total.kcal, r.budget) !== 'danger').length;
    const avgK = Math.round(rows.reduce((s, r) => s + r.total.kcal, 0) / rows.length);
    const avgP = Math.round(rows.reduce((s, r) => s + r.total.protein, 0) / rows.length);
    return {
      text: `Son 7 gündeki **${rows.length} kayıtlı günün ${hits}'inde** hedef bandındaydın. Ortalaman: **~${avgK} kcal** ve **${avgP}g protein**.`
    };
  }

  return null;
}

function buildCompactContext(app) {
  const { activeKey } = app.ensureActiveDay();
  const dayObj = app.state.days[activeKey];
  const { total, burned, waterMl } = MacroEngine.getDayTotals(dayObj);
  const budget = MacroEngine.getEffectiveBudget(app.state.goals, burned);
  const activePlan = EATING_PLANS.find(p => p.id === app.state.plan?.id) || EATING_PLANS[0];
  return {
    text: `Kilo:${app.state.profile.currentWeightKg}kg,hedef:${app.state.profile.targetWeightKg}kg,plan:${activePlan.name},bütçe:${budget.effectiveTarget}kcal(${budget.effectiveMin}-${budget.effectiveMax}),alınan:${Math.round(total.kcal)}kcal(P:${Math.round(total.protein)}/${budget.proTarget}g,KH:${Math.round(total.carb)}/${budget.carbTarget}g,Y:${Math.round(total.fat)}/${budget.fatTarget}g),egzersiz:${Math.round(burned)}kcal,su:${(waterMl / 1000).toFixed(1)}L`,
    bucket: `${Math.round(total.kcal / 100) * 100}_${Math.round(total.protein / 10) * 10}_${activePlan.id}`
  };
}

function formatSimpleMarkdown(text) {
  return TimeUtil.escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
}

function renderActionButton(action, msgIdx) {
  if (!action) return '';
  if (action.done) {
    return `<div class="mt-8"><span class="badge green">✓ Günlüğe eklendi</span></div>`;
  }
  if (action.type === 'addExercise') {
    return `<button type="button" class="btn btn-xs btn-orange mt-8" data-as-action="${msgIdx}">+ Günlüğe Ekle (${action.minutes} dk • −${action.kcal} kcal)</button>`;
  }
  if (action.type === 'addWater') {
    return `<button type="button" class="btn btn-xs mt-8" data-as-action="${msgIdx}" style="background:var(--water-soft);border-color:rgba(34,211,238,0.4);color:var(--water);">+250 ml Su Ekle</button>`;
  }
  if (action.type === 'openExercise') {
    return `<button type="button" class="btn btn-xs btn-orange mt-8" data-as-action="${msgIdx}">+ Egzersiz Ekle</button>`;
  }
  return '';
}

export function renderAssistantView(app) {
  if (!app.assistantMessages) app.assistantMessages = loadAssistantHistory();
  const messages = app.assistantMessages;
  const stats = GeminiEngine.getUsageStats();
  const quickQuestions = [
    'Bugün ne kadar kaldı?',
    'Sporda kaç kalori yaktım?',
    'Kalan makrolarıma göre ne yiyeyim?',
    'Bu hafta nasıl gidiyorum?'
  ];

  return `
    <div class="page-pad" style="padding-top:calc(14px + var(--safe-top));padding-bottom:18px;">
      <div class="row-between mb-12">
        <div>
          <div class="section-title" style="font-size:21px;">AI Asistan</div>
          <div class="xs muted">Önce yerel verinden 0 API ile yanıtlar, gerekirse Gemini'ye sorar</div>
        </div>
        <span class="badge ${stats.err429 > 0 ? 'amber' : 'green'}" title="Bugünkü API istek / önbellek">
          ${stats.calls} çağrı · ${stats.cacheHits}⚡
        </span>
      </div>

      ${!messages.length ? `
        <div class="card">
          <div class="small fw-800 mb-8">⚡ Hızlı Sorular</div>
          <div class="stack" style="gap:7px;">
            ${quickQuestions.map(q => `
              <button type="button" class="choice-card" data-as-quick="${TimeUtil.escapeHtml(q)}">
                <span class="small fw-700">${TimeUtil.escapeHtml(q)}</span>
                <span class="settings-row-arrow">→</span>
              </button>
            `).join('')}
          </div>
          <div class="xs muted mt-12">
            İpucu: <em>"40 dk yürüyüş kaç kalori yakar?"</em> veya <em>"Bugün akşam iskender yesem olur mu?"</em> gibi sorular sorabilirsin.
          </div>
        </div>
      ` : `
        <div class="chat-list" id="asChatList">
          ${messages.map((m, idx) => `
            <div class="chat-bubble ${m.role === 'user' ? 'user' : 'bot'}">
              <div>${formatSimpleMarkdown(m.text)}</div>
              ${m.role === 'bot' ? renderActionButton(m.action, idx) : ''}
              ${m.meta ? `<div class="chat-meta">${TimeUtil.escapeHtml(m.meta)}</div>` : ''}
            </div>
          `).join('')}
          ${app.assistantBusy ? `<div class="shimmer" style="height:48px;"></div>` : ''}
        </div>
        <div class="chip-row mt-8">
          ${quickQuestions.slice(0, 3).map(q => `<button type="button" class="chip-btn" data-as-quick="${TimeUtil.escapeHtml(q)}" style="font-size:11px;">${TimeUtil.escapeHtml(q)}</button>`).join('')}
          <button type="button" class="chip-btn" id="asClearBtn" style="font-size:11px;">🧹 Temizle</button>
        </div>
      `}

      <div class="card card-tight mt-12" style="display:flex;gap:8px;align-items:center;">
        <input id="asInput" type="text" placeholder="Bir şey sor..." style="flex:1;padding:10px 12px;" ${app.assistantBusy ? 'disabled' : ''} />
        <button type="button" class="btn btn-accent" id="asSendBtn" style="flex-shrink:0;padding:10px 15px;" ${app.assistantBusy ? 'disabled' : ''}>Gönder</button>
      </div>
    </div>
  `;
}

export function bindAssistantEvents(app) {
  const pushMsg = msg => {
    if (!Array.isArray(app.assistantMessages)) app.assistantMessages = loadAssistantHistory();
    app.assistantMessages.push(msg);
    if (app.assistantMessages.length > MAX_MESSAGES) {
      app.assistantMessages = app.assistantMessages.slice(-MAX_MESSAGES);
    }
    saveAssistantHistory(app.assistantMessages);
  };

  const send = async textRaw => {
    const q = String(textRaw || '').trim();
    if (!q || app.assistantBusy) return;
    pushMsg({ role: 'user', text: q });

    // 1) Try 0-API local answer first!
    const localReply = tryLocalAnswer(app, q);
    if (localReply) {
      pushMsg({ role: 'bot', text: localReply.text, action: localReply.action || null, meta: '⚡ Yerel hesap (0 API)' });
      app.render();
      return;
    }

    // 2) Check same-day macro-bucket cache (0 API if asked again in the same macro state!)
    const ctx = buildCompactContext(app);
    const today = TimeUtil.getEffectiveDateKey(app.state.goals.dayCutoffHour || 0);
    const normQ = q.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
    const dailyKey = `${today}|${ctx.bucket}|${normQ}`;
    const cached = getDailyCachedAnswer(dailyKey);
    if (cached) {
      GeminiEngine.bumpStat('cacheHits');
      pushMsg({ role: 'bot', text: cached.text, meta: '⚡ Günlük önbellek (0 API)' });
      app.render();
      return;
    }

    // 3) Call Gemini Flash-Lite first (compact context, short output!)
    const apiKey = (app.state.apiKey || '').trim();
    if (!apiKey) {
      pushMsg({
        role: 'bot',
        text: 'Bu açık uçlu soru için Gemini API anahtarı gerekiyor. Tercihler → Gemini API & Model bölümünden ekleyebilirsin.',
        meta: 'Anahtar eksik'
      });
      app.render();
      return;
    }

    app.assistantBusy = true;
    app.render();
    try {
      const res = await GeminiEngine.askAssistant(apiKey, app.state.models, q, ctx.text);
      const ans = res.text || 'Yanıt alınamadı.';
      setDailyCachedAnswer(dailyKey, ans, res._model);
      pushMsg({ role: 'bot', text: ans, meta: `✨ ${res._model}` });
    } catch (err) {
      pushMsg({ role: 'bot', text: err.message || 'Yanıt alınamadı.', meta: 'Hata' });
    } finally {
      app.assistantBusy = false;
      app.render();
    }
  };

  document.querySelectorAll('[data-as-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.asAction);
      const msg = app.assistantMessages?.[idx];
      if (!msg?.action || msg.action.done) return;

      if (msg.action.type === 'addExercise') {
        const { activeKey } = app.ensureActiveDay();
        const d = app.ensureDay(activeKey);
        d.exercises.push({ id: TimeUtil.uid(), name: msg.action.name, minutes: msg.action.minutes, kcal: msg.action.kcal });
        d.burnedKcal = TimeUtil.round1(d.exercises.reduce((s, x) => s + Number(x.kcal || 0), 0));
        msg.action.done = true;
        saveAssistantHistory(app.assistantMessages);
        app.save();
        app.render();
        Toast.show(`+${msg.action.kcal} kcal egzersiz günlüğe eklendi`);
      } else if (msg.action.type === 'addWater') {
        app.addWater(msg.action.ml || 250);
        msg.action.done = true;
        saveAssistantHistory(app.assistantMessages);
        app.render();
        Toast.show('+250 ml su eklendi');
      } else if (msg.action.type === 'openExercise') {
        app.openExerciseModal();
      }
    });
  });

  document.getElementById('asSendBtn')?.addEventListener('click', () => {
    const el = document.getElementById('asInput');
    if (el) send(el.value);
  });
  document.getElementById('asInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') send(e.target.value);
  });
  document.querySelectorAll('[data-as-quick]').forEach(btn => {
    btn.addEventListener('click', () => send(btn.dataset.asQuick));
  });
  document.getElementById('asClearBtn')?.addEventListener('click', () => {
    app.assistantMessages = [];
    saveAssistantHistory([]);
    app.render();
  });
}
