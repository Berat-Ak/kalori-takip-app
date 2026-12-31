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
  let smartItems = [];
  let smartNote = '';
  let smartInputVal = '';
  let smartUseWeb = false;
  let photoUseWeb = false;
  let searchQuery = '';
  let quickMult = 1;
  let openGramEditorKey = null; // Tappable gram chip inline editor key (clean, zero clutter!)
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

  const updateHeaderLive = () => {
    const { mealSum, mealTarget, pct } = getHeaderInfo();
    const nums = document.getElementById('afHeaderNums');
    if (nums) nums.textContent = mealTarget ? `${TimeUtil.roundInt(mealSum.kcal)} / ${mealTarget} kcal` : `${TimeUtil.roundInt(mealSum.kcal)} kcal`;
    const bar = document.getElementById('afHeaderBar');
    if (bar) bar.style.width = `${pct}%`;
  };

  const renderShell = () => {
    const { mealSum, mealTarget, pct } = getHeaderInfo();
    const prevKey = TimeUtil.shiftDateKey(activeKey, -1);
    const hasPrevMeal = (app.state.days[prevKey]?.meals?.[mealNum] || []).length > 0;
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
                <div class="xs muted fw-700" id="afHeaderNums">${mealTarget ? `${TimeUtil.roundInt(mealSum.kcal)} / ${mealTarget} kcal` : `${TimeUtil.roundInt(mealSum.kcal)} kcal`}</div>
                ${mealTarget ? `<div class="meal-bar-track" style="max-width:170px;margin-top:4px;"><div class="meal-bar-fill" id="afHeaderBar" style="width:${pct}%"></div></div>` : ''}
              </div>
            </div>
            <div class="row" style="gap:6px;">
              ${hasPrevMeal ? `<button type="button" class="btn btn-xs" id="afCopyPrevSlotBtn" title="Dünkü bu öğünü kopyala">↶ Dünkü</button>` : ''}
              <button type="button" class="icon-circle subtle" id="afCloseBtn" aria-label="Kapat">✕</button>
            </div>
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

    document.getElementById('afCopyPrevSlotBtn')?.addEventListener('click', () => {
      const added = app.copyPreviousDayMealSlot(activeKey, mealNum);
      if (added > 0) {
        updateHeaderLive();
        Toast.show(`Dünden ${added} kalem eklendi ✓`);
      }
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
        ` : `<div class="notice small">Henüz kaydettiğin yemek yok. Günlükte herhangi bir yemeğin yanındaki <strong>☆</strong> simgesine dokunarak veya Manuel formdaki anahtarla buraya ekleyebilirsin.</div>`}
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
            time: TimeUtil.getIstanbulShortClock(),
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : (quickMult !== 1 ? `${quickMult}x` : (base.portionLabel || 'Tam')),
            kcal: TimeUtil.round1((base.kcal || 0) * quickMult),
            protein: TimeUtil.round1((base.protein || 0) * quickMult),
            carb: TimeUtil.round1((base.carb || 0) * quickMult),
            fat: TimeUtil.round1((base.fat || 0) * quickMult),
            fiber: TimeUtil.round1((base.fiber || 0) * quickMult)
          });
          // Stay open for rapid multi-add! Update live header bar & toast.
          updateHeaderLive();
          Toast.show(`✓ ${base.name} eklendi`);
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
          updateHeaderLive();
          Toast.show(`✓ "${t.name}" eklendi`);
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

        <div class="switch-row" style="padding:8px 0 0;">
          <span class="xs muted fw-700">🌐 Web'de doğrula (daha fazla kota harcar — varsayılan kapalı)</span>
          <label class="switch"><input type="checkbox" id="afPhotoWebChk" ${photoUseWeb ? 'checked' : ''} /><span class="switch-slider"></span></label>
        </div>

        <div class="grid-2 mt-8">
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
            const curGrams = d.baseGrams ? TimeUtil.round1(d.baseGrams * mult) : 0;
            const edKey = `p:${d.tempId}`;
            const isEditingG = openGramEditorKey === edKey && !excluded;
            return `
              <div class="card card-tight" style="margin:0;${excluded ? 'opacity:0.55;border-style:dashed;' : ''}">
                <div class="draft-card-head">
                  <div class="draft-card-title">${TimeUtil.escapeHtml(d.name)}</div>
                  <div class="draft-card-meta-row">
                    <div class="xs muted row" style="gap:5px;flex-wrap:wrap;">
                      ${!excluded && d.baseGrams ? `<button type="button" class="gram-chip-btn ${isEditingG ? 'active' : ''}" data-gchip="${edKey}">${TimeUtil.fmt(curGrams)}g ✎</button>` : ''}
                      <strong style="color:var(--accent);">~${TimeUtil.fmt(d.fullKcal * mult)} kcal</strong> · ${TimeUtil.fmt(d.fullProtein * mult)}g P
                    </div>
                    <span class="badge advice-badge-wrap ${excluded ? 'danger' : (d.actionCode === 'half' ? 'amber' : 'green')}">${TimeUtil.escapeHtml(excluded ? 'Yemedim' : d.advice)}</span>
                  </div>
                </div>
                ${isEditingG ? `
                  <div class="gram-stepper">
                    <button type="button" class="btn btn-xs" data-pstep="-25" data-pid="${d.tempId}">−25</button>
                    <input type="number" step="5" min="5" value="${curGrams}" data-pgram-in="${d.tempId}" />
                    <button type="button" class="btn btn-xs" data-pstep="25" data-pid="${d.tempId}">+25</button>
                  </div>
                ` : ''}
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
          photoBase64 = await GeminiEngine.compressImageFile(f, 768, 0.7);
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
        photoUseWeb = Boolean(document.getElementById('afPhotoWebChk')?.checked);
        isBusy = true;
        document.getElementById('afAnalyzeBtn').disabled = true;
        document.getElementById('afPhotoStatus').innerHTML = `<div class="shimmer"></div>`;
        try {
          const ctx = app.getMealContext(activeKey, mealNum);
          const res = await GeminiEngine.analyzeImage(apiKey, app.state.models, photoBase64, hint, ctx, { useSearch: photoUseWeb });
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
              fullSugar: TimeUtil.round1(it.fullSugar || 0),
              fullSodium: TimeUtil.round1(it.fullSodium || 0),
              portionKey: def,
              actionCode: it.actionCode || (def === 'yemedim' ? 'avoid' : 'ok'),
              advice: it.advice || (def === 'yemedim' ? 'Yenmedi' : 'Uygun')
            };
          });
          photoDraft = GeminiEngine.applyLocalNoteOverrides(raw, hint);
          photoExtText = `${res.extractionSummary || 'Görsel ayrıştırıldı.'} (${res._model}${res._grounded ? ' • Web' : ''})`;
          photoAdvText = res.adviceSummary || '';
        } catch (err) {
          document.getElementById('afPhotoStatus').innerHTML = `
            <div class="notice err xs mt-8">
              <div>${TimeUtil.escapeHtml(err.message)}</div>
              <button type="button" class="btn btn-xs mt-8" id="afErrQueueBtn">⏳ Fotoğrafı Kuyruğa Al (Sonra İşle)</button>
            </div>
          `;
          document.getElementById('afErrQueueBtn')?.addEventListener('click', () => {
            document.getElementById('afQueueBtn')?.click();
          });
          isBusy = false;
          document.getElementById('afAnalyzeBtn').disabled = false;
          return;
        }
        isBusy = false;
        renderPane();
      };

      const scaleDraftItemGrams = (item, newGrams) => {
        const mult = PORTION_MAP[item.portionKey]?.mult ?? 1;
        const oldFullGrams = Number(item.baseGrams || 100);
        const safeNew = Math.max(5, TimeUtil.round1(newGrams));
        const targetFullGrams = mult > 0 ? safeNew / mult : safeNew;
        const ratio = targetFullGrams / Math.max(1, oldFullGrams);
        item.baseGrams = TimeUtil.round1(targetFullGrams);
        item.fullKcal = TimeUtil.round1(item.fullKcal * ratio);
        item.fullProtein = TimeUtil.round1(item.fullProtein * ratio);
        item.fullCarb = TimeUtil.round1(item.fullCarb * ratio);
        item.fullFat = TimeUtil.round1(item.fullFat * ratio);
        item.fullFiber = TimeUtil.round1(item.fullFiber * ratio);
        item.fullSugar = TimeUtil.round1((item.fullSugar || 0) * ratio);
        item.fullSodium = TimeUtil.round1((item.fullSodium || 0) * ratio);
      };

      body.querySelectorAll('[data-gchip]').forEach(btn => {
        btn.onclick = () => {
          openGramEditorKey = openGramEditorKey === btn.dataset.gchip ? null : btn.dataset.gchip;
          renderPane();
        };
      });
      body.querySelectorAll('[data-pstep]').forEach(btn => {
        btn.onclick = () => {
          const item = photoDraft.find(x => x.tempId === btn.dataset.pid);
          if (!item) return;
          const mult = PORTION_MAP[item.portionKey]?.mult ?? 1;
          scaleDraftItemGrams(item, item.baseGrams * mult + Number(btn.dataset.pstep));
          renderPane();
        };
      });
      body.querySelectorAll('[data-pgram-in]').forEach(inp => {
        inp.onchange = () => {
          const item = photoDraft.find(x => x.tempId === inp.dataset.pgramIn);
          const v = parseFloat(inp.value);
          if (!item || !Number.isFinite(v) || v <= 0) return;
          scaleDraftItemGrams(item, v);
          renderPane();
        };
      });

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
            time: TimeUtil.getIstanbulShortClock(),
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : PORTION_MAP[d.portionKey].label,
            kcal: TimeUtil.round1(d.fullKcal * mult),
            protein: TimeUtil.round1(d.fullProtein * mult),
            carb: TimeUtil.round1(d.fullCarb * mult),
            fat: TimeUtil.round1(d.fullFat * mult),
            fiber: TimeUtil.round1(d.fullFiber * mult),
            sugar: TimeUtil.round1((d.fullSugar || 0) * mult),
            sodium: TimeUtil.round1((d.fullSodium || 0) * mult)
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
      const activeSum = smartItems.reduce((acc, it) => {
        const m = PORTION_MAP[it.portionKey]?.mult ?? 1;
        acc.kcal += (it.fullKcal || 0) * m;
        acc.protein += (it.fullProtein || 0) * m;
        return acc;
      }, { kcal: 0, protein: 0 });

      body.innerHTML = `
        <label class="field-label" style="margin-top:0;">Ne yediğini tek tek ya da cümle olarak yaz</label>
        <textarea id="afSmartIn" rows="3" placeholder="Ne yediğini ve miktarını yaz...">${TimeUtil.escapeHtml(smartInputVal)}</textarea>
        <div class="switch-row" style="padding:8px 0 4px;">
          <span class="xs muted fw-700">🌐 Marka/restoran için web'de ara (ek kota harcar)</span>
          <label class="switch"><input type="checkbox" id="afSmartWebChk" ${smartUseWeb ? 'checked' : ''} /><span class="switch-slider"></span></label>
        </div>
        <button type="button" class="btn btn-accent btn-block mt-4" id="afSmartBtn" ${isBusy ? 'disabled' : ''}>${isBusy ? '⏳ Ayrıştırılıyor...' : '✨ Ayrıştır & Hesapla'}</button>

        <div id="afSmartStatus" class="mt-8">
          ${smartNote ? `<div class="notice ok xs">${TimeUtil.escapeHtml(smartNote)}</div>` : ''}
        </div>

        ${smartItems.length ? `
          <div class="row-between mt-12 mb-8">
            <span class="xs fw-800 muted">Ayrıştırılan Kalemler (${smartItems.length})</span>
            <span class="badge green">Toplam ~${TimeUtil.roundInt(activeSum.kcal)} kcal · ${TimeUtil.fmt(activeSum.protein)}g P</span>
          </div>
          <div class="stack" style="gap:8px;">
            ${smartItems.map((it, idx) => {
              const m = PORTION_MAP[it.portionKey]?.mult ?? 1;
              const excl = m <= 0;
              const curGrams = it.baseGrams ? TimeUtil.round1(it.baseGrams * m) : 0;
              const edKey = `s:${idx}`;
              const isEditingG = openGramEditorKey === edKey && !excl;
              return `
                <div class="card card-tight" style="margin:0;${excl ? 'opacity:0.55;border-style:dashed;' : ''}">
                  <div class="draft-card-head">
                    <div class="draft-card-title">${TimeUtil.escapeHtml(it.name)}</div>
                    <div class="draft-card-meta-row">
                      <div class="xs muted row" style="gap:5px;flex-wrap:wrap;">
                        ${!excl && it.baseGrams ? `<button type="button" class="gram-chip-btn ${isEditingG ? 'active' : ''}" data-sgchip="${edKey}">${TimeUtil.fmt(curGrams)}g ✎</button>` : ''}
                        <strong style="color:var(--accent);">~${TimeUtil.fmt(it.fullKcal * m)} kcal</strong> ·
                        ${TimeUtil.fmt(it.fullProtein * m)}g P · ${TimeUtil.fmt(it.fullCarb * m)}g KH · ${TimeUtil.fmt(it.fullFat * m)}g Y
                      </div>
                      <button type="button" class="icon-circle subtle" data-sm-save="${idx}" title="Kayıtlılara Ekle" style="width:28px;height:28px;font-size:12px;">☆</button>
                    </div>
                  </div>
                  ${isEditingG ? `
                    <div class="gram-stepper">
                      <button type="button" class="btn btn-xs" data-sstep="-25" data-sidx="${idx}">−25</button>
                      <input type="number" step="5" min="5" value="${curGrams}" data-sgram-in="${idx}" />
                      <button type="button" class="btn btn-xs" data-sstep="25" data-sidx="${idx}">+25</button>
                    </div>
                  ` : ''}
                  <div class="portion-grid">
                    ${Object.entries(PORTION_MAP).map(([pk, obj]) => `
                      <button type="button" class="portion-btn ${it.portionKey === pk ? 'selected' : ''}" data-sm-idx="${idx}" data-sm-pk="${pk}">${obj.label}</button>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <button type="button" class="btn btn-accent btn-block btn-pill mt-12" id="afCommitSmartBtn">✓ Seçilenleri Öğüne Ekle</button>
        ` : ''}

        ${smartCandidates.length ? `
          <div class="settings-group-label">Alternatif Varyantlar</div>
          <div class="stack" style="gap:8px;">
            ${smartCandidates.map((c, idx) => `
              <button type="button" class="plan-card" style="margin:0;" data-smart-idx="${idx}">
                <div class="draft-card-head">
                  <div class="draft-card-title">${TimeUtil.escapeHtml(c.name)}</div>
                  <div class="draft-card-meta-row">
                    <span class="xs muted">
                      <span class="macro-inline-k">~${TimeUtil.fmt(c.kcal)} kcal</span> ·
                      <span class="macro-inline-p">${TimeUtil.fmt(c.protein)}g P</span> ·
                      <span class="macro-inline-c">${TimeUtil.fmt(c.carb)}g KH</span> ·
                      <span class="macro-inline-f">${TimeUtil.fmt(c.fat)}g Y</span>
                    </span>
                    <span class="badge">${TimeUtil.escapeHtml(c.portionLabel)}</span>
                  </div>
                </div>
              </button>
            `).join('')}
          </div>
        ` : ''}
      `;

      document.getElementById('afSmartIn').oninput = e => { smartInputVal = e.target.value; };

      document.getElementById('afSmartBtn').onclick = async () => {
        if (isBusy) return;
        const cmd = document.getElementById('afSmartIn').value.trim();
        smartUseWeb = Boolean(document.getElementById('afSmartWebChk')?.checked);
        smartInputVal = cmd;
        if (!cmd) return Toast.show('Önce yediğini yaz');
        const apiKey = (app.state.apiKey || '').trim();
        const st = document.getElementById('afSmartStatus');

        if (!apiKey) {
          smartItems = GeminiEngine.parseLocalSmartItems(cmd);
          smartCandidates = [];
          smartNote = 'Yerel Türkçe besin sözlüğünden ayrıştırıldı (API anahtarı yok).';
          renderPane();
          return;
        }

        isBusy = true;
        document.getElementById('afSmartBtn').disabled = true;
        st.innerHTML = `<div class="shimmer"></div>`;
        try {
          const ctx = app.getMealContext(activeKey, mealNum);
          const res = await GeminiEngine.parseSmartMeal(apiKey, app.state.models, cmd, ctx, { useSearch: smartUseWeb });
          smartItems = (res.items || []).map(it => ({
            name: TimeUtil.toTitleCaseTR(it.name || cmd),
            baseGrams: TimeUtil.round1(it.baseGrams || it.grams || 100),
            portionLabel: it.portionLabel || `${TimeUtil.fmt(it.baseGrams || 100)}g`,
            fullKcal: TimeUtil.round1(it.fullKcal ?? it.kcal ?? 0),
            fullProtein: TimeUtil.round1(it.fullProtein ?? it.protein ?? 0),
            fullCarb: TimeUtil.round1(it.fullCarb ?? it.carb ?? 0),
            fullFat: TimeUtil.round1(it.fullFat ?? it.fat ?? 0),
            fullFiber: TimeUtil.round1(it.fullFiber ?? it.fiber ?? 0),
            fullSugar: TimeUtil.round1(it.fullSugar ?? 0),
            fullSodium: TimeUtil.round1(it.fullSodium ?? 0),
            portionKey: 'tam'
          }));
          smartCandidates = (res.alternatives || []).map(c => ({
            name: TimeUtil.toTitleCaseTR(c.name || cmd),
            grams: c.baseGrams || c.grams ? TimeUtil.round1(c.baseGrams || c.grams) : null,
            portionLabel: c.portionLabel || 'Standart',
            kcal: TimeUtil.round1(c.fullKcal ?? c.kcal ?? 0),
            protein: TimeUtil.round1(c.fullProtein ?? c.protein ?? 0),
            carb: TimeUtil.round1(c.fullCarb ?? c.carb ?? 0),
            fat: TimeUtil.round1(c.fullFat ?? c.fat ?? 0),
            fiber: TimeUtil.round1(c.fullFiber ?? c.fiber ?? 0),
            sugar: TimeUtil.round1(c.fullSugar ?? 0),
            sodium: TimeUtil.round1(c.fullSodium ?? 0)
          }));
          if (!smartItems.length) smartItems = GeminiEngine.parseLocalSmartItems(cmd);
          const badge = res._cached ? '⚡ Önbellekten (0 API)' : `${res._model}${res._grounded ? ' • Web' : ''}`;
          smartNote = `${badge} · ${res.note || 'Porsiyonları ayarlayıp ekleyebilirsin.'}`;
        } catch (err) {
          smartItems = GeminiEngine.parseLocalSmartItems(cmd);
          smartCandidates = [];
          smartNote = `API yanıt vermedi (${err.message}) — yerel ayrıştırma uygulandı.`;
        }
        isBusy = false;
        renderPane();
      };

      const scaleSmartItemGrams = (it, newGrams) => {
        const mult = PORTION_MAP[it.portionKey]?.mult ?? 1;
        const oldFullGrams = Number(it.baseGrams || 100);
        const safeNew = Math.max(5, TimeUtil.round1(newGrams));
        const targetFullGrams = mult > 0 ? safeNew / mult : safeNew;
        const ratio = targetFullGrams / Math.max(1, oldFullGrams);
        it.baseGrams = TimeUtil.round1(targetFullGrams);
        it.fullKcal = TimeUtil.round1(it.fullKcal * ratio);
        it.fullProtein = TimeUtil.round1(it.fullProtein * ratio);
        it.fullCarb = TimeUtil.round1(it.fullCarb * ratio);
        it.fullFat = TimeUtil.round1(it.fullFat * ratio);
        it.fullFiber = TimeUtil.round1(it.fullFiber * ratio);
        it.fullSugar = TimeUtil.round1((it.fullSugar || 0) * ratio);
        it.fullSodium = TimeUtil.round1((it.fullSodium || 0) * ratio);
      };

      body.querySelectorAll('[data-sgchip]').forEach(btn => {
        btn.onclick = () => {
          openGramEditorKey = openGramEditorKey === btn.dataset.sgchip ? null : btn.dataset.sgchip;
          renderPane();
        };
      });
      body.querySelectorAll('[data-sstep]').forEach(btn => {
        btn.onclick = () => {
          const it = smartItems[Number(btn.dataset.sidx)];
          if (!it) return;
          const mult = PORTION_MAP[it.portionKey]?.mult ?? 1;
          scaleSmartItemGrams(it, it.baseGrams * mult + Number(btn.dataset.sstep));
          renderPane();
        };
      });
      body.querySelectorAll('[data-sgram-in]').forEach(inp => {
        inp.onchange = () => {
          const it = smartItems[Number(inp.dataset.sgramIn)];
          const v = parseFloat(inp.value);
          if (!it || !Number.isFinite(v) || v <= 0) return;
          scaleSmartItemGrams(it, v);
          renderPane();
        };
      });

      body.querySelectorAll('[data-sm-pk]').forEach(b => {
        b.onclick = () => {
          const it = smartItems[Number(b.dataset.smIdx)];
          if (!it) return;
          it.portionKey = b.dataset.smPk;
          renderPane();
        };
      });

      body.querySelectorAll('[data-sm-save]').forEach(b => {
        b.onclick = () => {
          const it = smartItems[Number(b.dataset.smSave)];
          if (!it) return;
          const m = PORTION_MAP[it.portionKey]?.mult ?? 1;
          app.addSavedFood({
            name: it.name,
            grams: TimeUtil.round1((it.baseGrams || 100) * Math.max(0.25, m)),
            portionLabel: `${TimeUtil.fmt((it.baseGrams || 100) * Math.max(0.25, m))}g`,
            kcal: TimeUtil.round1(it.fullKcal * Math.max(0.25, m)),
            protein: TimeUtil.round1(it.fullProtein * Math.max(0.25, m)),
            carb: TimeUtil.round1(it.fullCarb * Math.max(0.25, m)),
            fat: TimeUtil.round1(it.fullFat * Math.max(0.25, m)),
            fiber: TimeUtil.round1(it.fullFiber * Math.max(0.25, m)),
            sugar: TimeUtil.round1((it.fullSugar || 0) * Math.max(0.25, m)),
            sodium: TimeUtil.round1((it.fullSodium || 0) * Math.max(0.25, m))
          });
          Toast.show(`"${it.name}" kayıtlılara eklendi`);
        };
      });

      document.getElementById('afCommitSmartBtn')?.addEventListener('click', () => {
        let count = 0;
        smartItems.forEach(it => {
          const m = PORTION_MAP[it.portionKey]?.mult ?? 1;
          if (m <= 0) return;
          const grams = it.baseGrams ? TimeUtil.round1(it.baseGrams * m) : null;
          app.appendFoodToSlot(activeKey, mealNum, {
            id: TimeUtil.uid(),
            name: it.name,
            time: TimeUtil.getIstanbulShortClock(),
            grams,
            portionLabel: grams ? `${TimeUtil.fmt(grams)}g` : PORTION_MAP[it.portionKey].label,
            kcal: TimeUtil.round1(it.fullKcal * m),
            protein: TimeUtil.round1(it.fullProtein * m),
            carb: TimeUtil.round1(it.fullCarb * m),
            fat: TimeUtil.round1(it.fullFat * m),
            fiber: TimeUtil.round1(it.fullFiber * m),
            sugar: TimeUtil.round1((it.fullSugar || 0) * m),
            sodium: TimeUtil.round1((it.fullSodium || 0) * m)
          });
          count++;
        });
        smartItems = [];
        smartInputVal = '';
        ModalManager.close(id);
        Toast.show(`${count} kalem öğüne eklendi`);
      });

      body.querySelectorAll('[data-smart-idx]').forEach(b => {
        b.onclick = () => {
          const c = smartCandidates[Number(b.dataset.smartIdx)];
          if (!c) return;
          app.appendFoodToSlot(activeKey, mealNum, { ...c, id: TimeUtil.uid(), time: TimeUtil.getIstanbulShortClock() });
          ModalManager.close(id);
          Toast.show(`${c.name} eklendi`);
        };
      });
      return;
    }

    // UNIFIED MANUAL TAB (Total Portion OR Per 100g)
    if (activeTab === 'manual') {
      const is100 = manualMode === 'per100';
      const showMicros = Boolean(app.state.uiPrefs?.showExtraMicros);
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
          ${showMicros ? `
            <div class="grid-2">
              <div><label class="field-label">${is100 ? '100g Şeker (g)' : 'Şeker (g)'}</label><input id="mnSugar" type="number" step="0.1" /></div>
              <div><label class="field-label">${is100 ? '100g Sodyum (mg)' : 'Sodyum (mg)'}</label><input id="mnSodium" type="number" step="1" /></div>
            </div>
          ` : ''}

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
          time: TimeUtil.getIstanbulShortClock(),
          grams: Number.isFinite(g) && g > 0 ? TimeUtil.round1(g) : null,
          portionLabel: Number.isFinite(g) && g > 0 ? `${TimeUtil.fmt(g)}g` : 'Tam',
          kcal: TimeUtil.round1((parseFloat(document.getElementById('mnKcal').value) || 0) * ratio),
          protein: TimeUtil.round1((parseFloat(document.getElementById('mnPro').value) || 0) * ratio),
          carb: TimeUtil.round1((parseFloat(document.getElementById('mnCarb').value) || 0) * ratio),
          fat: TimeUtil.round1((parseFloat(document.getElementById('mnFat').value) || 0) * ratio),
          fiber: TimeUtil.round1((parseFloat(document.getElementById('mnFib').value) || 0) * ratio),
          sugar: showMicros ? TimeUtil.round1((parseFloat(document.getElementById('mnSugar').value) || 0) * ratio) : 0,
          sodium: showMicros ? TimeUtil.round1((parseFloat(document.getElementById('mnSodium').value) || 0) * ratio) : 0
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
