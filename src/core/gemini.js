import { LOCAL_TR_FOODS } from './constants.js';
import { StorageEngine } from './storage.js';
import { TimeUtil } from './time.js';

const CACHE_KEY = 'makro_ai_cache_v1';
const STATS_KEY = 'makro_api_stats_v1';
const COOLDOWN_KEY = 'makro_model_cooldown_v1';
const CACHE_TTL_MS = 14 * 86400000;
const MAX_CACHE_ENTRIES = 100;

function readJsonStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStore(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

function normalizeQueryKey(text) {
  return String(text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ')
    .replace(/[.,!?;:]+/g, '')
    .trim();
}

function fetchWithTimeout(url, options, timeoutMs = 26000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(id));
}

function extractAllText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts
    .map(p => (typeof p?.text === 'string' ? p.text : ''))
    .filter(Boolean)
    .join('\n');
}

function parseJsonObject(text) {
  if (!text) throw new Error('Model boş yanıt döndürdü.');
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Model yanıtı JSON olarak ayrıştırılamadı.');
  return JSON.parse(match[0]);
}

export const GeminiEngine = {
  // --- Quota / Usage / Cooldown Telemetry ---
  getUsageStats() {
    const today = TimeUtil.getEffectiveDateKey(0);
    const s = readJsonStore(STATS_KEY, { date: today, calls: 0, ok: 0, cacheHits: 0, err429: 0, err404: 0, errOther: 0 });
    if (s.date !== today) {
      const fresh = { date: today, calls: 0, ok: 0, cacheHits: 0, err429: 0, err404: 0, errOther: 0 };
      writeJsonStore(STATS_KEY, fresh);
      return fresh;
    }
    return s;
  },

  bumpStat(field) {
    const s = this.getUsageStats();
    s[field] = Number(s[field] || 0) + 1;
    writeJsonStore(STATS_KEY, s);
  },

  getCooldowns() {
    return readJsonStore(COOLDOWN_KEY, {});
  },

  setModelCooldown(modelName, ms, reason = '429') {
    const cd = this.getCooldowns();
    cd[modelName] = { until: Date.now() + ms, reason };
    writeJsonStore(COOLDOWN_KEY, cd);
  },

  clearCooldowns() {
    writeJsonStore(COOLDOWN_KEY, {});
  },

  isModelOnCooldown(modelName) {
    const entry = this.getCooldowns()[modelName];
    return Boolean(entry && entry.until > Date.now());
  },

  // --- Smart Query Cache (0 API calls for repeated foods!) ---
  getCachedSmart(queryText) {
    const k = normalizeQueryKey(queryText);
    if (!k) return null;
    const cache = readJsonStore(CACHE_KEY, {});
    const hit = cache[k];
    if (!hit) return null;
    if (Date.now() - Number(hit.at || 0) > CACHE_TTL_MS) {
      delete cache[k];
      writeJsonStore(CACHE_KEY, cache);
      return null;
    }
    this.bumpStat('cacheHits');
    return hit.data;
  },

  setCachedSmart(queryText, data) {
    const k = normalizeQueryKey(queryText);
    if (!k || !data?.items?.length) return;
    const cache = readJsonStore(CACHE_KEY, {});
    delete cache[k];
    cache[k] = { at: Date.now(), data };
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      keys.slice(0, keys.length - MAX_CACHE_ENTRIES).forEach(old => delete cache[old]);
    }
    writeJsonStore(CACHE_KEY, cache);
  },

  clearCache() {
    writeJsonStore(CACHE_KEY, {});
  },

  // --- Lean Image Compression (768px / 0.70 saves ~40–55% tokens!) ---
  compressImageFile(file, maxDim = 768, quality = 0.7) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d').drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('Görsel decode edilemedi.'));
        img.src = reader.result;
      };
      reader.onerror = () => reject(new Error('Dosya okunamadı.'));
      reader.readAsDataURL(file);
    });
  },

  async requestWithModel(apiKey, modelName, parts, { useSearch = false, maxOutputTokens = 700, jsonMode = true, timeoutMs = 26000 } = {}) {
    const genCfg = { maxOutputTokens, temperature: 0.2 };
    if (!useSearch && jsonMode) {
      genCfg.responseMimeType = 'application/json';
    }
    const body = { contents: [{ parts }], generationConfig: genCfg };
    if (useSearch) {
      body.tools = [{ google_search: {} }];
    }

    this.bumpStat('calls');
    const resp = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body)
      },
      timeoutMs
    );

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const apiMsg = data?.error?.message || 'İstek başarısız';
      if (resp.status === 429) {
        this.bumpStat('err429');
        const retryHdr = Number(resp.headers?.get?.('Retry-After')) || 0;
        const coolMs = Math.max(60000, retryHdr * 1000);
        this.setModelCooldown(modelName, coolMs, '429');
      } else if (resp.status === 404) {
        this.bumpStat('err404');
        this.setModelCooldown(modelName, 24 * 3600000, '404');
      } else {
        this.bumpStat('errOther');
        if (resp.status === 503) this.setModelCooldown(modelName, 45000, '503');
      }

      const err = new Error(
        resp.status === 401 || resp.status === 403
          ? `API anahtarı geçersiz veya yetkisiz (${resp.status}).`
          : resp.status === 429
            ? `Kota doldu (429 • ${modelName}). Diğer model deneniyor / biraz bekle.`
            : resp.status === 404
              ? `Model bulunamadı (404 • ${modelName}).`
              : `API Hatası (${resp.status} • ${modelName}): ${apiMsg}`
      );
      err.status = resp.status;
      throw err;
    }

    this.bumpStat('ok');
    const text = extractAllText(data);
    return jsonMode ? parseJsonObject(text) : { text };
  },

  async testConnection(apiKey, modelName) {
    const key = String(apiKey || '').trim();
    if (!key) throw new Error('Önce Gemini API anahtarını gir.');
    const model = String(modelName || 'gemini-3.6-flash').trim();
    const start = Date.now();
    this.clearCooldowns();
    await this.requestWithModel(
      key,
      model,
      [{ text: 'Return {"ok":true}' }],
      { useSearch: false, maxOutputTokens: 32, jsonMode: true, timeoutMs: 12000 }
    );
    return { model, ms: Date.now() - start };
  },

  /**
   * Smart per-task resilient router:
   * - prefersFast=true (Smart Meal & Assistant): puts flash-lite FIRST (higher RPD, faster!)
   * - prefersFast=false (Photo Analysis): puts primary (gemini-3.6-flash) FIRST (stronger vision!)
   * - NEVER forces google_search by default (saves massive quota & eliminates grounding 429s!)
   * - Falls back to the OTHER model on 429 / 404 / 503 because free quotas are per-model!
   */
  async callGeminiResilient(apiKey, models, parts, { prefersFast = false, useSearch = false, maxOutputTokens = 650, jsonMode = true, timeoutMs = 26000 } = {}) {
    const clean = StorageEngine.sanitizeModels(models);
    const ordered = prefersFast
      ? [clean.fallback, clean.primary]
      : [clean.primary, clean.fallback];
    const unique = [...new Set(ordered.filter(Boolean))];

    // Put non-cooldown models first; if all cooling down, still try primary once
    const active = unique.filter(m => !this.isModelOnCooldown(m));
    const chain = active.length ? active : unique;

    let lastErr = null;
    for (const modelName of chain) {
      try {
        const res = await this.requestWithModel(apiKey, modelName, parts, { useSearch, maxOutputTokens, jsonMode, timeoutMs });
        return { ...res, _grounded: useSearch, _model: modelName };
      } catch (err) {
        lastErr = err;
        // Auth errors are project-wide — stop immediately
        if (err?.status === 401 || err?.status === 403) throw err;
        // If search failed with 400/429, retry same model WITHOUT search once only if no other model succeeded
        if (useSearch && (err?.status === 400 || err?.status === 429)) {
          try {
            const plain = await this.requestWithModel(apiKey, modelName, parts, { useSearch: false, maxOutputTokens, jsonMode, timeoutMs });
            return { ...plain, _grounded: false, _model: modelName };
          } catch (innerErr) {
            lastErr = innerErr;
          }
        }
        // On 429 / 404 / 503 / timeout -> automatically try next model (separate free quota!)
      }
    }

    if (lastErr?.name === 'AbortError') {
      throw new Error('İstek zaman aşımına uğradı. İnternetini kontrol et veya fotoğrafı kuyruğa al.');
    }
    if (lastErr?.status === 429) {
      throw new Error('İki modelde de kota dolu (429). Kısa süre sonra tekrar dene veya Ayarlar → API bölümünden kullanımını kontrol et.');
    }
    throw lastErr || new Error('Gemini modeli yanıt vermedi.');
  },

  async analyzeImage(apiKey, models, base64DataUrl, hintText, ctx, { useSearch = false } = {}) {
    const base64Clean = base64DataUrl.includes(',') ? base64DataUrl.split(',')[1] : base64DataUrl;
    const prompt = `Beslenme analiz motorusun. Yalnızca JSON döndür.
Hedef:${ctx.goals.minKcal}-${ctx.goals.maxKcal}kcal, minP:${ctx.goals.minProtein}g, plan:${ctx.planName || 'Dengeli'}, öğün:${ctx.mealLabel}, bugünkü:${ctx.currentDayKcal}kcal/${ctx.currentDayProtein}gP.
Not:"${hintText || '-'}".
Kurallar: Tabağı ayrı bileşenlere böl. Notta "yemedim/çıkar" deneni defaultPortion:"yemedim", actionCode:"avoid" yap. Paketli etiket varsa TEK ürün ver, kcal al (kJ alma). extractionSummary ve adviceSummary kısa olsun (max 1 cümle).
Şema:{"extractionSummary":"","adviceSummary":"","items":[{"name":"","baseGrams":150,"fullKcal":300,"fullProtein":25,"fullCarb":20,"fullFat":12,"fullFiber":2,"fullSugar":1,"fullSodium":350,"defaultPortion":"tam","actionCode":"ok","advice":"Uygun"}]}`;

    return this.callGeminiResilient(
      apiKey,
      models,
      [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: base64Clean } }],
      { prefersFast: false, useSearch, maxOutputTokens: 700, jsonMode: true, timeoutMs: 30000 }
    );
  },

  async parseSmartMeal(apiKey, models, commandText, ctx, { useSearch = false, skipCache = false } = {}) {
    if (!skipCache && !useSearch) {
      const cached = this.getCachedSmart(commandText);
      if (cached) return { ...cached, _cached: true, _grounded: false, _model: 'cache' };
    }

    const prompt = `Türk mutfağı uzmanısın. Yalnızca geçerli JSON döndür.
Girdi: "${commandText}"
Bağlam: ${ctx.mealLabel}, hedef ${ctx.goals.minKcal}-${ctx.goals.maxKcal}kcal, plan ${ctx.planName || 'Dengeli'}.
Kurallar:
- TR ölçülerini doğru çevir: 1 su bardağı=200ml, 1 çay bardağı=100ml, 1 yemek kaşığı=10g/ml, 1 tatlı kaşığı=5g, 1 dilim ekmek=30g, 1 yumurta=55g, 1 kase çorba=220g, yarım ekmek arası döner=~260g.
- Çiğ vs pişmiş ayrımına dikkat et (belirtilmediyse yemeye hazır pişmiş varsay).
- Birden çok yiyecek varsa "items" içinde ayrı ayrı döndür.
- Tek yiyecekte pişirme/boyut belirsizse en olası hali "items[0]" yap, 2 gerçekçi farkı "alternatives" içine koy (ör. sade vs soslu/yağlı).
- Kısa "note" (max 12 kelime). Şeker (g) ve sodyum (mg) ekle.
Şema:{"note":"","items":[{"name":"","baseGrams":150,"portionLabel":"","fullKcal":250,"fullProtein":20,"fullCarb":15,"fullFat":10,"fullFiber":2,"fullSugar":1,"fullSodium":300}],"alternatives":[]}`;

    const res = await this.callGeminiResilient(
      apiKey,
      models,
      [{ text: prompt }],
      { prefersFast: true, useSearch, maxOutputTokens: 600, jsonMode: true, timeoutMs: 22000 }
    );

    if (!useSearch && Array.isArray(res.items) && res.items.length) {
      this.setCachedSmart(commandText, { note: res.note, items: res.items, alternatives: res.alternatives || [] });
    }
    return res;
  },

  // AI Assistant chat (compact context, flash-lite first, short crisp Turkish answer!)
  async askAssistant(apiKey, models, question, contextSummary) {
    const prompt = `Sen Makro Takip uygulamasının kısa ve net beslenme/spor koçusun. Türkçe yanıt ver, gereksiz uzatma (max 3–4 cümle veya kısa madde).
Kullanıcı özeti: ${contextSummary}
Soru: "${question}"`;

    return this.callGeminiResilient(
      apiKey,
      models,
      [{ text: prompt }],
      { prefersFast: true, useSearch: false, maxOutputTokens: 320, jsonMode: false, timeoutMs: 20000 }
    );
  },

  // Enhanced Turkish multi-item offline/fallback parser (handles yk, tk, su bardağı, çay bardağı, porsiyon, yarım)
  parseLocalSmartItems(rawText) {
    const cleaned = String(rawText || '').trim();
    if (!cleaned) return [];

    const segments = cleaned
      .split(/\s*(?:,|\+|\n|\bve\b)\s*/i)
      .map(s => s.trim())
      .filter(Boolean);

    const parsed = [];
    for (const seg of segments) {
      const lower = seg.toLocaleLowerCase('tr-TR');

      const gMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml)\b/);
      let explicitGrams = gMatch ? parseFloat(gMatch[1].replace(',', '.')) : null;

      // Turkish kitchen unit shortcuts
      if (!explicitGrams) {
        const yk = lower.match(/(\d+(?:[.,]\d+)?)\s*(yk|yemek kaşığı|yemek kasigi)\b/);
        const tk = lower.match(/(\d+(?:[.,]\d+)?)\s*(tk|tatlı kaşığı|tatli kasigi)\b/);
        const sb = lower.match(/(\d+(?:[.,]\d+)?)\s*(su bardağı|su bardagi)\b/);
        const cb = lower.match(/(\d+(?:[.,]\d+)?)\s*(çay bardağı|cay bardagi)\b/);
        if (yk) explicitGrams = parseFloat(yk[1].replace(',', '.')) * 10;
        else if (tk) explicitGrams = parseFloat(tk[1].replace(',', '.')) * 5;
        else if (sb) explicitGrams = parseFloat(sb[1].replace(',', '.')) * 200;
        else if (cb) explicitGrams = parseFloat(cb[1].replace(',', '.')) * 100;
      }

      let count = 1;
      if (/\byarım\b|\byarim\b/.test(lower)) count = 0.5;
      else if (/\bçeyrek\b|\bceyrek\b/.test(lower)) count = 0.25;
      else {
        const cMatch = lower.match(/^(\d+(?:[.,]\d+)?)\s+/);
        if (cMatch && (!gMatch || cMatch.index !== gMatch.index)) {
          count = Math.min(20, Math.max(0.25, parseFloat(cMatch[1].replace(',', '.'))));
        }
      }

      let best = null;
      let bestLen = 0;
      for (const food of LOCAL_TR_FOODS) {
        for (const k of food.keys) {
          if (lower.includes(k) && k.length > bestLen) {
            best = food;
            bestLen = k.length;
          }
        }
      }

      if (best) {
        const mult = explicitGrams ? (explicitGrams / Math.max(1, best.baseGrams)) : count;
        const grams = TimeUtil.round1(best.baseGrams * mult);
        const label = explicitGrams
          ? `${TimeUtil.fmt(grams)}g`
          : `${TimeUtil.fmt(count)} ${best.unit} (${TimeUtil.fmt(grams)}g)`;
        parsed.push({
          name: count !== 1 && !explicitGrams ? `${best.name} (${TimeUtil.fmt(count)} ${best.unit})` : best.name,
          baseGrams: grams,
          portionLabel: label,
          fullKcal: TimeUtil.round1(best.kcal * mult),
          fullProtein: TimeUtil.round1(best.protein * mult),
          fullCarb: TimeUtil.round1(best.carb * mult),
          fullFat: TimeUtil.round1(best.fat * mult),
          fullFiber: TimeUtil.round1(best.fiber * mult),
          fullSugar: TimeUtil.round1((best.sugar || 0) * mult),
          fullSodium: TimeUtil.round1((best.sodium || 0) * mult),
          portionKey: 'tam',
          source: 'local'
        });
      }
    }

    if (parsed.length) return parsed;

    return this.buildFallbackCandidates(cleaned).map(c => ({
      name: c.name,
      baseGrams: c.grams || 200,
      portionLabel: c.portionLabel,
      fullKcal: c.kcal,
      fullProtein: c.protein,
      fullCarb: c.carb,
      fullFat: c.fat,
      fullFiber: c.fiber,
      fullSugar: 0,
      fullSodium: 0,
      portionKey: 'tam',
      source: 'estimate'
    }));
  },

  applyLocalNoteOverrides(items, hintText) {
    const raw = (hintText || '').toLocaleLowerCase('tr-TR').trim();
    if (!raw) return items;

    const foldTR = s => s.replace(/ğ/g, 'k').replace(/b/g, 'p').replace(/c/g, 'ç').replace(/d/g, 't');
    const matchesToken = (haystack, token) => {
      if (haystack.includes(token)) return true;
      const stem = token.slice(0, Math.min(token.length, 5));
      if (haystack.includes(stem)) return true;
      return foldTR(haystack).includes(foldTR(stem));
    };

    const negWords = ['yemedim', 'çıkar', 'cikar', 'hariç', 'haric', 'almadım', 'almadim', 'yok'];
    const onlyMatch = raw.match(/sadece\s+([a-zçğıöşü\s]+)/i);
    const clauses = raw.split(/[,.;]+/).map(s => s.trim()).filter(Boolean);

    return items.map(it => {
      const nameLower = (it.name || '').toLocaleLowerCase('tr-TR');
      const nameTokens = nameLower.split(/\s+/).filter(t => t.length >= 4);

      if (onlyMatch) {
        const keepPhrase = onlyMatch[1].trim();
        const isKept = nameTokens.some(tok => matchesToken(keepPhrase, tok)) || keepPhrase.includes(nameLower);
        if (!isKept) return { ...it, portionKey: 'yemedim', actionCode: 'avoid', advice: 'Notta çıkarıldı' };
      }

      const excludedByClause = clauses.some(cl => {
        const hasNeg = negWords.some(nw => cl.includes(nw));
        if (!hasNeg) return false;
        return nameTokens.some(tok => matchesToken(cl, tok));
      });

      if (excludedByClause) return { ...it, portionKey: 'yemedim', actionCode: 'avoid', advice: 'Yenmedi belirtildi' };
      return it;
    });
  },

  buildFallbackCandidates(cmd) {
    const lower = cmd.toLocaleLowerCase('tr-TR');
    const cleanBase = TimeUtil.toTitleCaseTR(cmd.replace(/\d+(?:[.,]\d+)?\s*(g|gr|gram|ml|adet|porsiyon)/gi, '').trim() || cmd);
    const gramMatch = cmd.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml)\b/i);
    const explicitGrams = gramMatch ? parseFloat(gramMatch[1].replace(',', '.')) : null;

    if (lower.includes('big mac') || lower.includes('mcdonald') || lower.includes('burger')) {
      return [
        { name: 'Big Mac Sandviç (Tekli)', grams: 219, portionLabel: '1 Sandviç (219g)', kcal: 563.4, protein: 26.8, fat: 33.2, carb: 41.6, fiber: 3.1 },
        { name: 'Big Mac Orta Menü', grams: 540, portionLabel: 'Orta Menü', kcal: 1084.6, protein: 32.4, fat: 49.8, carb: 121.4, fiber: 7.4 },
        { name: 'Big Mac Büyük Menü', grams: 660, portionLabel: 'Büyük Menü', kcal: 1246.8, protein: 35.1, fat: 56.4, carb: 143.2, fiber: 8.6 }
      ];
    }

    if (lower.includes('tavuk') && (lower.includes('pilav') || lower.includes('pirinç'))) {
      const g = explicitGrams || 260;
      return [
        { name: 'Haşlanmış Tavuk Göğsü & Sade Pilav', grams: g, portionLabel: `${TimeUtil.fmt(g)}g`, kcal: 368.4, protein: 31.6, fat: 7.8, carb: 41.2, fiber: 1.4 },
        { name: 'Köri Soslu Tavuk & Pilav', grams: explicitGrams || 295, portionLabel: `${TimeUtil.fmt(explicitGrams || 295)}g`, kcal: 472.6, protein: 28.4, fat: 17.9, carb: 46.8, fiber: 2.1 },
        { name: 'Dışarı / Yağlı Tavuk Pilav', grams: explicitGrams || 310, portionLabel: `${TimeUtil.fmt(explicitGrams || 310)}g`, kcal: 538.2, protein: 25.2, fat: 22.4, carb: 55.6, fiber: 1.6 }
      ];
    }

    const baseG = explicitGrams || 200;
    const r = baseG / 100;
    return [
      {
        name: `${cleanBase} (Sade / Az Yağlı)`,
        grams: baseG,
        portionLabel: `${TimeUtil.fmt(baseG)}g`,
        kcal: TimeUtil.round1(135 * r),
        protein: TimeUtil.round1(10.5 * r),
        fat: TimeUtil.round1(4.2 * r),
        carb: TimeUtil.round1(13.8 * r),
        fiber: TimeUtil.round1(1.8 * r)
      },
      {
        name: `${cleanBase} (Soslu / Standart)`,
        grams: TimeUtil.round1(baseG * 1.1),
        portionLabel: `${TimeUtil.fmt(baseG * 1.1)}g`,
        kcal: TimeUtil.round1(185 * r),
        protein: TimeUtil.round1(11.4 * r),
        fat: TimeUtil.round1(8.6 * r),
        carb: TimeUtil.round1(15.2 * r),
        fiber: TimeUtil.round1(1.5 * r)
      }
    ];
  }
};
