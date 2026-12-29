import { EXERCISE_LIBRARY } from '../core/constants.js';
import { MacroEngine } from '../core/macro.js';
import { TimeUtil } from '../core/time.js';
import { ModalManager } from './modals.js';
import { Toast } from './toast.js';

const CATEGORIES = ['Tümü', 'Kardiyo', 'Güç', 'Spor', 'Esneklik', 'Günlük'];

export function openExerciseModal(app) {
  const { activeKey } = app.ensureActiveDay();
  const id = 'modal_exercise';
  let tab = 'library'; // 'library' | 'steps' | 'manual'
  let search = '';
  let cat = 'Tümü';
  let selectedEx = EXERCISE_LIBRARY[1];
  let duration = 30;
  let intensity = 1.0; // 0.85 | 1.0 | 1.2
  const userWeight = Number(app.state.profile.currentWeightKg || 75);

  const commit = entry => {
    const d = app.ensureDay(activeKey);
    d.exercises.push({ id: TimeUtil.uid(), ...entry });
    d.burnedKcal = TimeUtil.round1(d.exercises.reduce((s, x) => s + Number(x.kcal || 0), 0));
    app.save();
    ModalManager.close(id);
    app.render();
    Toast.show(`+${Math.round(entry.kcal)} kcal egzersiz eklendi`);
  };

  const render = () => {
    ModalManager.open({
      id,
      fullscreen: true,
      html: `
        <div class="sheet-header-colored">
          <div class="row-between">
            <div>
              <div class="fw-900" style="font-size:18px;">🔥 Egzersiz & Aktivite</div>
              <div class="xs muted">Kişisel kilonuz (${TimeUtil.fmt(userWeight)} kg) ve yoğunluk katsayısı (MET) ile hesaplanır</div>
            </div>
            <button type="button" class="icon-circle subtle" id="exCloseBtn">✕</button>
          </div>
          <div class="seg-tabs mt-12">
            <button type="button" class="seg-tab ${tab === 'library' ? 'active' : ''}" data-ex-tab="library">Kütüphane (26)</button>
            <button type="button" class="seg-tab ${tab === 'steps' ? 'active' : ''}" data-ex-tab="steps">Adım</button>
            <button type="button" class="seg-tab ${tab === 'manual' ? 'active' : ''}" data-ex-tab="manual">Manuel</button>
          </div>
        </div>
        <div class="sheet-body-scroll" id="exBody"></div>
      `
    });

    document.getElementById('exCloseBtn').onclick = () => ModalManager.close(id);
    document.querySelectorAll('[data-ex-tab]').forEach(b => {
      b.onclick = () => { tab = b.dataset.exTab; render(); };
    });

    const body = document.getElementById('exBody');
    if (tab === 'library') {
      const q = search.trim().toLocaleLowerCase('tr-TR');
      const favIds = new Set((app.state.favoriteExercises || []));
      const list = EXERCISE_LIBRARY.filter(e =>
        (cat === 'Tümü' || e.cat === cat) &&
        (!q || e.name.toLocaleLowerCase('tr-TR').includes(q) || e.cat.toLocaleLowerCase('tr-TR').includes(q))
      ).sort((a, b) => (favIds.has(b.id) ? 1 : 0) - (favIds.has(a.id) ? 1 : 0));

      const estKcal = MacroEngine.calculateExerciseKcal(selectedEx.met, userWeight, duration, intensity);

      body.innerHTML = `
        <div class="card" style="border-color:var(--orange-border);">
          <div class="row-between mb-8">
            <div>
              <div class="small fw-800">${selectedEx.emoji} ${TimeUtil.escapeHtml(selectedEx.name)}</div>
              <div class="xs muted">MET ${selectedEx.met} · ${TimeUtil.fmt(userWeight)} kg</div>
            </div>
            <div class="fw-900" style="font-size:20px;color:var(--orange);" id="exEstKcal">−${estKcal} kcal</div>
          </div>
          <div class="grid-2">
            <div>
              <label class="field-label" style="margin-top:0;">Süre (dk)</label>
              <input id="exDurIn" type="number" min="1" max="600" value="${duration}" />
            </div>
            <div>
              <label class="field-label" style="margin-top:0;">Yoğunluk</label>
              <div class="seg-tabs" style="padding:2px;">
                ${[[0.85, 'Hafif'], [1.0, 'Orta'], [1.2, 'Sert']].map(([val, lbl]) => `
                  <button type="button" class="seg-tab ${intensity === val ? 'active' : ''}" data-ex-int="${val}" style="padding:7px 2px;font-size:11px;">${lbl}</button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="grid-2 mt-8">
            <button type="button" class="btn btn-sm" id="exFavToggle">${favIds.has(selectedEx.id) ? '★ Favoriden Çıkar' : '☆ Favoriye Al'}</button>
            <button type="button" class="btn btn-orange btn-sm" id="exAddSelected">✓ Aktiviteyi Ekle</button>
          </div>
        </div>

        <input id="exSearchIn" type="text" value="${TimeUtil.escapeHtml(search)}" placeholder="🔍 Egzersiz ara (koşu, ağırlık, futbol, yoga...)" />
        <div class="chip-row mt-8">
          ${CATEGORIES.map(c => `<button type="button" class="chip-btn ${cat === c ? 'active' : ''}" data-ex-cat="${c}">${c}</button>`).join('')}
        </div>

        <div class="stack" style="gap:6px;">
          ${list.map(e => {
            const k30 = MacroEngine.calculateExerciseKcal(e.met, userWeight, 30, 1);
            const active = e.id === selectedEx.id;
            return `
              <button type="button" class="plan-card ${active ? 'active' : ''}" style="margin:0;padding:10px 12px;" data-pick-ex="${e.id}">
                <div class="row-between">
                  <div class="row" style="gap:8px;">
                    <span style="font-size:19px;">${e.emoji}</span>
                    <div>
                      <div class="small fw-800">${favIds.has(e.id) ? '★ ' : ''}${TimeUtil.escapeHtml(e.name)}</div>
                      <div class="xs muted">${e.cat} · 30 dk ≈ ${k30} kcal</div>
                    </div>
                  </div>
                  <span class="xs fw-800" style="color:var(--orange);">MET ${e.met}</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;

      const updateEst = () => {
        const k = MacroEngine.calculateExerciseKcal(selectedEx.met, userWeight, duration, intensity);
        document.getElementById('exEstKcal').textContent = `−${k} kcal`;
      };
      document.getElementById('exDurIn').oninput = e => {
        duration = Math.max(1, parseInt(e.target.value, 10) || 1);
        updateEst();
      };
      body.querySelectorAll('[data-ex-int]').forEach(b => {
        b.onclick = () => {
          intensity = Number(b.dataset.exInt);
          render();
        };
      });
      document.getElementById('exFavToggle').onclick = () => {
        const set = new Set(app.state.favoriteExercises || []);
        if (set.has(selectedEx.id)) set.delete(selectedEx.id);
        else set.add(selectedEx.id);
        app.state.favoriteExercises = [...set];
        app.save();
        render();
      };
      document.getElementById('exAddSelected').onclick = () => {
        const kcal = MacroEngine.calculateExerciseKcal(selectedEx.met, userWeight, duration, intensity);
        commit({ name: selectedEx.name, minutes: duration, kcal });
      };

      const sIn = document.getElementById('exSearchIn');
      sIn.oninput = e => {
        search = e.target.value;
        const pos = sIn.selectionStart;
        render();
        const next = document.getElementById('exSearchIn');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      };
      body.querySelectorAll('[data-ex-cat]').forEach(b => {
        b.onclick = () => { cat = b.dataset.exCat; render(); };
      });
      body.querySelectorAll('[data-pick-ex]').forEach(b => {
        b.onclick = () => {
          selectedEx = EXERCISE_LIBRARY.find(x => x.id === b.dataset.pickEx) || selectedEx;
          render();
        };
      });
      return;
    }

    if (tab === 'steps') {
      body.innerHTML = `
        <div class="card">
          <div class="small fw-800 mb-4">👣 Adım Sayısından Kalori Tahmini</div>
          <div class="xs muted mb-8">Telefonundaki veya saatindeki adım sayısını gir (${TimeUtil.fmt(userWeight)} kg üzerinden hesaplanır).</div>
          <label class="field-label">Adım Sayısı</label>
          <input id="stIn" type="number" step="500" value="8000" placeholder="Örn: 10000" />
          <div class="grid-3 mt-8">
            ${[5000, 8000, 10000].map(n => `<button type="button" class="btn btn-xs" data-qstep="${n}">${n.toLocaleString('tr-TR')}</button>`).join('')}
          </div>
          <div class="notice warn mt-12 fw-800" id="stPrev"></div>
          <button type="button" class="btn btn-orange btn-block btn-pill mt-12" id="stAddBtn">✓ Adımları Ekle</button>
        </div>
      `;
      const upd = () => {
        const s = Math.max(0, parseInt(document.getElementById('stIn').value, 10) || 0);
        const k = MacroEngine.calculateStepsKcal(s, userWeight);
        document.getElementById('stPrev').textContent = `${s.toLocaleString('tr-TR')} adım ≈ ${k} kcal`;
      };
      document.getElementById('stIn').oninput = upd;
      body.querySelectorAll('[data-qstep]').forEach(b => {
        b.onclick = () => { document.getElementById('stIn').value = b.dataset.qstep; upd(); };
      });
      upd();
      document.getElementById('stAddBtn').onclick = () => {
        const steps = Math.max(100, parseInt(document.getElementById('stIn').value, 10) || 0);
        const kcal = MacroEngine.calculateStepsKcal(steps, userWeight);
        commit({ name: 'Günlük Adımlar', steps, minutes: 0, kcal });
      };
      return;
    }

    body.innerHTML = `
      <div class="card">
        <div class="small fw-800 mb-8">Özel Aktivite Girişi</div>
        <label class="field-label">Aktivite Adı</label>
        <input id="mnExName" type="text" placeholder="Örn: Akıllı Saat Egzersizi" />
        <div class="grid-2">
          <div><label class="field-label">Süre (dk)</label><input id="mnExMin" type="number" placeholder="45" /></div>
          <div><label class="field-label">Yakılan (kcal)</label><input id="mnExKcal" type="number" step="1" placeholder="280" /></div>
        </div>
        <button type="button" class="btn btn-orange btn-block btn-pill mt-12" id="mnExSave">🔥 Aktiviteyi Ekle</button>
      </div>
    `;
    document.getElementById('mnExSave').onclick = () => {
      const kcal = parseFloat(document.getElementById('mnExKcal').value);
      if (!Number.isFinite(kcal) || kcal <= 0) return Toast.show('Geçerli kalori gir');
      commit({
        name: document.getElementById('mnExName').value.trim() || 'Egzersiz',
        minutes: parseInt(document.getElementById('mnExMin').value, 10) || 0,
        kcal: TimeUtil.round1(kcal)
      });
    };
  };

  render();
}
