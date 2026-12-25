import { memo } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface QuickStartCardProps {
  onDismiss: () => void;
}

export const QuickStartCard = memo(function QuickStartCard({ onDismiss }: QuickStartCardProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onDismiss();
    }
  };

  return (
    <section
      aria-label="FoldSlab quick start"
      data-testid="quickstart-card"
      onKeyDown={handleKeyDown}
      className="shrink-0 bg-[#FFF6B3] border-b-4 border-black px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[11px] text-black select-none"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 flex-1 leading-snug">
        <span className="inline-flex items-center gap-1 bg-[#FFE600] border-2 border-black px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0">
          <HelpCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>QUICK START</span>
        </span>
        <span><strong>1.</strong> Pick a format or starter zine (left).</span>
        <span><strong>2.</strong> Edit panels P1-P6 &amp; blocks (right).</span>
        <span><strong>3.</strong> Check <strong>3D FOLD</strong> / <strong>LOW-INK</strong>, then export <strong>PNG 300</strong> or <strong>PDF</strong>.</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          data-testid="btn-dismiss-quickstart"
          className="brutal-btn bg-[#FF2E93] bg-pink-focus text-black px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer"
        >
          Got it
        </button>
        <button
          type="button"
          onClick={onDismiss}
          data-testid="btn-dismiss-quickstart-x"
          aria-label="Close quick start"
          className="brutal-btn bg-white text-black p-1 text-[10px] font-bold flex items-center cursor-pointer"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
});
