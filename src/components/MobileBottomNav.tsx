import React from 'react';
import { ClipboardCheck, Map, MapPin, Wifi } from 'lucide-react';

export type NavSectionId = 'peta-jangkauan' | 'cek-lokasi' | 'paket-ira' | 'cara-daftar';

interface MobileBottomNavProps {
  activeSection: NavSectionId;
  onNavigate: (sectionId: NavSectionId) => void;
}

const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'peta-jangkauan', label: 'Peta', Icon: Map },
  { id: 'cek-lokasi', label: 'Cek Lokasi', Icon: MapPin },
  { id: 'paket-ira', label: 'Paket', Icon: Wifi },
  { id: 'cara-daftar', label: 'Daftar', Icon: ClipboardCheck },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onNavigate,
}) => {
  return (
    <nav
      aria-label="Navigasi bawah mobile"
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
    >
      <div className="grid grid-cols-4 h-16">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive ? 'text-[#9C0000] font-semibold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 inset-x-5 h-0.5 rounded-b-full bg-[#9C0000]"
                  aria-hidden="true"
                />
              )}
              <Icon className="w-5 h-5 shrink-0" aria-hidden={true} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
