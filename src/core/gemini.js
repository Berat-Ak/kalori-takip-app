import { LOCAL_TR_FOODS } from './constants.js';
import { StorageEngine } from './storage.js';
import { TimeUtil } from './time.js';

function fetchWithTimeout(url, options, timeoutMs = 28000) {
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
  compressImageFile(file, maxDim = 1024, quality = 0.78) {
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

  async requestWithModel(apiKey, modelName, parts, useSearch = false, timeoutMs = 28000) {
    const body = { contents: [{ parts }] };
    // Avoid combining google_search + responseMimeType JSON which triggers 400 on several Gemini models
    if (useSearch) {
      body.tools = [{ google_search: {} }];
    } else {
      body.generationConfig = { responseMimeType: 'application/json' };
    }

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
      const err = new Error(
        resp.status === 401 || resp.status === 403
          ? `API anahtarı geçersiz veya yetkisiz (${resp.status}). Ayarlar'dan anahtarı kontrol et.`
          : resp.status === 429
            ? `API kullanım kotası doldu (429). Bir süre bekleyip tekrar dene.`
            : `API Hatası (${resp.status} • ${modelName}): ${apiMsg}`
      );
      err.status = resp.status;
      throw err;
    }

    const text = extractAllText(data);
    return parseJsonObject(text);
  },

  async testConnection(apiKey, modelName) {
    const key = String(apiKey || '').trim();
    if (!key) throw new Error('Önce Gemini API anahtarını gir.');
    const model = String(modelName || 'gemini-3.5-flash').trim();
    const start = Date.now();
    const resp = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Sadece {"ok":true} döndür.' }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      },
      12000
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) throw new Error(`Anahtar geçersiz veya yetkisiz (${resp.status}).`);
      if (resp.status === 429) throw new Error('Kota doldu (429).');
      throw new Error(`Model hatası (${resp.status} • ${model}): ${data?.error?.message || 'Başarısız'}`);
    }
    return { model, ms: Date.now() - start };
  },

  async callGeminiResilient(apiKey, models, parts, timeoutMs = 28000) {
    const cleanModels = StorageEngine.sanitizeModels(models);
    const uniqueChain = [...new Set([cleanModels.primary, cleanModels.fallback].filter(Boolean))];
    let lastErr = null;
    const isFatal = err => err?.name === 'AbortError' || err?.status === 401 || err?.status === 403 || err?.status === 429;

    // 1) Try grounded search (without conflicting responseMimeType)
    for (const modelName of uniqueChain) {
      try {
        const parsed = await this.requestWithModel(apiKey, modelName, parts, true, timeoutMs);
        return { ...parsed, _grounded: true, _model: modelName };
      } catch (err) {
        lastErr = err;
        if (isFatal(err)) throw err;
      }
    }

    // 2) Fallback to strict JSON mode without search
    for (const modelName of uniqueChain) {
      try {
        const parsed = await this.requestWithModel(apiKey, modelName, parts, false, timeoutMs);
        return { ...parsed, _grounded: false, _model: modelName };
      } catch (err) {
        lastErr = err;
        if (isFatal(err)) throw err;
      }
    }

    if (lastErr?.name === 'AbortError') {
      throw new Error('İstek zaman aşımına uğradı. İnternet bağlantını kontrol et veya fotoğrafı kuyruğa al.');
    }
    throw lastErr || new Error('Gemini modeli yanıt vermedi.');
  },

  async analyzeImage(apiKey, models, base64DataUrl, hintText, ctx) {
    const base64Clean = base64DataUrl.includes(',') ? base64DataUrl.split(',')[1] : base64DataUrl;
    const prompt = `Sen bir beslenme ve makro analiz motorusun. SADECE geçerli JSON nesnesi döndür; ekstra açıklama veya markdown yazma.
Kullanıcı Bağlamı:
- Hedef bant: ${ctx.goals.minKcal}-${ctx.goals.maxKcal} kcal (min protein ${ctx.goals.minProtein}g, aktif plan: ${ctx.planName || 'Dengeli'}).
- Eklenen öğün: ${ctx.mealLabel}. Şu ana kadar gün toplamı: ${ctx.currentDayKcal} kcal, ${ctx.currentDayProtein}g protein.
- Alt sınıra kalan fark: ${ctx.neededForMinKcal} kcal; üst sınıra kalan alan: ${ctx.roomToMaxKcal} kcal.
- Kullanıcı Notu / İstisna / Gramaj: "${hintText || 'Belirtilmedi'}".

KURALLAR:
1) Görseldeki tabak/menü bileşenlerini ayrı ayrı listele (ör. Köfte, Patates Kızartması, Ayran).
2) Kullanıcı notunda "yemedim / çıkar / hariç" dediği bileşenleri "defaultPortion": "yemedim" ve "actionCode": "avoid" yap.
3) Tek paketli ürün besin tablosu varsa TEK ürün döndür; 100g ile porsiyonu bölme. kJ ve kcal yan yanaysa küçük olan kcal değerini al.
4) "adviceSummary" alanını sadece yenilen/aktif kalemlere ve kullanıcının kalan kalori/protein bütçesine göre yaz.
5) Her kelimenin ilk harfi büyük, tek net küsüratlı değerler ver.

JSON ŞEMASI:
{"extractionSummary":"...","adviceSummary":"...","items":[{"name":"Köfte","baseGrams":150,"fullKcal":312.4,"fullProtein":27.6,"fullFat":20.8,"fullCarb":2.4,"fullFiber":0.3,"fullSugar":0.4,"fullSodium":420,"defaultPortion":"tam","actionCode":"ok","advice":"Tam porsiyon uygun"}]}`;

    return this.callGeminiResilient(
      apiKey,
      models,
      [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: base64Clean } }],
      35000
    );
  },

  async parseSmartMeal(apiKey, models, commandText, ctx) {
    const prompt = `Kullanıcı yediği öğünü doğal dille yazdı: "${commandText}". SADECE geçerli JSON nesnesi döndür; ekstra açıklama/markdown yazma.
Bağlam: ${ctx.mealLabel}, gün toplamı ${ctx.currentDayKcal} kcal, hedef ${ctx.goals.minKcal}-${ctx.goals.maxKcal} kcal, min protein ${ctx.goals.minProtein}g, plan: ${ctx.planName || 'Dengeli'}.

KURALLAR:
1) Eğer kullanıcı birden fazla yemek yazdıysa ("2 yumurta, 1 dilim ekmek ve 1 bardak ayran"), HER BİRİNİ "items" dizisinde ayrı bir kalem olarak döndür.
2) Eğer tek bir yemek yazdıysa ve birden çok pişirme/marka/boyut yorumu varsa, "note" içinde kısa açıkla ve "alternatives" dizisinde 2–3 gerçekçi varyant ver (ör. sade vs soslu/yağlı).
3) Her kalemde gerçekçi gramaj ("baseGrams"), şeker ("fullSugar", g) ve sodyum ("fullSodium", mg) ver. Her kelimenin ilk harfi büyük olsun.

JSON ŞEMASI:
{"mode":"multi|single","note":"kısa özet","items":[{"name":"Haşlanmış Yumurta (2 Adet)","baseGrams":110,"portionLabel":"2 Adet (110g)","fullKcal":156,"fullProtein":12.8,"fullCarb":1.2,"fullFat":10.6,"fullFiber":0,"fullSugar":0.4,"fullSodium":124}],"alternatives":[]}`;

    return this.callGeminiResilient(apiKey, models, [{ text: prompt }], 25000);
  },

  // Multi-item offline/fallback Turkish smart parser (handles "2 yumurta, 1 dilim ekmek, 100g tavuk")
  parseLocalSmartItems(rawText) {
    const cleaned = String(rawText || '').trim();
    if (!cleaned) return [];

    // Split on comma, plus, "ve", newline
    const segments = cleaned
      .split(/\s*(?:,|\+|\n|\bve\b)\s*/i)
      .map(s => s.trim())
      .filter(Boolean);

    const parsed = [];
    for (const seg of segments) {
      const lower = seg.toLocaleLowerCase('tr-TR');

      // Detect explicit grams/ml
      const gMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml)\b/);
      const explicitGrams = gMatch ? parseFloat(gMatch[1].replace(',', '.')) : null;

      // Detect leading count (e.g. "2 yumurta", "yarım avokado")
      let count = 1;
      if (/\byarım\b|\byarim\b/.test(lower)) count = 0.5;
      else if (/\bçeyrek\b|\bceyrek\b/.test(lower)) count = 0.25;
      else {
        const cMatch = lower.match(/^(\d+(?:[.,]\d+)?)\s+/);
        if (cMatch && (!gMatch || cMatch.index !== gMatch.index)) {
          count = Math.min(20, Math.max(0.25, parseFloat(cMatch[1].replace(',', '.'))));
        }
      }

      // Match longest key in LOCAL_TR_FOODS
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

    // Fallback to classic generic variants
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

  // Generalized Turkish local note override parser (works for any dish name, incl. consonant softening)
  applyLocalNoteOverrides(items, hintText) {
    const raw = (hintText || '').toLocaleLowerCase('tr-TR').trim();
    if (!raw) return items;

    const foldTR = s => s
      .replace(/ğ/g, 'k')
      .replace(/b/g, 'p')
      .replace(/c/g, 'ç')
      .replace(/d/g, 't');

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
        if (!isKept) {
          return { ...it, portionKey: 'yemedim', actionCode: 'avoid', advice: 'Notta "sadece" dışındaki kalem olarak çıkarıldı' };
        }
      }

      const excludedByClause = clauses.some(cl => {
        const hasNeg = negWords.some(nw => cl.includes(nw));
        if (!hasNeg) return false;
        return nameTokens.some(tok => matchesToken(cl, tok));
      });

      if (excludedByClause) {
        return { ...it, portionKey: 'yemedim', actionCode: 'avoid', advice: 'Kullanıcı notunda yenmedi belirtildi' };
      }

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
