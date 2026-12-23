/* ===================== Instalace do zarizeni, beh bez internetu, aktualizace ===================== */
(() => {
  const web = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!web || !('serviceWorker' in navigator)) return; // stazeny espark.html funguje dal jako obycejny soubor

  /* --- tlacitko Nainstalovat: prohlizec ohlasi, ze aplikace jde nainstalovat a jeste neni --- */
  let offer = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('inst').hidden = false });
  addEventListener('appinstalled', () => { offer = null; $('inst').hidden = true });
  $('inst').onclick = async () => {
    if (!offer) return;
    const o = offer; offer = null; $('inst').hidden = true; // nabidku jde pouzit jen jednou, prohlizec pripadne posle novou
    await o.prompt();
  };

  /* --- v nainstalovane aplikaci pozadat, aby prohlizec nemazal ulozene vytvory pri nedostatku mista --- */
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => { });

  /* --- aktualizace --- */
  let next = null, reloading = false;
  const ready = w => { next = w; $('upd').hidden = false };
  $('upd-go').onclick = () => {
    if (busy) { $('upd-t').textContent = 'Počkejte, až se dokončí nahrávání do desky.'; return }
    if (!next) return;
    reloading = true; $('upd-go').disabled = true;
    if (next.state === 'activated') location.reload(); // uz ji zapnulo jine okno
    else next.postMessage('aktualizovat');
  };
  $('upd-no').onclick = () => { $('upd').hidden = true };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload() });

  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w) });
    });
    // telefon drzi aplikaci otevrenou i nekolik dni, proto kontrola i pri navratu do ni
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 3600e3) { last = Date.now(); reg.update().catch(() => { }) }
    });
  }).catch(e => console.warn('Service worker se nepodařilo zapnout:', e));
})();
