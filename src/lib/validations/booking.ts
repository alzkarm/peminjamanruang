import { z } from 'zod';

/**
 * Validation schema for booking application form (SIPERU YARSI)
 * Task 34: Keterangan / notes is optional (.optional() / .nullable(), without .min(1))
 * Task 32: roomIds is array of strings (multi-room)
 * Task 33: Fakultas / Unit validation
 */
export const bookingFormSchema = z.object({
  title: z
    .string()
    .min(3, 'Nama kegiatan minimal 3 karakter.')
    .max(200, 'Nama kegiatan maksimal 200 karakter.'),
  category: z.string().min(1, 'Tipe aktivitas wajib dipilih.'),
  
  // Task 32: Multi-room selection
  roomIds: z
    .array(z.string())
    .min(1, 'Minimal 1 ruangan harus dipilih.'),
  roomId: z.string().optional(),

  // Schedule
  date: z.string().min(1, 'Tanggal kegiatan wajib diisi.'),
  startTime: z.string().min(1, 'Jam mulai wajib diisi.'),
  endTime: z.string().min(1, 'Jam selesai wajib diisi.'),
  estimatedAttendees: z
    .number()
    .min(1, 'Estimasi peserta minimal 1 orang.'),

  // Task 33: Fakultas / Unit Kerja Pemohon
  userOrganization: z
    .string()
    .min(2, 'Fakultas / Unit kerja minimal 2 karakter.'),
  userPhone: z.string().optional(),

  // Task 34: Relaksasi field keterangan menjadi OPSIONAL (tidak ada .min(1))
  keterangan: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  description: z.string().optional().nullable(),

  // Facilities & Logistics
  additionalFacilities: z.array(z.string()).optional().default([]),
  logistik: z
    .array(
      z.object({
        jenisItem: z.string(),
        jumlah: z.number().min(1),
        catatan: z.string().optional(),
      })
    )
    .optional(),

  isLeaderApproved: z.boolean().optional().default(false),
});

export type BookingFormData = z.infer<typeof bookingFormSchema>;
