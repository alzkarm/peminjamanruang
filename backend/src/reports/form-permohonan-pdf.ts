// eslint-disable-next-line @typescript-eslint/no-var-requires
const PDFDocument = require('pdfkit');
import * as QRCode from 'qrcode';
import { Readable } from 'stream';

export interface BookingPdfData {
  id: string;
  title: string;
  activityType: string;
  startTime: Date;
  endTime: Date;
  status: string;
  notes?: string | null;
  additionalFacilities?: string[];
  createdAt: Date;
  user: {
    fullName: string;
    username: string;
    unitName: string;
    role: string;
  };
  rooms?: Array<{
    id: string;
    name: string;
    code?: string | null;
    building?: string | null;
    capacity?: number | null;
    floor?: {
      name: string;
      level: number;
    } | null;
  }>;
  room?: {
    id: string;
    name: string;
    code?: string | null;
    building?: string | null;
    capacity?: number | null;
    floor?: {
      name: string;
      level: number;
    } | null;
  } | null;
  logistik?: Array<{
    jenisItem: string;
    jumlah: number;
    catatan?: string | null;
  }>;
  approvalLogs?: Array<{
    id: string;
    fromStatus: string;
    toStatus: string;
    notes?: string | null;
    createdAt: Date;
    approver?: {
      id?: string;
      fullName: string;
      role: string;
      unitName?: string;
    } | null;
  }>;
}

export async function generateBookingFormPdf(booking: BookingPdfData): Promise<Readable> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 36, bottom: 36, left: 40, right: 40 },
    compress: false,
    info: {
      Title: `Form Permohonan Peminjaman Ruang - ${booking.id.slice(0, 8).toUpperCase()}`,
      Author: 'Universitas YARSI - SIPERU Engine',
      Subject: 'Dokumen Resmi Permohonan Peminjaman Ruangan & Fasilitas Kampus',
    },
  });

  // Data Extraction
  const ticketNumber = `YARSI-BK-${booking.id.slice(0, 8).toUpperCase()}`;
  const startWib = new Date(booking.startTime).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const endWib = new Date(booking.endTime).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateFormatted = new Date(booking.startTime).toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const submitFormatted = new Date(booking.createdAt).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' WIB';

  // Room List Extraction (Multi-room)
  const roomList = (booking.rooms && booking.rooms.length > 0)
    ? booking.rooms
    : (booking.room ? [booking.room] : []);

  // Audit Trail Extraction
  const logs = booking.approvalLogs || [];

  // Verifikator (Audit Trail): Look for VERIFIED transition or admin check
  const verifierLog = logs.find((l) => l.toStatus === 'VERIFIED') ||
    logs.find((l) => l.approver && (l.approver.role === 'ADMIN' || l.approver.role === 'SUPERADMIN') && l.toStatus !== 'PENDING');

  // Approver (Final Approval): Look for APPROVED transition
  const approverLog = logs.find((l) => l.toStatus === 'APPROVED');

  const verifierInfo = {
    isDone: Boolean(verifierLog),
    name: verifierLog?.approver?.fullName || '-',
    role: verifierLog?.approver?.role === 'ADMIN'
      ? 'Staf Pengelola / Admin LPF'
      : (verifierLog?.approver?.role === 'SUPERADMIN' ? 'Superadmin Kampus' : 'Verifikator Administrasi'),
    date: verifierLog
      ? new Date(verifierLog.createdAt).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
      : '-',
    notes: verifierLog?.notes || '-',
  };

  const approverInfo = {
    isDone: Boolean(approverLog) || booking.status === 'APPROVED',
    name: approverLog?.approver?.fullName || (booking.status === 'APPROVED' ? 'Pimpinan / Sekretariat Yayasan' : '-'),
    role: approverLog?.approver?.role === 'SUPERADMIN'
      ? 'Sekretariat Yayasan / Pimpinan YARSI'
      : 'Penyetujui / Superadmin',
    date: approverLog
      ? new Date(approverLog.createdAt).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
      : '-',
    status: booking.status === 'APPROVED' ? 'APPROVED' : (booking.status === 'VERIFIED' ? 'VERIFIED' : 'PENDING'),
  };

  // Generate QR Code Buffer
  const qrData = `UNIVERSITAS YARSI\nNOMOR: ${ticketNumber}\nKEGIATAN: ${booking.title}\nPEMOHON: ${booking.user.fullName} (${booking.user.unitName})\nSTATUS: ${booking.status}\nVERIFIKASI: https://siperu.yarsi.ac.id/verify/${booking.id}`;
  let qrBuffer: Buffer | null = null;
  try {
    qrBuffer = await QRCode.toBuffer(qrData, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 140,
      color: {
        dark: '#006A4E',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.error('Failed to generate QR Code for PDF:', err);
  }

  // --- RENDERING PDF ---
  const pageWidth = 595.28;
  const contentWidth = pageWidth - 80; // margins 40 left & right -> 515.28

  // 1. KOP SURAT RESMI UNIVERSITAS YARSI
  doc.rect(40, 36, contentWidth, 72).fill('#F8FAF9');

  doc.font('Helvetica-Bold').fontSize(14).fillColor('#006A4E');
  doc.text('UNIVERSITAS YARSI', 48, 44);

  doc.font('Helvetica-Bold').fontSize(10).fillColor('#1E293B');
  doc.text('SISTEM INFORMASI PERMOHONAN PEMINJAMAN RUANGAN (SIPERU)', 48, 62);

  doc.font('Helvetica').fontSize(8).fillColor('#64748B');
  doc.text('Jl. Letjen Suprapto No. Kav 13, Cempaka Putih, Jakarta Pusat, DKI Jakarta 10510', 48, 76);
  doc.text('Telepon: (021) 4244574  |  Situs Web: https://yarsi.ac.id', 48, 88);

  // Ticket Badge in Header right
  doc.rect(pageWidth - 175, 44, 130, 22).lineWidth(1).strokeColor('#006A4E').fillAndStroke('#E6F5F0', '#006A4E');
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#006A4E');
  doc.text(ticketNumber, pageWidth - 175, 50, { width: 130, align: 'center' });

  // Double horizontal rule
  doc.strokeColor('#006A4E').lineWidth(2).moveTo(40, 114).lineTo(pageWidth - 40, 114).stroke();
  doc.strokeColor('#94A3B8').lineWidth(0.5).moveTo(40, 117).lineTo(pageWidth - 40, 117).stroke();

  // Document Title
  let currentY = 126;
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#0F172A');
  doc.text('FORMULIR PERMOHONAN PEMINJAMAN RUANG & SARANA PRASARANA', 40, currentY, {
    width: contentWidth,
    align: 'center',
  });

  currentY += 18;

  // Helper row drawer
  const drawSectionHeader = (title: string, yPos: number) => {
    doc.rect(40, yPos, contentWidth, 18).fill('#F1F5F9');
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A');
    doc.text(title, 48, yPos + 4);
    return yPos + 22;
  };

  const drawFieldRow = (label: string, value: string, yPos: number, isLast = false) => {
    const valText = (value && value.trim().length > 0) ? value.trim() : '-';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569');
    doc.text(label, 48, yPos, { width: 140 });
    doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
    doc.text(`: ${valText}`, 190, yPos, { width: contentWidth - 160 });
    const rowHeight = Math.max(14, doc.heightOfString(`: ${valText}`, { width: contentWidth - 160 }));
    if (!isLast) {
      doc.strokeColor('#E2E8F0').lineWidth(0.5).moveTo(48, yPos + rowHeight + 2).lineTo(pageWidth - 48, yPos + rowHeight + 2).stroke();
    }
    return yPos + rowHeight + 5;
  };

  // --- SECTION I: IDENTITAS PEMOHON ---
  currentY = drawSectionHeader('I. DATA IDENTITAS PEMOHON', currentY);
  currentY = drawFieldRow('Nama Lengkap', booking.user.fullName || '-', currentY);
  currentY = drawFieldRow('NIM / NPM', booking.user.username || '-', currentY);


  currentY += 6;

  // --- SECTION II: RINCIAN KEGIATAN & RUANGAN ---
  currentY = drawSectionHeader('II. RINCIAN KEGIATAN & RUANGAN', currentY);
  currentY = drawFieldRow('Nama / Judul Kegiatan', booking.title || '-', currentY);
  currentY = drawFieldRow('Kategori Aktivitas', booking.activityType || '-', currentY);
  currentY = drawFieldRow('Fakultas / Unit', booking.user.unitName || '-', currentY);
  currentY = drawFieldRow('Waktu Pelaksanaan', `${dateFormatted} | Pukul ${startWib} - ${endWib} WIB`, currentY);

  // Multi-room list display
  const roomsDisplay = roomList.length > 0
    ? roomList.map((r, idx) => {
      const floorText = r.floor ? `(Lt. ${r.floor.level} - ${r.floor.name})` : '';
      const bldText = r.building ? `Gedung ${r.building}` : '';
      return `${idx + 1}. ${r.name} ${floorText} ${bldText}`.trim();
    }).join('\n')
    : '-';
  currentY = drawFieldRow('Ruangan (Multi-Ruang)', roomsDisplay, currentY);

  // Facilities
  const facilitiesList: string[] = [];
  const addFacilities = Array.isArray(booking.additionalFacilities)
    ? (booking.additionalFacilities as string[])
    : [];
  if (addFacilities.length > 0) {
    facilitiesList.push(...addFacilities);
  }
  if (booking.logistik && booking.logistik.length > 0) {
    booking.logistik.forEach((l) => {
      facilitiesList.push(`${l.jenisItem} (${l.jumlah} unit${l.catatan ? ` - ${l.catatan}` : ''})`);
    });
  }
  const facilitiesDisplay = facilitiesList.length > 0 ? facilitiesList.join(', ') : '-';
  currentY = drawFieldRow('Fasilitas & Logistik', facilitiesDisplay, currentY);

  // Notes (Optional)
  const notesDisplay = booking.notes && booking.notes.trim().length > 0 ? booking.notes.trim() : '-';
  currentY = drawFieldRow('Keterangan / Catatan', notesDisplay, currentY, true);

  currentY += 8;

  // --- SECTION III: TABEL JEJAK VERIFIKASI & PERSETUJUAN (AUDIT TRAIL 3 KOLOM) ---
  currentY = drawSectionHeader('III. JEJAK VERIFIKASI & PERSETUJUAN (AUDIT TRAIL RESMI)', currentY);

  const colWidth = (contentWidth - 16) / 3; // ~166 pt each
  const colHeight = 116;
  const col1X = 40;
  const col2X = col1X + colWidth + 8;
  const col3X = col2X + colWidth + 8;
  const boxY = currentY + 4;

  // Helper box drawer for Audit Trail metadata (without dashed signature box)
  const drawApprovalBox = (
    x: number,
    columnNumber: number,
    columnLabel: string,
    badgeText: string,
    badgeColor: string,
    badgeBg: string,
    personName: string,
    roleTitle: string,
    timestamp: string,
    notes?: string
  ) => {
    // Box frame
    doc.rect(x, boxY, colWidth, colHeight).lineWidth(0.8).strokeColor('#CBD5E1').fillAndStroke('#FFFFFF', '#CBD5E1');

    // Header strip
    doc.rect(x, boxY, colWidth, 22).fill('#F8FAF9');
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#006A4E');
    doc.text(`${columnNumber}. ${columnLabel}`, x + 6, boxY + 6, { width: colWidth - 12, align: 'center' });

    // Status Badge
    doc.rect(x + 10, boxY + 28, colWidth - 20, 18).fill(badgeBg);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(badgeColor);
    doc.text(badgeText, x + 10, boxY + 33, { width: colWidth - 20, align: 'center' });

    // Processing Account Metadata
    const metaY = boxY + 54;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A');
    doc.text(personName || '-', x + 6, metaY, { width: colWidth - 12, align: 'center' });

    doc.font('Helvetica').fontSize(7.5).fillColor('#475569');
    doc.text(roleTitle || '-', x + 6, metaY + 12, { width: colWidth - 12, align: 'center' });

    doc.font('Helvetica').fontSize(7).fillColor('#64748B');
    doc.text(timestamp || '-', x + 6, metaY + 23, { width: colWidth - 12, align: 'center' });

    if (notes && notes !== '-') {
      doc.font('Helvetica-Oblique').fontSize(6.5).fillColor('#334155');
      doc.text(`"${notes.slice(0, 42)}${notes.length > 42 ? '...' : ''}"`, x + 6, metaY + 34, {
        width: colWidth - 12,
        align: 'center',
      });
    }
  };

  // 1. Pemohon
  drawApprovalBox(
    col1X,
    1,
    'Pemohon',
    'DIAJUKAN (SUBMITTED)',
    '#006A4E',
    '#E6F5F0',
    booking.user.fullName,
    booking.user.unitName || 'Pemohon Kegiatan',
    submitFormatted
  );

  // 2. Verifikator
  drawApprovalBox(
    col2X,
    2,
    'Verifikator',
    verifierInfo.isDone ? 'TERVERIFIKASI (VERIFIED)' : 'MENUNGGU VERIFIKASI',
    verifierInfo.isDone ? '#0369A1' : '#B45309',
    verifierInfo.isDone ? '#E0F2FE' : '#FEF3C7',
    verifierInfo.name,
    verifierInfo.role,
    verifierInfo.date,
    verifierInfo.notes
  );

  // 3. Approver
  const isApproved = booking.status === 'APPROVED';
  drawApprovalBox(
    col3X,
    3,
    'Approver',
    isApproved ? 'DISETUJUI (APPROVED)' : (booking.status === 'REJECTED' ? 'DITOLAK (REJECTED)' : 'BELUM DISETUJUI'),
    isApproved ? '#006A4E' : '#B45309',
    isApproved ? '#E6F5F0' : '#FEF3C7',
    approverInfo.name,
    approverInfo.role,
    approverInfo.date
  );

  // Footer & Disclaimer
  const footerY = boxY + colHeight + 14;
  doc.strokeColor('#E2E8F0').lineWidth(0.5).moveTo(40, footerY).lineTo(pageWidth - 40, footerY).stroke();
  doc.font('Helvetica').fontSize(6.5).fillColor('#94A3B8');
  const nowWib = new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'full',
    timeStyle: 'medium',
  }) + ' WIB';
  doc.text(`Dokumen ini dicetak otomatis dari SIPERU Universitas YARSI pada ${nowWib}. Sah dan mengikat tanpa stempel basah.`, 40, footerY + 4, {
    width: contentWidth,
    align: 'center',
  });

  doc.end();
  return doc;
}
