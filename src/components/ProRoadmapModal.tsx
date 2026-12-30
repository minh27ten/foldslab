import { useRef } from 'react';
import { ExternalLink, Sparkles, X } from 'lucide-react';
import { APP_VERSION, IS_FULL_EDITION } from '../core/edition';
import { PRO_ROADMAP_ITEMS } from '../core/proRoadmapData';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import {
  PRO_EDITION_MARKER,
  PRO_FEATURES,
  PRO_STUDIO_DB_NAME,
  PRO_STUDIO_TEST_ID,
  getProEditionBanner,
  type ProStudioTabId,
} from '../pro/index';

interface ProRoadmapModalProps {
  open: boolean;
  onClose: () => void;
  onOpenProStudioTab?: (tab: ProStudioTabId) => void;
}

const MODULE_TAB_MAP: Record<string, ProStudioTabId> = {
  '01': 'dual-pdf',
  '02': 'imposition',
  '03': 'data-merge',
  '04': 'campaign',
  '05': 'publish-pack',
};

export function ProRoadmapModal({
  open,
  onClose,
  onOpenProStudioTab,
}: ProRoadmapModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogFocusTrap({
    open,
    dialogRef,
    initialFocusRef: closeBtnRef,
    onClose,
  });

  if (!open) return null;

  const modules = IS_FULL_EDITION ? PRO_FEATURES : PRO_ROADMAP_ITEMS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-roadmap-title"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-2xl max-h-[92vh] bg-white border-4 border-black brutal-shadow-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#FFE600] border-b-4 border-black px-4 py-2.5 flex items-center justify-between gap-4 shrink-0">
          <div>
            <span className="text-[10px] font-bold bg-black text-[#FFE600] px-1.5 py-0.5">
              {IS_FULL_EDITION ? 'PRO ACTIVE' : 'PRO ZINE STUDIO'}
            </span>
            <h2 id="pro-roadmap-title" className="text-base font-bold mt-1">
              {IS_FULL_EDITION ? 'FOLDSLAB PRO ZINE STUDIO' : 'FOLDSLAB PRO FEATURES'}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close Pro Roadmap"
            className="brutal-btn bg-white text-black p-1.5"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3 bg-[#FFF6B3] space-y-2 flex-1 min-h-0 overflow-y-auto">
          {IS_FULL_EDITION ? (
            <div
              data-testid={`${PRO_STUDIO_TEST_ID}-banner`}
              data-pro-marker={PRO_EDITION_MARKER}
              data-pro-db={PRO_STUDIO_DB_NAME}
              className="border-[3px] border-black bg-[#FF2E93] text-black p-2 text-xs font-bold"
            >
              {getProEditionBanner()}
            </div>
          ) : null}

          <p className="text-xs font-bold border-[3px] border-black bg-white p-2">
            {IS_FULL_EDITION
              ? `FoldSlab v${APP_VERSION} Pro Edition. All 5 Pro Zine Studio modules below are active:`
              : `FoldSlab v${APP_VERSION} Mini Edition is 100% free & offline. Upgrade to FoldSlab Full ($4.99 one-time) to unlock all 5 Pro Zine Studio modules:`}
          </p>

          {modules.map((mod) => {
            const tabId = MODULE_TAB_MAP[mod.code];
            return (
              <div
                key={mod.code}
                className="border-[3px] border-black bg-white p-2.5 brutal-shadow-sm flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <div className="bg-black text-[#FFE600] font-bold text-xs px-2 py-0.5 border-2 border-black shrink-0 tabular-nums">
                    {mod.code}
                  </div>
                  <div>
                    <h3 className="text-xs font-bold">{mod.title}</h3>
                    <p className="text-[11px] mt-0.5 leading-snug">{mod.detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`border-2 border-black px-2 py-0.5 text-[10px] font-bold uppercase ${
                      IS_FULL_EDITION && mod.status === 'ready'
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[#FFF6B3] text-black'
                    }`}
                  >
                    {IS_FULL_EDITION ? (mod.status === 'ready' ? 'ACTIVE' : mod.status) : 'PRO'}
                  </span>
                  {IS_FULL_EDITION && onOpenProStudioTab && tabId && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProStudioTab(tabId);
                      }}
                      className="brutal-btn bg-[#FF2E93] bg-pink-focus text-black px-2 py-0.5 text-[10px] font-bold"
                    >
                      OPEN
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white border-t-4 border-black px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {IS_FULL_EDITION && onOpenProStudioTab ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProStudioTab('dual-pdf');
              }}
              className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              LAUNCH PRO ZINE STUDIO
            </button>
          ) : (
            <a
              href="https://minh27ten.itch.io/foldslab"
              target="_blank"
              rel="noopener noreferrer"
              className="brutal-btn bg-pink-focus bg-[#FF2E93] text-black px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              GET PRO ON ITCH.IO
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn bg-[#FFE600] text-black px-4 py-2 text-xs font-bold"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
