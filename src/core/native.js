import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LocalNotifications } from '@capacitor/local-notifications';

export const NativeBridge = {
  isNative() {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  },

  async syncStatusBar(resolvedTheme) {
    const isDark = resolvedTheme === 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#121212' : '#F4F5F2');

    if (!this.isNative()) return;
    try {
      await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
      await StatusBar.setBackgroundColor({ color: isDark ? '#121212' : '#F4F5F2' });
    } catch {}
  },

  bindBackButton(handler) {
    if (!this.isNative()) return;
    try {
      CapApp.addListener('backButton', ({ canGoBack }) => {
        const consumed = handler();
        if (!consumed) {
          if (canGoBack) window.history.back();
          else CapApp.minimizeApp();
        }
      });
    } catch {}
  },

  async exportJsonFile(filename, content) {
    if (this.isNative()) {
      const res = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8
      });
      await Share.share({
        title: 'Makro Takip Yedeği',
        text: 'Makro Takip JSON yedek dosyası',
        url: res.uri,
        dialogTitle: 'Yedeği Kaydet veya Paylaş'
      });
      return 'shared';
    }

    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  },

  parseHHMM(hhmm, fallbackH = 12, fallbackM = 0) {
    const [h, m] = String(hhmm || '').split(':').map(Number);
    return {
      hour: Number.isFinite(h) && h >= 0 && h <= 23 ? h : fallbackH,
      minute: Number.isFinite(m) && m >= 0 && m <= 59 ? m : fallbackM
    };
  },

  async syncNotifications(cfg) {
    if (!this.isNative()) {
      return { ok: false, reason: 'Bildirimler yalnızca mobil APK içinde planlanır.' };
    }
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications?.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
      }
      if (!cfg?.enabled) return { ok: true, count: 0 };

      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') {
        return { ok: false, reason: 'Bildirim izni verilmedi.' };
      }

      const list = [];
      if (cfg.meal1Time) {
        const { hour, minute } = this.parseHHMM(cfg.meal1Time, 12, 30);
        list.push({
          id: 101,
          title: 'Öğün 1 Zamanı',
          body: 'Öğününü kaydetmeyi unutma — makro hedefine ne kadar kaldığını kontrol et.',
          schedule: { on: { hour, minute }, allowWhileIdle: true }
        });
      }
      if (cfg.meal2Time) {
        const { hour, minute } = this.parseHHMM(cfg.meal2Time, 19, 0);
        list.push({
          id: 102,
          title: 'Öğün 2 Zamanı',
          body: 'Günün kalan kalori ve protein bütçesine göre öğününü ekle.',
          schedule: { on: { hour, minute }, allowWhileIdle: true }
        });
      }
      if (cfg.waterReminder) {
        list.push({
          id: 103,
          title: 'Su Hatırlatıcısı 💧',
          body: 'Bir bardak su iç ve günlüğüne ekle!',
          schedule: { on: { hour: 15, minute: 30 }, allowWhileIdle: true }
        });
        list.push({
          id: 104,
          title: 'Su Hatırlatıcısı 💧',
          body: 'Günlük su hedefine yaklaşmak için bir bardak daha.',
          schedule: { on: { hour: 18, minute: 30 }, allowWhileIdle: true }
        });
      }
      if (cfg.weighInWeekly) {
        list.push({
          id: 105,
          title: 'Haftalık Tartım Günü ⚖️',
          body: 'Profil sekmesinden güncel kilonu girip trendini takip et.',
          schedule: { on: { weekday: 2, hour: 8, minute: 30 }, allowWhileIdle: true }
        });
      }

      if (list.length) {
        await LocalNotifications.schedule({ notifications: list });
      }
      return { ok: true, count: list.length };
    } catch (err) {
      return { ok: false, reason: err?.message || 'Bildirim planlanamadı.' };
    }
  }
};
