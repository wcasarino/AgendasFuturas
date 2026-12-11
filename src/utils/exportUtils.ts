import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AgendaItem, FilterState, LecturaData, MonthCalendarData } from '../types';
import { formatFriendlyDate, SPANISH_DAYS_SHORT } from './dateUtils';

interface ExportOptions {
  lectura: LecturaData;
  agendas: AgendaItem[];
  filters: FilterState;
  selectedDate?: string | null;
  reportType?: 'filtered' | 'selectedDay' | 'dailySummary';
}

export function exportToExcel(options: ExportOptions, filename = 'Reporte_Agendas_Futuras.xlsx') {
  const { lectura, agendas, filters, selectedDate } = options;
  const wb = XLSX.utils.book_new();

  // 1. Resumen Diario Sheet
  const dayAggregates = new Map<string, {
    fecha: string;
    totalTurnos: number;
    todos: number;
    soloH: number;
    bot: number;
    call: number;
    capsCount: Set<string>;
    prosCount: Set<string>;
  }>();

  agendas.forEach(item => {
    let agg = dayAggregates.get(item.fecha);
    if (!agg) {
      agg = {
        fecha: item.fechaOriginal || item.fecha,
        totalTurnos: 0,
        todos: 0,
        soloH: 0,
        bot: 0,
        call: 0,
        capsCount: new Set<string>(),
        prosCount: new Set<string>(),
      };
      dayAggregates.set(item.fecha, agg);
    }
    agg.totalTurnos += item.turnos;
    agg.todos += item.todos || 0;
    agg.soloH += item.soloH || 0;
    agg.bot += item.bot || 0;
    agg.call += item.call || 0;
    agg.capsCount.add(item.caps);
    agg.prosCount.add(item.profesional);
  });

  const sortedDates = Array.from(dayAggregates.keys()).sort();
  const resumenRows = [
    ['Fecha', 'Día', 'Turnos Canal Activo', 'Todos (Col. G)', 'Sólo H. (Col. H)', 'Bot (Col. I)', 'Call (Col. J)', 'CAPS Activos', 'Profesionales'],
    ...sortedDates.map(isoDate => {
      const agg = dayAggregates.get(isoDate)!;
      const d = new Date(isoDate + 'T12:00:00');
      let dayName = '';
      if (!isNaN(d.getTime())) {
        const dayIdx = (d.getDay() + 6) % 7; // Monday = 0
        dayName = SPANISH_DAYS_SHORT[dayIdx] || '';
      }
      return [
        agg.fecha,
        dayName,
        agg.totalTurnos,
        agg.todos,
        agg.soloH,
        agg.bot,
        agg.call,
        agg.capsCount.size,
        agg.prosCount.size,
      ];
    }),
  ];

  const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
  wsResumen['!cols'] = [
    { wch: 14 },
    { wch: 8 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Diario');

  // 2. Detalle de Agendas Sheet
  const agendasHeader = [
    'DPTO',
    'CAPS',
    'Fecha',
    'Especialidad',
    'Profesional',
    'Estado',
    'Todos (G)',
    'Sólo H. (H)',
    'Bot (I)',
    'Call (J)',
    `Turnos (${filters.canal || 'Todos'})`,
  ];
  const agendasData = agendas.map(item => [
    item.dpto,
    item.caps,
    item.fechaOriginal || item.fecha,
    item.especialidad,
    item.profesional,
    item.estado || 'Libre',
    item.todos ?? 0,
    item.soloH ?? 0,
    item.bot ?? 0,
    item.call ?? 0,
    item.turnos,
  ]);
  const wsAgendas = XLSX.utils.aoa_to_sheet([agendasHeader, ...agendasData]);
  wsAgendas['!cols'] = [
    { wch: 18 },
    { wch: 28 },
    { wch: 14 },
    { wch: 26 },
    { wch: 28 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAgendas, 'Detalle de Agendas');

  // 3. Metadata & Filtros Sheet
  const metaRows = [
    ['REPORTE DE AGENDAS A 30 DÍAS', ''],
    ['Fecha de Generación', new Date().toLocaleString('es-AR')],
    ['Fecha de Lectura (Corte)', lectura.fechaOriginal],
    ['', ''],
    ['FILTROS APLICADOS', ''],
    ['Departamento (DPTO)', filters.dpto || 'Todos'],
    ['CAPS / Centro de Salud', filters.caps || 'Todos'],
    ['Canal seleccionado', filters.canal || 'Todos'],
    ['Especialidad', filters.especialidad || 'Todas'],
    ['Profesional', filters.profesional || 'Todos'],
    ['Día seleccionado', selectedDate ? formatFriendlyDate(selectedDate) : 'Todos los días'],
    ['', ''],
    ['MÉTRICAS DEL REPORTE', ''],
    ['Total Turnos (Canal Activo)', agendas.reduce((acc, curr) => acc + curr.turnos, 0)],
    ['Registros Detallados', agendas.length],
    ['Días con Agenda', sortedDates.length],
  ];
  const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
  wsMeta['!cols'] = [{ wch: 26 }, { wch: 35 }];
  XLSX.utils.book_append_sheet(wb, wsMeta, 'Info y Filtros');

  XLSX.writeFile(wb, filename);
}

export function exportToPDF(options: ExportOptions, filename = 'Reporte_Agendas_Futuras.pdf') {
  const { lectura, agendas, filters, selectedDate } = options;

  // Portrait A4
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const totalTurnos = agendas.reduce((acc, c) => acc + c.turnos, 0);
  const totalRegistros = agendas.length;
  const uniquePros = new Set(agendas.map(a => a.profesional)).size;
  const uniqueCaps = new Set(agendas.map(a => a.caps)).size;
  const uniqueDays = new Set(agendas.map(a => a.fecha)).size;

  // Header band
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('REPORTE DE AGENDAS A 30 DÍAS', 14, 13);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text(`Fecha de Lectura: ${lectura.fechaOriginal}  |  Emisión: ${new Date().toLocaleDateString('es-AR')}`, 14, 21);

  // Sub-bar with applied filters
  doc.setFillColor(241, 245, 249); // slate-100
  doc.rect(14, 32, 182, 22, 'F');
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.rect(14, 32, 182, 22, 'S');

  doc.setTextColor(71, 85, 105); // slate-600
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('FILTROS APLICADOS:', 18, 38);

  doc.setFont('helvetica', 'normal');
  const fTextCol1 = [
    `DPTO: ${filters.dpto || 'Todos'}`,
    `CAPS: ${filters.caps || 'Todos'}`,
    `CANAL: ${filters.canal || 'Todos'}`,
  ].join('   |   ');

  const fTextCol2 = [
    `Especialidad: ${filters.especialidad || 'Todas'}`,
    `Profesional: ${filters.profesional || 'Todos'}`,
    selectedDate ? `Día: ${selectedDate}` : 'Días: Período completo',
  ].join('   |   ');

  doc.text(fTextCol1, 18, 44);
  doc.text(fTextCol2, 18, 50);

  // Summary Metrics Box
  const metricY = 58;
  const boxWidth = 43;
  const boxHeight = 16;
  const metrics = [
    { label: 'TOTAL TURNOS', val: totalTurnos.toLocaleString('es-AR') },
    { label: 'DÍAS AGENDADOS', val: String(uniqueDays) },
    { label: 'CAPS ACTIVOS', val: String(uniqueCaps) },
    { label: 'PROFESIONALES', val: String(uniquePros) },
  ];

  metrics.forEach((m, idx) => {
    const x = 14 + idx * (boxWidth + 3.3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, metricY, boxWidth, boxHeight, 2, 2, 'FD');

    doc.setFontSize(7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, x + 4, metricY + 5);

    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(m.val, x + 4, metricY + 12);
  });

  let startY = 82;

  // Section 2: Detailed Items Table
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  const detailTitle = selectedDate
    ? `Detalle de Agendas del Día ${formatFriendlyDate(selectedDate)} (Canal: ${filters.canal || 'Todos'})`
    : `Detalle de Agendas (Canal: ${filters.canal || 'Todos'} - Muestra hasta 150 registros)`;
  doc.text(detailTitle, 14, startY - 2);

  const detailRows = agendas.slice(0, 150).map(item => [
    item.dpto,
    item.caps,
    item.fechaOriginal || item.fecha,
    item.especialidad,
    item.profesional,
    item.estado || 'Libre',
    String(item.todos ?? 0),
    String(item.soloH ?? 0),
    String(item.bot ?? 0),
    String(item.call ?? 0),
    String(item.turnos),
  ]);

  autoTable(doc, {
    startY: startY,
    head: [['DPTO', 'CAPS', 'Fecha', 'Especialidad', 'Profesional', 'Estado', 'Todos', 'Sólo H.', 'Bot', 'Call', 'Activo']],
    body: detailRows,
    theme: 'striped',
    headStyles: {
      fillColor: [14, 116, 144], // cyan-700
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 7,
    },
    bodyStyles: {
      fontSize: 6.5,
      textColor: 51,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 25 },
      2: { cellWidth: 16 },
      3: { cellWidth: 24 },
      4: { cellWidth: 28 },
      5: { cellWidth: 14 },
      6: { cellWidth: 11, halign: 'right' },
      7: { cellWidth: 11, halign: 'right' },
      8: { cellWidth: 11, halign: 'right' },
      9: { cellWidth: 11, halign: 'right' },
      10: { cellWidth: 13, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14, bottom: 15 },
    didDrawPage: data => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Página ${data.pageNumber} de ${pageCount}  -  Sistema de Agendas a 30 Días`,
        14,
        290
      );
    },
  });

  doc.save(filename);
}

interface ExportCalendarsPDFOptions {
  month1: MonthCalendarData;
  month2: MonthCalendarData;
  lectura: LecturaData;
  filters: FilterState;
  activeCanal: string;
}

export function exportCalendarsToPDF(
  options: ExportCalendarsPDFOptions,
  filename?: string
) {
  const { month1, month2, lectura, filters, activeCanal } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const margin = 10;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('CALENDARIOS DE AGENDAS A 30 DÍAS', margin, 10);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Canal activo: ${activeCanal}  |  Fecha de Lectura: ${lectura.fechaOriginal}  |  Emisión: ${new Date().toLocaleDateString('es-AR')}  |  Desarrollado por Ing. Walter Casarino`,
    margin,
    17
  );

  // Filter summary bar
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, 25, pageW - margin * 2, 11, 1.5, 1.5, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('FILTROS:', margin + 3, 31.8);

  doc.setFont('helvetica', 'normal');
  const filterParts = [
    `DPTO: ${filters.dpto || 'Todos'}`,
    `CAPS: ${filters.caps || 'Todos'}`,
    `Canal: ${activeCanal}`,
    `Especialidad: ${filters.especialidad || 'Todas'}`,
    `Profesional: ${filters.profesional || 'Todos'}`,
  ].join('   |   ');
  doc.text(filterParts, margin + 20, 31.8, { maxWidth: pageW - margin * 2 - 24 });

  // Helper to draw one month calendar grid
  const drawMonthBox = (
    monthData: MonthCalendarData,
    badgeLabel: string,
    startX: number,
    startY: number,
    boxW: number
  ) => {
    const pad = 2.5;
    const innerW = boxW - pad * 2;
    const colW = innerW / 7;
    const rowCount = Math.ceil(monthData.days.length / 7);
    const cellH = rowCount > 5 ? 16.5 : 19;
    const headerH = 15;
    const weekdayH = 6;
    const totalH = headerH + weekdayH + rowCount * cellH + pad * 2;

    // Outer container
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(startX, startY, boxW, totalH, 2.5, 2.5, 'FD');

    // Month Name + Badge
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    const titleStr = `${monthData.monthName.charAt(0).toUpperCase() + monthData.monthName.slice(1)} ${monthData.year}`;
    doc.text(titleStr, startX + pad + 1, startY + 7);

    doc.setFontSize(7);
    doc.setTextColor(37, 99, 235);
    doc.text(`${badgeLabel} • ${monthData.workingDaysWithTurnos} días con turnos`, startX + pad + 1, startY + 12);

    // Month Totals (right aligned)
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Total: ${monthData.totalTurnos.toLocaleString('es-AR')}`, startX + boxW - pad - 1, startY + 6.5, {
      align: 'right',
    });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    const aText = `A: ${(monthData.totalAsignados || 0).toLocaleString('es-AR')}`;
    doc.setTextColor(4, 120, 87);
    const lText = `L: ${(monthData.totalLibres || 0).toLocaleString('es-AR')}`;

    doc.setTextColor(4, 120, 87);
    doc.setFontSize(9.5);
    doc.text(lText, startX + boxW - pad - 1, startY + 12, { align: 'right' });
    const lWidth = doc.getTextWidth(lText);

    doc.setTextColor(180, 83, 9);
    doc.setFontSize(8);
    doc.text(`${aText}   `, startX + boxW - pad - 1 - lWidth - 2, startY + 12, { align: 'right' });

    // Divider line
    doc.setDrawColor(226, 232, 240);
    doc.line(startX + pad, startY + headerH - 1, startX + boxW - pad, startY + headerH - 1);

    // Weekday headers
    const gridY = startY + headerH;
    SPANISH_DAYS_SHORT.forEach((dayName, idx) => {
      const cx = startX + pad + idx * colW + colW / 2;
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(idx >= 5 ? 148 : 71, idx >= 5 ? 163 : 85, idx >= 5 ? 184 : 105);
      doc.text(dayName, cx, gridY + 4, { align: 'center' });
    });

    // Day cells
    const cellsStartY = gridY + weekdayH;
    monthData.days.forEach((day, idx) => {
      if (!day.isCurrentMonth) return;

      const col = idx % 7;
      const row = Math.floor(idx / 7);
      const cellX = startX + pad + col * colW + 0.6;
      const cellY = cellsStartY + row * cellH + 0.6;
      const w = colW - 1.2;
      const h = cellH - 1.2;
      const hasTurnos = day.hasTurnos || day.totalTurnos > 0;
      const isLectura = day.dateStr === lectura.fecha;

      if (hasTurnos) {
        doc.setFillColor(15, 23, 42);
        doc.setDrawColor(30, 41, 59);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
      }
      doc.roundedRect(cellX, cellY, w, h, 1.5, 1.5, 'FD');

      // Day number
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      if (hasTurnos) {
        doc.setTextColor(203, 213, 225);
      } else {
        doc.setTextColor(100, 116, 139);
      }
      doc.text(String(day.dayNumber), cellX + 1.5, cellY + 3.8);

      // Lectura marker
      if (isLectura) {
        doc.setFillColor(245, 158, 11);
        doc.circle(cellX + w - 2.3, cellY + 2.5, 1.1, 'F');
      }

      if (hasTurnos) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(252, 211, 77); // amber-300
        doc.text(`A: ${day.turnosAsignados.toLocaleString('es-AR')}`, cellX + w / 2, cellY + h * 0.56, {
          align: 'center',
        });

        doc.setTextColor(110, 231, 183); // emerald-300
        doc.text(`L: ${day.turnosLibres.toLocaleString('es-AR')}`, cellX + w / 2, cellY + h * 0.84, {
          align: 'center',
        });
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(203, 213, 225);
        doc.text('—', cellX + w / 2, cellY + h * 0.65, { align: 'center' });
      }
    });
  };

  const monthBoxW = (pageW - margin * 2 - 7) / 2;
  drawMonthBox(month1, 'Mes de Lectura', margin, 40, monthBoxW);
  drawMonthBox(month2, 'Mes Siguiente', margin + monthBoxW + 7, 40, monthBoxW);

  // Legend footer
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Referencia:', margin, 198);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 83, 9);
  doc.text('A: Asignados', margin + 19, 198);
  doc.setTextColor(4, 120, 87);
  doc.text('L: Libres', margin + 42, 198);
  doc.setTextColor(100, 116, 139);
  doc.text('— Sin turnos', margin + 60, 198);
  doc.setFillColor(245, 158, 11);
  doc.circle(margin + 84, 197, 1.2, 'F');
  doc.setTextColor(146, 64, 14);
  doc.text('Fecha de Lectura', margin + 87, 198);

  doc.setTextColor(148, 163, 184);
  doc.text('Sistema de Agendas a 30 Días', pageW - margin, 198, { align: 'right' });

  doc.save(filename || `Calendarios_Agendas_${lectura.fecha || '30_Dias'}.pdf`);
}

export interface TotalesPDFSlice {
  label: string;
  value: number;
  dailyAvg?: number;
  asignados?: number;
  libres?: number;
  pctText: string;
  color: string;
}

export interface TotalesPDFChartData {
  title: string;
  subtitle: string;
  total: number;
  slices: TotalesPDFSlice[];
  showDailyAvg?: boolean;
}

interface ExportTotalesChartsPDFOptions {
  lectura: LecturaData;
  filters: FilterState;
  totalGlobal: number;
  totalAllA: number;
  totalAllL: number;
  uniqueDaysCount: number;
  charts: {
    proporcion: TotalesPDFChartData;
    todosCanales: TotalesPDFChartData;
    soloH: TotalesPDFChartData;
    bot: TotalesPDFChartData;
    call: TotalesPDFChartData;
  };
}

function renderDonutToDataURL(slices: TotalesPDFSlice[], total: number): string {
  const size = 360;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const cx = size / 2;
  const cy = size / 2;
  const outerR = 160;
  const innerR = 76;

  ctx.clearRect(0, 0, size, size);

  if (total <= 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
  } else {
    let startAngle = -Math.PI / 2;
    slices.forEach(s => {
      if (s.value <= 0) return;
      const sweep = (s.value / total) * Math.PI * 2;
      const endAngle = startAngle + sweep;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outerR, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      if (s.value / total >= 0.08) {
        const mid = startAngle + sweep / 2;
        const labelR = (outerR + innerR) / 2 + 6;
        const lx = cx + Math.cos(mid) * labelR;
        const ly = cy + Math.sin(mid) * labelR;
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.pctText, lx, ly);
      }

      startAngle = endAngle;
    });
  }

  // Inner white hole
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Center text
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURNOS', cx, cy - 16);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(total.toLocaleString('es-AR'), cx, cy + 14);

  return canvas.toDataURL('image/png');
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '');
  const num = parseInt(cleaned, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function exportTotalesChartsToPDF(
  options: ExportTotalesChartsPDFOptions,
  filename?: string
) {
  const { lectura, filters, totalGlobal, totalAllA, totalAllL, uniqueDaysCount, charts } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const margin = 10;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('DISTRIBUCIÓN TOTAL POR CANAL Y ESTADO', margin, 10);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Fecha de Lectura: ${lectura.fechaOriginal}  |  Emisión: ${new Date().toLocaleDateString('es-AR')}  |  Desarrollado por Ing. Walter Casarino`,
    margin,
    17
  );

  // Filters + Summary strip
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, 25, pageW - margin * 2, 12, 1.5, 1.5, 'FD');

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  const fLine = [
    `DPTO: ${filters.dpto || 'Todos'}`,
    `CAPS: ${filters.caps || 'Todos'}`,
    `Especialidad: ${filters.especialidad || 'Todas'}`,
    `Profesional: ${filters.profesional || 'Todos'}`,
  ].join('   |   ');
  doc.text(`FILTROS: ${fLine}`, margin + 3, 30);

  const pctA = totalGlobal > 0 ? Math.round((totalAllA / totalGlobal) * 100) : 0;
  const pctL = totalGlobal > 0 ? Math.round((totalAllL / totalGlobal) * 100) : 0;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total: ${totalGlobal.toLocaleString('es-AR')}  |  Asignados: ${totalAllA.toLocaleString('es-AR')} (${pctA}%)  |  Libres: ${totalAllL.toLocaleString('es-AR')} (${pctL}%)  |  Días con agenda: ${uniqueDaysCount}`,
    margin + 3,
    34.8
  );

  // Helper to draw a chart card on the PDF
  const drawChartCard = (
    chart: TotalesPDFChartData,
    x: number,
    y: number,
    w: number,
    h: number,
    featured: boolean
  ) => {
    doc.setFillColor(255, 255, 255);
    if (featured) {
      doc.setDrawColor(147, 197, 253); // blue-300
    } else {
      doc.setDrawColor(203, 213, 225); // slate-300
    }
    doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');

    // Card header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(featured ? 11 : 9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(chart.title, x + 4, y + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(featured ? 11 : 9.5);
    doc.text(`Total: ${chart.total.toLocaleString('es-AR')}`, x + w - 4, y + 6.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(chart.subtitle, x + 4, y + 11, { maxWidth: w - 8 });

    doc.setDrawColor(241, 245, 249);
    doc.line(x + 3, y + 13.5, x + w - 3, y + 13.5);

    // Donut image
    const imgData = renderDonutToDataURL(chart.slices, chart.total);
    const donutSize = chart.showDailyAvg ? 35 : featured ? 42 : 31;
    const donutX = x + 4;
    const donutY = y + 16 + (h - 18 - donutSize) / 2;
    if (imgData) {
      doc.addImage(imgData, 'PNG', donutX, donutY, donutSize, donutSize);
    }

    // Legend area
    const legX = donutX + donutSize + 4;
    const legW = x + w - 4 - legX;
    let legY = y + 18;

    if (chart.showDailyAvg) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(148, 163, 184);
      doc.text('Canal', legX, legY);
      doc.text('Prom/d', legX + legW * 0.36, legY, { align: 'right' });
      doc.text('Total', legX + legW * 0.52, legY, { align: 'right' });
      doc.setTextColor(180, 83, 9);
      doc.text('Asig.', legX + legW * 0.69, legY, { align: 'right' });
      doc.setTextColor(4, 120, 87);
      doc.text('Libres', legX + legW * 0.86, legY, { align: 'right' });
      doc.setTextColor(148, 163, 184);
      doc.text('%', legX + legW, legY, { align: 'right' });
      legY += 4.5;
    } else {
      legY += 4;
    }

    const rowStep = featured ? 9.5 : 10;
    chart.slices.forEach(s => {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(legX - 1.5, legY - 4.5, legW + 3, 7.5, 1, 1, 'FD');

      const [r, g, b] = hexToRgb(s.color);
      doc.setFillColor(r, g, b);
      doc.circle(legX + 1.2, legY - 0.8, 1.3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(chart.showDailyAvg ? 7 : featured ? 8 : 7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(s.label, legX + 3.8, legY);

      if (chart.showDailyAvg) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(71, 85, 105);
        doc.text((s.dailyAvg ?? 0).toLocaleString('es-AR'), legX + legW * 0.36, legY, { align: 'right' });
        doc.setTextColor(r, g, b);
        doc.text(s.value.toLocaleString('es-AR'), legX + legW * 0.52, legY, { align: 'right' });
        doc.setTextColor(180, 83, 9);
        doc.text((s.asignados ?? 0).toLocaleString('es-AR'), legX + legW * 0.69, legY, { align: 'right' });
        doc.setTextColor(4, 120, 87);
        doc.text((s.libres ?? 0).toLocaleString('es-AR'), legX + legW * 0.86, legY, { align: 'right' });
        doc.setTextColor(15, 23, 42);
        doc.text(s.pctText, legX + legW, legY, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(r, g, b);
        doc.text(`${s.value.toLocaleString('es-AR')}  (${s.pctText})`, legX + legW, legY, {
          align: 'right',
        });
      }

      legY += rowStep;
    });
  };

  // Row 1: 2 Featured Charts
  const row1W = (pageW - margin * 2 - 6) / 2;
  drawChartCard(charts.proporcion, margin, 40, row1W, 68, true);
  drawChartCard(charts.todosCanales, margin + row1W + 6, 40, row1W, 68, true);

  // Row 2: 3 Channel Charts
  const row2W = (pageW - margin * 2 - 12) / 3;
  drawChartCard(charts.soloH, margin, 113, row2W, 68, false);
  drawChartCard(charts.bot, margin + row2W + 6, 113, row2W, 68, false);
  drawChartCard(charts.call, margin + (row2W + 6) * 2, 113, row2W, 68, false);

  // Footer
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('Sistema de Agendas a 30 Días - Tablero Totales', margin, 198);

  doc.save(filename || `Distribucion_Total_Canales_${lectura.fecha || 'Agendas'}.pdf`);
}
