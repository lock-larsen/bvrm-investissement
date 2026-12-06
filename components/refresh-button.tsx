'use client';

import { RefreshCw } from 'lucide-react';

export function RefreshButton({ refreshing, onClick, label }: { refreshing: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      className="flex cursor-pointer items-center justify-center rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0a2f5c] transition-colors duration-150 hover:bg-[#f6f9fc] focus-ring disabled:cursor-not-allowed disabled:opacity-50"
      aria-label={label}
      title={label}
      disabled={refreshing}
      onClick={onClick}
    >
      <RefreshCw size={16} className={refreshing ? 'animate-spin' : undefined} />
    </button>
  );
}
