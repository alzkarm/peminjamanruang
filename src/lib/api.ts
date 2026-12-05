/**
 * SIPERU YARSI - Centralized API Service Layer
 * Fully connects Next.js frontend with NestJS Backend Engine
 */

import {
  Booking,
  Room,
  AcademicBlock,
  Feedback,
  UserSession,
  Role,
  BookingStatus,
  BookingCategory,
  BookingEquipment,
  BookingLogistikItem,
  ApprovalLogEntry,
  CbtSeatBooking,
  PublicScheduleEvent,
  RoomAvailabilityResponse,
  Faculty,
  Facility,
  RecentSubmission,
} from './types';

const API_BASE_URL =
  // Di browser: lewat reverse proxy satu pintu (port 443 di hosting, atau rewrite port 3000 di dev),
  // dibedakan lewat path URL '/api' sehingga frontend & backend menyatu di port 443 tanpa CORS.
  (typeof window !== 'undefined'
    ? '/api'
    : process.env.BACKEND_INTERNAL_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://127.0.0.1:4000/api');

const TOKEN_STORAGE_KEY = 'siperu_yarsi_auth_token';

// Token Management
export const getAuthToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
};

export const setAuthToken = (token: string, role?: string): void => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `siperu_auth_token=${encodeURIComponent(token)}; path=/; max-age=604800; SameSite=Lax${secureFlag}`;
    if (role) {
      document.cookie = `siperu_user_role=${encodeURIComponent(role)}; path=/; max-age=604800; SameSite=Lax${secureFlag}`;
    }
  }
};

export const setAuthRoleCookie = (role: string): void => {
  if (typeof window !== 'undefined') {
    document.cookie = `siperu_user_role=${encodeURIComponent(role)}; path=/; max-age=604800; SameSite=Lax`;
  }
};

export const removeAuthToken = (): void => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    document.cookie = 'siperu_auth_token=; path=/; max-age=0';
    document.cookie = 'siperu_user_role=; path=/; max-age=0';
  }
};

export class ApiError extends Error {
  statusCode: number;
  data?: any;

  constructor(message: string, statusCode: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.data = data;
  }
}

/**
 * Universal Fetch Request Wrapper with Auth Interceptor
 */
async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const isFormData = options.body instanceof FormData;

  const headers: HeadersInit = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    if (!res.ok) {
      let errorMessage = `HTTP Error ${res.status}: ${res.statusText}`;
      let errorBody: any;
      try {
        errorBody = await res.json();
        if (errorBody && errorBody.message) {
          errorMessage = Array.isArray(errorBody.message)
            ? errorBody.message.join(', ')
            : errorBody.message;
        }
      } catch (e) {
        // Non-JSON error body
      }

      // Handle 401 Unauthorized / Expired Session automatically
      if (res.status === 401 && typeof window !== 'undefined') {
        const isAuthRoute =
          window.location.pathname.startsWith('/auth/login') ||
          window.location.pathname.startsWith('/verify');

        if (token && !isAuthRoute) {
          removeAuthToken();
          const redirectPath = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `/auth/login?expired=true&redirect=${redirectPath}`;
        }
      }

      throw new ApiError(errorMessage, res.status, errorBody);
    }

    if (res.status === 204) {
      return {} as T;
    }

    return (await res.json()) as T;
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      error.message || 'Gagal terhubung ke server backend SIPERU.',
      0
    );
  }
}

// -------------------------------------------------------------
// Data Normalizers (Transforms NestJS DB Models to Frontend UI Types)
// -------------------------------------------------------------

export function mapBackendStatusToFrontend(backendStatus: string): BookingStatus {
  switch (backendStatus) {
    case 'PENDING':
      return 'PENDING';
    case 'VERIFIED':
      return 'VERIFIED';
    case 'RECOMMENDED':
      return 'RECOMMENDED';
    case 'APPROVED':
      return 'APPROVED';
    case 'REJECTED':
      return 'REJECTED';
    case 'RETURNED':
      return 'RETURNED';
    case 'CANCELED':
    case 'CANCELLED':
      return 'CANCELLED';
    default:
      return (backendStatus as BookingStatus) || 'PENDING';
  }
}

export function mapFrontendStatusToBackend(frontendStatus: string): string {
  switch (frontendStatus) {
    case 'PENDING':
    case 'PENDING_LPF':
      return 'PENDING';
    case 'VERIFIED':
      return 'VERIFIED';
    case 'RECOMMENDED':
    case 'RECOMMENDED_YAYASAN':
      return 'RECOMMENDED';
    case 'APPROVED':
      return 'APPROVED';
    case 'REJECTED':
      return 'REJECTED';
    case 'RETURNED':
      return 'RETURNED';
    case 'CANCELLED':
    case 'CANCELED':
      return 'CANCELED';
    default:
      return frontendStatus;
  }
}

export function mapFrontendCategoryToBackendActivityType(category?: string): string {
  if (!category) return 'SEMINAR';
  const clean = category.toLowerCase().trim();
  switch (clean) {
    case 'seminar':
      return 'SEMINAR';
    case 'workshop':
      return 'WORKSHOP';
    case 'pelatihan':
      return 'PELATIHAN';
    case 'rapat':
      return 'RAPAT';
    case 'kunjungan':
      return 'KUNJUNGAN';
    case 'kuliah_tamu':
      return 'KULIAH_TAMU';
    case 'kuliah':
      return 'KULIAH';
    case 'ujian':
    case 'ujian_cbt':
      return 'UJIAN_CBT';
    case 'akreditasi':
      return 'AKREDITASI';
    case 'ormawa':
    case 'yayasan':
    case 'lainnya':
    default:
      return 'LAINNYA';
  }
}

export function mapBackendBookingToFrontend(b: any): Booking {
  const startDate = b.startTime ? new Date(b.startTime) : new Date();
  const endDate = b.endTime ? new Date(b.endTime) : new Date();

  // Extract YYYY-MM-DD in local time
  const year = startDate.getFullYear();
  const month = String(startDate.getMonth() + 1).padStart(2, '0');
  const day = String(startDate.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  // Extract HH:mm in local time
  const startHH = String(startDate.getHours()).padStart(2, '0');
  const startMM = String(startDate.getMinutes()).padStart(2, '0');
  const endHH = String(endDate.getHours()).padStart(2, '0');
  const endMM = String(endDate.getMinutes()).padStart(2, '0');

  // Parse additional facilities
  let equipments: BookingEquipment[] = [];
  try {
    if (b.additionalFacilities) {
      const parsed = typeof b.additionalFacilities === 'string' ? JSON.parse(b.additionalFacilities) : b.additionalFacilities;
      if (Array.isArray(parsed)) {
        equipments = parsed.map((item: any) =>
          typeof item === 'string'
            ? { equipmentId: item, equipmentName: item, quantity: 1 }
            : item
        );
      }
    }
  } catch (err) {
    // fallback
  }

  // Parse logistics items
  const logistik: BookingLogistikItem[] = Array.isArray(b.logistik)
    ? b.logistik.map((l: any) => ({
        id: l.id,
        jenisItem: l.jenisItem,
        jumlah: l.jumlah,
        catatan: l.catatan,
      }))
    : [];

  // Approval logs
  const approvalLogs = Array.isArray(b.approvalLogs)
    ? b.approvalLogs.map((log: any) => ({
        id: log.id,
        approverId: log.approverId,
        approverName: log.approver?.fullName || 'Petugas',
        fromStatus: log.fromStatus,
        toStatus: log.toStatus,
        notes: log.notes,
        createdAt: log.createdAt,
      }))
    : [];

  const lpfLog = approvalLogs.find(
    (l: ApprovalLogEntry) => l.toStatus === 'RECOMMENDED' || (l.toStatus === 'APPROVED' && !b.room?.isSpecialRoom)
  );
  const yayasanLog = approvalLogs.find(
    (l: ApprovalLogEntry) => l.toStatus === 'APPROVED' && b.room?.isSpecialRoom
  );
  const rejectLog = approvalLogs.find(
    (l: ApprovalLogEntry) => l.toStatus === 'REJECTED' || l.toStatus === 'RETURNED'
  );

  const roomList = Array.isArray(b.rooms) && b.rooms.length > 0 ? b.rooms : (b.room ? [b.room] : []);
  const roomName = roomList.length > 1
    ? roomList.map((r: any) => r.name).join(', ')
    : (b.room?.name || (roomList[0]?.name) || 'Ruangan Kampus');
  const floorNumber = b.room?.floor?.level ?? (roomList[0]?.floor?.level ?? 1);
  const buildingName = b.room?.building ?? (roomList[0]?.building ?? '');

  const rawName = String(b.user?.role ?? '');
  const rawUp = rawName.toUpperCase();
  const userRole: Role =
    rawUp === 'SUPERADMIN'
      ? 'superadmin'
      : rawUp === 'ADMIN' ||
        rawUp === 'ADMIN_UMUM' ||
        rawUp === 'ADMIN_LPF' ||
        rawUp === 'ADMIN_UNIV' ||
        rawUp === 'ADMIN_YAYASAN' ||
        rawUp === 'YAYASAN'
      ? 'admin'
      : rawUp === 'GUEST'
      ? 'guest'
      : 'user';

  const rawNotes = b.notes || b.catatan || '';
  const hasRecurringNote =
    rawNotes.toLowerCase().includes('rutin semester') ||
    rawNotes.toLowerCase().includes('peminjaman rutin') ||
    rawNotes.toLowerCase().includes('jadwal rutin') ||
    rawNotes.toLowerCase().includes('pengulangan') ||
    rawNotes.toLowerCase().includes('multi-hari') ||
    rawNotes.toLowerCase().includes('pengulangan rutin');
  const isPerSemester = !!b.bulkGroupId || hasRecurringNote || !!b.isAcademicBulk;
  let semesterInfo: string | undefined = undefined;
  if (rawNotes) {
    const match = rawNotes.match(/\[?(Rutin Semester:[^\]\n]+|Jadwal Rutin:[^\]\n]+|Peminjaman Rutin:[^\]\n]+|Pengulangan:[^\]\n]+|Multi-Hari:[^\]\n]+|Pengulangan Rutin:[^\]\n]+)\]?/i);
    if (match) {
      semesterInfo = match[1].trim();
    }
  }
  if (!semesterInfo && isPerSemester) {
    semesterInfo = 'Peminjaman Multi-Hari / Berkala';
  }

  const cleanDescription = rawNotes
    ? rawNotes.replace(/\s*\[?(Rutin Semester:[^\]\n]+|Jadwal Rutin:[^\]\n]+|Peminjaman Rutin:[^\]\n]+|Pengulangan:[^\]\n]+|Multi-Hari:[^\]\n]+|Pengulangan Rutin:[^\]\n]+)\]?\s*/gi, '').trim() || rawNotes
    : 'Permohonan peminjaman ruang kegiatan resmi.';

  return {
    id: b.id,
    bookingCode: `YARSI-BK-${b.id.slice(0, 8).toUpperCase()}`,
    roomId: b.roomId || roomList[0]?.id || '',
    roomName,
    building: buildingName,
    floor: floorNumber,
    roomIds: roomList.map((r: any) => r.id),
    rooms: roomList.map((r: any) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      building: r.building || '',
      floorId: r.floorId || 1,
      capacity: r.capacity || 50,
      isSpecialRoom: r.isSpecialRoom || false,
      isActive: r.isActive ?? true,
      floor: r.floor?.level ?? 1,
    })),
    userId: b.userId,
    userName: b.user?.fullName || 'Civitas YARSI',
    userEmail: b.user?.email || `${b.user?.username || 'user'}@yarsi.ac.id`,
    userNimNidn: b.user?.username || '',
    userRole,
    userPhone: '0812-9876-5432',
    userOrganization: b.user?.unitName || 'Universitas YARSI',
    department: b.user?.unitName || 'Civitas Academica',
    title: b.title,
    category: (b.activityType?.toLowerCase() as BookingCategory) || 'seminar',
    jenisKegiatan: b.activityType,
    description: cleanDescription,
    estimatedAttendees: b.room?.capacity ? Math.round(b.room.capacity * 0.8) : 50,
    date: dateStr,
    startTime: `${startHH}:${startMM}`,
    endTime: `${endHH}:${endMM}`,
    status: mapBackendStatusToFrontend(b.status),
    requiresYayasanApproval: b.room?.isSpecialRoom ?? false,
    isLeaderApproved: b.isLeaderApproved ?? false,
    isPerSemester,
    semester: semesterInfo,
    bulkGroupId: b.bulkGroupId,
    equipments,
    logistik,
    documentUrl: b.attachmentUrl || b.dokumenUrl,
    dokumenUrl: b.attachmentUrl || b.dokumenUrl,
    documentName: b.attachmentUrl ? b.attachmentUrl.split('/').pop() : undefined,
    lpfNotes: lpfLog?.notes,
    lpfApprovedAt: lpfLog?.createdAt,
    lpfApprovedBy: lpfLog?.approverName,
    yayasanNotes: yayasanLog?.notes,
    yayasanApprovedAt: yayasanLog?.createdAt,
    yayasanApprovedBy: yayasanLog?.approverName,
    rejectionReason: rejectLog?.notes,
    notes: b.notes,
    catatan: rejectLog?.notes || b.notes,
    approvalLogs,
    qrCodeToken: `QR-YARSI-BK-${b.id.slice(0, 6).toUpperCase()}-SEC`,
    createdAt: b.createdAt ? new Date(b.createdAt).toLocaleString('id-ID') : '',
    feedbackSubmitted: !!b.feedback,
  };
}

export function mapBackendRoomToFrontend(r: any): Room {
  const floorLevel = r.floor?.level ?? 1;
  const floorName = typeof r.floor?.name === 'string' ? r.floor.name : String(floorLevel);
  const isSpecial = r.isSpecialRoom ?? false;
  const isAuditorium = r.name.toLowerCase().includes('auditorium');
  const isLab = r.name.toLowerCase().includes('lab');
  const isMeeting = r.name.toLowerCase().includes('rapat') || r.name.toLowerCase().includes('senat');
  const isStudio = r.name.toLowerCase().includes('studio');

  let type: Room['type'] = 'classroom';
  if (isAuditorium) type = 'auditorium';
  else if (isLab) type = 'lab';
  else if (isMeeting) type = 'meeting';
  else if (isStudio) type = 'studio';

  const building = r.building || '';

  return {
    id: r.id,
    code: r.code || '',
    name: r.name,
    building,
    floor: floorLevel,
    floorName,
    capacity: r.capacity ?? null,
    type,
    requiresYayasanApproval: isSpecial,
    facilities: Array.isArray(r.facilities) ? r.facilities : [],
    imageUrl: typeof r.imageUrl === 'string' ? r.imageUrl : '',
    description: typeof r.description === 'string' ? r.description : '',
    isActive: r.isActive ?? true,
    locationDetails: `${building}, Lantai ${floorName}`,
  };
}

// -------------------------------------------------------------
// API Service Modules
// -------------------------------------------------------------

export const authApi = {
  async login(username: string, password?: string): Promise<{
    message: string;
    accessToken: string;
    user: UserSession;
  }> {
    const data = await request<any>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username,
        password: password || 'password123',
      }),
    });

    if (data.accessToken) {
      setAuthToken(data.accessToken);
    }

    const normalizeRole = (raw: unknown): Role => {
      const up = String(raw ?? '').toUpperCase();
      if (up === 'SUPERADMIN') return 'superadmin';
      if (
        up === 'ADMIN' ||
        up === 'ADMIN_UMUM' ||
        up === 'ADMIN_LPF' ||
        up === 'ADMIN_UNIV' ||
        up === 'ADMIN_YAYASAN' ||
        up === 'YAYASAN'
      )
        return 'admin';
      if (up === 'GUEST') return 'guest';
      return 'user';
    };

    const user: UserSession = {
      id: data.user.id,
      name: data.user.fullName || data.user.name,
      identifier: data.user.username || data.user.identifier,
      role: normalizeRole(data.user.role),
      email: data.user.email || `${data.user.username || username}@yarsi.ac.id`,
      department: data.user.unitName || data.user.department,
      organization: data.user.unitName || data.user.department,
      phone: data.user.phone || '0812-9876-5432',
      token: data.accessToken,
    };

    if (data.accessToken) {
      setAuthToken(data.accessToken, user.role);
    } else {
      setAuthRoleCookie(user.role);
    }

    return {
      message: data.message,
      accessToken: data.accessToken,
      user,
    };
  },

  async getProfile(): Promise<UserSession> {
    const data = await request<any>('/auth/profile');
    const up = String(data.role ?? '').toUpperCase();
    const role: Role =
      up === 'SUPERADMIN'
        ? 'superadmin'
        : up === 'ADMIN' ||
          up === 'ADMIN_UMUM' ||
          up === 'ADMIN_LPF' ||
          up === 'ADMIN_UNIV' ||
          up === 'ADMIN_YAYASAN' ||
          up === 'YAYASAN'
        ? 'admin'
        : up === 'GUEST'
        ? 'guest'
        : 'user';

    return {
      id: data.id,
      name: data.fullName,
      identifier: data.username,
      role,
      email: data.email || `${data.username}@yarsi.ac.id`,
      department: data.unitName,
      organization: data.unitName,
      phone: '0812-9876-5432',
    };
  },
};

export const roomsApi = {
  async getAll(query?: {
    isSpecialRoom?: boolean;
    floorId?: number;
    search?: string;
    startTime?: string;
    endTime?: string;
    dates?: string;
  }): Promise<Room[]> {
    const params = new URLSearchParams();
    if (query?.isSpecialRoom !== undefined) {
      params.append('isSpecialRoom', String(query.isSpecialRoom));
    }
    if (query?.floorId !== undefined) {
      params.append('floorId', String(query.floorId));
    }
    if (query?.search) {
      params.append('search', query.search);
    }
    if (query?.startTime) {
      params.append('startTime', query.startTime);
    }
    if (query?.endTime) {
      params.append('endTime', query.endTime);
    }
    if (query?.dates) {
      params.append('dates', query.dates);
    }
    const endpoint = `/rooms${params.toString() ? `?${params.toString()}` : ''}`;
    const data = await request<any[]>(endpoint);
    return data.map(mapBackendRoomToFrontend);
  },

  async getFloors(): Promise<any[]> {
    return request<any[]>('/rooms/floors');
  },

  async checkAvailability(roomId: string, startTime: string, endTime: string): Promise<RoomAvailabilityResponse> {
    return request<RoomAvailabilityResponse>(
      `/rooms/availability?roomId=${roomId}&startTime=${encodeURIComponent(
        startTime
      )}&endTime=${encodeURIComponent(endTime)}`
    );
  },

  async getPublicSchedule(startTime: string, endTime: string, roomId?: string): Promise<{
    events: PublicScheduleEvent[];
  }> {
    const params = new URLSearchParams({ startTime, endTime });
    if (roomId) params.set('roomId', roomId);
    return request(`/rooms/schedule?${params.toString()}`);
  },

  async getRecentSubmissions(limit = 5): Promise<RecentSubmission[]> {
    return request<RecentSubmission[]>(`/rooms/recent-submissions?limit=${limit}`);
  },

  async getById(id: string): Promise<Room> {
    const data = await request<any>(`/rooms/${id}`);
    return mapBackendRoomToFrontend(data);
  },

  async create(payload: {
    name: string;
    floorId: number;
    capacity: number;
    isSpecialRoom?: boolean;
    isActive?: boolean;
  }): Promise<Room> {
    const res = await request<any>('/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return mapBackendRoomToFrontend(res);
  },

  async update(
    id: string,
    payload: {
      name?: string;
      floorId?: number;
      building?: string;
      capacity?: number;
      isSpecialRoom?: boolean;
      isActive?: boolean;
    }
  ): Promise<Room> {
    const res = await request<any>(`/rooms/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return mapBackendRoomToFrontend(res);
  },

  async delete(id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/rooms/${id}`, {
      method: 'DELETE',
    });
  },

  async toggleStatus(id: string): Promise<{ message: string; room: Room }> {
    const res = await request<any>(`/rooms/${id}/toggle-status`, {
      method: 'PATCH',
    });
    return {
      message: res.message,
      room: mapBackendRoomToFrontend(res.room),
    };
  },
};

export const facultiesApi = {
  async getAll(onlyActive: boolean = false): Promise<Faculty[]> {
    return request<Faculty[]>(`/faculties${onlyActive ? '?onlyActive=true' : ''}`);
  },

  async getById(id: string): Promise<Faculty> {
    return request<Faculty>(`/faculties/${id}`);
  },

  async create(payload: {
    code: string;
    name: string;
    colorBg?: string;
    colorBorder?: string;
    colorText?: string;
    isActive?: boolean;
  }): Promise<Faculty> {
    return request<Faculty>('/faculties', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async update(
    id: string,
    payload: {
      code?: string;
      name?: string;
      colorBg?: string;
      colorBorder?: string;
      colorText?: string;
      isActive?: boolean;
    }
  ): Promise<Faculty> {
    return request<Faculty>(`/faculties/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async delete(id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/faculties/${id}`, {
      method: 'DELETE',
    });
  },
};

export const facilitiesApi = {
  async getAll(onlyActive: boolean = false): Promise<Facility[]> {
    return request<Facility[]>(`/facilities${onlyActive ? '?onlyActive=true' : ''}`);
  },

  async getById(id: string): Promise<Facility> {
    return request<Facility>(`/facilities/${id}`);
  },

  async create(payload: {
    name: string;
    category?: string;
    description?: string;
    icon?: string;
    isSpecial?: boolean;
    isActive?: boolean;
  }): Promise<Facility> {
    return request<Facility>('/facilities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async update(
    id: string,
    payload: {
      name?: string;
      category?: string;
      description?: string;
      icon?: string;
      isSpecial?: boolean;
      isActive?: boolean;
    }
  ): Promise<Facility> {
    return request<Facility>(`/facilities/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async toggleStatus(id: string): Promise<Facility> {
    return request<Facility>(`/facilities/${id}/toggle-status`, {
      method: 'PATCH',
    });
  },

  async delete(id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/facilities/${id}`, {
      method: 'DELETE',
    });
  },
};

export const bookingsApi = {
  async downloadAttachment(id: string): Promise<void> {
    const token = getAuthToken();
    const response = await fetch(`${API_BASE_URL}/bookings/${id}/attachment`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new ApiError('Lampiran tidak dapat diunduh.', response.status);
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  async downloadForm(id: string): Promise<void> {
    const token = getAuthToken();
    const response = await fetch(`${API_BASE_URL}/bookings/${id}/download-form`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      let errorMsg = 'Form permohonan tidak dapat diunduh.';
      try {
        const errJson = await response.json();
        if (errJson.message) errorMsg = errJson.message;
      } catch {}
      throw new ApiError(errorMsg, response.status);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Form-Permohonan-${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },

  async getAll(query?: {
    status?: string;
    roomId?: string;
    userId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<Booking[]> {
    const params = new URLSearchParams();
    if (query?.status) params.append('status', mapFrontendStatusToBackend(query.status));
    if (query?.roomId) params.append('roomId', query.roomId);
    if (query?.userId) params.append('userId', query.userId);
    if (query?.startDate) params.append('startDate', query.startDate);
    if (query?.endDate) params.append('endDate', query.endDate);

    const endpoint = `/bookings${params.toString() ? `?${params.toString()}` : ''}`;
    const data = await request<any[]>(endpoint);
    return data.map(mapBackendBookingToFrontend);
  },

  async getById(id: string): Promise<Booking> {
    const data = await request<any>(`/bookings/${id}`);
    return mapBackendBookingToFrontend(data);
  },

  async create(
    payload: {
      roomId?: string;
      roomIds?: string[];
      title: string;
      activityType: string;
      startTime: string; // ISO 8601 UTC string
      endTime: string; // ISO 8601 UTC string
      dates?: string[];
      additionalFacilities?: string[];
      logistik?: BookingLogistikItem[];
      notes?: string;
      catatan?: string;
      dokumenUrl?: string;
      isLeaderApproved?: boolean;
    },
    fileAttachment?: File
  ): Promise<Booking> {
    const primaryRoomId = payload.roomId || (payload.roomIds && payload.roomIds[0]) || '';
    const roomIds = payload.roomIds && payload.roomIds.length > 0 ? payload.roomIds : (primaryRoomId ? [primaryRoomId] : []);

    if (fileAttachment) {
      const formData = new FormData();
      formData.append('roomId', primaryRoomId);
      formData.append('roomIds', JSON.stringify(roomIds));
      formData.append('title', payload.title);
      formData.append('activityType', payload.activityType);
      formData.append('startTime', payload.startTime);
      formData.append('endTime', payload.endTime);
      if (payload.dates && payload.dates.length > 0) {
        formData.append('dates', JSON.stringify(payload.dates));
      }
      if (payload.notes) formData.append('notes', payload.notes);
      if (payload.catatan) formData.append('catatan', payload.catatan);
      if (payload.isLeaderApproved !== undefined) {
        formData.append('isLeaderApproved', String(payload.isLeaderApproved));
      }
      if (payload.additionalFacilities && payload.additionalFacilities.length > 0) {
        formData.append('additionalFacilities', JSON.stringify(payload.additionalFacilities));
      }
      if (payload.logistik && payload.logistik.length > 0) {
        formData.append('logistik', JSON.stringify(payload.logistik));
      }
      formData.append('attachment', fileAttachment);

      const res = await request<any>('/bookings', {
        method: 'POST',
        body: formData,
      });
      return mapBackendBookingToFrontend(res);
    }

    const res = await request<any>('/bookings', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        roomId: primaryRoomId,
        roomIds,
      }),
    });
    return mapBackendBookingToFrontend(res);
  },

  async updateStatus(
    id: string,
    status: string,
    notes?: string,
    applyToRecurringGroup?: boolean
  ): Promise<Booking> {
    const backendStatus = mapFrontendStatusToBackend(status);
    const res = await request<any>(`/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: backendStatus,
        notes: notes || undefined,
        catatan: notes || undefined,
        applyToRecurringGroup: applyToRecurringGroup ?? undefined,
      }),
    });
    return mapBackendBookingToFrontend(res);
  },

  async updateBatchStatus(
    bookingIds: string[],
    status: string,
    notes?: string
  ): Promise<Booking[]> {
    const backendStatus = mapFrontendStatusToBackend(status);
    const res = await request<any[]>(`/bookings/batch-status`, {
      method: 'PATCH',
      body: JSON.stringify({
        bookingIds,
        status: backendStatus,
        notes: notes || undefined,
        catatan: notes || undefined,
      }),
    });
    return Array.isArray(res) ? res.map(mapBackendBookingToFrontend) : [];
  },

  async cancel(id: string, reason?: string): Promise<Booking> {
    const res = await request<any>(`/bookings/${id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({
        notes: reason || 'Dibatalkan oleh pemohon',
        catatan: reason || 'Dibatalkan oleh pemohon',
      }),
    });
    return mapBackendBookingToFrontend(res);
  },

  async reschedule(
    id: string,
    payload: {
      newDate: string;
      newStartTime: string;
      newEndTime: string;
      reason: string;
      newRoomId?: string;
    }
  ): Promise<any> {
    return request<any>(`/bookings/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async checkIn(bookingCodeOrId: string): Promise<any> {
    return request<any>(`/bookings/${bookingCodeOrId}/check-in`, {
      method: 'POST',
    });
  },

  async detectNoShow(): Promise<any> {
    return request<any>('/bookings/detect-no-show', {
      method: 'POST',
    });
  },

  async getMyPenalties(): Promise<any[]> {
    return request<any[]>('/bookings/penalties/my');
  },

  async getAllPenalties(): Promise<any[]> {
    return request<any[]>('/bookings/penalties/all');
  },

  async revokePenalty(penaltyId: string): Promise<any> {
    return request<any>(`/bookings/penalties/${penaltyId}/revoke`, {
      method: 'PATCH',
    });
  },
};

export const maintenanceApi = {
  async getAll(): Promise<any[]> {
    const data = await request<any[]>('/rooms/maintenance/list');
    return data.map((m: any) => ({
      id: m.id,
      roomId: m.roomId,
      roomName: m.room?.name || 'Ruangan',
      building: m.room?.building || 'Menara YARSI',
      floor: m.room?.floor?.level ?? 1,
      title: m.title,
      description: m.description,
      startTime: m.startTime,
      endTime: m.endTime,
      createdBy: m.createdBy,
      createdAt: m.createdAt,
    }));
  },

  async create(payload: {
    roomId: string;
    title: string;
    description?: string;
    startTime: string;
    endTime: string;
  }): Promise<any> {
    return request<any>('/rooms/maintenance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async remove(id: string): Promise<any> {
    return request<any>(`/rooms/maintenance/${id}`, {
      method: 'DELETE',
    });
  },
};

export const academicBulkApi = {
  async getAll(): Promise<AcademicBlock[]> {
    const data = await request<any[]>('/academic-bulk');
    return data.map((b: any) => {
      const start = new Date(b.startTime);
      const end = new Date(b.endTime);
      const startHH = String(start.getHours()).padStart(2, '0');
      const startMM = String(start.getMinutes()).padStart(2, '0');
      const endHH = String(end.getHours()).padStart(2, '0');
      const endMM = String(end.getMinutes()).padStart(2, '0');
      const day = start.getDay();

      return {
        id: b.id,
        title: b.title,
        courseCode: b.notes?.includes(':') ? b.notes.split(':')[1]?.trim() : 'MK-YARSI',
        lecturerName: b.user?.fullName || 'Dosen Pengampu',
        roomId: b.roomId,
        roomName: b.room?.name || 'Ruang Kuliah',
        building: '',
        dayOfWeek: day === 0 ? 7 : day,
        startTime: `${startHH}:${startMM}`,
        endTime: `${endHH}:${endMM}`,
        semester: 'Semester Ganjil 2026/2027',
        faculty: 'Fakultas Teknologi Informasi',
        studentGroup: 'Reguler A',
        isActive: true,
      };
    });
  },

  async create(dto: {
    courseName: string;
    lecturerName: string;
    roomIds: string[];
    dayOfWeek: number;
    startTimeStr: string;
    endTimeStr: string;
    semesterStartDate: string;
    semesterEndDate: string;
    faculty?: string;
    studentGroup?: string;
  }): Promise<any> {
    return request<any>('/academic-bulk', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  },

  async delete(bulkGroupId: string): Promise<any> {
    return request<any>(`/academic-bulk/${bulkGroupId}`, {
      method: 'DELETE',
    });
  },
};

export const feedbacksApi = {
  async create(payload: {
    bookingId: string;
    cleanlinessRating: number;
    facilityRating: number;
    staffRating: number;
    comments?: string;
    reportedIssues?: string;
  }): Promise<Feedback> {
    const res = await request<any>('/feedbacks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    return {
      id: res.id,
      bookingId: res.bookingId,
      bookingCode: `YARSI-BK-${res.bookingId.slice(0, 8).toUpperCase()}`,
      roomId: res.booking?.roomId || '',
      roomName: res.booking?.room?.name || 'Ruang Kegiatan',
      userId: res.userId,
      userName: res.user?.fullName || 'Pengguna',
      cleanlinessRating: res.cleanlinessRating,
      facilityRating: res.facilityRating,
      staffPunctualityRating: res.staffRating,
      overallRating: res.overallRating,
      notes: res.comments || '',
      reportedIssue: res.reportedIssues,
      createdAt: res.createdAt,
    };
  },
};

export const reportsApi = {
  async getSummary(): Promise<any> {
    return request<any>('/reports/summary');
  },

  getExcelExportUrl(filter?: { startDate?: string; endDate?: string }): string {
    const token = getAuthToken();
    const params = new URLSearchParams();
    if (filter?.startDate) params.append('startDate', filter.startDate);
    if (filter?.endDate) params.append('endDate', filter.endDate);
    if (token) params.append('token', token);
    return `${API_BASE_URL}/reports/export/excel?${params.toString()}`;
  },
};

export const cbtRoomApi = {
  async getSeats(startTime: string, endTime: string, roomId: string = 'A'): Promise<CbtSeatBooking[]> {
    const backendRoomId = roomId.toUpperCase().includes('B') ? 'B' : 'A';
    const params = new URLSearchParams({ startTime, endTime, roomId: backendRoomId });
    return request<CbtSeatBooking[]>(`/cbt-room/seats?${params.toString()}`);
  },

  async bookSeats(payload: {
    roomId: 'A' | 'B';
    title: string;
    faculty: string;
    seatStart: number;
    seatEnd: number;
    startTime: string;
    endTime: string;
    notes?: string;
  }): Promise<CbtSeatBooking> {
    return request<CbtSeatBooking>('/cbt-room/book', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getAllBookings(): Promise<CbtSeatBooking[]> {
    return request<CbtSeatBooking[]>('/cbt-room/bookings');
  },

  async updateBookingStatus(id: string, status: 'APPROVED' | 'REJECTED' | 'PENDING'): Promise<CbtSeatBooking> {
    return request<CbtSeatBooking>(`/cbt-room/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },
};

export interface WhitelistUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  unitName: string;
  role: string;
  rawRole: string;
  hasLocalPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InviteUserPayload {
  identifier: string;
  fullName?: string;
  role?: string;
  unitName?: string;
  // NOTE: tanpa password — akun invite adalah whitelist LDAP murni,
  // password diverifikasi langsung ke server LDAP YARSI saat login.
}

export const usersApi = {
  async getAll(): Promise<WhitelistUser[]> {
    return request<WhitelistUser[]>('/users');
  },

  async invite(payload: InviteUserPayload): Promise<{ message: string; user: WhitelistUser }> {
    return request<{ message: string; user: WhitelistUser }>('/users/invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async remove(id: string): Promise<{ message: string }> {
    return request<{ message: string }>(`/users/${id}`, {
      method: 'DELETE',
    });
  },
};

export interface DailyRunsheetItem {
  id: string;
  bookingCode: string;
  title: string;
  activityType: string;
  startTime: string;
  endTime: string;
  status: string;
  notes?: string;
  room: {
    id: string;
    name: string;
    building: string;
    floor: {
      level: number;
      name: string;
    };
  };
  user: {
    id: string;
    fullName: string;
    username: string;
    unitName: string;
    role: string;
  };
  logistik: Array<{
    id: string;
    jenisItem: string;
    jumlah: number;
    catatan?: string;
  }>;
  readiness: {
    isAcReady: boolean;
    isAudioReady: boolean;
    isLogisticsReady: boolean;
    isCleanlinessReady: boolean;
    isFullyReady: boolean;
    checkedBy?: string | null;
    notes?: string | null;
    updatedAt?: string | null;
  };
}

export const runsheetApi = {
  async getDaily(date?: string): Promise<DailyRunsheetItem[]> {
    const url = date ? `/bookings/runsheet/daily?date=${date}` : '/bookings/runsheet/daily';
    return request<DailyRunsheetItem[]>(url);
  },

  async toggleCheck(
    bookingId: string,
    item: 'ac' | 'audio' | 'logistics' | 'cleanliness',
    value: boolean,
    notes?: string,
  ): Promise<{ success: boolean; checklist: any; isFullyReady: boolean }> {
    return request<{ success: boolean; checklist: any; isFullyReady: boolean }>(
      `/bookings/runsheet/${bookingId}/toggle-check`,
      {
        method: 'PATCH',
        body: JSON.stringify({ item, value, notes }),
      },
    );
  },
};

export const cleanupApi = {
  async cleanupExpired(): Promise<{ cleanedCount: number; message: string }> {
    return request<{ cleanedCount: number; message: string }>('/bookings/cleanup-expired', {
      method: 'POST',
    });
  },
};

export const quickApprovalApi = {
  async preview(token: string): Promise<any> {
    return request<any>(`/verify/quick-action/preview?token=${encodeURIComponent(token)}`);
  },

  async execute(token: string): Promise<any> {
    return request<any>('/verify/quick-action/execute', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  async generateLink(bookingId: string, action: 'APPROVE' | 'REJECT'): Promise<{ token: string; actionUrl: string }> {
    return request<{ token: string; actionUrl: string }>(
      `/verify/quick-action/generate-link/${bookingId}?action=${action}`,
    );
  },
};

export interface SmartSearchResult {
  id: string;
  code: string;
  name: string;
  building: string;
  floorLevel: number;
  floorName: string;
  capacity: number;
  isSpecialRoom: boolean;
  availableSlot: {
    date: string;
    startTime: string;
    endTime: string;
  };
}

export const smartRoomsApi = {
  async search(params: {
    date: string;
    startTime: string;
    endTime: string;
    minCapacity?: number;
    facilities?: string[];
    building?: string;
  }): Promise<SmartSearchResult[]> {
    return request<SmartSearchResult[]>('/rooms/smart-search', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },
};
export interface AppNotification {
  id: string;
  bookingId?: string | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export const notificationsApi = {
  async list(limit = 20): Promise<{ items: AppNotification[]; unread: number }> {
    return request<{ items: AppNotification[]; unread: number }>(`/notifications?limit=${limit}`);
  },
  async markAllRead(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/notifications/read-all', { method: 'PATCH' });
  },
  async markOneRead(id: string): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'PATCH' });
  },
  async queueCounts(): Promise<{ pending: number; awaitingApproval: number; total: number }> {
    return request<{ pending: number; awaitingApproval: number; total: number }>('/notifications/queue-counts');
  },
};

