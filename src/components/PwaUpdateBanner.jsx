import { useEffect, useState } from 'react';

const UPDATE_EVENT = 'chess-app-update-ready';
const DISMISSED_KEY = 'chess-classroom-dismissed-update';

function dismissedUpdate() {
  try { return sessionStorage.getItem(DISMISSED_KEY); } catch { return ''; }
}

function dismissUpdate(asset) {
  try { sessionStorage.setItem(DISMISSED_KEY, asset); } catch { /* 비공개 모드에서도 알림 닫기는 동작합니다. */ }
}

export function PwaUpdateBanner() {
  const [asset, setAsset] = useState(() => window.__CHESS_UPDATE_READY__ ?? '');

  useEffect(() => {
    const handleUpdate = event => setAsset(event.detail?.asset ?? 'new-version');
    window.addEventListener(UPDATE_EVENT, handleUpdate);
    return () => window.removeEventListener(UPDATE_EVENT, handleUpdate);
  }, []);

  if (!asset || dismissedUpdate() === asset) return null;

  return (
    <aside className="update-banner fixed z-[100] left-3 right-3 bottom-3 mx-auto max-w-xl rounded-2xl border border-sky-400 bg-slate-900/95 p-3 shadow-2xl backdrop-blur" role="status" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold text-white">새 버전이 준비되었습니다.</p>
          <p className="text-xs text-slate-300 mt-1">진행 중인 게임은 자동 저장한 뒤 업데이트할 수 있습니다.</p>
        </div>
        <div className="flex gap-2 ml-auto">
          <button
            onClick={() => {
              dismissUpdate(asset);
              setAsset('');
            }}
            className="min-h-11 px-3 rounded-xl bg-slate-700 text-sm text-slate-200"
          >
            나중에
          </button>
          <button onClick={() => window.location.reload()} className="min-h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-sm text-white">
            지금 업데이트
          </button>
        </div>
      </div>
    </aside>
  );
}
