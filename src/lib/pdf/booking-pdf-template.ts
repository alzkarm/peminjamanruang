/**
 * PDF Booking Form Template Specification & Helpers
 *
 * The official server-side PDF generator using PDFKit is located at:
 * backend/src/reports/form-permohonan-pdf.ts
 *
 * Template Specification (Sprint 8 - Task 37 & 38):
 * - Section headers (I, II, III): Clean background banner (#F1F5F9) without green left vertical bar accent.
 * - Section III (Audit Trail):
 *   - No dashed digital signature boxes.
 *   - 3 Column layout: 1. Pemohon, 2. Verifikator, 3. Approver.
 *   - Metadata display: Account name, role/department, timestamp, and notes.
 * - Download endpoint: Accessible to Superadmin, Admin, and the Requester (Pemohon).
 */

export interface BookingPdfAuditColumn {
  title: string;
  name: string;
  role: string;
  timestamp: string;
  notes?: string;
}

export const BOOKING_PDF_COLUMNS = [
  '1. Pemohon',
  '2. Verifikator',
  '3. Approver',
] as const;

export const BOOKING_PDF_CONFIG = {
  headerAccentBar: false, // Removed thick green vertical accent bar
  sectionBannerBg: '#F1F5F9',
  hasSignatureStampBox: false, // Removed dashed border stamp box
};
