import {
  Injectable,
  ConflictException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  UnauthorizedException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { randomUUID, createHmac } from 'crypto';
import { PrismaService } from '@/prisma/prisma.service';
import {
  CreateBookingDto,
  UpdateBookingStatusDto,
  UpdateBatchStatusDto,
  QueryBookingDto,
  RescheduleBookingDto,
} from './dto/create-booking.dto';
import { BookingStatus, Role } from '@/common/types';
import { BookingStatus as PrismaBookingStatus } from '@prisma/client';
import { SchedulingService } from '../scheduling/scheduling.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Cron } from '@nestjs/schedule';
@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduling: SchedulingService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Collision-Proof Atomic Booking Creator (Supports Single & Recurring Semester Bookings)
   */
  async create(userId: string, dto: CreateBookingDto, uploadedAttachmentUrl?: string, requesterName = 'Pemohon') {
    const baseStart = new Date(dto.startTime);
    const baseEnd = new Date(dto.endTime);

    if (baseStart >= baseEnd) {
      throw new BadRequestException('Waktu mulai harus lebih awal dari waktu selesai.');
    }

    // Cek sanksi penalti aktif (Task 2.2 Anti-Ghost Booking / Cooling-down)
    const activePenalty = await (this.prisma as any).userPenalty?.findFirst?.({
      where: {
        userId,
        isActive: true,
        coolingDownUntil: { gt: new Date() },
      },
    });
    if (activePenalty) {
      const untilDate = new Date(activePenalty.coolingDownUntil).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      throw new BadRequestException(
        `Akun Anda sedang dalam masa sanksi cooling-down akibat pelanggaran No-Show hingga ${untilDate}. Alasan: ${activePenalty.reason}`
      );
    }

    // Abaikan URL lampiran dari client: hanya file yang benar-benar diunggah lewat
    // endpoint ini yang boleh disimpan. Kalau tidak, penyerang bisa menyimpan URL
    // lampiran milik booking lain (IDOR) sebagai "dokumenUrl".
    const finalAttachmentUrl = uploadedAttachmentUrl;
    const finalNotes = dto.notes || dto.catatan;
    const dates = dto.dates && dto.dates.length > 0 ? dto.dates : [null];

    const isMultiple = dates.length > 1;
    const isRecurring =
      isMultiple ||
      (finalNotes &&
        (finalNotes.toLowerCase().includes('rutin semester') ||
          finalNotes.toLowerCase().includes('peminjaman rutin') ||
          finalNotes.toLowerCase().includes('pengulangan') ||
          finalNotes.toLowerCase().includes('multi-hari') ||
          finalNotes.toLowerCase().includes('pengulangan rutin')));
    const bulkGroupId = isRecurring ? `bulk-recur-${Date.now()}-${randomUUID().slice(0, 8)}` : null;

    const rawRoomIds = (dto.roomIds && dto.roomIds.length > 0)
      ? dto.roomIds
      : (dto.roomId ? [dto.roomId] : []);
    const cleanRoomIds = Array.from(new Set(rawRoomIds.filter(Boolean)));
    if (cleanRoomIds.length === 0) {
      throw new BadRequestException('Minimal satu ruangan harus dipilih.');
    }
    const primaryRoomId = cleanRoomIds[0];

    return this.scheduling.inSerializableTransaction(async (tx) => {
      let firstBooking: any = null;

      for (const dateStr of dates) {
        let sessionStart: Date;
        let sessionEnd: Date;

        if (dateStr) {
          const [year, month, day] = dateStr.split('-').map(Number);
          sessionStart = new Date(baseStart);
          sessionStart.setFullYear(year, month - 1, day);

          sessionEnd = new Date(baseEnd);
          sessionEnd.setFullYear(year, month - 1, day);
        } else {
          sessionStart = baseStart;
          sessionEnd = baseEnd;
        }

        // Validasi ketersediaan terhadap SETIAP ruangan yang dipilih (multi-room conflict check)
        for (const rid of cleanRoomIds) {
          await this.scheduling.assertAvailable(
            rid,
            sessionStart,
            sessionEnd,
            undefined,
            tx,
          );
        }

        const newBooking = await tx.booking.create({
          data: {
            userId,
            roomId: primaryRoomId,
            rooms: {
              connect: cleanRoomIds.map((id) => ({ id })),
            },
            title: dto.title,
            activityType: dto.activityType,
            startTime: sessionStart,
            endTime: sessionEnd,
            status: BookingStatus.PENDING,
            additionalFacilities: dto.additionalFacilities ?? [],
            notes: finalNotes,
            attachmentUrl: finalAttachmentUrl,
            dokumenUrl: finalAttachmentUrl,
            isLeaderApproved: dto.isLeaderApproved ?? false,
            bulkGroupId,
            logistik: dto.logistik && dto.logistik.length > 0 ? {
              create: dto.logistik.map((item) => ({
                jenisItem: item.jenisItem,
                jumlah: item.jumlah,
                catatan: item.catatan,
              })),
            } : undefined,
          },
          include: {
            room: { include: { floor: true } },
            rooms: { include: { floor: true } },
            user: { select: { id: true, fullName: true, username: true, unitName: true, role: true } },
            logistik: true,
          },
        });

        await tx.approvalLog.create({
          data: {
            bookingId: newBooking.id,
            approverId: userId,
            fromStatus: PrismaBookingStatus.PENDING,
            toStatus: PrismaBookingStatus.PENDING,
            notes: isMultiple
              ? `Permohonan peminjaman sesi (${dateStr}) berhasil diajukan.`
              : 'Permohonan peminjaman berhasil diajukan oleh pemohon.',
          },
        });

        if (!firstBooking) {
          firstBooking = newBooking;
        }
      }
      if (firstBooking) {
        await this.notifications.notifyNewSubmission(tx, firstBooking.id, firstBooking.title, requesterName);
      }
      this.logger.log(`Created atomic booking(s) in room(s) [${cleanRoomIds.join(', ')}] by user ${userId} (${dates.length} session(s))`);
      return firstBooking;
    });
  }

  /**
   * Dua tahap persetujuan: PENDING -> VERIFIED (Admin/Superadmin) -> APPROVED (Superadmin).
   * Admin yang menekan Setujui otomatis diarahkan ke VERIFIED; approval final hanya Superadmin.
   */
  async updateStatus(
    bookingId: string,
    currentUser: { id: string; role: string; fullName: string },
    dto: UpdateBookingStatusDto,
  ) {
    return this.scheduling.inSerializableTransaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { room: true, user: true },
      });

      if (!booking) {
        throw new NotFoundException('Peminjaman tidak ditemukan.');
      }

      const currentStatus = booking.status as BookingStatus;
      let targetStatus = dto.status;
      const notes = (dto.notes || dto.catatan || '').trim();
      const userRole = currentUser.role as Role;
      const isAdmin = userRole === Role.ADMIN || userRole === Role.SUPERADMIN;

      // Cegah mutasi pada booking berstatus terminal
      if (currentStatus === BookingStatus.CANCELED) {
        throw new BadRequestException('Peminjaman ini sudah dibatalkan sebelumnya dan tidak dapat diubah lagi.');
      }
      if (currentStatus === BookingStatus.EXPIRED) {
        throw new BadRequestException('Peminjaman ini telah kedaluwarsa dan tidak dapat diubah lagi.');
      }
      if (currentStatus === BookingStatus.NO_SHOW) {
        throw new BadRequestException('Peminjaman ini telah ditandai tidak hadir (No-Show).');
      }

      // Validation for Catatan Wajib when returning or rejecting
      if (targetStatus === BookingStatus.REJECTED || targetStatus === BookingStatus.RETURNED) {
        if (!notes) {
          throw new BadRequestException('Catatan alasan wajib diisi ketika permohonan ditolak atau dikembalikan untuk revisi.');
        }
        if (!isAdmin) {
          throw new ForbiddenException('Anda tidak berwenang menolak atau mengembalikan permohonan ini.');
        }
      }

      // State Machine Transition Rules — dua tahap, dengan auto-routing admin.
      if (targetStatus === BookingStatus.CANCELED) {
        const isOwner = booking.userId === currentUser.id;
        if (!isOwner && !isAdmin) {
          throw new ForbiddenException('Hanya pemohon atau Admin yang dapat membatalkan permohonan.');
        }
        if (currentStatus === BookingStatus.APPROVED && userRole !== Role.SUPERADMIN) {
          throw new BadRequestException('Peminjaman yang telah disetujui hanya dapat dibatalkan oleh Superadmin.');
        }
      } else if (targetStatus === BookingStatus.VERIFIED) {
        if (!isAdmin) {
          throw new ForbiddenException('Hanya Admin atau Superadmin yang berwenang memverifikasi permohonan.');
        }
      } else if (targetStatus === BookingStatus.APPROVED) {
        if (userRole === Role.ADMIN) {
          targetStatus = BookingStatus.VERIFIED;
          this.logger.log(`Auto-routing booking ${booking.id} to VERIFIED for Superadmin final approval`);
        } else if (userRole !== Role.SUPERADMIN) {
          throw new ForbiddenException('Persetujuan final hanya dapat diberikan oleh Superadmin.');
        }
      } else if (targetStatus === BookingStatus.PENDING || targetStatus === BookingStatus.EXPIRED) {
        if (booking.userId !== currentUser.id && !isAdmin) {
          throw new ForbiddenException('Anda tidak berhak mengubah status peminjaman milik pengguna lain.');
        }
      } else if (booking.userId !== currentUser.id && !isAdmin) {
        throw new ForbiddenException('Anda tidak berhak mengubah status peminjaman milik pengguna lain.');
      }

      // Determine if we should update all sessions in recurring series
      const shouldApplyToGroup = dto.applyToRecurringGroup && !!booking.bulkGroupId;
      const targetBookings = shouldApplyToGroup
        ? await tx.booking.findMany({
            where: {
              bulkGroupId: booking.bulkGroupId,
              status: currentStatus as PrismaBookingStatus,
            },
            include: { room: true, user: true },
          })
        : [booking];

      // Default notes formatting
      let finalLogNote = notes;
      if (!finalLogNote) {
        if (targetStatus === BookingStatus.VERIFIED) {
          finalLogNote = `Diverifikasi oleh ${currentUser.fullName}.${shouldApplyToGroup ? ` (Seluruh ${targetBookings.length} sesi rutin)` : ''}`;
        } else if (targetStatus === BookingStatus.RECOMMENDED) {
          finalLogNote = `Direkomendasikan oleh ${currentUser.fullName}.${shouldApplyToGroup ? ` (Seluruh ${targetBookings.length} sesi rutin)` : ''}`;
        } else if (targetStatus === BookingStatus.APPROVED) {
          finalLogNote = `Permohonan disetujui resmi oleh ${currentUser.fullName} (${userRole}).${shouldApplyToGroup ? ` (Seluruh ${targetBookings.length} sesi rutin)` : ''}`;
        } else if (targetStatus === BookingStatus.CANCELED) {
          finalLogNote = `Peminjaman dibatalkan oleh ${currentUser.fullName}.${shouldApplyToGroup ? ` (Seluruh ${targetBookings.length} sesi rutin)` : ''}`;
        } else {
          finalLogNote = `Status diubah menjadi ${targetStatus} oleh ${currentUser.fullName}.${shouldApplyToGroup ? ` (Seluruh ${targetBookings.length} sesi rutin)` : ''}`;
        }
      }

      let primaryUpdated: any = null;

      for (const b of targetBookings) {
        const isReschedulePending = b.status === PrismaBookingStatus.RESCHEDULE_PENDING;
        const checkRoomId = (isReschedulePending && (b as any).rescheduleRoomId) || b.roomId;
        const checkStartTime = (isReschedulePending && (b as any).rescheduleStartTime) || b.startTime;
        const checkEndTime = (isReschedulePending && (b as any).rescheduleEndTime) || b.endTime;

        if (
          targetStatus === BookingStatus.APPROVED ||
          targetStatus === BookingStatus.RECOMMENDED ||
          targetStatus === BookingStatus.VERIFIED
        ) {
          await this.scheduling.assertAvailable(
            checkRoomId,
            checkStartTime,
            checkEndTime,
            b.id,
            tx,
          );
        }

        const passToken = (b as any).passToken || (targetStatus === BookingStatus.APPROVED ? `PASS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}` : undefined);

        const rescheduleCommitData = isReschedulePending && targetStatus === BookingStatus.APPROVED
          ? {
              startTime: checkStartTime,
              endTime: checkEndTime,
              roomId: checkRoomId,
              rescheduleStartTime: null,
              rescheduleEndTime: null,
              rescheduleRoomId: null,
              rescheduleReason: null,
            }
          : isReschedulePending && (targetStatus === BookingStatus.REJECTED || targetStatus === BookingStatus.RETURNED || targetStatus === BookingStatus.CANCELED)
            ? {
                rescheduleStartTime: null,
                rescheduleEndTime: null,
                rescheduleRoomId: null,
                rescheduleReason: null,
              }
            : {};

        const updated = await tx.booking.update({
          where: { id: b.id },
          data: {
            status: targetStatus as PrismaBookingStatus,
            ...(passToken ? { passToken } : {}),
            ...rescheduleCommitData,
          },
          include: {
            room: { include: { floor: true } },
            user: true,
            logistik: true,
            approvalLogs: { orderBy: { createdAt: 'desc' } },
          },
        });

        await tx.approvalLog.create({
          data: {
            bookingId: b.id,
            approverId: currentUser.id,
            fromStatus: currentStatus as PrismaBookingStatus,
            toStatus: targetStatus as PrismaBookingStatus,
            notes: finalLogNote,
          },
        });

        if (b.userId !== currentUser.id) {
          await this.notifications.notifyBookingStatus(
            tx, b.userId, b.id, b.title, targetStatus, currentUser.fullName, notes,
          );
        }

        if (targetStatus === BookingStatus.VERIFIED) {
          await this.notifications.notifyAwaitingApproval(tx, b.id, b.title, currentUser.fullName);
        }
        if (b.id === booking.id || !primaryUpdated) {
          primaryUpdated = updated;
        }
      }

      this.logger.log(`Booking ${booking.id} (${targetBookings.length} session(s)) transitioned from ${currentStatus} -> ${targetStatus} by ${currentUser.fullName} (${userRole})`);
      return primaryUpdated;
    });
  }

  /**
   * Batch Status Transition Handler — dua tahap (VERIFIED admin, APPROVED superadmin).
   */
  async updateBatchStatus(
    currentUser: { id: string; role: string; fullName: string },
    dto: UpdateBatchStatusDto,
  ) {
    return this.scheduling.inSerializableTransaction(async (tx) => {
      const results: any[] = [];
      const userRole = currentUser.role as Role;

      for (const bookingId of dto.bookingIds) {
        const booking = await tx.booking.findUnique({
          where: { id: bookingId },
          include: { room: true, user: true },
        });

        if (!booking) continue;

        const currentStatus = booking.status as BookingStatus;
        let targetStatus = dto.status;
        const notes = (dto.notes || dto.catatan || '').trim();
        const isAdmin = userRole === Role.ADMIN || userRole === Role.SUPERADMIN;

        if (targetStatus === BookingStatus.REJECTED || targetStatus === BookingStatus.RETURNED) {
          if (!notes) {
            throw new BadRequestException('Catatan alasan wajib diisi ketika permohonan ditolak atau dikembalikan untuk revisi.');
          }
          if (!isAdmin) {
            throw new ForbiddenException('Anda tidak berwenang menolak atau mengembalikan permohonan ini.');
          }
        }

        if (targetStatus === BookingStatus.CANCELED) {
          const isOwner = booking.userId === currentUser.id;
          if (!isOwner && !isAdmin) {
            throw new ForbiddenException('Hanya pemohon atau Admin yang dapat membatalkan permohonan.');
          }
          if (currentStatus === BookingStatus.APPROVED && userRole !== Role.SUPERADMIN) {
            throw new BadRequestException('Peminjaman yang telah disetujui hanya dapat dibatalkan oleh Superadmin.');
          }
        } else if (targetStatus === BookingStatus.VERIFIED) {
          if (!isAdmin) {
            throw new ForbiddenException('Hanya Admin atau Superadmin yang berwenang memverifikasi permohonan.');
          }
        } else if (targetStatus === BookingStatus.APPROVED) {
          if (userRole === Role.ADMIN) {
            targetStatus = BookingStatus.VERIFIED;
          } else if (userRole !== Role.SUPERADMIN) {
            throw new ForbiddenException('Persetujuan final hanya dapat diberikan oleh Superadmin.');
          }
        } else if (booking.userId !== currentUser.id && !isAdmin) {
          throw new ForbiddenException('Anda tidak berhak mengubah status peminjaman milik pengguna lain.');
        }

        const isReschedulePending = booking.status === PrismaBookingStatus.RESCHEDULE_PENDING;
        const checkRoomId = (isReschedulePending && (booking as any).rescheduleRoomId) || booking.roomId;
        const checkStartTime = (isReschedulePending && (booking as any).rescheduleStartTime) || booking.startTime;
        const checkEndTime = (isReschedulePending && (booking as any).rescheduleEndTime) || booking.endTime;

        if (
          targetStatus === BookingStatus.APPROVED ||
          targetStatus === BookingStatus.RECOMMENDED ||
          targetStatus === BookingStatus.VERIFIED
        ) {
          await this.scheduling.assertAvailable(
            checkRoomId,
            checkStartTime,
            checkEndTime,
            booking.id,
            tx,
          );
        }

        const passToken = (booking as any).passToken || (targetStatus === BookingStatus.APPROVED ? `PASS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}` : undefined);

        const rescheduleCommitData = isReschedulePending && targetStatus === BookingStatus.APPROVED
          ? {
              startTime: checkStartTime,
              endTime: checkEndTime,
              roomId: checkRoomId,
              rescheduleStartTime: null,
              rescheduleEndTime: null,
              rescheduleRoomId: null,
              rescheduleReason: null,
            }
          : isReschedulePending && (targetStatus === BookingStatus.REJECTED || targetStatus === BookingStatus.RETURNED || targetStatus === BookingStatus.CANCELED)
            ? {
                rescheduleStartTime: null,
                rescheduleEndTime: null,
                rescheduleRoomId: null,
              }
            : {};

        const updated = await tx.booking.update({
          where: { id: bookingId },
          data: {
            status: targetStatus as PrismaBookingStatus,
            ...(passToken ? { passToken } : {}),
            ...rescheduleCommitData,
          },
          include: {
            room: { include: { floor: true } },
            user: true,
            logistik: true,
            approvalLogs: { orderBy: { createdAt: 'desc' } },
          },
        });

        let finalLogNote = notes;
        if (!finalLogNote) {
          if (targetStatus === BookingStatus.VERIFIED) {
            finalLogNote = `Diverifikasi oleh ${currentUser.fullName}.`;
          } else if (targetStatus === BookingStatus.RECOMMENDED) {
            finalLogNote = `Direkomendasikan oleh ${currentUser.fullName}.`;
          } else if (targetStatus === BookingStatus.APPROVED) {
            finalLogNote = `Permohonan disetujui secara resmi oleh ${currentUser.fullName} (${userRole}).`;
          } else if (targetStatus === BookingStatus.CANCELED) {
            finalLogNote = `Peminjaman dibatalkan oleh ${currentUser.fullName}.`;
          } else {
            finalLogNote = `Status diubah menjadi ${targetStatus} oleh ${currentUser.fullName}.`;
          }
        }

        await tx.approvalLog.create({
          data: {
            bookingId: booking.id,
            approverId: currentUser.id,
            fromStatus: currentStatus as PrismaBookingStatus,
            toStatus: targetStatus as PrismaBookingStatus,
            notes: finalLogNote,
          },
        });

        if (booking.userId !== currentUser.id) {
          await this.notifications.notifyBookingStatus(
            tx, booking.userId, booking.id, booking.title, targetStatus, currentUser.fullName, notes,
          );
        }
        if (targetStatus === BookingStatus.VERIFIED) {
          await this.notifications.notifyAwaitingApproval(tx, booking.id, booking.title, currentUser.fullName);
        }
        results.push(updated);
      }

      this.logger.log(`Batch updated ${results.length} booking(s) to ${dto.status} by ${currentUser.fullName}`);
      return results;
    });
  }

  /**
   * Dedicated Cancel Booking Handler (Prioritas 6)
   */
  async cancelBooking(
    bookingId: string,
    currentUser: { id: string; role: string; fullName: string },
    reason?: string,
  ) {
    return this.updateStatus(bookingId, currentUser, {
      status: BookingStatus.CANCELED,
      notes: reason || `Dibatalkan oleh pemohon/admin (${currentUser.fullName})`,
    });
  }

  async findAll(query: QueryBookingDto, currentUser?: { id: string; role: Role }) {
    const { status, roomId, userId, startDate, endDate, isSpecialRoom } = query;

    // Filter ruangan dari query (?isSpecialRoom=...) murni display, tanpa
    // batasan akses berbasis role.
    const roomFilter = isSpecialRoom !== undefined ? { room: { isSpecialRoom } } : {};

    // Role USER hanya boleh melihat miliknya sendiri; ADMIN/SUPERADMIN tanpa filter user.
    const isAdmin =
      currentUser != null && (currentUser.role === Role.ADMIN || currentUser.role === Role.SUPERADMIN);
    const effectiveUserId = !currentUser || isAdmin ? userId : currentUser.id;

    return this.prisma.booking.findMany({
      where: {
        ...(status ? { status: status as PrismaBookingStatus } : {}),
        ...(roomId ? {
          OR: [
            { roomId },
            { rooms: { some: { id: roomId } } },
          ],
        } : {}),
        ...(effectiveUserId ? { userId: effectiveUserId } : {}),
        ...(startDate || endDate
          ? {
              startTime: {
                gte: startDate ? new Date(startDate) : undefined,
                lte: endDate ? new Date(endDate) : undefined,
              },
            }
          : {}),
        ...roomFilter,
      },
      include: {
        room: { include: { floor: true } },
        rooms: { include: { floor: true } },
        user: { select: { id: true, fullName: true, username: true, unitName: true, role: true } },
        logistik: true,
        approvalLogs: {
          include: { approver: { select: { fullName: true, role: true } } },
          orderBy: { createdAt: 'desc' },
        },
        feedback: true,
      },
      orderBy: { startTime: 'desc' },
    });
  }

  async findOne(id: string, currentUser?: { id: string; role: Role }) {
    if (!currentUser) {
      throw new UnauthorizedException('Harap login untuk melihat rincian peminjaman.');
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: {
        room: { include: { floor: true } },
        rooms: { include: { floor: true } },
        user: { select: { id: true, fullName: true, username: true, unitName: true, email: true, role: true } },
        logistik: true,
        approvalLogs: {
          include: { approver: { select: { fullName: true, role: true } } },
          orderBy: { createdAt: 'desc' },
        },
        feedback: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Peminjaman dengan ID '${id}' tidak ditemukan.`);
    }

    if (currentUser) {
      const isAdmin = currentUser.role === Role.ADMIN || currentUser.role === Role.SUPERADMIN;
      if (booking.userId !== currentUser.id && !isAdmin) {
        throw new ForbiddenException('Anda tidak berhak melihat peminjaman milik pengguna lain.');
      }
    }

    return booking;
  }

  /**
   * Generates official PDF application form with letterhead and verification audit trail (Task 35 & Task 38)
   * Dapat diunduh oleh Admin, Superadmin, maupun Pemohon sendiri.
   */
  async generateFormPermohonanPdf(
    bookingId: string,
    currentUser?: { id: string; role: string },
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        room: { include: { floor: true } },
        rooms: { include: { floor: true } },
        user: { select: { id: true, fullName: true, username: true, unitName: true, email: true, role: true } },
        logistik: true,
        approvalLogs: {
          include: { approver: { select: { id: true, fullName: true, role: true, unitName: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException(`Peminjaman dengan ID '${bookingId}' tidak ditemukan.`);
    }

    if (currentUser) {
      const roleStr = String(currentUser.role).toUpperCase();
      const isAdmin = roleStr === Role.ADMIN || roleStr === Role.SUPERADMIN;
      if (booking.userId !== currentUser.id && !isAdmin) {
        throw new ForbiddenException('Anda tidak berhak mengunduh formulir permohonan ini.');
      }
    }

    const { generateBookingFormPdf } = await import('../reports/form-permohonan-pdf');
    return generateBookingFormPdf(booking as any);
  }

  async getAttachmentForUser(
    bookingId: string,
    currentUser: { id: string; role: string },
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { room: true },
    });
    if (!booking) throw new NotFoundException('Peminjaman tidak ditemukan.');

    const requesterRole = String(currentUser.role).toUpperCase();
    const isAdmin = requesterRole === Role.ADMIN || requesterRole === Role.SUPERADMIN;

    if (booking.userId !== currentUser.id && !isAdmin) {
      throw new ForbiddenException('Anda tidak berhak mengakses lampiran ini.');
    }

    const storedPath = booking.attachmentUrl || booking.dokumenUrl;
    if (!storedPath) throw new NotFoundException('Lampiran tidak tersedia.');
    return storedPath;
  }

  async verifyByCode(code: string) {
    if (!code) {
      throw new NotFoundException('Kode booking tidak valid.');
    }

    const cleanCode = code.trim();
    const cleanUpper = cleanCode.toUpperCase();
    const cleanPrefix = cleanUpper.replace(/^YARSI-BK-/i, '').toLowerCase();
    const isPassTokenQuery = cleanUpper.startsWith('PASS-');

    let booking: any = null;

    // 1. Cek pencarian berdasarkan passToken
    if (isPassTokenQuery) {
      booking = await (this.prisma.booking as any).findFirst({
        where: {
          OR: [
            { passToken: cleanUpper },
            { passToken: cleanCode },
          ],
        },
        include: {
          room: { include: { floor: true } },
          user: { select: { id: true, fullName: true, username: true, unitName: true, email: true, role: true } },
          logistik: true,
          approvalLogs: {
            include: { approver: { select: { fullName: true, role: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
      });
    }

    // 2. Jika tidak ditemukan via passToken, cari via UUID / kode awalan (minimal 8 karakter hex)
    if (!booking) {
      const isFullUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanPrefix);
      const isShortUuid = /^[0-9a-f]{8}$/i.test(cleanPrefix);

      if (isFullUuid) {
        booking = await this.prisma.booking.findUnique({
          where: { id: cleanPrefix },
          include: {
            room: { include: { floor: true } },
            user: { select: { id: true, fullName: true, username: true, unitName: true, email: true, role: true } },
            logistik: true,
            approvalLogs: {
              include: { approver: { select: { fullName: true, role: true } } },
              orderBy: { createdAt: 'desc' },
            },
          },
        });
      } else if (isShortUuid) {
        try {
          const matchedRows: any[] = await this.prisma.$queryRaw`
            SELECT id FROM bookings WHERE id LIKE ${cleanPrefix + '-%'} ORDER BY createdAt DESC LIMIT 1
          `;
          if (matchedRows && matchedRows.length > 0) {
            booking = await this.prisma.booking.findUnique({
              where: { id: matchedRows[0].id },
              include: {
                room: { include: { floor: true } },
                user: { select: { id: true, fullName: true, username: true, unitName: true, email: true, role: true } },
                logistik: true,
                approvalLogs: {
                  include: { approver: { select: { fullName: true, role: true } } },
                  orderBy: { createdAt: 'desc' },
                },
              },
            });
          }
        } catch (err: any) {
          this.logger.warn(`Failed raw query search for booking code ${cleanPrefix}: ${err.message}`);
        }
      }
    }

    if (!booking) {
      throw new NotFoundException(`Data peminjaman dengan kode/token '${code}' tidak ditemukan.`);
    }

    // Buat passToken otomatis jika booking sudah APPROVED namun belum memiliki token
    if (booking.status === 'APPROVED' && !booking.passToken) {
      const generatedToken = `PASS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
      await (this.prisma.booking as any).update({
        where: { id: booking.id },
        data: { passToken: generatedToken },
      }).catch(() => undefined);
      booking.passToken = generatedToken;
    }

    const approvalLog = booking.approvalLogs?.find(
      (log: any) => log.toStatus === 'APPROVED',
    );

    const startDate = new Date(booking.startTime);
    const endDate = new Date(booking.endTime);
    const year = startDate.getFullYear();
    const month = String(startDate.getMonth() + 1).padStart(2, '0');
    const day = String(startDate.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;

    const startHH = String(startDate.getHours()).padStart(2, '0');
    const startMM = String(startDate.getMinutes()).padStart(2, '0');
    const endHH = String(endDate.getHours()).padStart(2, '0');
    const endMM = String(endDate.getMinutes()).padStart(2, '0');

    const bookingCode = `YARSI-BK-${booking.id.slice(0, 8).toUpperCase()}`;
    const wasQueriedWithPassToken = isPassTokenQuery && booking.passToken && (cleanUpper === booking.passToken.toUpperCase() || cleanCode === booking.passToken);

    return {
      id: booking.id,
      bookingCode,
      // Pass token fisik dirahasiakan jika pencarian hanya dilakukan via kode publik
      passToken: wasQueriedWithPassToken ? booking.passToken : bookingCode,
      title: booking.title,
      activityType: booking.activityType,
      roomName: booking.room?.name || 'Ruangan Kampus',
      building: booking.room?.building || 'Gedung Universitas YARSI',
      floor: booking.room?.floor?.level ?? 1,
      userName: booking.user?.fullName || 'Pemohon',
      userNimNidn: booking.user?.username || '-',
      userUnit: booking.user?.unitName || 'Universitas YARSI',
      userRole: booking.user?.role || 'CIVITAS',
      date: dateStr,
      startTime: `${startHH}:${startMM}`,
      endTime: `${endHH}:${endMM}`,
      status: booking.status,
      isValid: booking.status === 'APPROVED',
      approvedAt: approvalLog?.createdAt || (booking.status === 'APPROVED' ? booking.updatedAt : null),
      approvedBy: approvalLog?.approver?.fullName || 'Biro LPF & Pimpinan Universitas YARSI',
      additionalFacilities: (booking.additionalFacilities as string[]) || [],
      logistik: booking.logistik || [],
      notes: booking.notes,
      estimatedAttendees: booking.estimatedAttendees,
      isLeaderApproved: booking.isLeaderApproved,
      securityNotice:
        'Dokumen ini dikeluarkan resmi oleh Sistem Informasi Peminjaman Ruangan Terpadu Universitas YARSI.',
      digitalStamp: {
        issuer: 'Biro Pengelolaan Fasilitas & Logistik (LPF) Universitas YARSI',
        status: booking.status === 'APPROVED' ? 'SAH & TERVERIFIKASI' : 'BELUM FINAL',
        verificationUrl: `${(process.env.FRONTEND_URL || 'https://siperu.yarsi.ac.id').replace(/\/$/, '')}/verify/${wasQueriedWithPassToken ? booking.passToken : bookingCode}`,
        algorithm: 'SHA256-DIGITAL-TOKEN-VERIFIED',
      },
      createdAt: booking.createdAt,
    };
  }

  /**
   * Daily Run-Sheet: Agenda Harian & Checklist Kesiapan Sarpras (Task 1.2)
   */
  async getDailyRunsheet(dateStr?: string) {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const year = targetDate.getFullYear();
    const month = targetDate.getMonth();
    const day = targetDate.getDate();

    const startOfDay = new Date(year, month, day, 0, 0, 0, 0);
    const endOfDay = new Date(year, month, day, 23, 59, 59, 999);

    const bookings = await (this.prisma.booking as any).findMany({
      where: {
        status: { in: [PrismaBookingStatus.APPROVED, PrismaBookingStatus.RECOMMENDED, PrismaBookingStatus.VERIFIED] },
        startTime: {
          gte: new Date(startOfDay.getTime() - 24 * 3600 * 1000), // Rentang lebar untuk time zone safety
          lte: new Date(endOfDay.getTime() + 24 * 3600 * 1000),
        },
      },
      include: {
        room: { include: { floor: true } },
        user: { select: { id: true, fullName: true, username: true, unitName: true, role: true } },
        logistik: true,
        readinessChecklist: true,
      },
      orderBy: { startTime: 'asc' },
    });

    // Filter tanggal presisi berbasis WIB
    const filtered = bookings.filter((b) => {
      const bDate = new Date(b.startTime);
      const bDateStr = `${bDate.getFullYear()}-${String(bDate.getMonth() + 1).padStart(2, '0')}-${String(bDate.getDate()).padStart(2, '0')}`;
      const searchDateStr = dateStr || `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return bDateStr === searchDateStr;
    });

    return filtered.map((b: any) => {
      const chk = b.readinessChecklist;
      const isAcReady = chk?.isAcReady ?? false;
      const isAudioReady = chk?.isAudioReady ?? false;
      const isLogisticsReady = chk?.isLogisticsReady ?? false;
      const isCleanlinessReady = chk?.isCleanlinessReady ?? false;
      const isFullyReady = isAcReady && isAudioReady && isLogisticsReady && isCleanlinessReady;

      return {
        ...b,
        bookingCode: `YARSI-BK-${b.id.slice(0, 8).toUpperCase()}`,
        readiness: {
          isAcReady,
          isAudioReady,
          isLogisticsReady,
          isCleanlinessReady,
          isFullyReady,
          checkedBy: chk?.checkedBy || null,
          notes: chk?.notes || null,
          updatedAt: chk?.updatedAt || null,
        },
      };
    });
  }

  /**
   * Toggle Checklist Kesiapan Ruangan Operasional (Task 1.2)
   */
  async toggleRunsheetCheck(
    bookingId: string,
    currentUser: { id: string; role: Role; fullName?: string },
    item: 'ac' | 'audio' | 'logistics' | 'cleanliness',
    value: boolean,
    notes?: string,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException('Data peminjaman tidak ditemukan.');
    }
    const operationalRoles: Role[] = [Role.SUPERADMIN, Role.ADMIN];
    if (!operationalRoles.includes(currentUser.role)) {
      throw new ForbiddenException('Hanya petugas ruangan atau Admin yang berhak mengubah checklist kesiapan operasional.');
    }
    const fieldMap: Record<string, string> = {
      ac: 'isAcReady',
      audio: 'isAudioReady',
      logistics: 'isLogisticsReady',
      cleanliness: 'isCleanlinessReady',
    };

    const targetField = fieldMap[item];
    if (!targetField) {
      throw new BadRequestException(`Item checklist '${item}' tidak dikenali.`);
    }

    const existing = await (this.prisma as any).roomReadinessChecklist.findUnique({
      where: { bookingId },
    });

    let updated: any;
    if (existing) {
      updated = await (this.prisma as any).roomReadinessChecklist.update({
        where: { bookingId },
        data: {
          [targetField]: value,
          checkedBy: currentUser?.fullName || 'Petugas Lapangan',
          ...(notes ? { notes } : {}),
        },
      });
    } else {
      updated = await (this.prisma as any).roomReadinessChecklist.create({
        data: {
          bookingId,
          [targetField]: value,
          checkedBy: currentUser?.fullName || 'Petugas Lapangan',
          notes,
        },
      });
    }

    const isFullyReady =
      updated.isAcReady &&
      updated.isAudioReady &&
      updated.isLogisticsReady &&
      updated.isCleanlinessReady;

    return {
      success: true,
      checklist: updated,
      isFullyReady,
    };
  }

  /**
   * Auto-Expired & System Release untuk Booking Menggantung (Task 1.3)
   */
  async cleanupExpiredBookings() {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const now = new Date();

    const pendingBookings = await this.prisma.booking.findMany({
      where: {
        status: { in: [PrismaBookingStatus.PENDING, PrismaBookingStatus.RETURNED] },
        OR: [
          { createdAt: { lte: twentyFourHoursAgo } },
          { startTime: { lte: now } },
        ],
      },
      include: { room: true },
    });

    if (pendingBookings.length === 0) {
      return { cleanedCount: 0, message: 'Tidak ada booking kadaluwarsa yang perlu dibersihkan.' };
    }

    let cleanedCount = 0;
    for (const b of pendingBookings) {
      try {
        await (this.prisma.booking as any).update({
          where: { id: b.id },
          data: { status: 'EXPIRED' },
        });

        await (this.prisma.approvalLog as any).create({
          data: {
            bookingId: b.id,
            approverId: b.userId,
            fromStatus: b.status,
            toStatus: 'EXPIRED',
            notes: 'Status otomatis diubah menjadi KADALUWARSA (Expired) oleh sistem karena melewati batas toleransi waktu tanpa tindak lanjut.',
          },
        });

        await this.notifications.notifyBookingStatus(
          this.prisma,
          b.userId,
          b.id,
          b.title,
          PrismaBookingStatus.EXPIRED,
          'Sistem SIPERU',
        ).catch(() => undefined);

        cleanedCount++;
      } catch (err: any) {
        this.logger.warn(`Failed to expire booking ${b.id}: ${err.message}`);
      }
    }

    this.logger.log(`Cleaned up ${cleanedCount} expired booking(s).`);
    return {
      cleanedCount,
      message: `Berhasil melepaskan ${cleanedCount} jadwal booking yang kadaluwarsa.`,
    };
  }

  /**
   * Cron Scheduler Otomatis Pembersihan Booking Menggantung
   * Dijalankan setiap 30 menit
   */
  @Cron('0 */30 * * * *')
  async handleCronCleanupExpired() {
    try {
      await this.cleanupExpiredBookings();
    } catch (err: any) {
      this.logger.error(`[CRON] Gagal auto-cleanup booking kadaluwarsa: ${err.message}`);
    }
  }

  private getQuickActionSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.trim().length === 0) {
      throw new InternalServerErrorException('Konfigurasi JWT_SECRET server tidak tersedia.');
    }
    return secret;
  }

  /**
   * Tokenized Signed Link for 1-Click Executive Approval (Task 1.4)
   */
  generateQuickActionToken(bookingId: string, action: 'APPROVE' | 'REJECT', approverId: string): string {
    if (!approverId) {
      throw new ForbiddenException('Identitas penyetuju wajib ada untuk membuat tautan persetujuan cepat.');
    }
    const payload = {
      bookingId,
      action,
      approverId,
      exp: Date.now() + 48 * 3600 * 1000, // 48 jam
    };
    const jsonStr = JSON.stringify(payload);
    const b64Payload = Buffer.from(jsonStr).toString('base64url');
    const secret = this.getQuickActionSecret();
    const hmac = createHmac('sha256', secret);
    hmac.update(b64Payload);
    const sig = hmac.digest('base64url');
    return `${b64Payload}.${sig}`;
  }

  /**
   * Preview detail persetujuan cepat tanpa mengubah data (Task 1.4 / Sprint 2 Task 6)
   */
  async previewQuickAction(token: string) {
    if (!token || !token.includes('.')) {
      throw new BadRequestException('Format token persetujuan cepat tidak valid.');
    }

    const [b64Payload, sig] = token.split('.');
    const secret = this.getQuickActionSecret();
    const hmac = createHmac('sha256', secret);
    hmac.update(b64Payload);
    const expectedSig = hmac.digest('base64url');

    if (sig !== expectedSig) {
      throw new ForbiddenException('Tanda tangan digital token tidak cocok atau telah dimanipulasi.');
    }

    const payload = JSON.parse(Buffer.from(b64Payload, 'base64url').toString('utf8')) as {
      bookingId?: unknown;
      action?: unknown;
      approverId?: unknown;
      exp?: unknown;
    };
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      throw new BadRequestException('Tautan persetujuan cepat telah kadaluarsa (melebihi 48 jam).');
    }

    if (typeof payload.bookingId !== 'string' || typeof payload.approverId !== 'string') {
      throw new BadRequestException('Token persetujuan cepat tidak memuat identitas penyetuju.');
    }
    const booking = await this.prisma.booking.findUnique({
      where: { id: payload.bookingId },
      include: { room: true, user: true },
    });

    if (!booking) {
      throw new NotFoundException('Data peminjaman tidak ditemukan.');
    }

    const approver = await this.prisma.user.findUnique({ where: { id: payload.approverId } });
    const isAlreadyProcessed =
      booking.status === PrismaBookingStatus.APPROVED ||
      booking.status === PrismaBookingStatus.REJECTED ||
      booking.status === PrismaBookingStatus.CANCELED;

    return {
      bookingId: booking.id,
      bookingCode: booking.id.slice(0, 8).toUpperCase(),
      title: booking.title,
      roomName: booking.room?.name || 'Ruangan',
      applicantName: booking.user?.fullName || 'Pemohon',
      startTime: booking.startTime,
      endTime: booking.endTime,
      action: payload.action === 'REJECT' ? 'REJECT' : 'APPROVE',
      approverName: approver?.fullName || 'Penyetuju',
      status: booking.status,
      alreadyProcessed: isAlreadyProcessed,
      message: isAlreadyProcessed
        ? `Permohonan ini telah berstatus ${booking.status}.`
        : undefined,
    };
  }

  async verifyAndExecuteQuickAction(token: string, executor?: { id: string; role: string; fullName: string }) {
    if (!executor?.id) {
      throw new ForbiddenException('Eksekusi tautan persetujuan wajib login.');
    }

    if (!token || !token.includes('.')) {
      throw new BadRequestException('Format token persetujuan cepat tidak valid.');
    }

    const [b64Payload, sig] = token.split('.');
    const secret = this.getQuickActionSecret();
    const hmac = createHmac('sha256', secret);
    hmac.update(b64Payload);
    const expectedSig = hmac.digest('base64url');

    if (sig !== expectedSig) {
      throw new ForbiddenException('Tanda tangan digital token tidak cocok atau telah dimanipulasi.');
    }

    const payload = JSON.parse(Buffer.from(b64Payload, 'base64url').toString('utf8')) as {
      bookingId?: unknown;
      action?: unknown;
      approverId?: unknown;
      exp?: unknown;
    };
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      throw new BadRequestException('Tautan persetujuan cepat telah kadaluarsa (melebihi 48 jam).');
    }

    if (typeof payload.bookingId !== 'string' || typeof payload.approverId !== 'string') {
      throw new BadRequestException('Token persetujuan cepat tidak memuat identitas penyetuju.');
    }
    const bookingId: string = payload.bookingId;
    const action = payload.action === 'REJECT' ? 'REJECT' : 'APPROVE';
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { room: true, user: true },
    });

    if (!booking) {
      throw new NotFoundException('Data peminjaman tidak ditemukan.');
    }

    if (booking.status === PrismaBookingStatus.APPROVED) {
      return {
        alreadyProcessed: true,
        status: 'APPROVED',
        message: 'Permohonan ini telah disetujui sebelumnya.',
        booking,
      };
    }

    if (booking.status === PrismaBookingStatus.REJECTED || booking.status === PrismaBookingStatus.CANCELED) {
      return {
        alreadyProcessed: true,
        status: booking.status,
        message: `Permohonan ini berstatus ${booking.status} dan tidak dapat diubah lagi.`,
        booking,
      };
    }

    const approver = await this.prisma.user.findUnique({ where: { id: payload.approverId } });
    if (!approver) {
      throw new ForbiddenException('Penyetuju pada tautan ini tidak lagi terdaftar.');
    }

    const executorDb = await this.prisma.user.findUnique({ where: { id: executor.id } });
    if (!executorDb) {
      throw new ForbiddenException('Akun eksekutor tidak lagi aktif.');
    }
    const executorRole = (executorDb as { role?: string }).role;
    if (executorRole !== Role.ADMIN && executorRole !== Role.SUPERADMIN) {
      throw new ForbiddenException('Hanya Admin atau Superadmin yang dapat mengeksekusi tautan persetujuan.');
    }
    // Eksekutor harus penyetuju yang ditunjuk, atau superadmin yang mengambil alih.
    const isDesignatedApprover = executor.id === approver.id;
    const isSuperadmin = executorRole === Role.SUPERADMIN;
    if (!isDesignatedApprover && !isSuperadmin) {
      throw new ForbiddenException('Tautan ini hanya dapat dieksekusi oleh penyetuju yang ditunjuk atau Superadmin.');
    }
    // Role penyetuju dicek ulang dari DB: yang diturunkan/dinonaktifkan tak bisa approve.
    const approverRole = (approver as { role?: string }).role;
    if (approverRole !== Role.ADMIN && approverRole !== Role.SUPERADMIN) {
      throw new ForbiddenException('Penyetuju pada tautan ini tidak lagi berwenang (role berubah).');
    }

    // Tahap dua tingkat: admin → VERIFIED, final APPROVED hanya superadmin.
    let targetStatus: PrismaBookingStatus = action === 'APPROVE' ? PrismaBookingStatus.APPROVED : PrismaBookingStatus.REJECTED;
    if (action === 'APPROVE' && executorRole === Role.ADMIN) {
      targetStatus = PrismaBookingStatus.VERIFIED;
    }

    const isReschedulePending = booking.status === PrismaBookingStatus.RESCHEDULE_PENDING;
    const checkRoomId = (isReschedulePending && (booking as any).rescheduleRoomId) || booking.roomId;
    const checkStartTime = (isReschedulePending && (booking as any).rescheduleStartTime) || booking.startTime;
    const checkEndTime = (isReschedulePending && (booking as any).rescheduleEndTime) || booking.endTime;

    // Cegah double-booking via link: cek konflik slot seperti jalur normal.
    if (targetStatus === PrismaBookingStatus.APPROVED || targetStatus === PrismaBookingStatus.VERIFIED) {
      await this.scheduling.assertAvailable(checkRoomId, checkStartTime, checkEndTime, booking.id);
    }
    const existingPassToken: string | undefined =
      'passToken' in booking && typeof booking.passToken === 'string' ? booking.passToken : undefined;
    const passToken = existingPassToken || (targetStatus === PrismaBookingStatus.APPROVED ? `PASS-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}` : undefined);

    const updated = await this.scheduling.inSerializableTransaction(async (tx) => {
      const rescheduleData = isReschedulePending && targetStatus === PrismaBookingStatus.APPROVED
        ? {
            startTime: checkStartTime,
            endTime: checkEndTime,
            roomId: checkRoomId,
            rescheduleStartTime: null,
            rescheduleEndTime: null,
            rescheduleRoomId: null,
            rescheduleReason: null,
          }
        : isReschedulePending && targetStatus === PrismaBookingStatus.REJECTED
          ? {
              rescheduleStartTime: null,
              rescheduleEndTime: null,
              rescheduleRoomId: null,
              rescheduleReason: null,
            }
          : {};

      const row = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: targetStatus,
          ...(passToken ? { passToken } : {}),
          ...rescheduleData,
        },
      });
      await tx.approvalLog.create({
        data: {
          bookingId: booking.id,
          approverId: executor.id,
          fromStatus: booking.status,
          toStatus: targetStatus,
          notes: `Tautan cepat (${action === 'APPROVE' ? 'Disetujui' : 'Ditolak'}): ditunjuk ${approver.fullName}, dieksekusi ${executor.fullName}.`,
        },
      });
      if (booking.userId !== executor.id) {
        await this.notifications.notifyBookingStatus(
          tx, booking.userId, booking.id, booking.title, targetStatus, executor.fullName,
        );
      }
      if (targetStatus === BookingStatus.VERIFIED) {
        await this.notifications.notifyAwaitingApproval(tx, booking.id, booking.title, executor.fullName);
      }
      return row;
    });

    return {
      success: true,
      action,
      bookingCode: `YARSI-BK-${booking.id.slice(0, 8).toUpperCase()}`,
      roomName: booking.room.name,
      applicantName: booking.user.fullName,
      status: targetStatus,
      passToken: passToken || existingPassToken,
      message: action === 'APPROVE'
        ? `Permohonan peminjaman berhasil ${targetStatus === PrismaBookingStatus.VERIFIED ? 'DIVERIFIKASI' : 'DISETUJUI'} oleh ${executor.fullName}.`
        : `Permohonan peminjaman ditolak oleh ${executor.fullName}.`,
    };
  }

  /**
   * Reschedule Mandiri (Task 2.1)
   */
  async requestReschedule(
    bookingId: string,
    currentUser: { id: string; role: string; fullName: string },
    dto: RescheduleBookingDto,
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { room: true, user: true },
    });

    if (!booking) {
      throw new NotFoundException('Data peminjaman tidak ditemukan.');
    }

    const isAdmin = currentUser.role === 'SUPERADMIN' || currentUser.role === 'ADMIN';
    if (!isAdmin && booking.userId !== currentUser.id) {
      throw new ForbiddenException('Anda tidak berhak mereschedule peminjaman ini.');
    }

    const allowedStatuses: string[] = ['PENDING', 'VERIFIED', 'RECOMMENDED', 'APPROVED', 'RESCHEDULE_PENDING'];
    if (!allowedStatuses.includes(booking.status as string)) {
      throw new BadRequestException(
        `Jadwal peminjaman dengan status ${booking.status} tidak dapat diajukan pindah jadwal.`
      );
    }

    const cleanStartTime = dto.newStartTime.trim().length === 5 ? dto.newStartTime.trim() : dto.newStartTime.trim().padStart(5, '0');
    const cleanEndTime = dto.newEndTime.trim().length === 5 ? dto.newEndTime.trim() : dto.newEndTime.trim().padStart(5, '0');
    const newStart = new Date(`${dto.newDate}T${cleanStartTime}:00+07:00`);
    const newEnd = new Date(`${dto.newDate}T${cleanEndTime}:00+07:00`);

    if (Number.isNaN(newStart.getTime()) || Number.isNaN(newEnd.getTime())) {
      throw new BadRequestException('Format tanggal atau jam jadwal baru tidak valid.');
    }

    if (newStart >= newEnd) {
      throw new BadRequestException('Jam mulai baru harus lebih awal dari jam selesai.');
    }

    if (newStart <= new Date()) {
      throw new BadRequestException('Jadwal baru harus berada di masa mendatang.');
    }

    const targetRoomId = dto.newRoomId || booking.roomId;

    // Check availability on target room
    const availability = await this.scheduling.checkAvailability(
      targetRoomId,
      newStart,
      newEnd,
      booking.id,
    );

    if (!availability.isAvailable) {
      throw new ConflictException(
        'Ruangan pada jadwal baru yang Anda pilih telah terisi atau sedang dalam pemeliharaan. Silakan pilih waktu atau ruangan lain.'
      );
    }

    const formatTimeWib = (d: Date) =>
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d).replace('.', ':');

    const formatDateWib = (d: Date) =>
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d).split('/').reverse().join('-');

    const oldDateStr = formatDateWib(booking.startTime);
    const oldScheduleStr = `${oldDateStr} (${formatTimeWib(booking.startTime)} - ${formatTimeWib(booking.endTime)} WIB)`;

    const updated = await (this.prisma.booking as any).update({
      where: { id: booking.id },
      data: {
        status: 'RESCHEDULE_PENDING',
        rescheduleRoomId: dto.newRoomId || null,
        rescheduleStartTime: newStart,
        rescheduleEndTime: newEnd,
        rescheduleReason: dto.reason,
        originalSchedule: oldScheduleStr,
      },
      include: {
        room: { include: { floor: true } },
        user: true,
      },
    });

    await this.prisma.approvalLog.create({
      data: {
        bookingId: booking.id,
        approverId: currentUser.id,
        fromStatus: booking.status,
        toStatus: 'RESCHEDULE_PENDING' as any,
        notes: `Pengajuan Pindah Jadwal: Dari [${oldScheduleStr}] menjadi [${dto.newDate} ${dto.newStartTime}-${dto.newEndTime} WIB]. Alasan: ${dto.reason}`,
      },
    });

    return {
      success: true,
      message: 'Pengajuan pindah jadwal berhasil diajukan. Menunggu verifikasi tim LPF.',
      booking: updated,
    };
  }

  /**
   * Check-in Peminjaman (Task 2.2)
   */
  async checkInBooking(
    bookingCodeOrId: string,
    currentUser: { id: string; fullName: string; role: string },
    passTokenInput?: string,
  ) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingCodeOrId);
    let booking: any = null;

    if (isUuid) {
      booking = await this.prisma.booking.findUnique({
        where: { id: bookingCodeOrId },
        include: { room: true, user: true },
      });
    }

    if (!booking) {
      booking = await this.prisma.booking.findFirst({
        where: {
          passToken: bookingCodeOrId,
        },
        include: { room: true, user: true },
      });
    }

    if (!booking) {
      throw new NotFoundException('Data peminjaman tidak ditemukan.');
    }

    // Task 7: Validasi Otorisasi Check-In Kehadiran
    const isRoomOfficer = currentUser.role === Role.ADMIN || currentUser.role === Role.SUPERADMIN;
    const isBorrower = currentUser.id === booking.userId;

    if (!isRoomOfficer && !isBorrower) {
      throw new ForbiddenException(
        'Hanya peminjam ruangan atau petugas ruangan/admin yang berwenang melakukan check-in kehadiran.',
      );
    }

    // Cegah pemanggilan endpoint dari luar jadwal atau via script jarak jauh tanpa verifikasi token petugas:
    // Jika dilakukan oleh peminjam (bukan petugas/admin), wajib menyertakan passToken valid
    // (baik melalui URL parameter passToken atau body passToken) sebagai bukti verifikasi fisik pass.
    if (!isRoomOfficer) {
      const providedToken = passTokenInput || (!isUuid ? bookingCodeOrId : null);
      if (!providedToken || (booking.passToken && providedToken !== booking.passToken)) {
        throw new ForbiddenException(
          'Check-in mandiri oleh peminjam memerlukan verifikasi token pass/QR fisik dari petugas ruangan.',
        );
      }
    }

    if (booking.status !== PrismaBookingStatus.APPROVED) {
      throw new BadRequestException(
        `Check-in hanya dapat dilakukan untuk peminjaman berstatus Disetujui (APPROVED). Status saat ini: ${booking.status}`
      );
    }

    // Check-in hanya dibuka pada hari-H: mulai 60 menit sebelum startTime
    // sampai endTime. Booking yang masih jauh hari ditolak agar tidak bisa
    // check-in lebih awal.
    const now = new Date();
    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const openFrom = new Date(startTime.getTime() - 60 * 60 * 1000);
    if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
      throw new BadRequestException('Jadwal peminjaman tidak valid, check-in ditolak.');
    }
    if (now < openFrom) {
      throw new BadRequestException(
        'Check-in belum dibuka. Check-in tersedia mulai 60 menit sebelum jadwal mulai (hari-H).',
      );
    }
    if (now > endTime) {
      throw new BadRequestException('Waktu check-in sudah lewat (jadwal sudah berakhir).');
    }

    // Cek idempotensi check-in via kolom resmi isCheckedIn (Sprint 3 Task 13)
    if (booking.isCheckedIn) {
      return {
        success: true,
        alreadyCheckedIn: true,
        message: `Peminjaman "${booking.title}" sudah melakukan check-in sebelumnya.`,
        booking,
      };
    }

    // Update flag isCheckedIn di database
    await (this.prisma.booking as any).update({
      where: { id: booking.id },
      data: { isCheckedIn: true },
    });

    await this.prisma.approvalLog.create({
      data: {
        bookingId: booking.id,
        approverId: currentUser.id,
        fromStatus: booking.status,
        toStatus: booking.status,
        notes: `Check-in Kehadiran Berhasil: ${isRoomOfficer ? 'Petugas' : 'Peminjam terverifikasi'} (${currentUser.fullName}) mengonfirmasi kehadiran peminjam di ruangan.`,
      },
    });

    return {
      success: true,
      message: `Check-in berhasil dikonfirmasi untuk kegiatan "${booking.title}".`,
      booking: { ...booking, isCheckedIn: true },
    };
  }

  /**
   * Deteksi No-Show & Sanksi Otomatis (Task 2.2)
   */
  async detectNoShowBookings() {
    const now = new Date();
    const fortyFiveMinutesAgo = new Date(now.getTime() - 45 * 60 * 1000);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Query langsung berdasarkan flag isCheckedIn: false di database (Sprint 3 Task 13)
    const activeApproved = await (this.prisma.booking as any).findMany({
      where: {
        status: PrismaBookingStatus.APPROVED,
        isCheckedIn: false,
        startTime: {
          gte: startOfToday,
          lte: fortyFiveMinutesAgo,
        },
      },
      include: {
        approvalLogs: true,
        user: true,
        room: true,
      },
    });

    let detectedCount = 0;
    const penalizedUsers: string[] = [];

    for (const b of activeApproved) {
      try {
        await (this.prisma.booking as any).update({
          where: { id: b.id },
          data: { status: 'NO_SHOW' },
        });

        await this.prisma.approvalLog.create({
          data: {
            bookingId: b.id,
            approverId: b.userId,
            fromStatus: b.status,
            toStatus: 'NO_SHOW' as any,
            notes: 'Status otomatis diubah menjadi NO_SHOW karena tidak melakukan check-in setelah 45 menit jadwal dimulai.',
          },
        });

        await this.notifications.notifyBookingStatus(
          this.prisma,
          b.userId,
          b.id,
          b.title,
          PrismaBookingStatus.NO_SHOW,
          'Sistem SIPERU',
          'Peminjaman ditandai No-Show karena tidak melakukan check-in kehadiran setelah 45 menit jadwal dimulai.',
        ).catch(() => undefined);

        detectedCount++;

          const sixMonthsAgo = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);
          const totalNoShow = await this.prisma.booking.count({
            where: {
              userId: b.userId,
              status: PrismaBookingStatus.NO_SHOW,
              startTime: { gte: sixMonthsAgo },
            },
          });

          if (totalNoShow >= 2) {
            const coolingDownUntil = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
            await (this.prisma as any).userPenalty.create({
              data: {
                userId: b.userId,
                bookingId: b.id,
                reason: `Terakumulasi ${totalNoShow}x pelanggaran No-Show (reservasi ruangan tidak digunakan dan tidak dibatalkan).`,
                coolingDownUntil,
                isActive: true,
              },
            });
            penalizedUsers.push((b as any).user?.fullName || b.userId);
          }
        } catch (err: any) {
          this.logger.warn(`Failed to process no-show for booking ${b.id}: ${err.message}`);
        }
      }

    return {
      detectedCount,
      penalizedUsersCount: penalizedUsers.length,
      penalizedUsers,
      message: `Deteksi selesai: ${detectedCount} peminjaman ditandai NO-SHOW, ${penalizedUsers.length} pengguna dikenai sanksi cooling-down.`,
    };
  }

  /**
   * Cron Scheduler Otomatis Scan No-Show (Sprint 3 Task 12)
   * Dijalankan setiap 15 menit di latar belakang
   */
  @Cron('0 */15 * * * *')
  async handleCronNoShowScan() {
    this.logger.log('[CRON] Menjalankan pemindaian otomatis No-Show peminjaman...');
    try {
      const result = await this.detectNoShowBookings();
      if (result.detectedCount > 0) {
        this.logger.warn(`[CRON] Terdeteksi ${result.detectedCount} peminjaman No-Show.`);
      }
    } catch (err: any) {
      this.logger.error(`[CRON] Gagal menjalankan pemindaian otomatis No-Show: ${err.message}`, err.stack);
    }
  }

  async getMyPenalties(userId: string) {
    return (this.prisma as any).userPenalty.findMany({
      where: { userId },
      include: { booking: { select: { id: true, title: true, startTime: true, room: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAllPenalties() {
    return (this.prisma as any).userPenalty.findMany({
      include: {
        user: { select: { id: true, fullName: true, username: true, unitName: true, role: true } },
        booking: { select: { id: true, title: true, startTime: true, room: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokePenalty(penaltyId: string) {
    return (this.prisma as any).userPenalty.update({
      where: { id: penaltyId },
      data: { isActive: false },
    });
  }
}


