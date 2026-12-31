export const MASTER_KEY = 'makro_takip_master_v8';
export const LEGACY_KEYS = [
  'makro_takip_master_v7',
  'makro_takip_master_v6',
  'makro_takip_master_v5',
  'makro_takip_v4',
  'makro_takip_v3',
  'makro_takip_v2',
  'makro_takip_v1'
];

export const IDB_NAME = 'MakroTakipDB_v8';
export const LEGACY_IDB_NAME = 'MakroTakipDB_v7';
export const IDB_STORE_STATE = 'state_store';
export const IDB_STORE_MEDIA = 'media_queue';

export const DEFAULT_PRIMARY_MODEL = 'gemini-3.6-flash';
export const DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

export const PORTION_MAP = {
  tam: { label: 'Tam', mult: 1.0 },
  yarim: { label: 'Yarım', mult: 0.5 },
  ceyrek: { label: 'Çeyrek', mult: 0.25 },
  yemedim: { label: 'Yemedim', mult: 0.0 }
};

export const SAMPLE_SIGNATURES = new Set([
  'Kemiksiz Klasik Soslu Tavuk',
  'Mercimek Çorbası',
  'Kalem Makarna',
  'Düz Naneli Yoğurtlu Haydari'
]);

export const GOAL_TYPES = [
  { id: 'lose', label: 'Kilo Vermek', emoji: '🔥', desc: 'Kalori açığıyla yağ yakımı', deltaHint: -6 },
  { id: 'gain', label: 'Kas Kazanmak / Almak', emoji: '💪', desc: 'Kontrollü fazla ile hacim', deltaHint: 4 },
  { id: 'recomp', label: 'Rekompozisyon', emoji: '⚡', desc: 'Kilo sabit, yağ azalt / kas koru', deltaHint: 0 },
  { id: 'maintain', label: 'Form Korumak', emoji: '⚖️', desc: 'Mevcut kiloyu dengede tut', deltaHint: 0 }
];

export const MEAL_PRESET_NAMES = {
  2: [
    { slot: 1, name: 'Öğün 1', emoji: '☀️', pct: 45 },
    { slot: 2, name: 'Öğün 2', emoji: '🌙', pct: 55 }
  ],
  3: [
    { slot: 1, name: 'Kahvaltı', emoji: '🌅', pct: 28 },
    { slot: 2, name: 'Öğle', emoji: '☀️', pct: 37 },
    { slot: 3, name: 'Akşam', emoji: '🌙', pct: 35 }
  ],
  4: [
    { slot: 1, name: 'Kahvaltı', emoji: '🌅', pct: 25 },
    { slot: 2, name: 'Öğle', emoji: '☀️', pct: 32 },
    { slot: 3, name: 'Ara Öğün', emoji: '🍎', pct: 13 },
    { slot: 4, name: 'Akşam', emoji: '🌙', pct: 30 }
  ],
  5: [
    { slot: 1, name: 'Kahvaltı', emoji: '🌅', pct: 22 },
    { slot: 2, name: 'Ara Öğün 1', emoji: '🍌', pct: 10 },
    { slot: 3, name: 'Öğle', emoji: '☀️', pct: 30 },
    { slot: 4, name: 'Ara Öğün 2', emoji: '⚡', pct: 10 },
    { slot: 5, name: 'Akşam', emoji: '🌙', pct: 28 }
  ]
};

export const MEAL_ICON_PALETTE = [
  '🌅', '☀️', '🌙', '⚡', '🍎', '🍌', '🥗', '🍲', '🍖', '🥚',
  '☕', '🥤', '🥪', '🍛', '🍗', '🥑', '💪', '🍽️', '🥣', '🫐'
];

export const MOOD_TAGS = [
  { id: 'energetic', emoji: '⚡', label: 'Enerjik' },
  { id: 'strong', emoji: '💪', label: 'İyi Antrenman' },
  { id: 'balanced', emoji: '😌', label: 'Dengeli' },
  { id: 'tired', emoji: '😴', label: 'Yorgun' },
  { id: 'bloated', emoji: '🤢', label: 'Şişkin' },
  { id: 'social', emoji: '🎉', label: 'Dışarıda' }
];

// Rich local Turkish food lookup for Smart tab multi-item parsing (works even offline/no API key)
export const LOCAL_TR_FOODS = [
  { keys: ['yumurta', 'haşlanmış yumurta'], name: 'Haşlanmış Yumurta', unit: 'adet', baseGrams: 55, kcal: 78, protein: 6.4, carb: 0.6, fat: 5.3, fiber: 0, sugar: 0.2, sodium: 62 },
  { keys: ['omlet'], name: 'Omlet (2 Yumurtalı)', unit: 'porsiyon', baseGrams: 120, kcal: 196, protein: 12.8, carb: 1.5, fat: 15.2, fiber: 0, sugar: 0.5, sodium: 240 },
  { keys: ['ekmek', 'tam buğday ekmek', 'dilim ekmek'], name: 'Tam Buğday Ekmek', unit: 'dilim', baseGrams: 30, kcal: 74, protein: 2.8, carb: 13.6, fat: 0.9, fiber: 2.1, sugar: 1.4, sodium: 145 },
  { keys: ['beyaz peynir', 'peynir'], name: 'Beyaz Peynir', unit: 'dilim', baseGrams: 30, kcal: 78, protein: 5.2, carb: 0.8, fat: 6.0, fiber: 0, sugar: 0.5, sodium: 280 },
  { keys: ['kaşar', 'kaşar peyniri'], name: 'Kaşar Peyniri', unit: 'dilim', baseGrams: 25, kcal: 88, protein: 6.2, carb: 0.5, fat: 6.8, fiber: 0, sugar: 0.2, sodium: 185 },
  { keys: ['zeytin'], name: 'Zeytin', unit: 'adet', baseGrams: 4, kcal: 7, protein: 0.1, carb: 0.1, fat: 0.7, fiber: 0.1, sugar: 0, sodium: 55 },
  { keys: ['ayran'], name: 'Ayran', unit: 'bardak', baseGrams: 200, kcal: 76, protein: 4.2, carb: 6.2, fat: 3.8, fiber: 0, sugar: 5.8, sodium: 320 },
  { keys: ['süt'], name: 'Süt (Yarım Yağlı)', unit: 'bardak', baseGrams: 200, kcal: 96, protein: 6.6, carb: 9.6, fat: 3.2, fiber: 0, sugar: 9.6, sodium: 90 },
  { keys: ['süzme yoğurt', 'yoğurt'], name: 'Yoğurt', unit: 'kase', baseGrams: 150, kcal: 108, protein: 6.8, carb: 7.2, fat: 5.6, fiber: 0, sugar: 6.2, sodium: 78 },
  { keys: ['yulaf'], name: 'Yulaf Ezmesi', unit: 'kaşık', baseGrams: 10, kcal: 37, protein: 1.3, carb: 6.1, fat: 0.7, fiber: 1.0, sugar: 0.1, sodium: 1 },
  { keys: ['tavuk göğsü', 'tavuk', 'ızgara tavuk'], name: 'Izgara Tavuk Göğsü', unit: 'porsiyon', baseGrams: 150, kcal: 248, protein: 46.5, carb: 0, fat: 5.4, fiber: 0, sugar: 0, sodium: 110 },
  { keys: ['çiğ tavuk', 'tavuk göğüs çiğ'], name: 'Tavuk Göğsü (Çiğ)', unit: 'porsiyon', baseGrams: 150, kcal: 165, protein: 34.5, carb: 0, fat: 2.8, fiber: 0, sugar: 0, sodium: 85 },
  { keys: ['pilav', 'pirinç pilavı'], name: 'Pirinç Pilavı', unit: 'porsiyon', baseGrams: 150, kcal: 225, protein: 4.2, carb: 41.0, fat: 4.8, fiber: 0.9, sugar: 0.2, sodium: 290 },
  { keys: ['bulgur pilavı', 'bulgur'], name: 'Bulgur Pilavı', unit: 'porsiyon', baseGrams: 150, kcal: 178, protein: 5.4, carb: 35.1, fat: 1.8, fiber: 3.4, sugar: 0.8, sodium: 260 },
  { keys: ['makarna'], name: 'Haşlanmış Makarna', unit: 'porsiyon', baseGrams: 160, kcal: 224, protein: 8.2, carb: 43.0, fat: 1.6, fiber: 2.6, sugar: 1.2, sodium: 190 },
  { keys: ['mercimek çorbası', 'mercimek', 'çorba'], name: 'Mercimek Çorbası', unit: 'kase', baseGrams: 220, kcal: 148, protein: 8.4, carb: 20.5, fat: 3.6, fiber: 3.8, sugar: 1.8, sodium: 540 },
  { keys: ['iskender'], name: 'İskender Kebap', unit: 'porsiyon', baseGrams: 350, kcal: 785, protein: 38.0, carb: 58.0, fat: 44.0, fiber: 3.5, sugar: 4.5, sodium: 1680 },
  { keys: ['köfte'], name: 'Izgara Köfte', unit: 'adet', baseGrams: 35, kcal: 78, protein: 6.2, carb: 1.8, fat: 5.1, fiber: 0.2, sugar: 0.2, sodium: 165 },
  { keys: ['ton balığı'], name: 'Ton Balığı (Süzülmüş)', unit: 'konserve', baseGrams: 112, kcal: 130, protein: 28.0, carb: 0, fat: 1.8, fiber: 0, sugar: 0, sodium: 390 },
  { keys: ['somon'], name: 'Izgara Somon', unit: 'porsiyon', baseGrams: 150, kcal: 309, protein: 33.2, carb: 0, fat: 19.5, fiber: 0, sugar: 0, sodium: 90 },
  { keys: ['kuru fasulye', 'fasulye'], name: 'Etli Kuru Fasulye', unit: 'porsiyon', baseGrams: 220, kcal: 268, protein: 16.5, carb: 32.0, fat: 7.8, fiber: 8.4, sugar: 3.2, sodium: 520 },
  { keys: ['nohut'], name: 'Nohut Yemeği', unit: 'porsiyon', baseGrams: 220, kcal: 285, protein: 12.8, carb: 38.5, fat: 8.2, fiber: 7.6, sugar: 4.0, sodium: 490 },
  { keys: ['kısır'], name: 'Kısır', unit: 'porsiyon', baseGrams: 150, kcal: 245, protein: 5.2, carb: 36.0, fat: 8.8, fiber: 4.5, sugar: 2.5, sodium: 380 },
  { keys: ['menemen'], name: 'Menemen', unit: 'porsiyon', baseGrams: 220, kcal: 265, protein: 13.5, carb: 10.2, fat: 18.8, fiber: 2.4, sugar: 5.2, sodium: 540 },
  { keys: ['börek', 'su böreği'], name: 'Peynirli Börek', unit: 'dilim', baseGrams: 110, kcal: 315, protein: 10.2, carb: 30.5, fat: 16.8, fiber: 1.4, sugar: 1.2, sodium: 480 },
  { keys: ['simit'], name: 'Simit', unit: 'adet', baseGrams: 100, kcal: 312, protein: 10.4, carb: 56.2, fat: 4.8, fiber: 3.1, sugar: 2.0, sodium: 510 },
  { keys: ['çay'], name: 'Şekersiz Çay', unit: 'bardak', baseGrams: 100, kcal: 1, protein: 0, carb: 0.2, fat: 0, fiber: 0, sugar: 0, sodium: 3 },
  { keys: ['cacık'], name: 'Cacık', unit: 'kase', baseGrams: 150, kcal: 82, protein: 4.5, carb: 6.5, fat: 4.2, fiber: 0.6, sugar: 5.0, sodium: 240 },
  { keys: ['humus'], name: 'Humus', unit: 'kaşık', baseGrams: 25, kcal: 44, protein: 2.0, carb: 3.6, fat: 2.4, fiber: 1.4, sugar: 0.2, sodium: 110 },
  { keys: ['fıstık ezmesi'], name: 'Fıstık Ezmesi', unit: 'kaşık', baseGrams: 16, kcal: 94, protein: 4.0, carb: 3.2, fat: 8.0, fiber: 1.0, sugar: 1.5, sodium: 45 },
  { keys: ['bal'], name: 'Bal', unit: 'kaşık', baseGrams: 10, kcal: 30, protein: 0, carb: 8.2, fat: 0, fiber: 0, sugar: 8.2, sodium: 0 },
  { keys: ['maden suyu', 'soda'], name: 'Sade Maden Suyu', unit: 'şişe', baseGrams: 200, kcal: 0, protein: 0, carb: 0, fat: 0, fiber: 0, sugar: 0, sodium: 40 },
  { keys: ['kola', 'coca cola'], name: 'Kola (Şekerli)', unit: 'kutu', baseGrams: 330, kcal: 139, protein: 0, carb: 35.0, fat: 0, fiber: 0, sugar: 35.0, sodium: 33 },
  { keys: ['patates kızartması', 'patates'], name: 'Patates Kızartması', unit: 'porsiyon', baseGrams: 120, kcal: 336, protein: 4.0, carb: 42.5, fat: 16.4, fiber: 3.1, sugar: 0.4, sodium: 290 },
  { keys: ['elma'], name: 'Elma', unit: 'adet', baseGrams: 150, kcal: 78, protein: 0.4, carb: 20.7, fat: 0.3, fiber: 3.6, sugar: 15.6, sodium: 2 },
  { keys: ['muz'], name: 'Muz', unit: 'adet', baseGrams: 120, kcal: 107, protein: 1.3, carb: 27.4, fat: 0.4, fiber: 3.1, sugar: 14.6, sodium: 1 },
  { keys: ['whey', 'protein tozu'], name: 'Whey Protein', unit: 'ölçek', baseGrams: 30, kcal: 118, protein: 24.0, carb: 2.1, fat: 1.5, fiber: 0.2, sugar: 1.2, sodium: 95 },
  { keys: ['ceviz'], name: 'Ceviz İçi', unit: 'adet', baseGrams: 10, kcal: 65, protein: 1.5, carb: 1.4, fat: 6.5, fiber: 0.7, sugar: 0.3, sodium: 0 },
  { keys: ['badem'], name: 'Çiğ Badem', unit: 'adet', baseGrams: 1.5, kcal: 9, protein: 0.3, carb: 0.3, fat: 0.7, fiber: 0.2, sugar: 0.1, sodium: 0 },
  { keys: ['avokado'], name: 'Avokado', unit: 'yarım', baseGrams: 75, kcal: 120, protein: 1.5, carb: 6.4, fat: 11.0, fiber: 5.0, sugar: 0.5, sodium: 5 },
  { keys: ['zeytinyağı', 'yağ'], name: 'Zeytinyağı', unit: 'kaşık', baseGrams: 10, kcal: 88, protein: 0, carb: 0, fat: 10.0, fiber: 0, sugar: 0, sodium: 0 },
  { keys: ['salata'], name: 'Mevsim Salata (Zeytinyağlı)', unit: 'porsiyon', baseGrams: 150, kcal: 92, protein: 1.6, carb: 7.2, fat: 6.4, fiber: 2.6, sugar: 3.1, sodium: 110 },
  { keys: ['kahve', 'sade kahve', 'americano'], name: 'Sade Kahve', unit: 'fincan', baseGrams: 150, kcal: 4, protein: 0.2, carb: 0.3, fat: 0, fiber: 0, sugar: 0, sodium: 5 },
  { keys: ['latte'], name: 'Caffè Latte (Şekersiz)', unit: 'bardak', baseGrams: 250, kcal: 115, protein: 7.4, carb: 10.6, fat: 4.5, fiber: 0, sugar: 10.2, sodium: 100 },
  { keys: ['döner', 'tavuk döner'], name: 'Tavuk Döner Dürüm', unit: 'adet', baseGrams: 260, kcal: 540, protein: 32.0, carb: 54.0, fat: 21.0, fiber: 3.2, sugar: 3.0, sodium: 1180 },
  { keys: ['lahmacun'], name: 'Lahmacun', unit: 'adet', baseGrams: 135, kcal: 310, protein: 14.5, carb: 36.0, fat: 12.0, fiber: 2.4, sugar: 2.0, sodium: 680 },
  { keys: ['tost'], name: 'Kaşarlı Tost', unit: 'adet', baseGrams: 130, kcal: 342, protein: 14.8, carb: 34.0, fat: 16.2, fiber: 2.1, sugar: 2.2, sodium: 620 }
];

export const DEFAULT_PRESETS = [];

export const ACTIVITY_LEVELS = [
  { id: 'sedentary', label: 'Hareketsiz', desc: 'Masa başı, az yürüyüş', mult: 1.2 },
  { id: 'light', label: 'Hafif Aktif', desc: 'Haftada 1–3 gün spor / yürüyüş', mult: 1.375 },
  { id: 'moderate', label: 'Orta Aktif', desc: 'Haftada 3–5 gün egzersiz', mult: 1.55 },
  { id: 'active', label: 'Çok Aktif', desc: 'Haftada 6–7 gün yoğun antrenman', mult: 1.725 }
];

// 8 realistic body-type bands per gender for much cleaner self-estimation
export const BODY_TYPES = {
  male: [
    { id: 'm1', label: 'Çok Definasyon', range: '%7–9', fatPct: 8, desc: 'Yarışma / çok belirgin damarlı yapı', bars: 1 },
    { id: 'm2', label: 'Atletik', range: '%10–13', fatPct: 11.5, desc: 'Net karın kası ve keskin hatlar', bars: 2 },
    { id: 'm3', label: 'Fit', range: '%14–17', fatPct: 15.5, desc: 'Sıkı görünüm, hafif karın çizgisi', bars: 3 },
    { id: 'm4', label: 'Ortalama Üstü', range: '%18–21', fatPct: 19.5, desc: 'Sağlıklı ve dengeli görünüm', bars: 4 },
    { id: 'm5', label: 'Ortalama', range: '%22–25', fatPct: 23.5, desc: 'Bel çevresinde hafif yumuşaklık', bars: 5 },
    { id: 'm6', label: 'Hafif Yağlı', range: '%26–29', fatPct: 27.5, desc: 'Karın bölgesi belirgin dolgun', bars: 6 },
    { id: 'm7', label: 'Orta Yağlı', range: '%30–34', fatPct: 32, desc: 'Genel yağ oranı yüksek', bars: 7 },
    { id: 'm8', label: 'Yüksek Yağlı', range: '%35+', fatPct: 38, desc: 'Belirgin kilo fazlası', bars: 8 }
  ],
  female: [
    { id: 'f1', label: 'Çok Definasyon', range: '%14–17', fatPct: 15.5, desc: 'Sporcu yarışma seviyesi', bars: 1 },
    { id: 'f2', label: 'Atletik', range: '%18–21', fatPct: 19.5, desc: 'Sıkı ve net kas hatları', bars: 2 },
    { id: 'f3', label: 'Fit', range: '%22–25', fatPct: 23.5, desc: 'İnce bel, belirgin form', bars: 3 },
    { id: 'f4', label: 'Ortalama Üstü', range: '%26–29', fatPct: 27.5, desc: 'Dengeli ve sağlıklı görünüm', bars: 4 },
    { id: 'f5', label: 'Ortalama', range: '%30–33', fatPct: 31.5, desc: 'Yumuşak hatlar, normal yapı', bars: 5 },
    { id: 'f6', label: 'Hafif Yağlı', range: '%34–37', fatPct: 35.5, desc: 'Bel ve basen bölgesi dolgun', bars: 6 },
    { id: 'f7', label: 'Orta Yağlı', range: '%38–42', fatPct: 40, desc: 'Genel yağ oranı yüksek', bars: 7 },
    { id: 'f8', label: 'Yüksek Yağlı', range: '%43+', fatPct: 45, desc: 'Belirgin kilo fazlası', bars: 8 }
  ]
};

// MET-based exercise library (kcal = MET * kg * minutes / 60)
export const EXERCISE_LIBRARY = [
  { id: 'walk_light', name: 'Yürüyüş (Hafif Tempo)', cat: 'Kardiyo', emoji: '🚶', met: 3.0 },
  { id: 'walk_brisk', name: 'Tempolu Yürüyüş', cat: 'Kardiyo', emoji: '🚶', met: 4.3 },
  { id: 'walk_incline', name: 'Eğimli Yürüyüş (Incline)', cat: 'Kardiyo', emoji: '⛰️', met: 6.0 },
  { id: 'run_jog', name: 'Hafif Koşu (Jogging)', cat: 'Kardiyo', emoji: '🏃', met: 7.0 },
  { id: 'run_fast', name: 'Koşu (10+ km/sa)', cat: 'Kardiyo', emoji: '🏃', met: 9.8 },
  { id: 'sprint', name: 'Interval / Sprint', cat: 'Kardiyo', emoji: '⚡', met: 11.5 },
  { id: 'cycling_light', name: 'Bisiklet (Orta Tempo)', cat: 'Kardiyo', emoji: '🚴', met: 6.0 },
  { id: 'cycling_hard', name: 'Spinning / Hızlı Bisiklet', cat: 'Kardiyo', emoji: '🚴', met: 8.8 },
  { id: 'elliptical', name: 'Eliptik Bisiklet', cat: 'Kardiyo', emoji: '🔄', met: 5.5 },
  { id: 'stairmaster', name: 'Merdiven / Stairmaster', cat: 'Kardiyo', emoji: '🪜', met: 8.5 },
  { id: 'jumprope', name: 'İp Atlama', cat: 'Kardiyo', emoji: '🪢', met: 10.0 },
  { id: 'rowing', name: 'Kürek Çekme', cat: 'Kardiyo', emoji: '🚣', met: 7.0 },
  { id: 'swim_mod', name: 'Yüzme (Orta)', cat: 'Kardiyo', emoji: '🏊', met: 7.0 },
  { id: 'weights_mod', name: 'Ağırlık Antrenmanı', cat: 'Güç', emoji: '🏋️', met: 5.0 },
  { id: 'weights_hard', name: 'Yoğun Kuvvet / Hipertrofi', cat: 'Güç', emoji: '🏋️', met: 6.5 },
  { id: 'calisthenics', name: 'Calisthenics / Vücut Ağırlığı', cat: 'Güç', emoji: '💪', met: 5.8 },
  { id: 'hiit', name: 'HIIT / CrossFit', cat: 'Güç', emoji: '🔥', met: 9.0 },
  { id: 'football', name: 'Futbol / Halı Saha', cat: 'Spor', emoji: '⚽', met: 8.0 },
  { id: 'basketball', name: 'Basketbol', cat: 'Spor', emoji: '🏀', met: 7.5 },
  { id: 'tennis', name: 'Tenis / Masa Tenisi', cat: 'Spor', emoji: '🎾', met: 6.0 },
  { id: 'boxing', name: 'Boks / Kickboks', cat: 'Spor', emoji: '🥊', met: 8.8 },
  { id: 'hike', name: 'Doğa Yürüyüşü (Hiking)', cat: 'Spor', emoji: '🥾', met: 6.2 },
  { id: 'pilates', name: 'Pilates', cat: 'Esneklik', emoji: '🧘', met: 3.3 },
  { id: 'yoga', name: 'Yoga / Stretching', cat: 'Esneklik', emoji: '🧘', met: 2.8 },
  { id: 'housework', name: 'Ev İşi / Aktif Hareket', cat: 'Günlük', emoji: '🏠', met: 2.8 },
  { id: 'dancing', name: 'Dans / Aerobik', cat: 'Kardiyo', emoji: '🎵', met: 6.5 }
];

export const EATING_PLANS = [
  {
    id: 'balanced',
    name: 'Dengeli Plan',
    emoji: '⚖️',
    tagline: 'Sürdürülebilir klasik dağılım',
    ratios: { protein: 30, carb: 40, fat: 30 },
    fiberPer1000: 14,
    summary: 'Üç ana makro grubunu dengeli tutan, hem yağ yakımı hem performans için uzun vadede sürdürülmesi en kolay yaklaşım.',
    howTo: [
      'Her ana öğünde yaklaşık 1–2 avuç içi kadar yağsız protein kaynağı seç.',
      'Kompleks karbonhidratları (bulgur, pirinç, yulaf, tam buğday) günün aktif saatlerine yay.',
      'Yağları (zeytinyağı, ceviz, avokado) kaşık/gram olarak ölçerek ekle; gizli kalori en sık buradan gelir.',
      'Tabağın yarısına yakınını lifli sebze veya salatayla doldurarak hacmi ve tokluğu artır.'
    ],
    sampleDay: [
      'Kahvaltı: 3 yumurta, 1 dilim tam buğday ekmek, peynir, yeşillik',
      'Öğle: 160g ızgara tavuk, 150g bulgur pilavı, cacık',
      'Akşam: Izgara balık veya köfte, fırın sebze, yoğurt'
    ],
    prefer: ['Tavuk, balık, yumurta, yoğurt', 'Yulaf, bulgur, basmati, tam buğday', 'Zeytinyağı, avokado, çiğ kuruyemiş'],
    limit: ['Şekerli içecekler ve hazır soslar', 'Kızartmalar ve hamur işleri', 'Gece yüksek şekerli atıştırmalar'],
    tips: 'İlk 2 hafta tartı dalgalanmalarından korkma; protein ve lif hedefine odaklan.',
    faq: [
      { q: 'Tatlı yiyebilir miyim?', a: 'Evet — günlük kalori bütçene sığdığı sürece esnek şekilde yer açabilirsin.' },
      { q: 'Spor yapmadığım günler değişir mi?', a: 'Genelde aynı hedefi korumak uyumu artırır; ekstra egzersiz eklersen bütçe otomatik güncellenir.' }
    ]
  },
  {
    id: 'high_protein',
    name: 'Yüksek Protein',
    emoji: '💪',
    tagline: 'Kas koruma ve maksimum tokluk',
    ratios: { protein: 40, carb: 35, fat: 25 },
    fiberPer1000: 15,
    summary: 'Kalori açığında kas kaybını en aza indirir ve proteinin yüksek termik etkisi + tokluğu sayesinde açlık hissini ciddi azaltır.',
    howTo: [
      'Her öğünde en az 25–40g protein almaya çalış (tek öğüne yığmak yerine yaymak daha verimlidir).',
      'Yağsız proteinleri temel al: tavuk göğsü, hindi, beyaz etli balık, süzme yoğurt, lor, yumurta beyazı.',
      'Hedefi tutturmakta zorlanırsan 1 ölçek whey protein pratik destek sağlar.',
      'Yüksek proteinle birlikte su tüketimini mutlaka yüksek tut (kg × 33–38 ml).'
    ],
    sampleDay: [
      'Kahvaltı: Süzme yoğurt + yulaf + whey veya 2 tam + 3 beyaz yumurta',
      'Öğle: 180g tavuk göğsü + 140g pirinç + salata',
      'Akşam: Ton balığı / hindi / yağsız köfte + sebze'
    ],
    prefer: ['Tavuk/hindi göğüs, yumurta, lor', 'Süzme yoğurt, kefir, ayran', 'Mercimek, nohut, fasulye'],
    limit: ['Yağlı şarküteri (sucuk, salam)', 'Çok yağlı soslu tavuklar', 'Boş şekerli kaloriler'],
    tips: 'Protein gramajı genelde kilo başına 1.6–2.2g aralığında optimaldir; aşırıya kaçmak ekstra fayda sağlamaz.',
    faq: [
      { q: 'Yüksek protein böbreğe zararlı mı?', a: 'Sağlıklı bireylerde önerilen sporcu aralıklarında (1.6–2.2 g/kg) güvenli kabul edilir; mevcut rahatsızlığın varsa doktora danış.' }
    ]
  },
  {
    id: 'low_carb',
    name: 'Düşük Karbonhidrat',
    emoji: '🥦',
    tagline: 'Kan şekeri dengesi ve az iştah',
    ratios: { protein: 35, carb: 20, fat: 45 },
    fiberPer1000: 16,
    summary: 'Ekmek, makarna ve şekeri ciddi azaltıp proteini yüksek, sağlıklı yağları dengeli tutarak ani açlık krizlerini törpüler.',
    howTo: [
      'Rafine karbonhidratları (beyaz ekmek, poğaça, makarna, pirinç) çıkar veya çok küçük porsiyona indir.',
      'Karbonhidrat kotanı sebzelere, az şekerli meyvelere (çilek, yaban mersini, elma) ve yoğurda ayır.',
      'Yağ oranını yükselttiğin için zeytinyağı ve kuruyemişi ölçüsüz yeme — toplam kalori hâlâ belirleyicidir.'
    ],
    sampleDay: [
      'Kahvaltı: Peynirli omlet, avokado, domates, salatalık, zeytin',
      'Öğle: Izgara köfte, köz sebze, 2–3 kaşık süzme yoğurt',
      'Akşam: Somon / tavuk salatası, 1 YK zeytinyağı'
    ],
    prefer: ['Yeşil yapraklı sebzeler, kabak, brokoli', 'Yumurta, balık, et, tam yağlı yoğurt', 'Ceviz, badem, zeytinyağı'],
    limit: ['Beyaz un, börek, tatlı', 'Meyve suları', 'Büyük porsiyon pilav/makarna'],
    tips: 'İlk 4–7 gün hafif su kaybı ve halsizlik olabilir; tuz ve su alımını bir miktar artırmak iyi gelir.',
    faq: [
      { q: 'Antrenman performansı düşer mi?', a: 'Yüksek yoğunluklu koşu veya ağırlık günlerinde karb kotasının çoğunu antrenman öncesine kaydırmak performansı korur.' }
    ]
  },
  {
    id: 'keto',
    name: 'Ketojenik (Keto)',
    emoji: '🥑',
    tagline: 'Çok düşük karb, yüksek yağ',
    ratios: { protein: 25, carb: 5, fat: 70 },
    fiberPer1000: 12,
    summary: 'Karbonhidratı günlük ~20–30g bandına çekip vücudu yağ/keton yakımına yönlendiren sıkı beslenme protokolüdür.',
    howTo: [
      'Günlük net karbonhidratı (toplam karb − lif) 20–30g civarında tut.',
      'Ana enerji kaynağın sağlıklı yağlar olsun (zeytinyağı, tereyağı, avokado, tahin, fındık/badem).',
      'Aşırı yüksek protein yerine orta protein (%20–25) yeterli olur.',
      'İlk hafta mutlaka elektrolit desteği al: tuz (sodyum), maden suyu, avokado/ıspanak (potasyum) ve magnezyum.'
    ],
    sampleDay: [
      'Kahvaltı: Tereyağlı 3 yumurta, yarım avokado, kaşar/tulum peyniri',
      'Öğle: Zeytinyağlı somon veya antrikot + ıspanak/roka',
      'Akşam: Tavuk but ızgara + sarımsaklı kabak sote + ceviz'
    ],
    prefer: ['Avokado, zeytinyağı, tereyağı, zeytin', 'Yağlı balık, yumurta, kırmızı et, peynir', 'Ispanak, brokoli, karnabahar, kabak'],
    limit: ['Ekmek, makarna, pirinç, bulgur, patates', 'Şeker, bal, pekmez, muz/üzüm', 'Baklagiller ve süt (yüksek laktoz)'],
    tips: 'İlk 5–10 gün "keto flu" (baş ağrısı, yorgunluk) görülebilir; çoğu zaman susuzluk ve sodyum eksikliğinden kaynaklanır.',
    faq: [
      { q: 'Haftada 1 gün bozsam ne olur?', a: 'Yüksek karbonhidrat ketozisi bozar ve vücudun yeniden adapte olması 2–4 gün sürer; süreklilik kritiktir.' },
      { q: 'Herkes için uygun mu?', a: 'Diyabet ilacı kullananlar, hamileler veya safra/karaciğer sorunu olanlar doktora danışmadan başlamamalıdır.' }
    ]
  },
  {
    id: 'mediterranean',
    name: 'Akdeniz Tipi',
    emoji: '🫒',
    tagline: 'Kalp dostu, zeytinyağı ve sebze',
    ratios: { protein: 22, carb: 43, fat: 35 },
    fiberPer1000: 17,
    summary: 'Bilimsel araştırmalarda uzun ömür ve kalp sağlığı için en yüksek puanı alan, Türkiye mutfağına en doğal uyan yaklaşım.',
    howTo: [
      'Ana yağ kaynağın sızma zeytinyağı olsun.',
      'Haftada en az 2 kez balık, haftada 2–3 kez baklagil tüket.',
      'Kırmızı eti haftada 1–2 öğünle sınırlandır; sebze, yeşillik ve mevsim meyvelerini bol tut.'
    ],
    sampleDay: [
      'Kahvaltı: Beyaz peynir, zeytin, domates, tam buğday ekmek, yumurta',
      'Öğle: Zeytinyağlı kuru fasulye/nohut + cacık + salata',
      'Akşam: Izgara levrek + roka + fırın sebze'
    ],
    prefer: ['Zeytinyağı, balık, baklagil', 'Yoğurt, tam tahıllar, domates/biber', 'Ceviz, badem, taze meyve'],
    limit: ['İşlenmiş etler', 'Tereyağı/margarin fazlalığı', 'Rafine şeker'],
    tips: 'Sosyal yemeklere ve aile sofrasına en rahat uyum sağlayan sürdürülebilir plandır.',
    faq: [
      { q: 'Protein az gelmez mi?', a: 'Ağırlık antrenmanı yapıyorsan slider üzerinden proteini %25–30 bandına rahatça çıkarabilirsin.' }
    ]
  },
  {
    id: 'intermittent',
    name: 'Aralıklı Oruç (16:8)',
    emoji: '⏱️',
    tagline: 'Zaman kısıtlı beslenme penceresi',
    ratios: { protein: 35, carb: 35, fat: 30 },
    fiberPer1000: 15,
    summary: '16 saat açlık, 8 saatlik beslenme penceresiyle kalori açığını daha büyük ve doyurucu öğünlerle yönetmeni sağlar.',
    howTo: [
      'En popüler pencere: 12:00–20:00 (2 ana öğün + istenirse küçük ara öğün).',
      'Oruç saatlerinde sadece kalorisiz içecekler tüket: su, sade kahve, şekersiz çay, maden suyu.',
      'Pencere açıldığında aşırı hızlı ve şekerli başlamak yerine protein + lif ağırlıklı öğünle aç.'
    ],
    sampleDay: [
      '12:00 (İlk Öğün): Tavuk/yumurta + kompleks karb + salata',
      '16:00 (Opsiyonel): Yoğurt veya meyve + kuruyemiş',
      '19:30 (Son Öğün): Protein ağırlıklı dengeli akşam öğünü'
    ],
    prefer: ['Yüksek proteinli doyurucu ana öğünler', 'Lifli sebzeler ve tam tahıllar', 'Bol su ve şekersiz çay/kahve'],
    limit: ['Oruçta sütlü/şekerli kahve', 'Pencere açılınca kontrolsüz tatlı', 'Aşırı düşük protein'],
    tips: 'İlk 1 hafta sabah açlığı normaldir; sade maden suyu ve yürüyüş adaptasyonu hızlandırır.',
    faq: [
      { q: 'Sadece 16:8 yaparak kilo verilir mi?', a: 'Hayır — kalori açığı hâlâ ana şarttır; 16:8 sadece daha az öğünle aç kalmayı kolaylaştırır.' }
    ]
  },
  {
    id: 'custom',
    name: 'Özel Oran',
    emoji: '🎛️',
    tagline: 'Kendi makro yüzdelerini belirle',
    ratios: { protein: 30, carb: 40, fat: 30 },
    fiberPer1000: 14,
    summary: 'Protein, karbonhidrat ve yağ oranlarını tamamen kendi ihtiyacına veya diyetisyen programına göre ayarla.',
    howTo: [
      'Aşağıdaki kaydırıcılarla yüzdeleri ayarla; sistem otomatik olarak %100 oranında gramaja çevirir.',
      'İstediğin zaman buradan güncelleyebilirsin.'
    ],
    sampleDay: ['Kendi öğün yapına göre tamamen serbest'],
    prefer: ['Hedefine uygun işlenmemiş besinler'],
    limit: ['Aşırı rafine şeker ve trans yağlar'],
    tips: 'Sporcuysan protein oranını en az %25–30 bandında tutmak toparlanmaya yardımcı olur.',
    faq: []
  }
];
