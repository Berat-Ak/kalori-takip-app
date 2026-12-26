import { MEAL_PRESET_NAMES } from '../core/constants.js';
import { NativeBridge } from '../core/native.js';
import { StorageEngine } from '../core/storage.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

export function openSettingsModal(app) {
  const id = 'modal_settings';
  const themeLbl = { dark: 'Koyu (Antrasit)', light: 'Açık', system: 'Sistem' }[app.state.theme] || 'Koyu';
  const mc = app.state.mealConfig;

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
        <div class="settings-group-label">Kişisel</div>
        <button type="button" class="settings-row" id="setRowProfile">
          <div>
            <div class="settings-row-title">Profilim & Hedef Süre Hesabı</div>
            <div class="settings-row-sub">${TimeUtil.escapeHtml(app.state.profile.name)} · ${app.state.profile.currentWeightKg} → ${app.state.profile.targetWeightKg} kg (${app.state.profile.timeframeWeeks} hafta)</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowMeals">
          <div>
            <div class="settings-row-title">Öğün Sayısı & Öğün Kalorileri</div>
            <div class="settings-row-sub">${mc.count} öğün · Öğün hedefi: ${mc.showPerMealTargets ? 'Açık' : 'Kapalı'}</div>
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

        <button type="button" class="settings-row" id="setRowPlans">
          <div>
            <div class="settings-row-title">Beslenme Planını Değiştir</div>
            <div class="settings-row-sub">Keto, Yüksek Protein, Dengeli, Aralıklı Oruç...</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <div class="settings-group-label">Uygulama & Tercihler</div>
        <button type="button" class="settings-row" id="setRowTheme">
          <div>
            <div class="settings-row-title">Görünüm & Tema</div>
            <div class="settings-row-sub">${themeLbl}</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        <button type="button" class="settings-row" id="setRowDaily">
          <div>
            <div class="settings-row-title">Günlük & Özellik Tercihleri</div>
            <div class="settings-row-sub">Gün dönümü, kilometre taşları, seri, haftalık bütçe...</div>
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
            <div class="settings-row-sub">Dışa aktar, paylaş, geri yükle veya temizle</div>
          </div>
          <span class="settings-row-arrow">›</span>
        </button>

        ${StorageEngine.lastError ? `<div class="notice warn mt-12 xs"><strong>Son uyarı:</strong> ${TimeUtil.escapeHtml(StorageEngine.lastError.msg)}</div>` : ''}
        <div class="xs muted mt-16" style="text-align:center;">Makro Takip Pro v9.0</div>
      </div>
    `
  });

  document.getElementById('closeSettingsMain').onclick = () => ModalManager.close(id);
  document.getElementById('setRowProfile').onclick = () => { ModalManager.close(id); app.openOnboarding({ editMode: true }); };
  document.getElementById('setRowPlans').onclick = () => { ModalManager.close(id); app.switchTab('profile', 'plan'); };
  document.getElementById('setRowMeals').onclick = () => openMealConfigSheet(app);
  document.getElementById('setRowGoals').onclick = () => openManualGoalsSheet(app);
  document.getElementById('setRowTheme').onclick = () => openThemeSheet(app);
  document.getElementById('setRowDaily').onclick = () => openDailyPrefsSheet(app);
  document.getElementById('setRowNotif').onclick = () => openNotificationsSheet(app);
  document.getElementById('setRowApi').onclick = () => openApiSheet(app);
  document.getElementById('setRowBackup').onclick = () => openBackupSheet(app);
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
            <div class="fw-900" style="font-size:18px;">Öğün Sayısı & Kalori Dağılımı</div>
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
                <div class="xs muted">Kapatırsan öğün kartlarında hedef barı gizlenir</div>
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
            <div class="small fw-800 mb-8">Öğün Adları ${draft.showPerMealTargets ? `& Hedefleri (${dailyTarget} kcal)` : ''}</div>
            <div class="stack" style="gap:10px;">
              ${draft.meals.map((m, idx) => `
                <div class="grid-2" style="align-items:center;">
                  <input type="text" data-mc-name="${idx}" value="${TimeUtil.escapeHtml(m.name)}" />
                  ${draft.showPerMealTargets
                    ? (draft.targetMode === 'percent'
                      ? `<input type="number" min="5" max="90" data-mc-val="${idx}" value="${m.pct}" placeholder="%" />`
                      : `<input type="number" min="50" max="3000" step="10" data-mc-val="${idx}" value="${m.kcal || Math.round(dailyTarget * (m.pct / 100))}" placeholder="kcal" />`)
                    : `<span class="xs muted" style="text-align:right;">Hedef gizli</span>`}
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

function openManualGoalsSheet(app) {
  const g = app.state.goals;
  const id = 'modal_manual_goals';
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-8">Manuel Kalori & Makro Hedefleri</div>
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
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show('Hedefler kaydedildi');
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
      <div class="section-title mb-8">Günlük & Özellik Tercihleri</div>
      <label class="field-label">Gün Dönüm Saati (TR — Geç Uyku İçin)</label>
      <select id="dcCutoff">
        ${[0, 1, 2, 3, 4].map(h => `<option value="${h}" ${Number(g.dayCutoffHour || 0) === h ? 'selected' : ''}>0${h}:00 ${h === 0 ? '(Gece Yarısı)' : ''}</option>`).join('')}
      </select>
      <div class="switch-row mt-8"><span class="small fw-700">Harcanan kaloriyi bütçeye ekle</span><label class="switch"><input type="checkbox" id="dcBurned" ${g.addBurnedToBudget ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🏁 Aşamalı mini hedefleri göster</span><label class="switch"><input type="checkbox" id="dcMiles" ${u.showMilestones ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🏦 Haftalık kalori bankasını göster</span><label class="switch"><input type="checkbox" id="dcBank" ${u.showWeeklyBank !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🧠 Adaptif TDEE check-in göster</span><label class="switch"><input type="checkbox" id="dcAdap" ${u.showAdaptiveTdee !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <div class="switch-row"><span class="small fw-700">🔥 Günlük seri (streak) rozetini göster</span><label class="switch"><input type="checkbox" id="dcStreak" ${u.showStreak !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="dcSaveBtn">✓ Kaydet</button>
    `
  });
  document.getElementById('dcSaveBtn').onclick = () => {
    app.state.goals.dayCutoffHour = parseInt(document.getElementById('dcCutoff').value, 10) || 0;
    app.state.goals.addBurnedToBudget = document.getElementById('dcBurned').checked;
    app.state.uiPrefs = {
      showMilestones: document.getElementById('dcMiles').checked,
      showWeeklyBank: document.getElementById('dcBank').checked,
      showAdaptiveTdee: document.getElementById('dcAdap').checked,
      showStreak: document.getElementById('dcStreak').checked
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
  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="section-title mb-4">Gemini API & Model Ayarları</div>
      <div class="xs muted mb-8">Önce Google Arama destekli deneme yapılır, hata olursa düz JSON moduna düşülür.</div>
      <label class="field-label">Gemini API Key</label>
      <input id="apiKeyIn" type="password" value="${TimeUtil.escapeHtml(app.state.apiKey || '')}" placeholder="AIza..." />
      <div class="grid-2">
        <div><label class="field-label">Birincil Model</label><input id="apiPrimaryIn" type="text" value="${TimeUtil.escapeHtml(app.state.models.primary)}" /></div>
        <div><label class="field-label">Yedek Model</label><input id="apiFallbackIn" type="text" value="${TimeUtil.escapeHtml(app.state.models.fallback)}" /></div>
      </div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="apiSaveBtn">✓ Kaydet</button>
    `
  });
  document.getElementById('apiSaveBtn').onclick = () => {
    app.state.apiKey = document.getElementById('apiKeyIn').value.trim();
    app.state.models = StorageEngine.sanitizeModels({
      primary: document.getElementById('apiPrimaryIn').value,
      fallback: document.getElementById('apiFallbackIn').value
    });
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
      const mode = await NativeBridge.exportJsonFile(`makro_yedek_${TimeUtil.getEffectiveDateKey(0)}.json`, json);
      Toast.show(mode === 'shared' ? 'Yedek paylaşıma hazırlandı' : 'Yedek dosyası indirildi');
    } catch (err) {
      Toast.show(`Dışa aktarma hatası: ${err.message}`);
    }
  };
  document.getElementById('bkCopyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(StorageEngine.buildBackupPayload(app.state, document.getElementById('bkIncludeKey').checked));
      Toast.show('Yedek JSON panoya kopyalandı');
    } catch { Toast.show('Panoya kopyalanamadı'); }
  };
  document.getElementById('bkImportBtn').onclick = () => document.getElementById('bkFileIn').click();
  document.getElementById('bkFileIn').onchange = e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const keepKey = app.state.apiKey;
        app.state = StorageEngine.migrate(JSON.parse(reader.result));
        if (!app.state.apiKey && keepKey) app.state.apiKey = keepKey;
        app.applyTheme();
        app.save();
        ModalManager.close(id);
        app.render();
        Toast.show('Yedek geri yüklendi');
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
