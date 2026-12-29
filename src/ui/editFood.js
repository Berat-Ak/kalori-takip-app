import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

export function openEditFoodModal(app, dayKey, mealNum, itemId) {
  const list = app.state.days[dayKey]?.meals?.[mealNum];
  const item = list?.find(x => x.id === itemId);
  if (!item) return;

  const base = {
    grams: Number(item.grams || 0),
    kcal: Number(item.kcal || 0),
    protein: Number(item.protein || 0),
    carb: Number(item.carb || 0),
    fat: Number(item.fat || 0),
    fiber: Number(item.fiber || 0),
    sugar: Number(item.sugar || 0),
    sodium: Number(item.sodium || 0)
  };
  const showMicros = Boolean(app.state.uiPrefs?.showExtraMicros);
  const id = 'modal_edit_food';
  const todayKey = TimeUtil.getEffectiveDateKey(app.state.goals.dayCutoffHour || 0);
  const meals = app.state.mealConfig.meals || [];

  ModalManager.open({
    id,
    html: `
      <div class="sheet-handle"></div>
      <div class="row-between mb-8">
        <div class="section-title" style="font-size:17px;">Öğün Kalemini Düzenle</div>
        <button type="button" class="icon-circle subtle" id="efClose">✕</button>
      </div>

      <label class="field-label">Yiyecek Adı</label>
      <input id="efName" type="text" value="${TimeUtil.escapeHtml(TimeUtil.toTitleCaseTR(item.name || ''))}" />

      <div class="grid-3">
        <div>
          <label class="field-label">Gramaj (g)</label>
          <input id="efGrams" type="number" step="0.1" value="${item.grams ?? ''}" placeholder="150" />
        </div>
        <div>
          <label class="field-label">Saat</label>
          <input id="efTime" type="time" value="${item.time || TimeUtil.getIstanbulShortClock()}" />
        </div>
        <div>
          <label class="field-label">Öğün</label>
          <select id="efSlot">
            ${meals.map(m => `<option value="${m.slot}" ${mealNum === m.slot ? 'selected' : ''}>${TimeUtil.escapeHtml(m.name)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="row-between mt-8">
        <span class="xs muted fw-700">Makrolar (elle düzenlenebilir)</span>
        <label class="xs row" style="gap:4px;cursor:pointer;">
          <input type="checkbox" id="efAutoScale" checked style="width:auto;" /> Gramajla orantıla
        </label>
      </div>

      <div class="grid-2">
        <div><label class="field-label">Kalori (kcal)</label><input id="efKcal" type="number" step="0.1" value="${TimeUtil.round1(item.kcal || 0)}" /></div>
        <div><label class="field-label">Protein (g)</label><input id="efPro" type="number" step="0.1" value="${TimeUtil.round1(item.protein || 0)}" /></div>
      </div>
      <div class="grid-3">
        <div><label class="field-label">Karb (g)</label><input id="efCarb" type="number" step="0.1" value="${TimeUtil.round1(item.carb || 0)}" /></div>
        <div><label class="field-label">Yağ (g)</label><input id="efFat" type="number" step="0.1" value="${TimeUtil.round1(item.fat || 0)}" /></div>
        <div><label class="field-label">Lif (g)</label><input id="efFiber" type="number" step="0.1" value="${TimeUtil.round1(item.fiber || 0)}" /></div>
      </div>
      ${showMicros ? `
        <div class="grid-2">
          <div><label class="field-label">Şeker (g)</label><input id="efSugar" type="number" step="0.1" value="${TimeUtil.round1(item.sugar || 0)}" /></div>
          <div><label class="field-label">Sodyum (mg)</label><input id="efSodium" type="number" step="1" value="${TimeUtil.round1(item.sodium || 0)}" /></div>
        </div>
      ` : ''}

      <div class="grid-2 mt-12">
        <button type="button" class="btn" id="efMoveYest">↶ Düne Taşı</button>
        <button type="button" class="btn" id="efCopyToday">📋 ${dayKey === todayKey ? 'Çoğalt' : 'Bugüne Kopyala'}</button>
      </div>
      <button type="button" class="btn btn-accent btn-block btn-pill mt-8" id="efSave">✓ Kaydet</button>
    `
  });

  document.getElementById('efClose').onclick = () => ModalManager.close(id);

  document.getElementById('efGrams').oninput = () => {
    if (!document.getElementById('efAutoScale').checked || base.grams <= 0) return;
    const ng = parseFloat(document.getElementById('efGrams').value);
    if (!Number.isFinite(ng) || ng <= 0) return;
    const r = ng / base.grams;
    document.getElementById('efKcal').value = TimeUtil.round1(base.kcal * r);
    document.getElementById('efPro').value = TimeUtil.round1(base.protein * r);
    document.getElementById('efCarb').value = TimeUtil.round1(base.carb * r);
    document.getElementById('efFat').value = TimeUtil.round1(base.fat * r);
    document.getElementById('efFiber').value = TimeUtil.round1(base.fiber * r);
    if (showMicros) {
      document.getElementById('efSugar').value = TimeUtil.round1(base.sugar * r);
      document.getElementById('efSodium').value = TimeUtil.round1(base.sodium * r);
    }
  };

  document.getElementById('efSave').onclick = () => {
    const idx = list.findIndex(x => x.id === itemId);
    if (idx === -1) return;
    const gramsVal = parseFloat(document.getElementById('efGrams').value);
    const targetSlot = Number(document.getElementById('efSlot').value) || mealNum;
    const updated = {
      ...list[idx],
      name: TimeUtil.toTitleCaseTR(document.getElementById('efName').value.trim() || list[idx].name),
      time: document.getElementById('efTime').value || list[idx].time || TimeUtil.getIstanbulShortClock(),
      grams: Number.isFinite(gramsVal) && gramsVal > 0 ? TimeUtil.round1(gramsVal) : null,
      portionLabel: Number.isFinite(gramsVal) && gramsVal > 0 ? `${TimeUtil.fmt(gramsVal)}g` : (list[idx].portionLabel || 'Tam'),
      kcal: TimeUtil.round1(parseFloat(document.getElementById('efKcal').value) || 0),
      protein: TimeUtil.round1(parseFloat(document.getElementById('efPro').value) || 0),
      carb: TimeUtil.round1(parseFloat(document.getElementById('efCarb').value) || 0),
      fat: TimeUtil.round1(parseFloat(document.getElementById('efFat').value) || 0),
      fiber: TimeUtil.round1(parseFloat(document.getElementById('efFiber').value) || 0),
      sugar: showMicros ? TimeUtil.round1(parseFloat(document.getElementById('efSugar').value) || 0) : TimeUtil.round1(list[idx].sugar || 0),
      sodium: showMicros ? TimeUtil.round1(parseFloat(document.getElementById('efSodium').value) || 0) : TimeUtil.round1(list[idx].sodium || 0)
    };
    if (targetSlot === mealNum) list[idx] = updated;
    else {
      list.splice(idx, 1);
      app.ensureDay(dayKey).meals[targetSlot].push(updated);
    }
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show('Kayıt güncellendi');
  };

  document.getElementById('efMoveYest').onclick = () => {
    const idx = list.findIndex(x => x.id === itemId);
    if (idx === -1) return;
    const [moved] = list.splice(idx, 1);
    const prevKey = TimeUtil.shiftDateKey(dayKey, -1);
    app.ensureDay(prevKey).meals[mealNum].push(moved);
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show(`"${moved.name}" düne taşındı`);
  };

  document.getElementById('efCopyToday').onclick = () => {
    const targetDay = app.ensureDay(todayKey);
    targetDay.meals[mealNum].push({ ...item, id: TimeUtil.uid(), time: TimeUtil.getIstanbulShortClock() });
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show(dayKey === todayKey ? 'Kayıt çoğaltıldı' : 'Bugüne kopyalandı');
  };
}
