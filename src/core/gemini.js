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
      throw new Error(`API Hatası (${resp.status} • ${modelName}): ${data?.error?.message || 'İstek başarısız'}`);
    }

    const text = extractAllText(data);
    return parseJsonObject(text);
  },

  async callGeminiResilient(apiKey, models, parts, timeoutMs = 28000) {
    const cleanModels = StorageEngine.sanitizeModels(models);
    const uniqueChain = [...new Set([cleanModels.primary, cleanModels.fallback].filter(Boolean))];
    let lastErr = null;

    // 1) Try grounded search (without conflicting responseMimeType)
    for (const modelName of uniqueChain) {
      try {
        const parsed = await this.requestWithModel(apiKey, modelName, parts, true, timeoutMs);
        return { ...parsed, _grounded: true, _model: modelName };
      } catch (err) {
        lastErr = err;
        if (err.name === 'AbortError') break;
      }
    }

    // 2) Fallback to strict JSON mode without search
    for (const modelName of uniqueChain) {
      try {
        const parsed = await this.requestWithModel(apiKey, modelName, parts, false, timeoutMs);
        return { ...parsed, _grounded: false, _model: modelName };
      } catch (err) {
        lastErr = err;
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
{"extractionSummary":"...","adviceSummary":"...","items":[{"name":"Köfte","baseGrams":150,"fullKcal":312.4,"fullProtein":27.6,"fullFat":20.8,"fullCarb":2.4,"fullFiber":0.3,"defaultPortion":"tam","actionCode":"ok","advice":"Tam porsiyon uygun"}]}`;

    return this.callGeminiResilient(
      apiKey,
      models,
      [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: base64Clean } }],
      35000
    );
  },

  async getCommandCandidates(apiKey, models, commandText, ctx) {
    const prompt = `Kullanıcı şu yiyecek/miktar ifadesini girdi: "${commandText}". SADECE geçerli JSON nesnesi döndür.
Bağlam: ${ctx.mealLabel}, gün toplamı ${ctx.currentDayKcal} kcal, hedef ${ctx.goals.minKcal}-${ctx.goals.maxKcal} kcal, min protein ${ctx.goals.minProtein}g, plan: ${ctx.planName || 'Dengeli'}.
Eğer pişirme/hazırlanış tarzı (ör. sade vs soslu/yağlı), marka veya menü/tekli seçimi açısından farklı olasılıklar varsa 2 veya 3 mantıklı ve birbirinden farklı seçenek üret. Her kelimenin ilk harfi büyük olsun.

JSON ŞEMASI:
{"note":"kısa yönlendirme","candidates":[{"name":"Seçenek Adı","grams":260,"portionLabel":"1 Tabak (260g)","kcal":394.8,"protein":26.6,"fat":9.4,"carb":48.2,"fiber":1.9}]}`;

    return this.callGeminiResilient(apiKey, models, [{ text: prompt }], 24000);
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
