import { ACTIVITY_LEVELS, BODY_TYPES, EATING_PLANS, GOAL_TYPES } from '../core/constants.js';
import { MacroEngine } from '../core/macro.js';
import { StorageEngine } from '../core/storage.js';
import { TimeUtil } from '../core/time.js';
import { Toast } from './toast.js';

function renderBodyMeter(level) {
  let html = '<div class="body-meter">';
  for (let i = 1; i <= 8; i++) {
    const cls = i <= level ? (level <= 4 ? 'on' : (level <= 6 ? 'on warn' : 'on high')) : '';
    html += `<i class="${cls}"></i>`;
  }
  return html + '</div>';
}

export function openOnboardingWizard(app, { editMode = false } = {}) {
  const existing = document.getElementById('onboardingOverlay');
  if (existing) existing.remove();

  let step = 1;
  const totalSteps = 4;

  const draftProfile = { ...app.state.profile };
  const draftPlan = {
    ...app.state.plan,
    ratios: { ...app.state.plan.ratios }
  };

  const wrap = document.createElement('div');
  wrap.id = 'onboardingOverlay';
  wrap.className = 'onboarding-wrap';
  document.body.appendChild(wrap);

  const close = () => wrap.remove();

  const collectStep1 = () => {
    const n = document.getElementById('obName')?.value?.trim();
    if (n !== undefined) draftProfile.name = n || 'Kullanıcı';
    const age = parseInt(document.getElementById('obAge')?.value, 10);
    if (Number.isFinite(age)) draftProfile.age = Math.max(14, Math.min(95, age));
    const h = parseFloat(document.getElementById('obHeight')?.value);
    if (Number.isFinite(h)) draftProfile.heightCm = Math.max(120, Math.min(230, h));
    const cw = parseFloat(document.getElementById('obCurW')?.value);
    if (Number.isFinite(cw)) draftProfile.currentWeightKg = TimeUtil.round1(Math.max(30, Math.min(350, cw)));
    const tw = parseFloat(document.getElementById('obTgtW')?.value);
    if (Number.isFinite(tw)) draftProfile.targetWeightKg = TimeUtil.round1(Math.max(30, Math.min(350, tw)));
    if (draftProfile.goalType === 'maintain' || draftProfile.goalType === 'recomp') {
      draftProfile.targetWeightKg = draftProfile.currentWeightKg;
    }
  };

  const renderStep = () => {
    const prog = MacroEngine.calculateProgram(draftProfile, draftPlan);
    const bodyList = BODY_TYPES[draftProfile.gender === 'female' ? 'female' : 'male'];
    const needsTargetWeight = draftProfile.goalType === 'lose' || draftProfile.goalType === 'gain';
    const diffAbs = Math.abs(prog.diffKg);

    let bodyHtml = '';
    if (step === 1) {
      bodyHtml = `
        <div class="fw-900" style="font-size:22px;">Hedefin ne?</div>
        <div class="small muted mt-4 mb-12">Önce amacını seç, kalori ve süreyi sana özel hesaplayalım.</div>

        <div class="grid-2 mb-12">
          ${GOAL_TYPES.map(g => `
            <button type="button" class="body-card ${draftProfile.goalType === g.id ? 'selected' : ''}" data-goal-type="${g.id}" style="padding:10px;">
              <span style="font-size:22px;">${g.emoji}</span>
              <span class="small fw-800">${g.label}</span>
              <span class="xs muted" style="font-size:10px;">${g.desc}</span>
            </button>
          `).join('')}
        </div>

        <label class="field-label">Adın / Hitap (isteğe bağlı)</label>
        <input id="obName" type="text" value="${TimeUtil.escapeHtml(draftProfile.name || '')}" placeholder="Örn: Deniz" />

        <label class="field-label">Cinsiyet</label>
        <div class="grid-2">
          <button type="button" class="choice-card ${draftProfile.gender !== 'female' ? 'selected' : ''}" data-gender="male">
            <span class="fw-800">Erkek</span><span>♂</span>
          </button>
          <button type="button" class="choice-card ${draftProfile.gender === 'female' ? 'selected' : ''}" data-gender="female">
            <span class="fw-800">Kadın</span><span>♀</span>
          </button>
        </div>

        <div class="grid-2">
          <div><label class="field-label">Yaş</label><input id="obAge" type="number" min="14" max="95" value="${draftProfile.age || 25}" /></div>
          <div><label class="field-label">Boy (cm)</label><input id="obHeight" type="number" min="120" max="230" value="${draftProfile.heightCm || 175}" /></div>
        </div>

        <div class="grid-${needsTargetWeight ? '2' : '1'}">
          <div><label class="field-label">Mevcut Kilo (kg)</label><input id="obCurW" type="number" step="0.1" value="${draftProfile.currentWeightKg || 80}" /></div>
          ${needsTargetWeight ? `<div><label class="field-label">Hedef Kilo (kg)</label><input id="obTgtW" type="number" step="0.1" value="${draftProfile.targetWeightKg || 74}" /></div>` : ''}
        </div>
      `;
    } else if (step === 2) {
      bodyHtml = `
        <div class="fw-900" style="font-size:22px;">Vücut yapın & hareket</div>
        <div class="small muted mt-4 mb-12">Ölçülerini bilmiyorsan 8 seviyeden sana en yakın olanı seç.</div>

        <div class="seg-tabs mb-12">
          <button type="button" class="seg-tab ${!draftProfile.knowsMeasurements ? 'active' : ''}" data-meas-mode="body">Tahmini Vücut Tipi (8)</button>
          <button type="button" class="seg-tab ${draftProfile.knowsMeasurements ? 'active' : ''}" data-meas-mode="exact">Ölçülerimi Biliyorum</button>
        </div>

        ${!draftProfile.knowsMeasurements ? `
          <div class="body-grid mb-12">
            ${bodyList.map(b => `
              <button type="button" class="body-card ${draftProfile.bodyTypeId === b.id ? 'selected' : ''}" data-body-type="${b.id}" style="padding:10px 8px;">
                <span class="badge ${draftProfile.bodyTypeId === b.id ? 'green' : ''}" style="font-size:10px;padding:2px 7px;">${b.range}</span>
                ${renderBodyMeter(b.bars)}
                <span class="small fw-800" style="font-size:12.5px;">${b.label}</span>
                <span class="xs muted" style="font-size:10px;">${b.desc}</span>
              </button>
            `).join('')}
          </div>
        ` : `
          <div class="card card-tight">
            <div class="grid-2">
              <div><label class="field-label">Bel Çevresi (cm)</label><input id="obWaist" type="number" step="0.5" value="${draftProfile.waistCm || ''}" placeholder="Örn: 88" /></div>
              <div><label class="field-label">Boyun Çevresi (cm)</label><input id="obNeck" type="number" step="0.5" value="${draftProfile.neckCm || ''}" placeholder="Örn: 39" /></div>
            </div>
            ${draftProfile.gender === 'female' ? `
              <label class="field-label">Kalça Çevresi (cm)</label>
              <input id="obHip" type="number" step="0.5" value="${draftProfile.hipCm || ''}" placeholder="Örn: 98" />
            ` : ''}
            <div class="xs muted mt-8">Tahmini yağ oranı (US Navy): <strong>~%${TimeUtil.fmt(MacroEngine.estimateBodyFatPct(draftProfile).pct)}</strong></div>
          </div>
        `}

        <label class="field-label">Günlük Hareket Seviyesi</label>
        <div class="stack" style="gap:7px;">
          ${ACTIVITY_LEVELS.map(a => `
            <button type="button" class="choice-card ${draftProfile.activityId === a.id ? 'selected' : ''}" data-act="${a.id}">
              <div>
                <div class="small fw-800">${a.label}</div>
                <div class="xs muted">${a.desc}</div>
              </div>
              ${draftProfile.activityId === a.id ? `<span style="color:var(--accent);font-weight:900;">✓</span>` : ''}
            </button>
          `).join('')}
        </div>
      `;
    } else if (step === 3) {
      const b = prog.bounds;
      bodyHtml = `
        <div class="fw-900" style="font-size:22px;">Kişisel tempo & süre</div>
        <div class="small muted mt-4 mb-12">
          ${needsTargetWeight && diffAbs >= 0.3
            ? `${TimeUtil.fmt(draftProfile.currentWeightKg)} kg → <strong>${TimeUtil.fmt(draftProfile.targetWeightKg)} kg</strong> (${prog.diffKg < 0 ? '−' : '+'}${TimeUtil.fmt(diffAbs)} kg) · aralık kilona göre otomatik ayarlandı:`
            : (draftProfile.goalType === 'recomp' ? 'Rekompozisyon için hafif açık ve yüksek protein önerilir.' : 'Mevcut kilonu koruman için dengeli hedef hesaplandı.')}
        </div>

        <div class="card">
          <div class="row-between">
            <div>
              <div class="xs muted fw-700">Hedef Süre</div>
              <div class="fw-900" style="font-size:26px;" id="obWeeksVal">${prog.weeks} hafta</div>
              <div class="xs muted" id="obFinishVal">Tahmini bitiş: ${prog.finishDateLabel}</div>
            </div>
            <span class="badge ${prog.safety.badge}" id="obSafetyBadge">${prog.safety.icon} ${prog.safety.label}</span>
          </div>

          ${needsTargetWeight && diffAbs >= 0.3 ? `
            <input type="range" id="obWeeksSlider" min="${b.minWeeks}" max="${b.maxWeeks}" step="1" value="${prog.weeks}" />
            <div class="row-between xs muted">
              <span>${b.minWeeks} hf</span>
              <button type="button" class="btn btn-xs" id="obRecWeeksBtn">Önerilen: ${b.recWeeks} hf</button>
              <span>${b.maxWeeks} hf</span>
            </div>
          ` : ''}

          <div class="notice ${prog.safety.code === 'ideal' ? 'ok' : (prog.safety.code === 'fast' ? 'warn' : 'err')} mt-12" id="obSafetyBox">
            <div class="fw-800">${prog.safety.icon} ${prog.safety.title}</div>
            <div class="xs mt-4">${prog.safety.message}</div>
          </div>
        </div>

        <div class="card">
          <div class="xs muted fw-700">Günlük Kalori Hedefi</div>
          <div class="fw-900" style="font-size:32px;color:var(--accent);" id="obKcalVal">${prog.targetKcal} <span class="small muted">kcal</span></div>
          <div class="xs muted" id="obMetaVal">TDEE ~${prog.tdee} kcal · ${prog.dailyDelta > 0 ? '+' : ''}${prog.dailyDelta} kcal/gün · ${TimeUtil.fmt(prog.weeklyKg)} kg/hf</div>
          <div class="grid-3 mt-12" style="text-align:center;">
            <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--pro);" id="obProVal">${prog.minProtein}g</div><div class="ws-lbl">Protein</div></div>
            <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--carb);" id="obCarbVal">${prog.carbTarget}g</div><div class="ws-lbl">Karb</div></div>
            <div class="ws-box"><div class="ws-val" style="font-size:15px;color:var(--fat);" id="obFatVal">${prog.fatTarget}g</div><div class="ws-lbl">Yağ</div></div>
          </div>
        </div>

        ${prog.milestones.length > 1 ? `
          <div class="card card-tight">
            <div class="switch-row" style="padding:0;">
              <div>
                <div class="small fw-800">Aşamalı Mini Hedefler (İsteğe Bağlı)</div>
                <div class="xs muted">Büyük hedefi ara kilometre taşlarına böl (${prog.milestones.map(m => `${TimeUtil.fmt(m.kg)}`).join(' → ')} kg)</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="obMilestoneToggle" ${app.state.uiPrefs?.showMilestones ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        ` : ''}
      `;
    } else {
      bodyHtml = `
        <div class="fw-900" style="font-size:22px;">Başlangıç planını seç</div>
        <div class="small muted mt-4 mb-12">Sonradan <strong>Profil → Beslenme Planı</strong> üzerinden değiştirebilir ve oranları ince ayarlayabilirsin.</div>

        <div class="stack" style="gap:8px;">
          ${EATING_PLANS.filter(p => p.id !== 'custom').map(p => {
            const active = draftPlan.id === p.id;
            const m = MacroEngine.macrosFromKcal(prog.targetKcal, p.ratios, p.fiberPer1000);
            return `
              <button type="button" class="plan-card ${active ? 'active' : ''}" style="margin:0;" data-ob-plan="${p.id}">
                <div class="row-between">
                  <div class="row" style="gap:10px;">
                    <span style="font-size:22px;">${p.emoji}</span>
                    <div>
                      <div class="small fw-800">${TimeUtil.escapeHtml(p.name)}</div>
                      <div class="xs muted">${TimeUtil.escapeHtml(p.tagline)}</div>
                    </div>
                  </div>
                  ${active ? `<span class="badge green">Seçili</span>` : ''}
                </div>
                <div class="xs muted mt-4">
                  <span style="color:var(--pro);font-weight:700;">${m.minProtein}g P</span> ·
                  <span style="color:var(--carb);font-weight:700;">${m.carbTarget}g KH</span> ·
                  <span style="color:var(--fat);font-weight:700;">${m.fatTarget}g Y</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    wrap.innerHTML = `
      <div class="onboarding-head">
        <div class="row-between">
          <div class="brand-pill"><span class="brand-dot"></span><span>Adım ${step} / ${totalSteps}</span></div>
          ${editMode ? `<button type="button" class="icon-circle subtle" id="obCancelBtn">✕</button>` : `<button type="button" class="btn btn-xs btn-ghost muted" id="obSkipBtn">Atla</button>`}
        </div>
        <div class="ob-progress-track"><div class="ob-progress-fill" style="width:${(step / totalSteps) * 100}%"></div></div>
      </div>
      <div class="onboarding-body animate-in">${bodyHtml}</div>
      <div class="onboarding-foot">
        ${step > 1 ? `<button type="button" class="btn" id="obBackBtn">← Geri</button>` : ''}
        <button type="button" class="btn btn-accent btn-pill" style="flex:1;" id="obNextBtn">
          ${step === totalSteps ? `✓ Programı Başlat (${prog.targetKcal} kcal)` : 'Devam Et →'}
        </button>
      </div>
    `;

    document.getElementById('obCancelBtn')?.addEventListener('click', close);
    document.getElementById('obSkipBtn')?.addEventListener('click', () => {
      app.state.onboardingCompleted = true;
      app.save();
      close();
      app.render();
    });

    if (step === 1) {
      wrap.querySelectorAll('[data-goal-type]').forEach(btn => {
        btn.onclick = () => {
          collectStep1();
          const gt = btn.dataset.goalType;
          draftProfile.goalType = gt;
          const meta = GOAL_TYPES.find(g => g.id === gt);
          if (gt === 'lose' && draftProfile.targetWeightKg >= draftProfile.currentWeightKg) {
            draftProfile.targetWeightKg = Math.max(40, TimeUtil.round1(draftProfile.currentWeightKg - 6));
          } else if (gt === 'gain' && draftProfile.targetWeightKg <= draftProfile.currentWeightKg) {
            draftProfile.targetWeightKg = TimeUtil.round1(draftProfile.currentWeightKg + (meta?.deltaHint || 4));
          } else if (gt === 'maintain' || gt === 'recomp') {
            draftProfile.targetWeightKg = draftProfile.currentWeightKg;
          }
          // Pre-select high protein for recomp/gain
          if (gt === 'recomp') {
            const hp = EATING_PLANS.find(p => p.id === 'high_protein');
            if (hp) { draftPlan.id = hp.id; draftPlan.ratios = { ...hp.ratios }; }
          }
          renderStep();
        };
      });
      wrap.querySelectorAll('[data-gender]').forEach(btn => {
        btn.onclick = () => {
          collectStep1();
          draftProfile.gender = btn.dataset.gender;
          draftProfile.bodyTypeId = btn.dataset.gender === 'female' ? 'f4' : 'm4';
          renderStep();
        };
      });
    }

    if (step === 2) {
      wrap.querySelectorAll('[data-meas-mode]').forEach(btn => {
        btn.onclick = () => { draftProfile.knowsMeasurements = btn.dataset.measMode === 'exact'; renderStep(); };
      });
      wrap.querySelectorAll('[data-body-type]').forEach(btn => {
        btn.onclick = () => { draftProfile.bodyTypeId = btn.dataset.bodyType; renderStep(); };
      });
      wrap.querySelectorAll('[data-act]').forEach(btn => {
        btn.onclick = () => { draftProfile.activityId = btn.dataset.act; renderStep(); };
      });
      ['obWaist', 'obNeck', 'obHip'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', e => {
          if (id === 'obWaist') draftProfile.waistCm = parseFloat(e.target.value) || null;
          if (id === 'obNeck') draftProfile.neckCm = parseFloat(e.target.value) || null;
          if (id === 'obHip') draftProfile.hipCm = parseFloat(e.target.value) || null;
        });
      });
    }

    if (step === 3) {
      const updatePaceLive = weeks => {
        draftProfile.timeframeWeeks = Number(weeks);
        const pr = MacroEngine.calculateProgram(draftProfile, draftPlan);
        document.getElementById('obWeeksVal').textContent = `${pr.weeks} hafta`;
        document.getElementById('obFinishVal').textContent = `Tahmini bitiş: ${pr.finishDateLabel}`;
        const badge = document.getElementById('obSafetyBadge');
        badge.className = `badge ${pr.safety.badge}`;
        badge.textContent = `${pr.safety.icon} ${pr.safety.label}`;
        const box = document.getElementById('obSafetyBox');
        box.className = `notice ${pr.safety.code === 'ideal' ? 'ok' : (pr.safety.code === 'fast' ? 'warn' : 'err')} mt-12`;
        box.innerHTML = `<div class="fw-800">${pr.safety.icon} ${pr.safety.title}</div><div class="xs mt-4">${pr.safety.message}</div>`;
        document.getElementById('obKcalVal').innerHTML = `${pr.targetKcal} <span class="small muted">kcal</span>`;
        document.getElementById('obMetaVal').textContent = `TDEE ~${pr.tdee} kcal · ${pr.dailyDelta > 0 ? '+' : ''}${pr.dailyDelta} kcal/gün · ${TimeUtil.fmt(pr.weeklyKg)} kg/hf`;
        document.getElementById('obProVal').textContent = `${pr.minProtein}g`;
        document.getElementById('obCarbVal').textContent = `${pr.carbTarget}g`;
        document.getElementById('obFatVal').textContent = `${pr.fatTarget}g`;
      };

      const sl = document.getElementById('obWeeksSlider');
      if (sl) sl.oninput = e => updatePaceLive(e.target.value);
      const rb = document.getElementById('obRecWeeksBtn');
      if (rb) {
        rb.onclick = () => {
          const rec = MacroEngine.calculateProgram(draftProfile, draftPlan).bounds.recWeeks;
          document.getElementById('obWeeksSlider').value = rec;
          updatePaceLive(rec);
        };
      }
      const mt = document.getElementById('obMilestoneToggle');
      if (mt) {
        mt.onchange = () => {
          app.state.uiPrefs.showMilestones = mt.checked;
        };
      }
    }

    if (step === 4) {
      wrap.querySelectorAll('[data-ob-plan]').forEach(btn => {
        btn.onclick = () => {
          const meta = EATING_PLANS.find(p => p.id === btn.dataset.obPlan);
          if (!meta) return;
          draftPlan.id = meta.id;
          draftPlan.ratios = { ...meta.ratios };
          draftPlan.fiberPer1000 = meta.fiberPer1000;
          draftPlan.fastingWindow = {
            ...(draftPlan.fastingWindow || { start: '12:00', end: '20:00' }),
            enabled: meta.id === 'intermittent'
          };
          renderStep();
        };
      });
    }

    document.getElementById('obBackBtn')?.addEventListener('click', () => {
      if (step === 1) collectStep1();
      step = Math.max(1, step - 1);
      renderStep();
    });

    document.getElementById('obNextBtn').onclick = () => {
      if (step === 1) collectStep1();
      if (step < totalSteps) {
        if (step === 1) {
          const b = MacroEngine.getWeekSliderBounds(draftProfile);
          if (draftProfile.timeframeWeeks < b.minWeeks || draftProfile.timeframeWeeks > b.maxWeeks) {
            draftProfile.timeframeWeeks = b.recWeeks;
          }
        }
        step++;
        renderStep();
        return;
      }

      const finalProg = MacroEngine.calculateProgram(draftProfile, draftPlan);
      draftProfile.timeframeWeeks = finalProg.weeks;
      if (!editMode || !Object.keys(app.state.weights).length) {
        draftProfile.startWeightKg = draftProfile.currentWeightKg;
      }

      app.state.profile = { ...draftProfile };
      app.state.plan = { ...draftPlan };
      app.state.goals = {
        ...app.state.goals,
        targetKcal: finalProg.targetKcal,
        minKcal: finalProg.minKcal,
        maxKcal: finalProg.maxKcal,
        minProtein: finalProg.minProtein,
        carbTarget: finalProg.carbTarget,
        fatTarget: finalProg.fatTarget,
        fiberTarget: finalProg.fiberTarget,
        waterTargetMl: finalProg.waterTargetMl
      };
      // Automatically keep fixed meal kcal targets aligned with the new daily goal
      StorageEngine.syncMealKcalTargets(app.state, finalProg.targetKcal);
      if (!editMode) {
        const todayKey = TimeUtil.getEffectiveDateKey(app.state.goals.dayCutoffHour || 0);
        if (!app.state.weights[todayKey]) {
          app.state.weights[todayKey] = TimeUtil.round1(draftProfile.currentWeightKg);
        }
      }
      app.state.onboardingCompleted = true;
      app.save();
      close();
      app.render();
      Toast.show(`Hedef güncellendi: ${finalProg.targetKcal} kcal/gün`);
    };
  };

  renderStep();
}
