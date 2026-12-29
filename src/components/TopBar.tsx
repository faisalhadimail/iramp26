import React from 'react';

interface TopBarProps {
  onNavigate: (sectionId: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onNavigate }) => {
  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-6">
      {/* Zone 1: Single clean wordmark */}
      <a
        href="#peta-jangkauan"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('peta-jangkauan');
        }}
        className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 rounded-md"
      >
        <span
          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#9C0000] text-white shrink-0"
          aria-hidden="true"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path
              d="m12 2 8.5 4.8v9.7L12 21.3 3.5 16.5V6.8L12 2Z"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="m3.8 7 8.2 4.7L20.3 7M12 11.7V21"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="11.7" r="2.2" fill="currentColor" />
          </svg>
        </span>
        <span className="font-display">IRA Coverage</span>
      </a>

      {/* Zone 2: Concise single-line navigation links (desktop/tablet; mobile uses bottom nav) */}
      <nav
        className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        aria-label="Navigasi utama"
      >
        <a
          href="#peta-jangkauan"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('peta-jangkauan');
          }}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Peta Jangkauan
        </a>
        <a
          href="#cek-lokasi"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('cek-lokasi');
          }}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Cek Lokasi
        </a>
        <a
          href="#paket-ira"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('paket-ira');
          }}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Paket IRA
        </a>
        <a
          href="#cara-daftar"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('cara-daftar');
          }}
          className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Cara Daftar
        </a>
      </nav>
    </header>
  );
};
