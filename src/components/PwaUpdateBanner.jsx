import { useEffect, useRef, useState } from 'react';

export function PwaUpdateBanner() {
  const [visible, setVisible] = useState(false);
  const [applying, setApplying] = useState(false);
  const [retry, setRetry] = useState(false);
  const registration = useRef(null);
  const requested = useRef(false);
  const timeout = useRef(null);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const workers = navigator.serviceWorker;
    let previous = workers.controller;
    let replaced = false;
    let closed = false;
    let installing;

    function showReady() {
      if (replaced || (workers.controller && registration.current?.waiting)) setVisible(true);
    }
    function observeInstall() {
      installing?.removeEventListener('statechange', showReady);
      installing = registration.current?.installing;
      installing?.addEventListener('statechange', showReady);
      showReady();
    }
    function controllerChanged() {
      if (previous && workers.controller !== previous) {
        replaced = true;
        if (requested.current) window.location.reload();
        else showReady();
      }
      previous = workers.controller;
    }
    function check() {
      if (document.visibilityState === 'hidden') return;
      showReady();
      registration.current?.update().catch(() => {});
    }
    workers.addEventListener('controllerchange', controllerChanged);
    workers.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache:'none' }).then(reg => {
      if (closed) return;
      registration.current = reg;
      reg.addEventListener('updatefound', observeInstall);
      observeInstall();
      check();
    }).catch(() => {});
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', check);
    const interval = window.setInterval(check, 30 * 60 * 1000);
    return () => {
      closed = true;
      workers.removeEventListener('controllerchange', controllerChanged);
      registration.current?.removeEventListener('updatefound', observeInstall);
      installing?.removeEventListener('statechange', showReady);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      window.removeEventListener('pageshow', check);
      window.clearInterval(interval);
      window.clearTimeout(timeout.current);
    };
  }, []);

  function applyUpdate() {
    const waiting = registration.current?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    requested.current = true;
    setApplying(true);
    waiting.postMessage('APPLY_UPDATE');
    timeout.current = window.setTimeout(() => {
      requested.current = false;
      setApplying(false);
      setRetry(true);
    }, 10000);
  }

  if (!visible) return null;
  return (
    <aside aria-label="앱 업데이트" className="safe-page fixed z-[100] inset-x-0 bottom-0 mx-auto max-w-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400 bg-slate-900 p-3 shadow-2xl">
        <p role="status" className="font-bold text-white">{applying ? '새 버전을 여는 중입니다.' : retry ? '다시 눌러 업데이트해 주세요.' : '새 버전이 준비되었습니다.'}</p>
        <div className="flex gap-2 ml-auto">
          <button disabled={applying} onClick={() => setVisible(false)} className="min-h-11 px-3 rounded-xl bg-slate-700 text-sm text-slate-200">나중에</button>
          <button disabled={applying} onClick={applyUpdate} className="min-h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-sm text-white">지금 업데이트</button>
        </div>
      </div>
    </aside>
  );
}
