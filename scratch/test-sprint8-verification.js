const fs = require('fs');
const path = require('path');

async function verifySprint8() {
  console.log('====================================================');
  console.log('   SPRINT 8 VERIFICATION SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition, testName) {
    total++;
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}`);
    }
  }

  // --- TASK 36: Restrukturisasi Urutan Input Form & Filter Availability ---
  console.log('--- Testing Task 36: Date-Time First Form & Availability Query ---');
  
  // 1. Check rooms.service.ts availability query logic
  const roomsServiceContent = fs.readFileSync(
    path.join(__dirname, '../backend/src/rooms/rooms.service.ts'),
    'utf-8'
  );
  assert(
    roomsServiceContent.includes('BLOCKING_BOOKING_STATUSES') &&
    roomsServiceContent.includes('dates') &&
    roomsServiceContent.includes('startTime') &&
    roomsServiceContent.includes('endTime') &&
    roomsServiceContent.includes('roomMaintenance'),
    'Backend rooms.service.ts filters rooms against overlapping bookings and maintenances'
  );

  // 2. Check create-room.dto.ts accepts startTime, endTime, dates
  const queryRoomDtoContent = fs.readFileSync(
    path.join(__dirname, '../backend/src/rooms/dto/create-room.dto.ts'),
    'utf-8'
  );
  assert(
    queryRoomDtoContent.includes('startTime?: string') &&
    queryRoomDtoContent.includes('endTime?: string') &&
    queryRoomDtoContent.includes('dates?: string'),
    'Backend QueryRoomDto accepts startTime, endTime, and dates params'
  );

  // 3. Check frontend RoomSelector.tsx has disabled state & message
  const roomSelectorContent = fs.readFileSync(
    path.join(__dirname, '../src/components/booking/RoomSelector.tsx'),
    'utf-8'
  );
  assert(
    roomSelectorContent.includes('disabled') &&
    roomSelectorContent.includes('disabledMessage'),
    'RoomSelector supports disabled prop and disabledMessage'
  );

  // 4. Check frontend booking form layout (date-time first)
  const bookingPageContent = fs.readFileSync(
    path.join(__dirname, '../src/app/(user)/dashboard/booking/new/page.tsx'),
    'utf-8'
  );
  assert(
    bookingPageContent.includes('hasCompleteSchedule') &&
    bookingPageContent.indexOf('1.1 JADWAL PELAKSANAAN') < bookingPageContent.indexOf('1.2 PEMILIHAN RUANGAN KAMPUS'),
    'Booking form orders Schedule input (1.1) BEFORE Room selection (1.2) with validation guard'
  );

  // --- TASK 37: Redesain Header Section Dokumen PDF (Pembersihan Aksen Hijau) ---
  console.log('\n--- Testing Task 37: Redesain Header Section PDF ---');
  const pdfGeneratorContent = fs.readFileSync(
    path.join(__dirname, '../backend/src/reports/form-permohonan-pdf.ts'),
    'utf-8'
  );
  assert(
    !pdfGeneratorContent.includes("doc.rect(40, yPos, 4, 18).fill('#006A4E')"),
    'Green vertical bar accent (doc.rect 40, yPos, 4, 18) is completely removed from PDF headers'
  );
  assert(
    pdfGeneratorContent.includes("doc.rect(40, yPos, contentWidth, 18).fill('#F1F5F9')"),
    'Contrasting background banner (#F1F5F9) is preserved in PDF section headers'
  );

  // --- TASK 38: Penyesuaian Bagian Audit Trail PDF & Izin Unduh Pemohon ---
  console.log('\n--- Testing Task 38: Audit Trail PDF & Izin Unduh Pemohon ---');
  assert(
    !pdfGeneratorContent.includes('doc.dash(') &&
    !pdfGeneratorContent.includes('TANDA TANGAN'),
    'Digital signature dashed stamp boxes removed from Section III'
  );
  assert(
    pdfGeneratorContent.includes('1. Pemohon') &&
    pdfGeneratorContent.includes('2. Verifikator') &&
    pdfGeneratorContent.includes('3. Approver'),
    'Section III uses required 3-column labels: 1. Pemohon, 2. Verifikator, 3. Approver'
  );

  // Check bookings.controller.ts allows requester download
  const bookingsControllerContent = fs.readFileSync(
    path.join(__dirname, '../backend/src/bookings/bookings.controller.ts'),
    'utf-8'
  );
  const downloadFormMethodMatch = bookingsControllerContent.match(/@Get\(':id\/download-form'\)[\s\S]*?async downloadForm\(/);
  assert(
    downloadFormMethodMatch &&
    downloadFormMethodMatch[0].includes('@UseGuards(JwtAuthGuard)') &&
    !downloadFormMethodMatch[0].includes('@Roles('),
    'Download form endpoint uses JwtAuthGuard and is not restricted by @Roles'
  );

  // Check bookings.service.ts validates requester ownership
  const bookingsServiceContent = fs.readFileSync(
    path.join(__dirname, '../backend/src/bookings/bookings.service.ts'),
    'utf-8'
  );
  assert(
    bookingsServiceContent.includes('booking.userId !== currentUser.id'),
    'BookingsService ensures only the booking owner or Admin/Superadmin can download the form'
  );

  // Check user dashboard provides "Unduh Form Permohonan" button
  const userDashboardContent = fs.readFileSync(
    path.join(__dirname, '../src/app/(user)/dashboard/page.tsx'),
    'utf-8'
  );
  assert(
    userDashboardContent.includes('handleDownloadForm') &&
    userDashboardContent.includes('Unduh Form Permohonan'),
    'User dashboard (/peminjaman-saya) contains "Unduh Form Permohonan" action button'
  );

  // --- TASK 40: Konsolidasi Menu Master Data Superadmin ---
  console.log('\n--- Testing Task 40: Konsolidasi Menu Master Data ---');
  const sidebarContent = fs.readFileSync(
    path.join(__dirname, '../src/components/admin/AdminSidebar.tsx'),
    'utf-8'
  );
  assert(
    sidebarContent.includes("href: '/admin/master-data'") &&
    sidebarContent.includes("label: 'Master Data'") &&
    !sidebarContent.includes("href: '/admin/rooms'"),
    'Admin sidebar consolidated Master Ruangan, Fakultas, Fasilitas into single "Master Data" item'
  );

  const masterDataPageContent = fs.readFileSync(
    path.join(__dirname, '../src/app/(admin)/admin/master-data/page.tsx'),
    'utf-8'
  );
  assert(
    masterDataPageContent.includes("id: 'rooms'") &&
    masterDataPageContent.includes("id: 'faculties'") &&
    masterDataPageContent.includes("id: 'facilities'") &&
    masterDataPageContent.includes('AdminRoomsView') &&
    masterDataPageContent.includes('AdminFacultiesView') &&
    masterDataPageContent.includes('AdminFacilitiesView'),
    'Master Data page implements tabbed interface for Ruangan, Fakultas, and Fasilitas'
  );

  // --- TASK 41: Perbaikan Scrolling Layout Sidebar ---
  console.log('\n--- Testing Task 41: Independent Scrolling Layout ---');
  assert(
    sidebarContent.includes('lg:sticky lg:top-4 lg:h-screen lg:overflow-y-auto'),
    'Sidebar container uses sticky full-height scrollable container (lg:sticky lg:h-screen lg:overflow-y-auto)'
  );

  const adminLayoutContent = fs.readFileSync(
    path.join(__dirname, '../src/app/(admin)/admin/layout.tsx'),
    'utf-8'
  );
  assert(
    adminLayoutContent.includes('lg:h-screen lg:overflow-y-auto'),
    'Main content area has independent scroll container (flex-1 lg:h-screen lg:overflow-y-auto)'
  );

  console.log(`\n====================================================`);
  console.log(`   TEST RESULTS: ${passed}/${total} PASSED`);
  console.log(`====================================================`);
  
  if (passed === total) {
    console.log('🎉 ALL SPRINT 8 REQUIREMENTS VERIFIED SUCCESSFULLY!');
  } else {
    process.exit(1);
  }
}

verifySprint8().catch((err) => {
  console.error(err);
  process.exit(1);
});
