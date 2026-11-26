import React from 'react';
import {
  Calendar,
  Download,
  RefreshCw,
} from 'lucide-react';
import { LecturaData } from '../types';

interface HeaderProps {
  lectura: LecturaData;
  activeFileName?: string;
  totalFilteredTurnos: number;
  totalRawTurnos: number;
  onOpenUpload?: () => void;
  onDownloadTemplate?: () => void;
  onOpenExport: () => void;
  isCustomFile?: boolean;
  onOpenFirebase?: () => void;
  lastFirebaseSync?: string | null;
  isLocalMemoryLoaded?: boolean;
  onRefreshGoogleSheet: () => void;
  isFetchingGoogleSheet: boolean;
  onOpenGoogleSheetsModal?: () => void;
  onOpenSpreadsheet?: () => void;
  lastGoogleSheetSync?: string | null;
  isAdminAuthenticated?: boolean;
  onLockAdmin?: () => void;
  activeTab: 'calendarios' | 'totales';
  onSelectTab: (tab: 'calendarios' | 'totales') => void;
}

export const Header: React.FC<HeaderProps> = ({
  lectura,
  onOpenExport,
  onRefreshGoogleSheet,
  isFetchingGoogleSheet,
  activeTab,
  onSelectTab,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr_auto] lg:grid-cols-[1fr_auto_1fr] items-center gap-3 lg:gap-4">
          
          {/* Left: Brand Icon (desktop/tablet) */}
          <div className="hidden md:flex items-center justify-self-start">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
              <Calendar className="w-6 h-6" />
            </div>
          </div>

          {/* Center: Board Switcher + Developer Credit & Date */}
          <div className="flex flex-col items-center justify-self-center text-center">
            <div className="flex items-center justify-center gap-3">
              <div className="md:hidden w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <nav aria-label="Tableros" className="flex items-center justify-center gap-3 sm:gap-4 flex-wrap">
                <button
                  id="tab-calendarios"
                  type="button"
                  onClick={() => onSelectTab('calendarios')}
                  className={`text-xl tracking-tight transition-all cursor-pointer pb-0.5 ${
                    activeTab === 'calendarios'
                      ? 'font-bold text-slate-900 underline decoration-emerald-600 decoration-2 underline-offset-4'
                      : 'font-semibold text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Calendarios
                </button>
                <span className="text-slate-300 select-none text-lg font-light" aria-hidden="true">/</span>
                <button
                  id="tab-totales"
                  type="button"
                  onClick={() => onSelectTab('totales')}
                  className={`text-xl tracking-tight transition-all cursor-pointer pb-0.5 ${
                    activeTab === 'totales'
                      ? 'font-bold text-slate-900 underline decoration-emerald-600 decoration-2 underline-offset-4'
                      : 'font-semibold text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Totales
                </button>
              </nav>
            </div>

            <div className="flex items-center justify-center gap-2.5 text-xs mt-1 flex-wrap">
              <span className="inline-flex items-center text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200 shadow-2xs">
                Desarrollado por Ing. Walter Casarino
              </span>
              <strong className="text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded font-mono font-bold border border-emerald-200">
                {lectura.fechaOriginal}
              </strong>
            </div>
          </div>

          {/* Right: Action Buttons */}
          <div className="flex items-center justify-center md:justify-self-end gap-2 flex-wrap">
            {/* Primary Action: Refresh from Google Sheets */}
            <button
              id="btn-refresh-google-sheet"
              onClick={onRefreshGoogleSheet}
              disabled={isFetchingGoogleSheet}
              title="Obtener los datos más recientes directamente desde Google Sheets"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-sm shadow-emerald-500/25 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isFetchingGoogleSheet ? 'animate-spin' : ''}`} />
              <span>{isFetchingGoogleSheet ? 'Actualizando...' : 'Actualizar Datos'}</span>
            </button>

            {/* Export Report */}
            <button
              id="btn-export-report"
              onClick={onOpenExport}
              title="Descargar reporte en Excel o PDF"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-slate-600" />
              <span>Exportar Reporte</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
