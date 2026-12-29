import { ACTIVITY_LEVELS, BODY_TYPES, EATING_PLANS } from './constants.js';
import { TimeUtil } from './time.js';

export const MacroEngine = {
  sumItems(items = []) {
    return items.reduce(
      (acc, it) => {
        acc.kcal = TimeUtil.round1(acc.kcal + Number(it.kcal || 0));
        acc.protein = TimeUtil.round1(acc.protein + Number(it.protein || 0));
        acc.fat = TimeUtil.round1(acc.fat + Number(it.fat || 0));
        acc.carb = TimeUtil.round1(acc.carb + Number(it.carb || 0));
        acc.fiber = TimeUtil.round1(acc.fiber + Number(it.fiber || 0));
        acc.sugar = TimeUtil.round1(acc.sugar + Number(it.sugar || 0));
        acc.sodium = TimeUtil.round1(acc.sodium + Number(it.sodium || 0));
        return acc;
      },
      { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0, sugar: 0, sodium: 0 }
    );
  },

  getDayTotals(dayObj) {
    const bySlot = {};
    const total = { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0, sugar: 0, sodium: 0 };
    let mealsWithItems = 0;

    Object.keys(dayObj?.meals || {}).forEach(k => {
      const items = dayObj.meals[k] || [];
      if (items.length > 0) mealsWithItems++;
      const s = this.sumItems(items);
      bySlot[k] = s;
      total.kcal = TimeUtil.round1(total.kcal + s.kcal);
      total.protein = TimeUtil.round1(total.protein + s.protein);
      total.fat = TimeUtil.round1(total.fat + s.fat);
      total.carb = TimeUtil.round1(total.carb + s.carb);
      total.fiber = TimeUtil.round1(total.fiber + s.fiber);
      total.sugar = TimeUtil.round1(total.sugar + s.sugar);
      total.sodium = TimeUtil.round1(total.sodium + s.sodium);
    });

    const burned = TimeUtil.round1(dayObj?.burnedKcal || 0);
    const waterMl = Math.max(0, Number(dayObj?.waterMl || 0));
    return { bySlot, total, burned, waterMl, mealsWithItems };
  },

  estimateBodyFatPct(profile) {
    const gender = profile.gender === 'female' ? 'female' : 'male';
    const h = Number(profile.heightCm || 170);
    const w = Number(profile.waistCm || 0);
    const n = Number(profile.neckCm || 0);
    const hip = Number(profile.hipCm || 0);

    if (profile.knowsMeasurements && h > 100 && n > 20 && w > n) {
      let bf = 0;
      if (gender === 'male') {
        bf = 86.01 * Math.log10(w - n) - 70.041 * Math.log10(h) + 36.76;
      } else if (hip > 50) {
        bf = 163.205 * Math.log10(w + hip - n) - 97.684 * Math.log10(h) - 78.387;
      }
      if (Number.isFinite(bf) && bf >= 4 && bf <= 60) {
        return { pct: TimeUtil.round1(bf), source: 'measurement', label: 'US Navy' };
      }
    }

    const list = BODY_TYPES[gender] || BODY_TYPES.male;
    const found = list.find(b => b.id === profile.bodyTypeId) || list[3];
    return { pct: found.fatPct, source: 'bodyType', label: found.label, range: found.range };
  },

  calculateBMR(profile) {
    const w = Math.max(30, Number(profile.currentWeightKg || 75));
    const h = Math.max(120, Number(profile.heightCm || 170));
    const a = Math.max(14, Number(profile.age || 25));
    const isFemale = profile.gender === 'female';

    const mifflin = isFemale
      ? 10 * w + 6.25 * h - 5 * a - 161
      : 10 * w + 6.25 * h - 5 * a + 5;

    const { pct } = this.estimateBodyFatPct(profile);
    if (pct > 5 && pct < 55) {
      const leanMassKg = w * (1 - pct / 100);
      const katch = 370 + 21.6 * leanMassKg;
      return Math.round((mifflin + katch) / 2);
    }
    return Math.round(mifflin);
  },

  calculateTDEE(profile) {
    const bmr = this.calculateBMR(profile);
    const act = ACTIVITY_LEVELS.find(a => a.id === profile.activityId) || ACTIVITY_LEVELS[1];
    return { bmr, tdee: Math.round(bmr * act.mult), activityLabel: act.label };
  },

  macrosFromKcal(targetKcal, ratios, fiberPer1000 = 14) {
    const safeKcal = Math.max(900, Number(targetKcal || 1800));
    const pPct = Number(ratios?.protein ?? 30);
    const cPct = Number(ratios?.carb ?? 40);
    const fPct = Number(ratios?.fat ?? 30);
    const sumPct = Math.max(1, pPct + cPct + fPct);

    const minProtein = Math.round((safeKcal * (pPct / sumPct)) / 4);
    const carbTarget = Math.round((safeKcal * (cPct / sumPct)) / 4);
    const fatTarget = Math.round((safeKcal * (fPct / sumPct)) / 9);
    const fiberTarget = Math.max(18, Math.round((safeKcal / 1000) * fiberPer1000));
    return { minProtein, carbTarget, fatTarget, fiberTarget };
  },

  // Dynamic personalized week slider range so large weight goals NEVER clamp to 900 kcal / permanent extreme!
  getWeekSliderBounds(profile) {
    const currentW = Math.max(30, Number(profile.currentWeightKg || 75));
    const targetW = Math.max(30, Number(profile.targetWeightKg || currentW));
    const absDiff = Math.abs(targetW - currentW);
    const { tdee } = this.calculateTDEE(profile);
    const isFemale = profile.gender === 'female';
    const hardFloor = isFemale ? 1200 : 1400;

    if (profile.goalType === 'maintain' || profile.goalType === 'recomp' || absDiff < 0.3) {
      return { minWeeks: 4, maxWeeks: 52, recWeeks: 12, hardFloor, safeFloorWeeks: 4 };
    }

    const isLose = targetW < currentW;
    // Maximum sustainable weekly rate scales smoothly with body weight (~0.8%–1% for loss, ~0.5% for gain)
    const fastWeekly = isLose ? Math.min(1.25, Math.max(0.5, currentW * 0.011)) : Math.min(0.65, Math.max(0.25, currentW * 0.005));
    const idealWeekly = isLose ? Math.min(0.85, Math.max(0.35, currentW * 0.007)) : Math.min(0.4, Math.max(0.2, currentW * 0.003));
    const slowWeekly = isLose ? 0.25 : 0.12;

    // Clamp minWeeks to safeFloorWeeks so EVERY slider tick produces a distinct, real calorie target (never stuck at 1400!)
    const maxDailyDeficit = Math.max(250, tdee - hardFloor);
    const deficitSafeWeeks = isLose ? Math.ceil((absDiff * 7700) / (maxDailyDeficit * 7)) : 2;
    const idealDailyDelta = isLose
      ? Math.max(200, Math.min(tdee * 0.18, (idealWeekly * 7700) / 7, maxDailyDeficit))
      : Math.max(150, Math.min(tdee * 0.12, (idealWeekly * 7700) / 7));
    const idealPctWeeks = Math.ceil((absDiff * 7700) / (idealDailyDelta * 7));

    const minWeeks = isLose
      ? Math.max(2, deficitSafeWeeks, Math.ceil(absDiff / fastWeekly))
      : Math.max(2, Math.ceil(absDiff / fastWeekly));
    const recWeeks = Math.max(minWeeks, idealPctWeeks);
    const maxWeeks = Math.max(recWeeks + 12, Math.ceil(absDiff / slowWeekly));

    return {
      minWeeks: Math.min(160, minWeeks),
      maxWeeks: Math.min(160, maxWeeks),
      recWeeks: Math.min(160, recWeeks),
      hardFloor,
      safeFloorWeeks: Math.min(160, deficitSafeWeeks)
    };
  },

  calculateProgram(profile, plan) {
    const { bmr, tdee } = this.calculateTDEE(profile);
    const currentW = Math.max(30, Number(profile.currentWeightKg || 75));
    const goalType = profile.goalType || (Number(profile.targetWeightKg) > currentW ? 'gain' : (Math.abs(Number(profile.targetWeightKg) - currentW) < 0.3 ? 'maintain' : 'lose'));
    const targetW = (goalType === 'maintain' || goalType === 'recomp') ? currentW : Math.max(30, Number(profile.targetWeightKg || currentW));
    const diffKg = TimeUtil.round1(targetW - currentW);
    const absDiff = Math.abs(diffKg);

    const bounds = this.getWeekSliderBounds({ ...profile, goalType, targetWeightKg: targetW });
    const rawWeeks = Number(profile.timeframeWeeks || bounds.recWeeks);
    const weeks = Math.max(bounds.minWeeks, Math.min(bounds.maxWeeks, Math.round(rawWeeks)));
    const days = weeks * 7;

    let dailyDelta = 0;
    if (goalType === 'recomp') {
      dailyDelta = -Math.round(Math.min(200, tdee * 0.08));
    } else if (goalType === 'maintain' || absDiff < 0.3) {
      dailyDelta = 0;
    } else {
      dailyDelta = (diffKg * 7700) / days;
    }

    const rawTarget = Math.round(tdee + dailyDelta);
    const clampedToFloor = goalType === 'lose' && rawTarget < bounds.hardFloor;
    const targetKcal = Math.max(bounds.hardFloor, Math.min(4800, rawTarget));
    const effectiveDeficit = targetKcal - tdee;
    const deficitPct = tdee > 0 ? (Math.abs(effectiveDeficit) / tdee) * 100 : 0;
    const weeklyKg = TimeUtil.round1((Math.abs(effectiveDeficit) * 7) / 7700);
    const estRealWeeks = absDiff >= 0.3 && weeklyKg > 0.05 ? Math.ceil(absDiff / weeklyKg) : weeks;

    const minKcal = Math.max(bounds.hardFloor - 50, targetKcal - 100);
    const maxKcal = targetKcal + 100;

    const activePlan = EATING_PLANS.find(p => p.id === plan?.id) || EATING_PLANS[0];
    const ratios = plan?.ratios || activePlan.ratios;
    const fiberPer1000 = plan?.fiberPer1000 ?? activePlan.fiberPer1000 ?? 14;
    const macros = this.macrosFromKcal(targetKcal, ratios, fiberPer1000);

    // Proportional personalized safety verdict
    let safety = {
      code: 'ideal',
      badge: 'green',
      icon: '🟢',
      label: 'İdeal',
      title: 'İdeal & Sürdürülebilir',
      message: goalType === 'maintain'
        ? 'Mevcut kilonu koruman için dengeli günlük enerji hedefi.'
        : (goalType === 'recomp'
          ? 'Hafif açık + yüksek proteinle yağ azaltırken kas korumak için ideal.'
          : `Haftada ~${TimeUtil.fmt(weeklyKg)} kg (${Math.round(deficitPct)}% ${goalType === 'lose' ? 'açık' : 'fazla'}) güvenli ve kalıcı bir tempo.`)
    };

    if (goalType === 'lose') {
      if (clampedToFloor || deficitPct > 28 || weeklyKg > Math.max(1.0, currentW * 0.011)) {
        safety = {
          code: 'extreme',
          badge: 'danger',
          icon: '🔴',
          label: 'Agresif',
          title: 'Agresif Tempo — Güvenli Taban Uygulandı',
          message: clampedToFloor
            ? `Seçtiğin süre ${bounds.hardFloor} kcal altına düştü; sağlığın için hedef ${bounds.hardFloor} kcal'de tutuldu (tahmini süre ~${estRealWeeks} hafta).`
            : `TDEE'nin %${Math.round(deficitPct)}'i açık yüksek yorgunluk ve kas kaybı yaratabilir. Süreyi uzatman önerilir.`
        };
      } else if (deficitPct > 21 || weeklyKg > Math.max(0.7, currentW * 0.008)) {
        safety = {
          code: 'fast',
          badge: 'amber',
          icon: '🟡',
          label: 'Hızlı',
          title: 'Hızlı Tempo — Protein & Su Kritik',
          message: `Haftada ~${TimeUtil.fmt(weeklyKg)} kg (%${Math.round(deficitPct)} açık) hızlı bir tempo. Kas korumak için protein hedefine sadık kal.`
        };
      }
    } else if (goalType === 'gain') {
      if (deficitPct > 22 || weeklyKg > 0.65) {
        safety = {
          code: 'extreme',
          badge: 'danger',
          icon: '🔴',
          label: 'Agresif',
          title: 'Çok Hızlı Kilo Artışı',
          message: `TDEE'nin %${Math.round(deficitPct)}'i fazla yağlanmayı artırabilir. Daha temiz kas için %10–15 bandı önerilir.`
        };
      } else if (deficitPct > 15 || weeklyKg > 0.42) {
        safety = {
          code: 'fast',
          badge: 'amber',
          icon: '🟡',
          label: 'Hızlı',
          title: 'Hızlı Hacim (Bulk)',
          message: `Haftada ~${TimeUtil.fmt(weeklyKg)} kg artış için düzenli direnç antrenmanı önerilir.`
        };
      }
    }

    const todayKey = TimeUtil.getEffectiveDateKey(0);
    const finishDateKey = TimeUtil.shiftDateKey(todayKey, estRealWeeks * 7);
    const finishDateLabel = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(`${finishDateKey}T00:00:00Z`));

    const waterTargetMl = Math.round(Math.max(2000, Math.min(4500, currentW * 33)) / 100) * 100;
    const milestones = this.buildMilestones(currentW, targetW);

    return {
      bmr,
      tdee,
      goalType,
      diffKg,
      weeks,
      estRealWeeks,
      days,
      weeklyKg,
      dailyDelta: Math.round(effectiveDeficit),
      deficitPct: Math.round(deficitPct),
      rawTarget,
      clampedToFloor,
      targetKcal,
      minKcal,
      maxKcal,
      bounds,
      finishDateKey,
      finishDateLabel,
      waterTargetMl,
      milestones,
      safety,
      ...macros
    };
  },

  buildMilestones(startW, targetW, stepKg = 5) {
    const s = Number(startW || 0);
    const t = Number(targetW || 0);
    const diff = t - s;
    const abs = Math.abs(diff);
    if (abs < 2) return [];
    const step = abs <= 6 ? 2 : (abs <= 12 ? 3 : stepKg);
    const dir = diff < 0 ? -1 : 1;
    const list = [];
    let cur = s + dir * step;
    let idx = 1;
    while ((dir < 0 && cur > t + 0.5) || (dir > 0 && cur < t - 0.5)) {
      list.push({ index: idx++, kg: TimeUtil.round1(cur), isFinal: false });
      cur += dir * step;
    }
    list.push({ index: idx, kg: TimeUtil.round1(t), isFinal: true });
    return list;
  },

  getTargetMacros(goals) {
    const targetKcal = Number(goals.targetKcal || Math.round((Number(goals.minKcal || 1700) + Number(goals.maxKcal || 1900)) / 2));
    return {
      targetKcal,
      minKcal: Number(goals.minKcal || targetKcal - 100),
      maxKcal: Number(goals.maxKcal || targetKcal + 100),
      proTarget: Number(goals.minProtein || 100),
      carbTarget: Number(goals.carbTarget || Math.round((targetKcal * 0.4) / 4)),
      fatTarget: Number(goals.fatTarget || Math.round((targetKcal * 0.3) / 9)),
      fiberTarget: Number(goals.fiberTarget || Math.max(18, Math.round((targetKcal / 1000) * 14))),
      waterTargetMl: Number(goals.waterTargetMl || 2500)
    };
  },

  getMealTargetForSlot(goals, mealConfig, mealDef) {
    if (!mealConfig?.showPerMealTargets) return null;
    const { targetKcal } = this.getTargetMacros(goals);
    if (mealConfig.targetMode === 'kcal' && Number(mealDef.kcal) > 0) {
      return Math.round(Number(mealDef.kcal));
    }
    const totalPct = Math.max(1, (mealConfig.meals || []).reduce((s, m) => s + Number(m.pct || 0), 0));
    return Math.round(targetKcal * (Number(mealDef.pct || 0) / totalPct));
  },

  getEffectiveBudget(goals, burnedKcal = 0) {
    const base = this.getTargetMacros(goals);
    const bonus = goals.addBurnedToBudget ? Math.max(0, Number(burnedKcal || 0)) : 0;
    return {
      ...base,
      effectiveTarget: Math.round(base.targetKcal + bonus),
      effectiveMin: Math.round(base.minKcal + bonus),
      effectiveMax: Math.round(base.maxKcal + bonus),
      bonus: Math.round(bonus)
    };
  },

  // Symmetric Green / Yellow / Red rule:
  // - Within ±(range/2) of target => GREEN
  // - Between that half-point and [min, max] => YELLOW (amber)
  // - Outside [min, max] => RED (danger)
  classifyKcalBand(kcal, budget) {
    const target = Number(budget.effectiveTarget);
    const min = Number(budget.effectiveMin);
    const max = Number(budget.effectiveMax);
    const halfLow = target - (target - min) / 2;
    const halfHigh = target + (max - target) / 2;

    if (kcal >= halfLow && kcal <= halfHigh) return 'green';
    if (kcal >= min && kcal <= max) return 'amber';
    return 'danger';
  },

  evaluateDayStatus(dateKey, dayObj, todayKey, goals) {
    if (!dayObj) return { calClass: '', text: '' };
    if (dayObj.isException) {
      return {
        calClass: 'indigo',
        bannerClass: 'indigo',
        text: '🛡️ İstisna Günü — Ortalamalara dahil edilmez'
      };
    }
    const { total, burned, mealsWithItems } = this.getDayTotals(dayObj);
    if (total.kcal <= 0) return { calClass: '', text: '' };

    const budget = this.getEffectiveBudget(goals, burned);
    const isTodayIncomplete = dateKey === todayKey && mealsWithItems < 2 && total.kcal < budget.effectiveMin;
    if (isTodayIncomplete) {
      const rem = Math.max(0, budget.effectiveMin - total.kcal);
      return {
        calClass: 'amber',
        bannerClass: 'amber',
        text: `Gün sürüyor • ${budget.effectiveMin} kcal alt sınırına ~${TimeUtil.fmt(rem)} kcal`
      };
    }

    const band = this.classifyKcalBand(total.kcal, budget);
    const proteinOk = total.protein >= budget.proTarget;

    if (band === 'green') {
      return {
        calClass: 'green',
        bannerClass: 'green',
        isHit: true,
        text: proteinOk
          ? `✓ Tam Hedefinde • ~${TimeUtil.fmt(total.kcal)} kcal • ${TimeUtil.fmt(total.protein)}g P`
          : `✓ Kalori Tam Hedefinde • ~${TimeUtil.fmt(total.kcal)} kcal (Protein: ${TimeUtil.fmt(total.protein)}/${budget.proTarget}g)`
      };
    }
    if (band === 'amber') {
      return {
        calClass: 'amber',
        bannerClass: 'amber',
        isHit: true,
        text: `Aralık İçinde (Sınırda) • ~${TimeUtil.fmt(total.kcal)} kcal • ${TimeUtil.fmt(total.protein)}g P`
      };
    }
    return {
      calClass: 'danger',
      bannerClass: total.kcal > budget.effectiveMax ? 'orange' : 'danger',
      text: total.kcal > budget.effectiveMax
        ? `Hedef Üstü (+${TimeUtil.fmt(total.kcal - budget.effectiveMax)} kcal)`
        : `Hedef Altı (-${TimeUtil.fmt(budget.effectiveMin - total.kcal)} kcal)`
    };
  },

  // Time-aware EMA Trend Weight — works cleanly even for BI-WEEKLY weigh-ins!
  computeWeightTrendSeries(entries) {
    if (!entries.length) return [];
    const msDay = 86400000;
    const out = [];
    let trend = entries[0].kg;
    out.push({ ...entries[0], trend: TimeUtil.round1(trend) });

    for (let i = 1; i < entries.length; i++) {
      const prevDt = Date.parse(`${entries[i - 1].dateKey}T00:00:00Z`);
      const curDt = Date.parse(`${entries[i].dateKey}T00:00:00Z`);
      const gapDays = Math.max(1, Math.round((curDt - prevDt) / msDay));
      // Half-life ~10 days: small daily shifts are smoothed, 14-day weigh-ins respond realistically
      const alpha = Math.min(0.75, 1 - Math.exp(-gapDays / 10));
      trend = trend + alpha * (entries[i].kg - trend);
      out.push({ ...entries[i], trend: TimeUtil.round1(trend) });
    }
    return out;
  },

  // Adaptive TDEE estimator — returns a transparent ALL-AT-ONCE checklist so user never hits surprise extra requirements!
  estimateAdaptiveTDEE(state) {
    const entries = Object.entries(state.weights || {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, kg]) => ({ dateKey, kg: Number(kg) }));

    const msDay = 86400000;
    const totalLoggedDaysAll = Object.values(state.days || {}).filter(d => !d.isException && this.getDayTotals(d).total.kcal > 200).length;

    let spanDays = 0;
    let anchor = null;
    let latest = null;
    if (entries.length >= 2) {
      latest = entries[entries.length - 1];
      const latestMs = Date.parse(`${latest.dateKey}T00:00:00Z`);
      for (let i = entries.length - 2; i >= 0; i--) {
        const gap = Math.round((latestMs - Date.parse(`${entries[i].dateKey}T00:00:00Z`)) / msDay);
        if (gap >= 12 && gap <= 60) {
          anchor = entries[i];
          spanDays = gap;
          break;
        }
      }
      if (!anchor) {
        anchor = entries[0];
        spanDays = Math.round((latestMs - Date.parse(`${anchor.dateKey}T00:00:00Z`)) / msDay);
      }
    }

    const loggedInSpan = [];
    if (anchor && latest && spanDays >= 1) {
      for (let k = 0; k <= spanDays; k++) {
        const dk = TimeUtil.shiftDateKey(anchor.dateKey, k);
        const d = state.days[dk];
        if (!d || d.isException) continue;
        const { total } = this.getDayTotals(d);
        if (total.kcal > 200) loggedInSpan.push(total.kcal);
      }
    }

    const minRequiredLogs = Math.max(7, Math.min(10, spanDays >= 12 ? Math.floor(spanDays * 0.55) : 7));
    const hasWeighIns = entries.length >= 2;
    const hasSpan = spanDays >= 12;
    const hasLogs = (hasSpan ? loggedInSpan.length : totalLoggedDaysAll) >= minRequiredLogs;

    const checklist = [
      { ok: hasWeighIns, label: `En az 2 farklı gün tartım (${entries.length}/2)` },
      { ok: hasSpan, label: `İlk ve son tartım arası en az 12 gün (${spanDays}/12 gün)` },
      { ok: hasLogs, label: `Bu aralıkta en az ${minRequiredLogs} gün yemek kaydı (${hasSpan ? loggedInSpan.length : totalLoggedDaysAll}/${minRequiredLogs})` }
    ];

    if (!hasWeighIns || !hasSpan || !hasLogs) {
      return { ready: false, checklist };
    }

    const avgIntake = loggedInSpan.reduce((s, x) => s + x, 0) / loggedInSpan.length;
    const weightChangeKg = latest.kg - anchor.kg;
    const rawTdee = avgIntake - (weightChangeKg * 7700) / spanDays;
    if (!Number.isFinite(rawTdee) || rawTdee < 1000 || rawTdee > 4800) {
      return {
        ready: false,
        checklist,
        note: 'Son ölçümde su dalgalanması yüksek görünüyor; bir sonraki tartımda tekrar hesaplanacak.'
      };
    }

    const estimatedTdee = Math.round(rawTdee);
    const { tdee: formulaTdee } = this.calculateTDEE(state.profile);
    const diff = estimatedTdee - formulaTdee;

    const weighInsInSpan = entries.filter(e => e.dateKey >= anchor.dateKey && e.dateKey <= latest.dateKey).length;
    const coverage = loggedInSpan.length / spanDays;
    const confidence = weighInsInSpan >= 5 && coverage >= 0.8
      ? { level: 'Yüksek', badge: 'green' }
      : (weighInsInSpan >= 3 && coverage >= 0.65
        ? { level: 'Orta', badge: 'amber' }
        : { level: 'Düşük (Seyrek tartım)', badge: 'orange' });

    const curTarget = Number(state.goals.targetKcal || 1800);
    const curDelta = curTarget - formulaTdee;
    const isFemale = state.profile.gender === 'female';
    const hardFloor = isFemale ? 1200 : 1400;
    const suggestedTarget = Math.max(hardFloor, Math.min(4500, Math.round(estimatedTdee + curDelta)));

    return {
      ready: true,
      spanDays,
      loggedDays: loggedInSpan.length,
      weighInsInSpan,
      avgIntake: Math.round(avgIntake),
      weightChangeKg: TimeUtil.round1(weightChangeKg),
      estimatedTdee,
      formulaTdee,
      diff,
      suggestedTarget,
      confidence
    };
  },

  // Weekly Calorie Bank — counts ONLY logged non-exception days (no fake surplus for forgotten days!)
  computeWeeklyBank(state) {
    const todayKey = TimeUtil.getEffectiveDateKey(state.goals.dayCutoffHour || 0);
    const [y, m, d] = todayKey.split('-').map(Number);
    const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Mon=0..Sun=6
    const startOfWeek = TimeUtil.shiftDateKey(todayKey, -dow);

    let budgetSum = 0;
    let consumedSum = 0;
    let loggedDays = 0;
    let remainingDays = 0;

    for (let i = 0; i < 7; i++) {
      const dk = TimeUtil.shiftDateKey(startOfWeek, i);
      const dayObj = state.days[dk];
      const { total, burned } = this.getDayTotals(dayObj);
      const budget = this.getEffectiveBudget(state.goals, burned);
      if (dk < todayKey) {
        if (dayObj && !dayObj.isException && total.kcal > 0) {
          budgetSum += budget.effectiveTarget;
          consumedSum += total.kcal;
          loggedDays++;
        }
      } else {
        remainingDays++;
        if (dk === todayKey && dayObj && !dayObj.isException && total.kcal > 0) {
          // include today's partial only as info, not banked until done
        }
      }
    }

    const bankDelta = Math.round(budgetSum - consumedSum); // positive = saved calories available!
    return { loggedDays, remainingDays, bankDelta, budgetSum: Math.round(budgetSum), consumedSum: Math.round(consumedSum) };
  },

  // Pattern insights (Lose It! style)
  computePatterns(state) {
    const rows = this.collectReportDays(state, 30);
    if (rows.length < 4) return [];

    const insights = [];
    const weekday = [];
    const weekend = [];
    rows.forEach(r => {
      const [y, m, d] = r.dateKey.split('-').map(Number);
      const dayIdx = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      if (dayIdx === 0 || dayIdx === 6) weekend.push(r.total.kcal);
      else weekday.push(r.total.kcal);
    });
    if (weekday.length >= 2 && weekend.length >= 1) {
      const wdAvg = weekday.reduce((s, x) => s + x, 0) / weekday.length;
      const weAvg = weekend.reduce((s, x) => s + x, 0) / weekend.length;
      const diff = Math.round(weAvg - wdAvg);
      if (Math.abs(diff) >= 120) {
        insights.push({
          emoji: diff > 0 ? '📅' : '🎯',
          text: diff > 0
            ? `Hafta sonları hafta içine göre ortalama +${diff} kcal daha fazla alıyorsun.`
            : `Hafta sonları hafta içine göre ${Math.abs(diff)} kcal daha düşük gidiyorsun.`
        });
      }
    }

    const hitDays = rows.filter(r => r.total.kcal >= r.budget.effectiveMin && r.total.kcal <= r.budget.effectiveMax).length;
    const hitPct = Math.round((hitDays / rows.length) * 100);
    insights.push({
      emoji: hitPct >= 70 ? '🟢' : '📊',
      text: `Son ${rows.length} kayıtlı günün ${hitDays}'inde (%${hitPct}) kalori bandını tutturdun.`
    });

    const proHit = rows.filter(r => r.total.protein >= r.budget.proTarget).length;
    if (proHit > 0 || rows.length >= 5) {
      insights.push({
        emoji: '💪',
        text: `Protein hedefini ${rows.length} günün ${proHit}'inde (%${Math.round((proHit / rows.length) * 100)}) tamamladın.`
      });
    }

    const waterDays = rows.filter(r => r.waterMl > 0);
    if (waterDays.length >= 3) {
      const wAvg = waterDays.reduce((s, x) => s + x.waterMl, 0) / waterDays.length;
      insights.push({
        emoji: '💧',
        text: `Su içtiğin günlerde ortalama ${(wAvg / 1000).toFixed(2).replace('.', ',')} L tüketiyorsun.`
      });
    }

    return insights;
  },

  calculateExerciseKcal(met, weightKg, minutes, intensityMult = 1) {
    const w = Math.max(30, Number(weightKg || 75));
    const m = Math.max(1, Number(minutes || 0));
    return Math.round(Number(met || 4) * intensityMult * w * (m / 60));
  },

  calculateStepsKcal(steps, weightKg) {
    const st = Math.max(0, Number(steps || 0));
    const w = Math.max(30, Number(weightKg || 75));
    // Practical average: ~0.04 kcal per step scaled gently by weight around 75kg
    return Math.round(st * 0.04 * (w / 75));
  },

  getFastingStatus(fastingWindow) {
    if (!fastingWindow?.enabled) return null;
    const [sh, sm] = String(fastingWindow.start || '12:00').split(':').map(Number);
    const [eh, em] = String(fastingWindow.end || '20:00').split(':').map(Number);
    const startMin = (sh || 12) * 60 + (sm || 0);
    const endMin = (eh || 20) * 60 + (em || 0);

    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(new Date());
    const nowH = Number(parts.find(p => p.type === 'hour')?.value || 0);
    const nowM = Number(parts.find(p => p.type === 'minute')?.value || 0);
    const nowMin = nowH * 60 + nowM;

    const inWindow = startMin < endMin
      ? (nowMin >= startMin && nowMin < endMin)
      : (nowMin >= startMin || nowMin < endMin);

    let minsLeft = 0;
    if (inWindow) {
      minsLeft = endMin > nowMin ? endMin - nowMin : 1440 - nowMin + endMin;
    } else {
      minsLeft = startMin > nowMin ? startMin - nowMin : 1440 - nowMin + startMin;
    }
    const hh = Math.floor(minsLeft / 60);
    const mm = minsLeft % 60;
    return {
      inWindow,
      label: inWindow ? `Yeme penceresi · ${hh}s ${mm}dk kaldı` : `Oruçta · Açılışa ${hh}s ${mm}dk`
    };
  },

  collectReportDays(state, daysCount) {
    const todayKey = TimeUtil.getEffectiveDateKey(state.goals.dayCutoffHour || 0);
    const rows = [];
    for (let i = daysCount - 1; i >= 0; i--) {
      const dk = TimeUtil.shiftDateKey(todayKey, -i);
      const dObj = state.days[dk];
      if (!dObj || dObj.isException) continue;
      const { total, burned, waterMl, mealsWithItems } = this.getDayTotals(dObj);
      const budget = this.getEffectiveBudget(state.goals, burned);
      const isTodayIncomplete = dk === todayKey && mealsWithItems < 2 && total.kcal < budget.effectiveMin;
      if (total.kcal > 0 && !isTodayIncomplete) {
        rows.push({ dateKey: dk, total, burned, waterMl, budget });
      }
    }
    return rows;
  },

  computeStreak(state) {
    const todayKey = TimeUtil.getEffectiveDateKey(state.goals.dayCutoffHour || 0);
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const dk = TimeUtil.shiftDateKey(todayKey, -i);
      const dObj = state.days[dk];
      if (!dObj) {
        if (i === 0) continue;
        break;
      }
      if (dObj.isException) continue;
      const { total } = this.getDayTotals(dObj);
      if (total.kcal > 0) streak++;
      else if (i > 0) break;
    }
    return streak;
  }
};
