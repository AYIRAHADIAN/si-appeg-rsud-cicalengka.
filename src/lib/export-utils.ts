import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AssessmentInstrument, AssessmentSession, Employee, ReportTemplate } from '../types/app.ts';

export function exportRowsToExcel(rows: Array<Record<string, unknown>>, sheetName: string, fileName: string) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export async function parseExcelFile(file: File): Promise<Array<Record<string, unknown>>> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) return [];
  const worksheet = workbook.Sheets[firstSheet];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);
}

function drawKopSurat(doc: jsPDF, tpl?: Partial<ReportTemplate>) {
  const top = tpl?.headerTop ?? 'PEMERINTAH KABUPATEN BANDUNG';
  const main = tpl?.headerMain ?? 'RUMAH SAKIT UMUM DAERAH CICALENGKA';
  const addr =
    tpl?.headerAddress ??
    'Jl. Haji Darham No. 35, Tenjolaya, Kec. Cicalengka, Kabupaten Bandung, Jawa Barat 40395';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 41, 66);
  doc.text(top, 105, 15, { align: 'center' });
  doc.setFontSize(14);
  doc.text(main, 105, 21, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(addr, 105, 26, { align: 'center' });

  doc.setDrawColor(15, 41, 66);
  doc.setLineWidth(0.8);
  doc.line(14, 29.5, 196, 29.5);
  doc.setLineWidth(0.25);
  doc.line(14, 30.8, 196, 30.8);
}

export function generateTablePdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>,
  fileName: string,
  tpl?: Partial<ReportTemplate>,
  orientation: 'portrait' | 'landscape' = 'portrait',
) {
  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  if (orientation === 'portrait') {
    drawKopSurat(doc, tpl);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 41, 66);
    doc.text(tpl?.headerMain ?? 'RSUD CICALENGKA KABUPATEN BANDUNG', pageWidth / 2, 14, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(tpl?.headerAddress ?? 'Jl. Haji Darham No. 35, Kec. Cicalengka, Kab. Bandung', pageWidth / 2, 19, { align: 'center' });
    doc.setDrawColor(15, 41, 66);
    doc.line(14, 22, pageWidth - 14, 22);
  }

  const startY = orientation === 'portrait' ? 37 : 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, pageWidth / 2, startY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, pageWidth / 2, startY + 5, { align: 'center' });

  autoTable(doc, {
    startY: startY + 9,
    head: [columns],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY + 30;
  const sigY = Math.min(finalY + 12, doc.internal.pageSize.getHeight() - 35);

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  const sigX = pageWidth - 78;
  doc.text(`Cicalengka, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, sigX, sigY);
  doc.text('Mengetahui / Mengesahkan,', sigX, sigY + 5);
  doc.text('Direktur RSUD Cicalengka', sigX, sigY + 9);
  doc.setFont('helvetica', 'bold');
  doc.text(tpl?.directorName ?? 'dr. Hj. Yani Sumpena, M.K.M.', sigX, sigY + 24);
  doc.setFont('helvetica', 'normal');
  doc.text(tpl?.directorNip ?? 'NIP. 19720512 200212 2 004', sigX, sigY + 28.5);

  doc.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`);
}

export function generateIndividualAssessmentPdf(
  session: AssessmentSession,
  instruments: AssessmentInstrument[],
  tpl?: Partial<ReportTemplate>,
) {
  const emp = session.employee;
  if (!emp) return;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawKopSurat(doc, tpl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('FORMULIR HASIL ASSESSMENT TAHUNAN PEGAWAI TAHUN 2027', 105, 37, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Dasar: Surat Edaran Direktur Nomor ${tpl?.circularNumber ?? '800/SE-RSUD/XII/2026'}`, 105, 42, { align: 'center' });

  autoTable(doc, {
    startY: 46,
    body: [
      ['Nama Lengkap & Gelar', emp.fullNameWithTitle, 'Status Kepegawaian', emp.employmentStatus],
      ['NIP / NRP / No. Induk', emp.nipNrp, 'Unit Kerja', emp.unitName],
      ['Jabatan', emp.positionTitle, 'Atasan Langsung', emp.supervisorName || '-'],
      ['Asesor Penilai', session.assessorName || '-', 'Status Penilaian', session.status],
    ],
    theme: 'plain',
    styles: { fontSize: 8.5, cellPadding: 1.8 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 38 },
      1: { cellWidth: 58 },
      2: { fontStyle: 'bold', cellWidth: 36 },
      3: { cellWidth: 50 },
    },
  });

  const aspectRows = instruments.map((inst) => {
    const score = session.result?.aspectScores?.[String(inst.aspectNumber)] ?? 0;
    const note = session.aspectNotes?.[String(inst.aspectNumber)] ?? '-';
    return [inst.aspectNumber, inst.aspectName, `${inst.weight}%`, score.toFixed(2), note];
  });

  const afterIdY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 72;
  autoTable(doc, {
    startY: afterIdY + 3,
    head: [['No', 'Aspek Penilaian', 'Bobot', 'Nilai', 'Catatan Asesor']],
    body: aspectRows,
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 68 },
      2: { halign: 'right', cellWidth: 16 },
      3: { halign: 'right', cellWidth: 18, fontStyle: 'bold' },
      4: { cellWidth: 70 },
    },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Nilai Akhir Assessment: ${(session.result?.finalScore ?? 0).toFixed(2)}  |  Kategori: ${session.result?.category ?? '-'}`,
    14,
    afterTableY + 8,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Catatan Keseluruhan: ${session.overallNote || '-'}`, 14, afterTableY + 14, { maxWidth: 180 });
  doc.text(`Rekomendasi Tindak Lanjut: ${session.result?.followUpSummary || '-'}`, 14, afterTableY + 23, { maxWidth: 180 });

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Catatan: Hasil assessment merupakan bahan pertimbangan pembinaan dan tata kelola SDM, bukan keputusan otomatis pemberhentian/perpanjangan kontrak.',
    14,
    afterTableY + 32,
    { maxWidth: 182 },
  );

  const sigY = afterTableY + 42;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.text('Asesor Penilai,', 20, sigY);
  doc.text('Kepala Subbagian Kepegawaian,', 82, sigY);
  doc.text('Pegawai yang Dinilai,', 146, sigY);

  doc.setFont('helvetica', 'bold');
  doc.text(session.assessorName || '........................', 20, sigY + 20);
  doc.text(tpl?.hrHeadName ?? 'H. Dedi Kurniawan, S.Sos., M.Si.', 82, sigY + 20);
  doc.text(emp.fullNameWithTitle, 146, sigY + 20, { maxWidth: 50 });

  doc.save(`Assessment_${emp.nipNrp}_2027.pdf`);
}

export function generatePaktaIntegritasPdf(
  emp: Employee,
  commitments: readonly string[],
  signedAt: string,
  signatureText: string,
  tpl?: Partial<ReportTemplate>,
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  drawKopSurat(doc, tpl);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('PAKTA INTEGRITAS DAN KOMITMEN KINERJA TAHUN 2027', 105, 38, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Yang bertanda tangan di bawah ini:', 16, 47);

  autoTable(doc, {
    startY: 50,
    body: [
      ['Nama Lengkap', `: ${emp.fullNameWithTitle}`],
      ['NIP / NRP / No. Induk', `: ${emp.nipNrp}`],
      ['Jabatan', `: ${emp.positionTitle}`],
      ['Unit Kerja', `: ${emp.unitName}`],
      ['Status Kepegawaian', `: ${emp.employmentStatus}`],
    ],
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 1.4 },
    columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold' }, 1: { cellWidth: 130 } },
  });

  const y1 = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 76;
  doc.setFontSize(9);
  doc.text(
    'Dengan ini menyatakan berkomitmen penuh dan sanggup melaksanakan seluruh ketentuan berikut pada Tahun 2027:',
    16,
    y1 + 5,
    { maxWidth: 178 },
  );

  let curY = y1 + 13;
  commitments.forEach((c, idx) => {
    doc.text(`${idx + 1}. ${c}`, 18, curY, { maxWidth: 174 });
    curY += c.length > 82 ? 10 : 6.5;
  });

  curY += 6;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Catatan: Tandatangan digital pada sistem ini merupakan bukti persetujuan elektronik internal RSUD Cicalengka dan bukan tanda tangan elektronik tersertifikasi BSrE.',
    16,
    curY,
    { maxWidth: 178 },
  );

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.text(`Cicalengka, ${signedAt || new Date().toISOString().slice(0, 10)}`, 125, curY + 14);
  doc.text('Yang Membuat Pernyataan,', 125, curY + 19);
  if (signatureText.startsWith('data:image/')) {
    try {
      doc.addImage(signatureText, 'PNG', 125, curY + 21, 45, 16);
    } catch {
      doc.text('[Tertanda secara digital]', 125, curY + 30);
    }
  } else {
    doc.setFont('helvetica', 'italic');
    doc.text(signatureText || '[Tertanda secara digital]', 125, curY + 30);
  }
  doc.setFont('helvetica', 'bold');
  doc.text(emp.fullNameWithTitle, 125, curY + 42, { maxWidth: 70 });

  doc.save(`Pakta_Integritas_2027_${emp.nipNrp}.pdf`);
}
