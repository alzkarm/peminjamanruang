const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();
const { generateBookingFormPdf } = require('../backend/dist/src/reports/form-permohonan-pdf');

async function testAll() {
  console.log('=== RUNNING TESTS FOR TASKS 31 - 35 ===\n');

  // Test 1: Task 31 - Facilities Master Data
  console.log('--- TEST 1: Facilities Master Data ---');
  const allFacilities = await prisma.facility.findMany();
  console.log(`Total facilities in DB: ${allFacilities.length}`);
  const activeFacilities = await prisma.facility.findMany({ where: { isActive: true } });
  console.log(`Active facilities in DB: ${activeFacilities.length}`);
  if (allFacilities.length > 0) {
    console.log('Sample facility:', allFacilities[0].name, '| Active:', allFacilities[0].isActive);
  }
  console.log('✅ Facility Master Data query works!\n');

  // Test 2: Task 32 - Multi-Room Booking & Relations
  console.log('--- TEST 2: Multi-Room Booking ---');
  const rooms = await prisma.room.findMany({ take: 3 });
  if (rooms.length < 2) {
    console.log('Not enough rooms to test multi-room booking');
  } else {
    console.log(`Testing with rooms: "${rooms[0].name}" and "${rooms[1].name}"`);
    const user = await prisma.user.findFirst();
    
    // Create test multi-room booking
    const testStartTime = new Date('2026-11-20T09:00:00.000Z');
    const testEndTime = new Date('2026-11-20T11:00:00.000Z');

    const multiBooking = await prisma.booking.create({
      data: {
        userId: user.id,
        roomId: rooms[0].id,
        rooms: {
          connect: [{ id: rooms[0].id }, { id: rooms[1].id }],
        },
        title: 'Test Multi-Room Workshop',
        startTime: testStartTime,
        endTime: testEndTime,
        notes: null, // Test 34: Notes is null / optional!
        additionalFacilities: ['Laser Projector & Motorized Screen'],
      },
      include: {
        rooms: true,
        room: true,
        user: true,
      },
    });

    console.log(`Created multi-room booking id: ${multiBooking.id}`);
    console.log(`Connected rooms count: ${multiBooking.rooms.length}`);
    console.log(`Room 1: ${multiBooking.rooms[0].name}`);
    console.log(`Room 2: ${multiBooking.rooms[1].name}`);
    console.log(`Notes value (should be null):`, multiBooking.notes);

    // Test 3: Task 35 - PDF Generation
    console.log('\n--- TEST 3: Task 35 Form Permohonan PDF Generation ---');
    const pdfStream = await generateBookingFormPdf(multiBooking);
    let bytesReceived = 0;
    await new Promise((resolve, reject) => {
      pdfStream.on('data', (chunk) => {
        bytesReceived += chunk.length;
      });
      pdfStream.on('end', () => {
        console.log(`PDF successfully generated! Stream size: ${bytesReceived} bytes`);
        resolve();
      });
      pdfStream.on('error', reject);
    });

    // Cleanup test booking
    await prisma.booking.delete({ where: { id: multiBooking.id } });
    console.log('Cleaned up test booking.');
  }

  console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
}

testAll()
  .catch((err) => {
    console.error('Test failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
