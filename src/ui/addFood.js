import { PORTION_MAP } from '../core/constants.js';
import { GeminiEngine } from '../core/gemini.js';
import { MacroEngine } from '../core/macro.js';
import { StorageEngine } from '../core/storage.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

const TABS = [
  { id: 'saved', icon: '🔍', label: 'Kayıtlı' },
  { id: 'photo', icon: '📷', label: 'Fotoğraf' },
  { id: 'smart', icon: '✨', label: 'Akıllı' },
  { id: 'manual', icon: '✍️', label: 'Manuel' },
  { id: 'recipes', icon: '🍲', label: 'Tarif' }
];

export function openAddFoodModal(app, mealNum, initialTab = 'saved') {
  const id = 'modal_add_food';
  let activeTab = initialTab;
  let manualMode = 'total'; // 'total' | 'per100'
  let photoBase64 = null;
  let photoDraft = [];
  let photoExtText = '';
  let photoAdvText = '';
  let smartCandidates = [];
  let searchQuery = '';
  let quickMult = 1;
  let isBusy = false;

  const { activeKey } = app.ensureActiveDay();
  const mealDef = (app.state.mealConfig.meals || []).find(m => m.slot === mealNum) || { name: `Öğün ${mealNum}`, emoji: '🍽️', slot: mealNum };

  const getHeaderInfo = () => {
    const dayObj = app.state.days[activeKey];
    const totals = MacroEngine.getDayTotals(dayObj);
    const mealSum = totals.bySlot[mealNum] || { kcal: 0 };
    const budget = MacroEngine.getEffectiveBudget(app.state.goals, totals.burned);
    const mealTarget = MacroEngine.getMealTargetForSlot(
      { ...app.state.goals, targetKcal: budget.effectiveTarget },
      app.state.mealConfig,
      mealDef
    );
    const pct = mealTarget ? Math.min(100, (mealSum.kcal / Math.max(1, mealTarget)) * 100) : 0;
    return { mealSum, mealTarget, pct };
  };

  const renderShell = () => {
    const { mealSum, mealTarget, pct } = getHeaderInfo();
    ModalManager.open({
      id,
      fullscreen: true,
      html: `
        <div class="sheet-header-colored">
          <div class="row-between">
            <div class="row" style="gap:10px;flex:1;min-width:0;">
              <div class="meal-icon" style="width:40px;height:40px;font-size:19px;">${mealDef.emoji || '🍽️'}</div>
              <div style="flex:1;min-width:0;">
                <div class="fw-900" style="font-size:17px;">${TimeUtil.escapeHtml(mealDef.name)}</div>
                <div class="xs muted fw-700">${mealTarget ? `${TimeUtil.roundInt(mealSum.kcal)} / ${mealTarget} kcal` : `${TimeUtil.roundInt(mealSum.kcal)} kcal`}</div>
                ${mealTarget ? `<div class="meal-bar-track" style="max-width:170px;margin-top:4px;"><div class="meal-bar-fill" style="width:${pct}%"></div></div>` : ''}
              </div>
            </div>
            <button type="button" class="icon-circle subtle" id="afCloseBtn" aria-label="Kapat">✕</button>
          </div>
          <div class="action-pills-grid mt-12">
            ${TABS.map(t => `
              <button type="button" class="action-pill ${activeTab === t.id ? 'active' : ''}" data-af-tab="${t.id}">
                <span class="ap-icon">${t.icon}</span>
                <span>${t.label}</span>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="sheet-body-scroll" id="afBody"></div>
      `
    });

    document.getElementById('afCloseBtn').onclick = () => {
      if (photoDraft.length > 0) {
        ModalManager.confirm({
          title: 'Eklenmemiş Analiz Var',
          message: 'Fotoğraf analizinden çıkan kalemler henüz eklenmedi. Çıkmak istiyor musun?',
          confirmText: 'Çık',
          danger: true
        }).then(ok => {
          if (ok) ModalManager.close(id);
        });
        return;
      }
      ModalManager.close(id);
    };

    document.querySelectorAll('[data-af-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.afTab;
        document.querySelectorAll('[data-af-tab]').forEach(b => b.classList.toggle('active', b.dataset.afTab === activeTab));
        renderPane();
      };
    });

    renderPane();
  };

  const renderPane = () => {
    const body = document.getElementById('afBody');
    if (!body) return;

    if (activeTab === 'saved') {
      const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
      const saved = (app.state.savedFoods || []).filter(it => !q || (it.name || '').toLocaleLowerCase('tr-TR').includes(q));
      const templates = (app.state.mealTemplates || []).filter(t => !q || (t.name || '').toLocaleLowerCase('tr-TR').includes(q));
      const presets = (app.state.presets || []).filter(p => !q || p.name.toLocaleLowerCase('tr-TR').includes(q));

      body.innerHTML = `
        <input id="afSearchIn" type="text" value="${TimeUtil.escapeHtml(searchQuery)}" placeholder="🔍 Kayıtlı yemek, şablon veya hızlı ürün ara..." />
        <div class="row-between mt-8 mb-8">
          <span class="xs muted fw-700">Porsiyon Çarpanı</span>
          <div class="row" style="gap:4px;">
            ${[0.5, 1, 1.5, 2].map(m => `<button type="button" class="btn btn-xs ${quickMult === m ? 'btn-accent' : ''}" data-qmult="${m}">${m}x</button>`).join('')}
          </div>
        </div>

        ${templates.length ? `
          <div class="settings-group-label" style="margin-top:6px;">Öğün Şablonlarım</div>
          <div class="stack" style="gap:7px;">
            ${templates.map(t => {
              const tot = MacroEngine.sumItems(t.items || []);
              return `
                <div class="food-row">
                  <div style="flex:1;min-width:0;">
                    <div class="food-row-title">📋 ${TimeUtil.escapeHtml(t.name)}</div>
                    <div class="food-row-meta">
                      <span>${(t.items || []).length} kalem</span>
                      <span class="macro-inline-k">~${TimeUtil.fmt(tot.kcal * quickMult)} kcal</span>
                      <span class="macro-inline-p">${TimeUtil.fmt(tot.protein * quickMult)}g P</span>
                    </div>
                  </div>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="icon-circle subtle" data-del-tpl="${t.id}" style="width:30px;height:30px;font-size:12px;">🗑</button>
                    <button type="button" class="icon-circle accent" data-add-tpl="${t.id}" style="width:34px;height:34px;font-size:18px;">+</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="settings-group-label">Kayıtlı Yemeklerim</div>
        ${saved.length ? `
          <div class="stack" style="gap:7px;">
            ${saved.map(it => {
              const dispG = it.grams ? `${TimeUtil.fmt(it.grams * quickMult)}g` : (it.portionLabel || 'Tam');
              return `
                <div class="food-row">
                  <div style="flex:1;min-width:0;">
                    <div class="food-row-title">★ ${TimeUtil.escapeHtml(it.name)}</div>
                    <div class="food-row-meta">
                      <span>${TimeUtil.escapeHtml(dispG)}</span>
                      <span class="macro-inline-k">~${TimeUtil.fmt((it.kcal || 0) * quickMult)} kcal</span>
                      <span class="macro-inline-p">${TimeUtil.fmt((it.protein || 0) * quickMult)}g P</span>
                    </div>
                  </div>
                  <div class="row" style="gap:4px;">
                    <button type="button" class="icon-circle subtle" data-del-saved="${it.id}" style="width:30px;height:30px;font-size:12px;">🗑</button>
                    <button type="button" class="icon-circle accent" data-add-saved="${it.id}" style="width:34px;height:34px;font-size:18px;">+</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="notice small">Henüz kaydettiğin yemek yok. Günlükte herhangi bir yemeğin yanındaki <strong>☆</strong> simgesine dokunarak buraya ekleyebilirsin (otomatik dolmaz).</div>`}

        ${presets.length ? `
          <div class="settings-group-label">Temel Hızlı Seçimler</div>
          <div class="stack" style="gap:7px;">
            ${presets.map(p => `
              <div class="food-row">
                <div style="flex:1;min-width:0;">
                  <div class="food-row-title">${TimeUtil.escapeHtml(p.name)}</div>
                  <div class="food-row-meta">
                    <span>${TimeUtil.fmt(p.grams * quickMult)}g</span>
                    <span class="macro-inline-k">~${TimeUtil.fmt(p.kcal * quickMult)} kcal</span>
                    <span class="macro-inline-p">${TimeUtil.fmt(p.protein * quickMult)}g P</span>
                  </div>
                </div>
                <button type="button" class="icon-circle accent" data-add-pre="${p.id}" style="width:34px;height:34px;font-size:18px;">+</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `;

      const sIn = document.getElementById('afSearchIn');
      sIn.oninput = e => {
        searchQuery = e.target.value;
        const pos = sIn.selectionStart;
        renderPane();
        const next = document.getElementById('afSearchIn');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      };
      body.querySelectorAll('[data-qmult]').forEach(b => {
        b.onclick = () => { quickMult = Number(b.dataset.qmult); renderPane(); };
      });
      body.querySelectorAll('[data-del-saved]').forEach(b => {
        b.onclick = () => {
          app.state.savedFoods = app.state.savedFoods.filter(x => x.id !== b.dataset.delSaved);
          app.save();
          renderPane();
          Toast.show('Kayıtlı yemeklerden çıkarıldı');
        };
      });
      body.querySelectorAll('[data-add-saved]').forEach(b => {
        b.onclick = () => {
          const base = app.state.savedFoods.find(x => x.id === b.dataset.addSaved);
          if (!base) return;
          const grams = base.grams ? TimeUtil.round1(base.grams * quickMult) : null;
          app.appendFoodToSlot(activeKey, mealNum, {
            ...base,
            id: TimeUtil.uid(),
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : (quickMult !== 1 ? `${quickMult}x` : (base.portionLabel || 'Tam')),
            kcal: TimeUtil.round1((base.kcal || 0) * quickMult),
            protein: TimeUtil.round1((base.protein || 0) * quickMult),
            carb: TimeUtil.round1((base.carb || 0) * quickMult),
            fat: TimeUtil.round1((base.fat || 0) * quickMult),
            fiber: TimeUtil.round1((base.fiber || 0) * quickMult)
          });
          ModalManager.close(id);
          Toast.show(`${base.name} eklendi`);
        };
      });
      body.querySelectorAll('[data-add-pre]').forEach(b => {
        b.onclick = () => {
          const p = app.state.presets.find(x => x.id === b.dataset.addPre);
          if (!p) return;
          const grams = TimeUtil.round1(p.grams * quickMult);
          app.appendFoodToSlot(activeKey, mealNum, {
            id: TimeUtil.uid(),
            name: p.name,
            grams,
            portionLabel: `${TimeUtil.fmt(grams)}g`,
            kcal: TimeUtil.round1(p.kcal * quickMult),
            protein: TimeUtil.round1(p.protein * quickMult),
            carb: TimeUtil.round1(p.carb * quickMult),
            fat: TimeUtil.round1(p.fat * quickMult),
            fiber: TimeUtil.round1(p.fiber * quickMult)
          });
          ModalManager.close(id);
          Toast.show(`${p.name} eklendi`);
        };
      });
      body.querySelectorAll('[data-del-tpl]').forEach(b => {
        b.onclick = () => {
          app.state.mealTemplates = app.state.mealTemplates.filter(t => t.id !== b.dataset.delTpl);
          app.save();
          renderPane();
          Toast.show('Şablon silindi');
        };
      });
      body.querySelectorAll('[data-add-tpl]').forEach(b => {
        b.onclick = () => {
          const t = app.state.mealTemplates.find(x => x.id === b.dataset.addTpl);
          if (!t) return;
          (t.items || []).forEach(it => {
            const grams = it.grams ? TimeUtil.round1(it.grams * quickMult) : null;
            app.appendFoodToSlot(activeKey, mealNum, {
              ...it,
              id: TimeUtil.uid(),
              grams,
              portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : (it.portionLabel || 'Tam'),
              kcal: TimeUtil.round1((it.kcal || 0) * quickMult),
              protein: TimeUtil.round1((it.protein || 0) * quickMult),
              carb: TimeUtil.round1((it.carb || 0) * quickMult),
              fat: TimeUtil.round1((it.fat || 0) * quickMult),
              fiber: TimeUtil.round1((it.fiber || 0) * quickMult)
            });
          });
          ModalManager.close(id);
          Toast.show(`"${t.name}" eklendi`);
        };
      });
      return;
    }

    if (activeTab === 'photo') {
      body.innerHTML = `
        <input id="afCamIn" type="file" accept="image/*" capture="environment" class="hidden" />
        <input id="afGalIn" type="file" accept="image/*" class="hidden" />
        <div class="grid-2">
          <button type="button" class="btn btn-accent" id="afCamBtn">📷 Kamerayla Çek</button>
          <button type="button" class="btn" id="afGalBtn">🖼️ Galeriden Seç</button>
        </div>
        ${photoBase64 ? `<img src="${photoBase64}" class="preview-img" alt="Önizleme" />` : `<div class="notice small mt-8" style="text-align:center;">Yemek tabağı veya paketli ürün besin tablosu fotoğrafı seç — Gemini AI değerleri otomatik çıkarır.</div>`}

        <label class="field-label">Not / İstisna / Gramaj (Örn: ekmeği yemedim, sadece köfte, 200g)</label>
        <input id="afHintIn" type="text" placeholder="Örn: patatesi yemedim, yarısını yedim..." />

        <div class="grid-2 mt-12">
          <button type="button" class="btn btn-accent" id="afAnalyzeBtn" ${isBusy ? 'disabled' : ''}>${isBusy ? '⏳ Analiz...' : '🔍 Analiz Et'}</button>
          <button type="button" class="btn" id="afQueueBtn">⏳ Kuyruğa Al</button>
        </div>

        <div id="afPhotoStatus"></div>
        ${photoExtText ? `<div class="card card-tight mt-12"><div class="xs fw-800 muted">1. Ayrıştırma</div><div class="small mt-4">${TimeUtil.escapeHtml(photoExtText)}</div></div>` : ''}
        ${photoAdvText ? `<div class="notice warn mt-8"><div class="xs fw-800">2. Tavsiye</div><div class="small mt-4">${TimeUtil.escapeHtml(photoAdvText)}</div></div>` : ''}

        <div class="stack mt-8" style="gap:8px;">
          ${photoDraft.map(d => {
            const mult = PORTION_MAP[d.portionKey]?.mult ?? 1;
            const excluded = mult <= 0;
            return `
              <div class="card card-tight" style="margin:0;${excluded ? 'opacity:0.55;border-style:dashed;' : ''}">
                <div class="row-between">
                  <div>
                    <div class="small fw-800">${TimeUtil.escapeHtml(d.name)}</div>
                    <div class="xs muted">${d.baseGrams ? `${TimeUtil.fmt(d.baseGrams * mult)}g` : ''} · <strong style="color:var(--accent);">~${TimeUtil.fmt(d.fullKcal * mult)} kcal</strong> · ${TimeUtil.fmt(d.fullProtein * mult)}g P</div>
                  </div>
                  <span class="badge ${excluded ? 'danger' : (d.actionCode === 'half' ? 'amber' : 'green')}">${TimeUtil.escapeHtml(excluded ? 'Yemedim' : d.advice)}</span>
                </div>
                <div class="portion-grid">
                  ${Object.entries(PORTION_MAP).map(([pk, obj]) => `
                    <button type="button" class="portion-btn ${d.portionKey === pk ? 'selected' : ''}" data-draft-id="${d.tempId}" data-draft-pk="${pk}">${obj.label}</button>
                  `).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        ${photoDraft.length ? `<button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="afCommitDraftBtn">✓ Seçilenleri Öğüne Ekle</button>` : ''}
      `;

      const handleFile = async e => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          photoBase64 = await GeminiEngine.compressImageFile(f, 1024, 0.78);
          photoDraft = []; photoExtText = ''; photoAdvText = '';
          renderPane();
        } catch (err) {
          Toast.show(err.message || 'Fotoğraf okunamadı');
        }
      };

      document.getElementById('afCamBtn').onclick = () => document.getElementById('afCamIn').click();
      document.getElementById('afGalBtn').onclick = () => document.getElementById('afGalIn').click();
      document.getElementById('afCamIn').onchange = handleFile;
      document.getElementById('afGalIn').onchange = handleFile;

      document.getElementById('afQueueBtn').onclick = async () => {
        if (!photoBase64) return Toast.show('Önce fotoğraf seç');
        await StorageEngine.enqueueMedia({
          id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
          targetDateKey: activeKey,
          mealNum,
          photoBase64,
          hintText: document.getElementById('afHintIn').value.trim()
        });
        await app.refreshQueueCount();
        ModalManager.close(id);
        app.render();
        Toast.show(`Fotoğraf kuyruğa alındı (${app.offlineQueueCount} bekleyen)`);
      };

      document.getElementById('afAnalyzeBtn').onclick = async () => {
        if (isBusy) return;
        if (!photoBase64) return Toast.show('Önce fotoğraf seç');
        const apiKey = (app.state.apiKey || '').trim();
        if (!apiKey) {
          document.getElementById('afPhotoStatus').innerHTML = `<div class="notice err xs mt-8">Gemini API anahtarı tanımlı değil. Ayarlar → Gemini API'den ekle veya "Kuyruğa Al".</div>`;
          return;
        }
        const hint = document.getElementById('afHintIn').value.trim();
        isBusy = true;
        document.getElementById('afAnalyzeBtn').disabled = true;
        document.getElementById('afPhotoStatus').innerHTML = `<div class="shimmer"></div>`;
        try {
          const ctx = app.getMealContext(activeKey, mealNum);
          const res = await GeminiEngine.analyzeImage(apiKey, app.state.models, photoBase64, hint, ctx);
          const raw = (res.items || []).map((it, i) => {
            const def = PORTION_MAP[it.defaultPortion] ? it.defaultPortion : 'tam';
            return {
              tempId: `pd_${i}_${Math.random().toString(36).slice(2, 6)}`,
              name: TimeUtil.toTitleCaseTR(it.name || 'Yemek'),
              baseGrams: TimeUtil.round1(it.baseGrams || 100),
              fullKcal: TimeUtil.round1(it.fullKcal || 0),
              fullProtein: TimeUtil.round1(it.fullProtein || 0),
              fullCarb: TimeUtil.round1(it.fullCarb || 0),
              fullFat: TimeUtil.round1(it.fullFat || 0),
              fullFiber: TimeUtil.round1(it.fullFiber || 0),
              portionKey: def,
              actionCode: it.actionCode || (def === 'yemedim' ? 'avoid' : 'ok'),
              advice: it.advice || (def === 'yemedim' ? 'Yenmedi' : 'Uygun')
            };
          });
          photoDraft = GeminiEngine.applyLocalNoteOverrides(raw, hint);
          photoExtText = `${res.extractionSummary || 'Görsel ayrıştırıldı.'}${res._grounded ? ' (Web doğrulamalı)' : ''}`;
          photoAdvText = res.adviceSummary || '';
        } catch (err) {
          document.getElementById('afPhotoStatus').innerHTML = `<div class="notice err xs mt-8">${TimeUtil.escapeHtml(err.message)}</div>`;
          isBusy = false;
          document.getElementById('afAnalyzeBtn').disabled = false;
          return;
        }
        isBusy = false;
        renderPane();
      };

      body.querySelectorAll('[data-draft-id]').forEach(b => {
        b.onclick = () => {
          const item = photoDraft.find(x => x.tempId === b.dataset.draftId);
          if (!item) return;
          item.portionKey = b.dataset.draftPk;
          item.actionCode = b.dataset.draftPk === 'yemedim' ? 'avoid' : 'ok';
          item.advice = b.dataset.draftPk === 'yemedim' ? 'Yemedim' : PORTION_MAP[b.dataset.draftPk].label;
          renderPane();
        };
      });

      document.getElementById('afCommitDraftBtn')?.addEventListener('click', () => {
        let count = 0;
        photoDraft.forEach(d => {
          const mult = PORTION_MAP[d.portionKey]?.mult ?? 1;
          if (mult <= 0) return;
          const grams = d.baseGrams ? TimeUtil.round1(d.baseGrams * mult) : null;
          app.appendFoodToSlot(activeKey, mealNum, {
            id: TimeUtil.uid(),
            name: d.name,
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : PORTION_MAP[d.portionKey].label,
            kcal: TimeUtil.round1(d.fullKcal * mult),
            protein: TimeUtil.round1(d.fullProtein * mult),
            carb: TimeUtil.round1(d.fullCarb * mult),
            fat: TimeUtil.round1(d.fullFat * mult),
            fiber: TimeUtil.round1(d.fullFiber * mult)
          });
          count++;
        });
        photoDraft = [];
        ModalManager.close(id);
        Toast.show(`${count} kalem öğüne eklendi`);
      });
      return;
    }

    if (activeTab === 'smart') {
      body.innerHTML = `
        <label class="field-label">Ne yediğini ve miktarını doğal dille yaz</label>
        <textarea id="afSmartIn" rows="3" placeholder="Örn: Tavuk pilav, Big Mac veya mercimek çorbası 250g"></textarea>
        <button type="button" class="btn btn-accent btn-block mt-12" id="afSmartBtn" ${isBusy ? 'disabled' : ''}>${isBusy ? '⏳ Aranıyor...' : '✨ Seçenekleri Getir'}</button>
        <div id="afSmartStatus" class="mt-8"></div>
        <div class="stack mt-8" style="gap:8px;">
          ${smartCandidates.map((c, idx) => `
            <button type="button" class="plan-card" style="margin:0;" data-smart-idx="${idx}">
              <div class="row-between">
                <span class="small fw-800">${TimeUtil.escapeHtml(c.name)}</span>
                <span class="badge">${TimeUtil.escapeHtml(c.portionLabel)}</span>
              </div>
              <div class="xs muted mt-4">
                <span class="macro-inline-k">~${TimeUtil.fmt(c.kcal)} kcal</span> ·
                <span class="macro-inline-p">${TimeUtil.fmt(c.protein)}g P</span> ·
                <span class="macro-inline-c">${TimeUtil.fmt(c.carb)}g KH</span> ·
                <span class="macro-inline-f">${TimeUtil.fmt(c.fat)}g Y</span>
              </div>
            </button>
          `).join('')}
        </div>
      `;

      document.getElementById('afSmartBtn').onclick = async () => {
        if (isBusy) return;
        const cmd = document.getElementById('afSmartIn').value.trim();
        if (!cmd) return Toast.show('Önce yediğini yaz');
        const apiKey = (app.state.apiKey || '').trim();
        const st = document.getElementById('afSmartStatus');
        if (!apiKey) {
          smartCandidates = GeminiEngine.buildFallbackCandidates(cmd);
          renderPane();
          document.getElementById('afSmartStatus').innerHTML = `<div class="notice warn xs">API anahtarı yok; tahmini varyantlar üretildi.</div>`;
          return;
        }
        isBusy = true;
        document.getElementById('afSmartBtn').disabled = true;
        st.innerHTML = `<div class="shimmer"></div>`;
        try {
          const ctx = app.getMealContext(activeKey, mealNum);
          const res = await GeminiEngine.getCommandCandidates(apiKey, app.state.models, cmd, ctx);
          smartCandidates = (res.candidates || []).map(c => ({
            name: TimeUtil.toTitleCaseTR(c.name || cmd),
            grams: c.grams ? TimeUtil.round1(c.grams) : null,
            portionLabel: c.portionLabel || (c.grams ? `${TimeUtil.fmt(c.grams)}g` : 'Tam'),
            kcal: TimeUtil.round1(c.kcal || 0),
            protein: TimeUtil.round1(c.protein || 0),
            carb: TimeUtil.round1(c.carb || 0),
            fat: TimeUtil.round1(c.fat || 0),
            fiber: TimeUtil.round1(c.fiber || 0)
          }));
          if (!smartCandidates.length) smartCandidates = GeminiEngine.buildFallbackCandidates(cmd);
          isBusy = false;
          renderPane();
          document.getElementById('afSmartStatus').innerHTML = `<div class="notice ok xs">${res._grounded ? '🌐 Web doğrulamalı · ' : ''}${TimeUtil.escapeHtml(res.note || 'Eklemek için dokun.')}</div>`;
        } catch (err) {
          smartCandidates = GeminiEngine.buildFallbackCandidates(cmd);
          isBusy = false;
          renderPane();
          document.getElementById('afSmartStatus').innerHTML = `<div class="notice warn xs">${TimeUtil.escapeHtml(err.message)} — Yerel tahminler gösteriliyor.</div>`;
        }
      };

      body.querySelectorAll('[data-smart-idx]').forEach(b => {
        b.onclick = () => {
          const c = smartCandidates[Number(b.dataset.smartIdx)];
          if (!c) return;
          app.appendFoodToSlot(activeKey, mealNum, { ...c, id: TimeUtil.uid() });
          ModalManager.close(id);
          Toast.show(`${c.name} eklendi`);
        };
      });
      return;
    }

    // UNIFIED MANUAL TAB (Total Portion OR Per 100g)
    if (activeTab === 'manual') {
      const is100 = manualMode === 'per100';
      body.innerHTML = `
        <div class="seg-tabs mb-12">
          <button type="button" class="seg-tab ${!is100 ? 'active' : ''}" data-mmode="total">Toplam Porsiyon</button>
          <button type="button" class="seg-tab ${is100 ? 'active' : ''}" data-mmode="per100">100g Üzerinden</button>
        </div>

        <div class="card">
          <div class="grid-2">
            <div>
              <label class="field-label" style="margin-top:0;">Yiyecek / Ürün Adı</label>
              <input id="mnName" type="text" placeholder="${is100 ? 'Örn: Yulaf Ezmesi' : 'Örn: Protein Bar'}" />
            </div>
            <div>
              <label class="field-label" style="margin-top:0;">${is100 ? 'Yenen Gramaj (g/ml)' : 'Gramaj (opsiyonel)'}</label>
              <input id="mnGrams" type="number" step="0.1" value="${is100 ? '50' : ''}" placeholder="Örn: 60" />
            </div>
          </div>

          <div class="grid-2">
            <div><label class="field-label">${is100 ? '100g Kalori (kcal)' : 'Kalori (kcal)'}</label><input id="mnKcal" type="number" step="0.1" /></div>
            <div><label class="field-label">${is100 ? '100g Protein (g)' : 'Protein (g)'}</label><input id="mnPro" type="number" step="0.1" /></div>
          </div>
          <div class="grid-3">
            <div><label class="field-label">${is100 ? '100g Karb' : 'Karb (g)'}</label><input id="mnCarb" type="number" step="0.1" /></div>
            <div><label class="field-label">${is100 ? '100g Yağ' : 'Yağ (g)'}</label><input id="mnFat" type="number" step="0.1" /></div>
            <div><label class="field-label">${is100 ? '100g Lif' : 'Lif (g)'}</label><input id="mnFib" type="number" step="0.1" /></div>
          </div>

          ${is100 ? `<div class="notice ok small fw-700 mt-12" id="mnPrev100">50g için: ~0 kcal</div>` : ''}

          <div class="switch-row mt-8" style="padding-bottom:2px;">
            <span class="xs fw-700 muted">★ Bu ürünü "Kayıtlı Yemeklerim"e de kaydet</span>
            <label class="switch"><input type="checkbox" id="mnSaveChk" /><span class="switch-slider"></span></label>
          </div>

          <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="mnSaveBtn">✓ Öğüne Ekle</button>
        </div>
      `;

      body.querySelectorAll('[data-mmode]').forEach(b => {
        b.onclick = () => { manualMode = b.dataset.mmode; renderPane(); };
      });

      const updatePrev = () => {
        if (!is100) return;
        const g = Math.max(0, parseFloat(document.getElementById('mnGrams').value) || 0);
        const r = g / 100;
        const k = TimeUtil.round1((parseFloat(document.getElementById('mnKcal').value) || 0) * r);
        const p = TimeUtil.round1((parseFloat(document.getElementById('mnPro').value) || 0) * r);
        const c = TimeUtil.round1((parseFloat(document.getElementById('mnCarb').value) || 0) * r);
        const f = TimeUtil.round1((parseFloat(document.getElementById('mnFat').value) || 0) * r);
        document.getElementById('mnPrev100').textContent = `${TimeUtil.fmt(g)}g için: ~${TimeUtil.fmt(k)} kcal · ${TimeUtil.fmt(p)}g P · ${TimeUtil.fmt(c)}g KH · ${TimeUtil.fmt(f)}g Y`;
      };
      if (is100) {
        ['mnGrams', 'mnKcal', 'mnPro', 'mnCarb', 'mnFat', 'mnFib'].forEach(k => document.getElementById(k).oninput = updatePrev);
      }

      document.getElementById('mnSaveBtn').onclick = () => {
        const name = document.getElementById('mnName').value.trim();
        if (!name) return Toast.show('Yiyecek adı gir');
        const g = parseFloat(document.getElementById('mnGrams').value);
        if (is100 && (!Number.isFinite(g) || g <= 0)) return Toast.show('Geçerli yenen gramaj gir');
        const ratio = is100 ? g / 100 : 1;

        const item = {
          id: TimeUtil.uid(),
          name: TimeUtil.toTitleCaseTR(name),
          grams: Number.isFinite(g) && g > 0 ? TimeUtil.round1(g) : null,
          portionLabel: Number.isFinite(g) && g > 0 ? `${TimeUtil.fmt(g)}g` : 'Tam',
          kcal: TimeUtil.round1((parseFloat(document.getElementById('mnKcal').value) || 0) * ratio),
          protein: TimeUtil.round1((parseFloat(document.getElementById('mnPro').value) || 0) * ratio),
          carb: TimeUtil.round1((parseFloat(document.getElementById('mnCarb').value) || 0) * ratio),
          fat: TimeUtil.round1((parseFloat(document.getElementById('mnFat').value) || 0) * ratio),
          fiber: TimeUtil.round1((parseFloat(document.getElementById('mnFib').value) || 0) * ratio)
        };
        app.appendFoodToSlot(activeKey, mealNum, item);
        if (document.getElementById('mnSaveChk').checked) {
          app.addSavedFood(item);
        }
        ModalManager.close(id);
        Toast.show('Yiyecek eklendi');
      };
      return;
    }

    if (activeTab === 'recipes') {
      const recipes = app.state.recipes || [];
      body.innerHTML = `
        <div class="row-between mb-12">
          <span class="xs muted fw-700">Tencere yemeklerini porsiyonlara böl</span>
          <button type="button" class="btn btn-xs btn-accent" id="recToggleNew">+ Yeni Tarif</button>
        </div>
        <div id="recNewBox" class="card hidden">
          <label class="field-label" style="margin-top:0;">Tarif Adı</label>
          <input id="rcName" type="text" placeholder="Örn: Kıymalı Mercimek" />
          <div class="grid-2">
            <div><label class="field-label">Porsiyon Sayısı</label><input id="rcSrv" type="number" min="1" value="4" /></div>
            <div><label class="field-label">Toplam Kalori</label><input id="rcKcal" type="number" step="0.1" /></div>
          </div>
          <div class="grid-2">
            <div><label class="field-label">Top. Protein</label><input id="rcPro" type="number" step="0.1" /></div>
            <div><label class="field-label">Top. Karb</label><input id="rcCarb" type="number" step="0.1" /></div>
          </div>
          <div class="grid-2">
            <div><label class="field-label">Top. Yağ</label><input id="rcFat" type="number" step="0.1" /></div>
            <div><label class="field-label">Top. Lif</label><input id="rcFib" type="number" step="0.1" /></div>
          </div>
          <button type="button" class="btn btn-accent btn-block mt-12" id="rcSaveBtn">✓ Tarifi Kaydet</button>
        </div>

        <div class="stack" style="gap:8px;">
          ${recipes.length ? recipes.map(r => {
            const k = TimeUtil.round1(r.totalKcal / r.servings);
            const p = TimeUtil.round1(r.totalProtein / r.servings);
            const c = TimeUtil.round1(r.totalCarb / r.servings);
            const f = TimeUtil.round1(r.totalFat / r.servings);
            return `
              <div class="card card-tight" style="margin:0;">
                <div class="row-between">
                  <div>
                    <div class="small fw-800">${TimeUtil.escapeHtml(r.name)} <span class="badge">1/${r.servings}</span></div>
                    <div class="xs muted mt-4">
                      <span class="macro-inline-k">~${TimeUtil.fmt(k)} kcal</span> ·
                      <span class="macro-inline-p">${TimeUtil.fmt(p)}g P</span> ·
                      <span class="macro-inline-c">${TimeUtil.fmt(c)}g KH</span> ·
                      <span class="macro-inline-f">${TimeUtil.fmt(f)}g Y</span>
                    </div>
                  </div>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="icon-circle subtle" data-del-rec="${r.id}" style="width:32px;height:32px;color:var(--danger);border-color:var(--danger-border);background:var(--danger-soft);">🗑</button>
                    <button type="button" class="btn btn-xs btn-accent" data-add-rec="${r.id}">+1 Por</button>
                  </div>
                </div>
              </div>
            `;
          }).join('') : `<div class="notice small">Henüz kayıtlı tarif yok.</div>`}
        </div>
      `;

      document.getElementById('recToggleNew').onclick = () => document.getElementById('recNewBox').classList.toggle('hidden');
      document.getElementById('rcSaveBtn').onclick = () => {
        const name = document.getElementById('rcName').value.trim();
        if (!name) return Toast.show('Tarif adı gir');
        app.state.recipes.push({
          id: TimeUtil.uid(),
          name: TimeUtil.toTitleCaseTR(name),
          servings: Math.max(1, parseInt(document.getElementById('rcSrv').value, 10) || 1),
          totalKcal: TimeUtil.round1(parseFloat(document.getElementById('rcKcal').value) || 0),
          totalProtein: TimeUtil.round1(parseFloat(document.getElementById('rcPro').value) || 0),
          totalCarb: TimeUtil.round1(parseFloat(document.getElementById('rcCarb').value) || 0),
          totalFat: TimeUtil.round1(parseFloat(document.getElementById('rcFat').value) || 0),
          totalFiber: TimeUtil.round1(parseFloat(document.getElementById('rcFib').value) || 0)
        });
        app.save();
        renderPane();
        Toast.show('Tarif kaydedildi');
      };

      body.querySelectorAll('[data-del-rec]').forEach(b => {
        b.onclick = () => {
          app.state.recipes = app.state.recipes.filter(r => r.id !== b.dataset.delRec);
          app.save();
          renderPane();
          Toast.show('Tarif silindi');
        };
      });

      body.querySelectorAll('[data-add-rec]').forEach(b => {
        b.onclick = () => {
          const r = app.state.recipes.find(x => x.id === b.dataset.addRec);
          if (!r) return;
          app.appendFoodToSlot(activeKey, mealNum, {
            id: TimeUtil.uid(),
            name: `${r.name} (1/${r.servings})`,
            grams: null,
            portionLabel: `1/${r.servings} Por`,
            kcal: TimeUtil.round1(r.totalKcal / r.servings),
            protein: TimeUtil.round1(r.totalProtein / r.servings),
            carb: TimeUtil.round1(r.totalCarb / r.servings),
            fat: TimeUtil.round1(r.totalFat / r.servings),
            fiber: TimeUtil.round1(r.totalFiber / r.servings)
          });
          ModalManager.close(id);
          Toast.show(`${r.name} eklendi`);
        };
      });
    }
  };

  renderShell();
}
