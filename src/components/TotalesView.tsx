import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  PieChart as PieChartIcon,
  Table2,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Layers,
} from 'lucide-react';
import { AgendaItem, FilterState, LecturaData } from '../types';
import { exportTotalesChartsToPDF } from '../utils/exportUtils';

interface TotalesViewProps {
  agendas: AgendaItem[];
  lectura: LecturaData;
  filters: FilterState;
  onResetFilters: () => void;
}

interface PieSlice {
  id: string;
  label: string;
  value: number;
  dailyAvg?: number;
  asignados?: number;
  libres?: number;
  color: string;
  dotClass: string;
  textClass: string;
  bgClass: string;
}

interface PieCardProps {
  title: string;
  subtitle: string;
  slices: PieSlice[];
  featured?: boolean;
  showCountsInLegend?: boolean;
  showDailyAvgInLegend?: boolean;
  showPercentagesOnlyFocus?: boolean;
  badgeText?: string;
}

function formatPct(value: number, total: number): string {
  if (total <= 0 || value <= 0) return '0%';
  const pct = Math.round((value / total) * 100);
  return `${pct}%`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x,
    start.y,
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x,
    end.y,
    'Z',
  ].join(' ');
}

const PieChartCard: React.FC<PieCardProps> = ({
  title,
  subtitle,
  slices,
  featured = false,
  showCountsInLegend = true,
  showDailyAvgInLegend = false,
  showPercentagesOnlyFocus = false,
  badgeText,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const total = useMemo(() => slices.reduce((acc, s) => acc + s.value, 0), [slices]);

  const computedSlices = useMemo(() => {
    let currentAngle = 0;
    return slices.map(slice => {
      const fraction = total > 0 ? slice.value / total : 0;
      const sweepAngle = fraction * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweepAngle;
      const midAngle = startAngle + sweepAngle / 2;
      currentAngle = endAngle;
      return {
        ...slice,
        fraction,
        pctText: formatPct(slice.value, total),
        startAngle,
        endAngle,
        midAngle,
      };
    });
  }, [slices, total]);

  const activeSlice = computedSlices.find(s => s.id === hoveredId) || null;
  const size = showDailyAvgInLegend ? 168 : featured ? 204 : 156;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = showDailyAvgInLegend ? 72 : featured ? 86 : 64;
  const innerR = showDailyAvgInLegend ? 34 : featured ? 42 : 30;

  return (
    <div
      className={`rounded-2xl border transition-all flex flex-col justify-between ${
        featured
          ? 'bg-gradient-to-br from-white via-white to-blue-50/40 border-blue-200/90 shadow-md p-5 sm:p-6 ring-1 ring-blue-100/80'
          : 'bg-white border-slate-200/90 shadow-xs p-4 sm:p-5 hover:border-slate-300'
      }`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2 pb-3 mb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3
              className={`font-bold text-slate-900 tracking-tight ${
                featured ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
              }`}
            >
              {title}
            </h3>
            {badgeText && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-600 text-white shadow-2xs">
                {badgeText}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total
          </span>
          <span
            className={`font-black text-slate-900 tabular-nums ${
              featured ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'
            }`}
          >
            {total.toLocaleString('es-AR')}
          </span>
        </div>
      </div>

      {/* Chart + Legend Body */}
      <div
        className={`flex flex-col ${
          showDailyAvgInLegend
            ? 'sm:flex-row lg:flex-col xl:flex-row sm:items-center lg:items-center'
            : featured
            ? 'sm:flex-row sm:items-center'
            : 'xl:flex-row xl:items-center'
        } items-center gap-4 sm:gap-5 flex-1`}
      >
        {/* SVG Pie / Donut */}
        <div className="relative shrink-0 flex items-center justify-center">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="overflow-visible select-none"
            role="img"
            aria-label={`Gráfico circular: ${title}`}
          >
            {total <= 0 ? (
              <circle
                cx={cx}
                cy={cy}
                r={outerR}
                fill="#e2e8f0"
              />
            ) : (
              computedSlices.map(slice => {
                if (slice.value <= 0) return null;
                const isHovered = hoveredId === slice.id;
                const isFullCircle = slice.value === total;
                const labelPos = polarToCartesian(cx, cy, (outerR + innerR) / 2 + 4, slice.midAngle);

                return (
                  <g
                    key={slice.id}
                    onMouseEnter={() => setHoveredId(slice.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className="cursor-pointer transition-transform duration-150"
                    style={{
                      transformOrigin: `${cx}px ${cy}px`,
                      transform: isHovered ? 'scale(1.04)' : 'scale(1)',
                    }}
                  >
                    {isFullCircle ? (
                      <circle cx={cx} cy={cy} r={outerR} fill={slice.color} />
                    ) : (
                      <path
                        d={describePieSlice(cx, cy, outerR, slice.startAngle, slice.endAngle)}
                        fill={slice.color}
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    )}
                    {slice.fraction >= 0.08 && (
                      <text
                        x={isFullCircle ? cx : labelPos.x}
                        y={isFullCircle ? cy - outerR * 0.55 : labelPos.y}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        className="pointer-events-none font-extrabold drop-shadow-xs"
                        style={{ fontSize: featured ? '11px' : '10px' }}
                      >
                        {slice.pctText}
                      </text>
                    )}
                  </g>
                );
              })
            )}

            {/* Inner Donut Center Circle */}
            <circle cx={cx} cy={cy} r={innerR} fill="#ffffff" />
          </svg>

          {/* Center Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
            {total <= 0 ? (
              <span className="text-[10px] font-semibold text-slate-400">Sin datos</span>
            ) : activeSlice ? (
              <>
                <span className="text-[10px] font-bold text-slate-500 leading-tight max-w-[74px] truncate">
                  {activeSlice.label}
                </span>
                <span className={`font-black text-slate-900 leading-tight ${featured ? 'text-sm' : 'text-xs'}`}>
                  {activeSlice.pctText}
                </span>
                {(!showPercentagesOnlyFocus || showDailyAvgInLegend) && (
                  <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                    {activeSlice.value.toLocaleString('es-AR')}
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  Turnos
                </span>
                <span className={`font-black text-slate-800 leading-tight ${featured ? 'text-sm' : 'text-xs'}`}>
                  {total.toLocaleString('es-AR')}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Structured Legend */}
        <div className={`w-full flex-1 space-y-1.5 ${showDailyAvgInLegend ? 'overflow-x-auto' : ''}`}>
          {showDailyAvgInLegend && (
            <div className="grid grid-cols-[minmax(62px,1fr)_48px_48px_38px_56px_44px] items-center gap-1.5 px-2.5 pb-1 text-[9.5px] font-bold uppercase tracking-wider text-slate-400 min-w-[324px]">
              <span>Canal</span>
              <span className="text-right">Prom/día</span>
              <span className="text-right">Total</span>
              <span className="text-right">%</span>
              <span className="text-right text-amber-600/90">Asignados</span>
              <span className="text-right text-emerald-600/90">Libres</span>
            </div>
          )}
          {computedSlices.map(slice => {
            const isHovered = hoveredId === slice.id;
            if (showDailyAvgInLegend) {
              return (
                <div
                  key={slice.id}
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`grid grid-cols-[minmax(62px,1fr)_48px_48px_38px_56px_44px] items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-all cursor-default tabular-nums min-w-[324px] ${
                    isHovered
                      ? `${slice.bgClass} border-slate-300 shadow-2xs`
                      : 'bg-slate-50/70 border-slate-100 hover:border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${slice.dotClass}`} />
                    <span className="text-xs font-bold text-slate-700 truncate">
                      {slice.label}
                    </span>
                  </div>
                  <span
                    className="text-xs font-bold text-slate-700 text-right"
                    title="Promedio diario redondeado"
                  >
                    {(slice.dailyAvg ?? 0).toLocaleString('es-AR')}
                  </span>
                  <span
                    className={`text-xs font-extrabold text-right ${slice.textClass}`}
                    title="Total"
                  >
                    {slice.value.toLocaleString('es-AR')}
                  </span>
                  <span
                    className={`text-[11px] font-black px-1.5 py-0.5 rounded text-right justify-self-end ${slice.bgClass} ${slice.textClass}`}
                    title="Porcentaje"
                  >
                    {slice.pctText}
                  </span>
                  <span
                    className="text-xs font-bold text-amber-700 text-right"
                    title="Asignados"
                  >
                    {(slice.asignados ?? 0).toLocaleString('es-AR')}
                  </span>
                  <span
                    className="text-xs font-bold text-emerald-700 text-right"
                    title="Libres"
                  >
                    {(slice.libres ?? 0).toLocaleString('es-AR')}
                  </span>
                </div>
              );
            }

            return (
              <div
                key={slice.id}
                onMouseEnter={() => setHoveredId(slice.id)}
                onMouseLeave={() => setHoveredId(null)}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-all cursor-default ${
                  isHovered
                    ? `${slice.bgClass} border-slate-300 shadow-2xs`
                    : 'bg-slate-50/70 border-slate-100 hover:border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${slice.dotClass}`} />
                  <span className="text-xs font-bold text-slate-700 truncate">
                    {slice.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  {showCountsInLegend && (
                    <span className={`text-xs font-extrabold ${slice.textClass}`}>
                      {slice.value.toLocaleString('es-AR')}
                    </span>
                  )}
                  <span
                    className={`text-xs font-black px-1.5 py-0.5 rounded ${
                      showPercentagesOnlyFocus
                        ? `${slice.bgClass} ${slice.textClass} text-[12px]`
                        : 'bg-white border border-slate-200 text-slate-700 text-[11px]'
                    }`}
                  >
                    {slice.pctText}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface ConsolidatedRow {
  id: string;
  dpto: string;
  caps: string;
  especialidad: string;
  profesional: string;
  // Asignados por canal
  todosA: number;
  soloHA: number;
  botA: number;
  callA: number;
  // Libres por canal
  todosL: number;
  soloHL: number;
  botL: number;
  callL: number;
  // Total por canal (Asignados + Libres)
  todosT: number;
  soloHT: number;
  botT: number;
  callT: number;
  // Total general para ordenar
  totalGeneral: number;
}

type SortField =
  | 'caps'
  | 'especialidad'
  | 'profesional'
  | 'todosA'
  | 'soloHA'
  | 'botA'
  | 'callA'
  | 'todosL'
  | 'soloHL'
  | 'botL'
  | 'callL'
  | 'todosT'
  | 'soloHT'
  | 'botT'
  | 'callT'
  | 'totalGeneral';

export const TotalesView: React.FC<TotalesViewProps> = ({
  agendas,
  lectura,
  filters,
  onResetFilters,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('totalGeneral');
  const [sortAsc, setSortAsc] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 25;

  // Aggregate metrics for the 5 Pie Charts and the Consolidated Detalle Table
  const { channelTotals, rows, uniqueDaysCount } = useMemo(() => {
    const sums = {
      todosA: 0,
      todosL: 0,
      soloHA: 0,
      soloHL: 0,
      botA: 0,
      botL: 0,
      callA: 0,
      callL: 0,
    };

    const rowMap = new Map<string, ConsolidatedRow>();
    const datesSet = new Set<string>();

    agendas.forEach(item => {
      if (item.fecha) {
        datesSet.add(item.fecha);
      }

      const isAsignado = (item.estado || '').toLowerCase().trim().includes('asig');
      const todos = item.todos || 0;
      const soloH = item.soloH || 0;
      const bot = item.bot || 0;
      const call = item.call || 0;

      if (isAsignado) {
        sums.todosA += todos;
        sums.soloHA += soloH;
        sums.botA += bot;
        sums.callA += call;
      } else {
        sums.todosL += todos;
        sums.soloHL += soloH;
        sums.botL += bot;
        sums.callL += call;
      }

      const groupKey = `${item.dpto}||${item.caps}||${item.especialidad}||${item.profesional}`;
      let row = rowMap.get(groupKey);
      if (!row) {
        row = {
          id: groupKey,
          dpto: item.dpto,
          caps: item.caps,
          especialidad: item.especialidad,
          profesional: item.profesional,
          todosA: 0,
          soloHA: 0,
          botA: 0,
          callA: 0,
          todosL: 0,
          soloHL: 0,
          botL: 0,
          callL: 0,
          todosT: 0,
          soloHT: 0,
          botT: 0,
          callT: 0,
          totalGeneral: 0,
        };
        rowMap.set(groupKey, row);
      }

      if (isAsignado) {
        row.todosA += todos;
        row.soloHA += soloH;
        row.botA += bot;
        row.callA += call;
      } else {
        row.todosL += todos;
        row.soloHL += soloH;
        row.botL += bot;
        row.callL += call;
      }

      row.todosT = row.todosA + row.todosL;
      row.soloHT = row.soloHA + row.soloHL;
      row.botT = row.botA + row.botL;
      row.callT = row.callA + row.callL;
      row.totalGeneral = row.todosT + row.soloHT + row.botT + row.callT;
    });

    const filteredRows = Array.from(rowMap.values()).filter(r => r.totalGeneral > 0);
    return { channelTotals: sums, rows: filteredRows, uniqueDaysCount: datesSet.size };
  }, [agendas]);

  const totalTodos = channelTotals.todosA + channelTotals.todosL;
  const totalSoloH = channelTotals.soloHA + channelTotals.soloHL;
  const totalBot = channelTotals.botA + channelTotals.botL;
  const totalCall = channelTotals.callA + channelTotals.callL;
  const totalAllA =
    channelTotals.todosA + channelTotals.soloHA + channelTotals.botA + channelTotals.callA;
  const totalAllL =
    channelTotals.todosL + channelTotals.soloHL + channelTotals.botL + channelTotals.callL;
  const totalGlobal = totalAllA + totalAllL;

  const calcDailyAvg = (totalVal: number) =>
    uniqueDaysCount > 0 ? Math.round(totalVal / uniqueDaysCount) : 0;

  // Pie Chart: Proporción por Canal (promedio diario redondeado, total, asignados, libres y porcentaje)
  const proportionSlices: PieSlice[] = [
    {
      id: 'soloH',
      label: 'Sólo H.',
      value: totalSoloH,
      dailyAvg: calcDailyAvg(totalSoloH),
      asignados: channelTotals.soloHA,
      libres: channelTotals.soloHL,
      color: '#2563eb',
      dotClass: 'bg-blue-600',
      textClass: 'text-blue-700',
      bgClass: 'bg-blue-50',
    },
    {
      id: 'bot',
      label: 'Bot',
      value: totalBot,
      dailyAvg: calcDailyAvg(totalBot),
      asignados: channelTotals.botA,
      libres: channelTotals.botL,
      color: '#7c3aed',
      dotClass: 'bg-violet-600',
      textClass: 'text-violet-700',
      bgClass: 'bg-violet-50',
    },
    {
      id: 'call',
      label: 'Call',
      value: totalCall,
      dailyAvg: calcDailyAvg(totalCall),
      asignados: channelTotals.callA,
      libres: channelTotals.callL,
      color: '#0891b2',
      dotClass: 'bg-cyan-600',
      textClass: 'text-cyan-700',
      bgClass: 'bg-cyan-50',
    },
    {
      id: 'todos',
      label: 'Todos',
      value: totalTodos,
      dailyAvg: calcDailyAvg(totalTodos),
      asignados: channelTotals.todosA,
      libres: channelTotals.todosL,
      color: '#475569',
      dotClass: 'bg-slate-600',
      textClass: 'text-slate-700',
      bgClass: 'bg-slate-100',
    },
  ];

  const makeEstadoSlices = (asignados: number, libres: number): PieSlice[] => [
    {
      id: 'asignados',
      label: 'Asignados',
      value: asignados,
      color: '#d97706',
      dotClass: 'bg-amber-600',
      textClass: 'text-amber-700',
      bgClass: 'bg-amber-50',
    },
    {
      id: 'libres',
      label: 'Libres',
      value: libres,
      color: '#059669',
      dotClass: 'bg-emerald-600',
      textClass: 'text-emerald-700',
      bgClass: 'bg-emerald-50',
    },
  ];

  // Search + sort on Detalle rows
  const processedRows = useMemo(() => {
    let result = rows;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        r =>
          r.profesional.toLowerCase().includes(q) ||
          r.especialidad.toLowerCase().includes(q) ||
          r.caps.toLowerCase().includes(q) ||
          r.dpto.toLowerCase().includes(q)
      );
    }

    result = [...result].sort((a, b) => {
      const valA = a[sortField];
      const valB = b[sortField];
      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
    });

    return result;
  }, [rows, searchQuery, sortField, sortAsc]);

  // Consolidated footer totals for the currently searched rows
  const tableFooterTotals = useMemo(() => {
    return processedRows.reduce(
      (acc, r) => {
        acc.todosA += r.todosA;
        acc.soloHA += r.soloHA;
        acc.botA += r.botA;
        acc.callA += r.callA;
        acc.todosL += r.todosL;
        acc.soloHL += r.soloHL;
        acc.botL += r.botL;
        acc.callL += r.callL;
        acc.todosT += r.todosT;
        acc.soloHT += r.soloHT;
        acc.botT += r.botT;
        acc.callT += r.callT;
        return acc;
      },
      {
        todosA: 0,
        soloHA: 0,
        botA: 0,
        callA: 0,
        todosL: 0,
        soloHL: 0,
        botL: 0,
        callL: 0,
        todosT: 0,
        soloHT: 0,
        botT: 0,
        callT: 0,
      }
    );
  }, [processedRows]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = processedRows.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'caps' || field === 'especialidad' || field === 'profesional');
    }
    setCurrentPage(1);
  };

  const handleExportDetalleExcel = () => {
    const wb = XLSX.utils.book_new();
    const sheetData: (string | number)[][] = [
      ['Tablero Totales - Detalle Consolidado por Canal'],
      [`Fecha de Lectura: ${lectura.fechaOriginal}`],
      [
        `Filtros: DPTO=${filters.dpto || 'Todos'} | CAPS=${filters.caps || 'Todos'} | Especialidad=${filters.especialidad || 'Todas'} | Profesional=${filters.profesional || 'Todos'}`,
      ],
      [],
      [
        'DPTO',
        'CAPS',
        'Especialidad',
        'Profesional',
        'Asignados - Todos',
        'Asignados - Sólo H.',
        'Asignados - Bot',
        'Asignados - Call',
        'Libres - Todos',
        'Libres - Sólo H.',
        'Libres - Bot',
        'Libres - Call',
        'Total - Todos',
        'Total - Sólo H.',
        'Total - Bot',
        'Total - Call',
      ],
      ...processedRows.map(r => [
        r.dpto,
        r.caps,
        r.especialidad,
        r.profesional,
        r.todosA,
        r.soloHA,
        r.botA,
        r.callA,
        r.todosL,
        r.soloHL,
        r.botL,
        r.callL,
        r.todosT,
        r.soloHT,
        r.botT,
        r.callT,
      ]),
      [
        'TOTALES',
        '',
        '',
        `${processedRows.length} filas`,
        tableFooterTotals.todosA,
        tableFooterTotals.soloHA,
        tableFooterTotals.botA,
        tableFooterTotals.callA,
        tableFooterTotals.todosL,
        tableFooterTotals.soloHL,
        tableFooterTotals.botL,
        tableFooterTotals.callL,
        tableFooterTotals.todosT,
        tableFooterTotals.soloHT,
        tableFooterTotals.botT,
        tableFooterTotals.callT,
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(sheetData);
    XLSX.utils.book_append_sheet(wb, ws, 'Totales_Detalle');
    XLSX.writeFile(wb, `Totales_Detalle_${lectura.fecha || 'Agendas'}.xlsx`);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortAsc ? <ChevronUp className="w-3 h-3 inline ml-0.5" /> : <ChevronDown className="w-3 h-3 inline ml-0.5" />;
  };

  const handleExportChartsPDF = () => {
    const toPDFChart = (
      title: string,
      subtitle: string,
      slices: PieSlice[],
      showDailyAvg = false
    ) => {
      const total = slices.reduce((acc, s) => acc + s.value, 0);
      return {
        title,
        subtitle,
        total,
        showDailyAvg,
        slices: slices.map(s => ({
          label: s.label,
          value: s.value,
          dailyAvg: s.dailyAvg,
          asignados: s.asignados,
          libres: s.libres,
          pctText: formatPct(s.value, total),
          color: s.color,
        })),
      };
    };

    exportTotalesChartsToPDF({
      lectura,
      filters,
      totalGlobal,
      totalAllA,
      totalAllL,
      uniqueDaysCount,
      charts: {
        proporcion: toPDFChart(
          'Proporción por Canal',
          `Promedio diario (${uniqueDaysCount} ${uniqueDaysCount === 1 ? 'día' : 'días'}), total y porcentaje por canal`,
          proportionSlices,
          true
        ),
        todosCanales: toPDFChart(
          'Todos los Canales',
          'Cantidad y porcentaje de Asignados y Libres (suma de los 4 canales)',
          makeEstadoSlices(totalAllA, totalAllL)
        ),
        soloH: toPDFChart(
          'Solo H.',
          'Asignados y Libres del canal Sólo H.',
          makeEstadoSlices(channelTotals.soloHA, channelTotals.soloHL)
        ),
        bot: toPDFChart(
          'Bot',
          'Asignados y Libres del canal Bot',
          makeEstadoSlices(channelTotals.botA, channelTotals.botL)
        ),
        call: toPDFChart(
          'Call',
          'Asignados y Libres del canal Call',
          makeEstadoSlices(channelTotals.callA, channelTotals.callL)
        ),
      },
    });
  };

  return (
    <div className="space-y-6 mb-12">
      {/* ========================================================= */}
      {/* SECCIÓN 1: 5 GRÁFICOS CIRCULARES                          */}
      {/* ========================================================= */}
      <section aria-label="Resumen Gráfico por Canal" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
              <PieChartIcon className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                Distribución Total por Canal y Estado
              </h2>
              <p className="text-xs text-slate-500">
                Consolidado de los 4 canales según los filtros de DPTO, CAPS, Especialidad y Profesional
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold border border-slate-200">
              <Layers className="w-3.5 h-3.5 text-slate-600" />
              Total: {totalGlobal.toLocaleString('es-AR')}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-bold border border-amber-200">
              Asignados: {totalAllA.toLocaleString('es-AR')} ({formatPct(totalAllA, totalGlobal)})
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
              Libres: {totalAllL.toLocaleString('es-AR')} ({formatPct(totalAllL, totalGlobal)})
            </span>
            <button
              id="btn-export-totales-charts-pdf"
              type="button"
              onClick={handleExportChartsPDF}
              title="Exportar Distribución Total por Canal y Estado a PDF"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-rose-600" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>

        {/* Row 1 (Top 2 Highlighted / Primary Charts) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 mb-4 sm:mb-5">
          <PieChartCard
            title="Proporción por Canal"
            subtitle={`Promedio diario (${uniqueDaysCount} ${uniqueDaysCount === 1 ? 'día' : 'días'}), total y porcentaje por canal`}
            slices={proportionSlices}
            featured
            showCountsInLegend={true}
            showDailyAvgInLegend={true}
            showPercentagesOnlyFocus={true}
            badgeText="Principal"
          />

          <PieChartCard
            title="Todos los Canales"
            subtitle="Cantidad y porcentaje de Asignados y Libres (suma de los 4 canales)"
            slices={makeEstadoSlices(totalAllA, totalAllL)}
            featured
            showCountsInLegend={true}
            badgeText="Principal"
          />
        </div>

        {/* Row 2 (3 Individual Channel Charts: Solo H., Bot, Call) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <PieChartCard
            title="Solo H."
            subtitle="Asignados y Libres del canal Sólo H."
            slices={makeEstadoSlices(channelTotals.soloHA, channelTotals.soloHL)}
          />

          <PieChartCard
            title="Bot"
            subtitle="Asignados y Libres del canal Bot"
            slices={makeEstadoSlices(channelTotals.botA, channelTotals.botL)}
          />

          <PieChartCard
            title="Call"
            subtitle="Asignados y Libres del canal Call"
            slices={makeEstadoSlices(channelTotals.callA, channelTotals.callL)}
          />
        </div>
      </section>

      {/* ========================================================= */}
      {/* SECCIÓN 2: TABLA DETALLE                                  */}
      {/* ========================================================= */}
      <section aria-label="Tabla Detalle" className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
        {/* Section Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50/70">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-emerald-600 text-white shadow-xs">
                <Table2 className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  Detalle
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {processedRows.length} combinaciones de DPTO / CAPS, Especialidad y Profesional • Total:{' '}
                  <strong className="text-slate-900">{totalGlobal.toLocaleString('es-AR')}</strong>{' '}
                  (<strong className="text-amber-700">A: {totalAllA.toLocaleString('es-AR')}</strong> |{' '}
                  <strong className="text-emerald-700">L: {totalAllL.toLocaleString('es-AR')}</strong>)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                id="btn-export-totales-excel"
                type="button"
                onClick={handleExportDetalleExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Exportar Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Search Toolbar */}
        <div className="p-3 sm:px-6 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por DPTO, CAPS, especialidad o profesional..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg border border-slate-300 bg-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Mostrando {paginatedRows.length} de {processedRows.length} filas
          </div>
        </div>

        {/* Detalle Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead>
              {/* Row 1: Main Column Groups */}
              <tr className="bg-slate-100 text-[11px] font-bold text-slate-700 uppercase tracking-wider border-b border-slate-200">
                <th
                  rowSpan={2}
                  onClick={() => handleSort('caps')}
                  className="py-2.5 px-3.5 cursor-pointer hover:bg-slate-200/70 transition-colors border-r border-slate-200 align-middle whitespace-nowrap"
                >
                  DPTO / CAPS {renderSortIcon('caps')}
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('especialidad')}
                  className="py-2.5 px-3.5 cursor-pointer hover:bg-slate-200/70 transition-colors border-r border-slate-200 align-middle whitespace-nowrap"
                >
                  Especialidad {renderSortIcon('especialidad')}
                </th>
                <th
                  rowSpan={2}
                  onClick={() => handleSort('profesional')}
                  className="py-2.5 px-3.5 cursor-pointer hover:bg-slate-200/70 transition-colors border-r border-slate-200 align-middle whitespace-nowrap"
                >
                  Profesional {renderSortIcon('profesional')}
                </th>

                <th
                  colSpan={4}
                  className="py-2 px-2 text-center border-r border-slate-200 bg-amber-100/70 text-amber-900 font-extrabold"
                >
                  Asignados
                </th>
                <th
                  colSpan={4}
                  className="py-2 px-2 text-center border-r border-slate-200 bg-emerald-100/70 text-emerald-900 font-extrabold"
                >
                  Libres
                </th>
                <th
                  colSpan={4}
                  className="py-2 px-2 text-center bg-blue-100/80 text-blue-950 font-black"
                >
                  Total
                </th>
              </tr>

              {/* Row 2: The 4 channels under Asignados, Libres, Total */}
              <tr className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 text-center">
                {/* Asignados: 4 canales */}
                <th onClick={() => handleSort('todosA')} className="py-1.5 px-2 cursor-pointer hover:bg-amber-100/70 text-amber-900 bg-amber-50/50 border-r border-slate-200 whitespace-nowrap">
                  Todos{renderSortIcon('todosA')}
                </th>
                <th onClick={() => handleSort('soloHA')} className="py-1.5 px-2 cursor-pointer hover:bg-amber-100/70 text-amber-900 bg-amber-50/50 border-r border-slate-200 whitespace-nowrap">
                  Sólo H.{renderSortIcon('soloHA')}
                </th>
                <th onClick={() => handleSort('botA')} className="py-1.5 px-2 cursor-pointer hover:bg-amber-100/70 text-amber-900 bg-amber-50/50 border-r border-slate-200 whitespace-nowrap">
                  Bot{renderSortIcon('botA')}
                </th>
                <th onClick={() => handleSort('callA')} className="py-1.5 px-2 cursor-pointer hover:bg-amber-100/70 text-amber-900 bg-amber-50/50 border-r border-slate-300 whitespace-nowrap">
                  Call{renderSortIcon('callA')}
                </th>

                {/* Libres: 4 canales */}
                <th onClick={() => handleSort('todosL')} className="py-1.5 px-2 cursor-pointer hover:bg-emerald-100/70 text-emerald-900 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                  Todos{renderSortIcon('todosL')}
                </th>
                <th onClick={() => handleSort('soloHL')} className="py-1.5 px-2 cursor-pointer hover:bg-emerald-100/70 text-emerald-900 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                  Sólo H.{renderSortIcon('soloHL')}
                </th>
                <th onClick={() => handleSort('botL')} className="py-1.5 px-2 cursor-pointer hover:bg-emerald-100/70 text-emerald-900 bg-emerald-50/50 border-r border-slate-200 whitespace-nowrap">
                  Bot{renderSortIcon('botL')}
                </th>
                <th onClick={() => handleSort('callL')} className="py-1.5 px-2 cursor-pointer hover:bg-emerald-100/70 text-emerald-900 bg-emerald-50/50 border-r border-slate-300 whitespace-nowrap">
                  Call{renderSortIcon('callL')}
                </th>

                {/* Total: 4 canales */}
                <th onClick={() => handleSort('todosT')} className="py-1.5 px-2 cursor-pointer hover:bg-blue-100/80 text-blue-950 bg-blue-50/50 border-r border-slate-200 whitespace-nowrap">
                  Todos{renderSortIcon('todosT')}
                </th>
                <th onClick={() => handleSort('soloHT')} className="py-1.5 px-2 cursor-pointer hover:bg-blue-100/80 text-blue-950 bg-blue-50/50 border-r border-slate-200 whitespace-nowrap">
                  Sólo H.{renderSortIcon('soloHT')}
                </th>
                <th onClick={() => handleSort('botT')} className="py-1.5 px-2 cursor-pointer hover:bg-blue-100/80 text-blue-950 bg-blue-50/50 border-r border-slate-200 whitespace-nowrap">
                  Bot{renderSortIcon('botT')}
                </th>
                <th onClick={() => handleSort('callT')} className="py-1.5 px-2 cursor-pointer hover:bg-blue-100/80 text-blue-950 bg-blue-50/50 whitespace-nowrap">
                  Call{renderSortIcon('callT')}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="py-10 text-center text-slate-500">
                    <div className="max-w-md mx-auto">
                      <p className="font-semibold text-xs text-slate-600 mb-2">
                        No se encontraron registros para los filtros seleccionados.
                      </p>
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        Restablecer Filtros
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map(row => (
                  <tr key={row.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="py-2.5 px-3.5 border-r border-slate-100">
                      <span className="font-bold text-slate-900 block text-xs">{row.caps}</span>
                      <span className="text-[11px] text-slate-500 font-medium">{row.dpto}</span>
                    </td>
                    <td className="py-2.5 px-3.5 font-medium text-slate-800 border-r border-slate-100 text-xs">
                      {row.especialidad}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-900 font-semibold border-r border-slate-100 text-xs">
                      {row.profesional}
                    </td>

                    {/* Asignados */}
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.todosA > 0 ? 'text-amber-700 bg-amber-50/25' : 'text-slate-300'}`}>
                      {row.todosA.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.soloHA > 0 ? 'text-amber-700 bg-amber-50/25' : 'text-slate-300'}`}>
                      {row.soloHA.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.botA > 0 ? 'text-amber-700 bg-amber-50/25' : 'text-slate-300'}`}>
                      {row.botA.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-200 font-bold tabular-nums ${row.callA > 0 ? 'text-amber-700 bg-amber-50/25' : 'text-slate-300'}`}>
                      {row.callA.toLocaleString('es-AR')}
                    </td>

                    {/* Libres */}
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.todosL > 0 ? 'text-emerald-700 bg-emerald-50/25' : 'text-slate-300'}`}>
                      {row.todosL.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.soloHL > 0 ? 'text-emerald-700 bg-emerald-50/25' : 'text-slate-300'}`}>
                      {row.soloHL.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-bold tabular-nums ${row.botL > 0 ? 'text-emerald-700 bg-emerald-50/25' : 'text-slate-300'}`}>
                      {row.botL.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-200 font-bold tabular-nums ${row.callL > 0 ? 'text-emerald-700 bg-emerald-50/25' : 'text-slate-300'}`}>
                      {row.callL.toLocaleString('es-AR')}
                    </td>

                    {/* Total por canal */}
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-extrabold tabular-nums ${row.todosT > 0 ? 'text-blue-900 bg-blue-50/35' : 'text-slate-300'}`}>
                      {row.todosT.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-extrabold tabular-nums ${row.soloHT > 0 ? 'text-blue-900 bg-blue-50/35' : 'text-slate-300'}`}>
                      {row.soloHT.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center border-r border-slate-100 font-extrabold tabular-nums ${row.botT > 0 ? 'text-blue-900 bg-blue-50/35' : 'text-slate-300'}`}>
                      {row.botT.toLocaleString('es-AR')}
                    </td>
                    <td className={`py-2 px-2 text-center font-extrabold tabular-nums ${row.callT > 0 ? 'text-blue-900 bg-blue-50/35' : 'text-slate-300'}`}>
                      {row.callT.toLocaleString('es-AR')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* Consolidated Totals Footer */}
            {processedRows.length > 0 && (
              <tfoot className="bg-slate-100/95 border-t-2 border-slate-300 text-xs font-black text-slate-900 tabular-nums">
                <tr>
                  <td className="py-2.5 px-3.5 border-r border-slate-200" colSpan={3}>
                    Totales ({processedRows.length} filas)
                  </td>

                  {/* Asignados totals */}
                  <td className="py-2 px-2 text-center text-amber-800 bg-amber-50/60 border-r border-slate-200">
                    {tableFooterTotals.todosA.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-amber-800 bg-amber-50/60 border-r border-slate-200">
                    {tableFooterTotals.soloHA.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-amber-800 bg-amber-50/60 border-r border-slate-200">
                    {tableFooterTotals.botA.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-amber-800 bg-amber-50/60 border-r border-slate-300">
                    {tableFooterTotals.callA.toLocaleString('es-AR')}
                  </td>

                  {/* Libres totals */}
                  <td className="py-2 px-2 text-center text-emerald-800 bg-emerald-50/60 border-r border-slate-200">
                    {tableFooterTotals.todosL.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-emerald-800 bg-emerald-50/60 border-r border-slate-200">
                    {tableFooterTotals.soloHL.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-emerald-800 bg-emerald-50/60 border-r border-slate-200">
                    {tableFooterTotals.botL.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-emerald-800 bg-emerald-50/60 border-r border-slate-300">
                    {tableFooterTotals.callL.toLocaleString('es-AR')}
                  </td>

                  {/* Total por canal totals */}
                  <td className="py-2 px-2 text-center text-blue-950 bg-blue-100/60 border-r border-slate-200">
                    {tableFooterTotals.todosT.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-blue-950 bg-blue-100/60 border-r border-slate-200">
                    {tableFooterTotals.soloHT.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-blue-950 bg-blue-100/60 border-r border-slate-200">
                    {tableFooterTotals.botT.toLocaleString('es-AR')}
                  </td>
                  <td className="py-2 px-2 text-center text-blue-950 bg-blue-100/60">
                    {tableFooterTotals.callT.toLocaleString('es-AR')}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Página {safePage} de {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 font-medium cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 font-medium cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
