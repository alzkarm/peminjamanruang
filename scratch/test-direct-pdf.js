const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();
const { BookingsService } = require('../backend/dist/src/bookings/bookings.service');

async function testDirectService() {
  const service = new BookingsService(prisma, null, null, null, null, null, null);
  const booking = await prisma.booking.findFirst();
  console.log('Testing booking id:', booking.id);

  try {
    const stream = await service.generateFormPermohonanPdf(booking.id, { id: booking.userId, role: 'USER' });
    console.log('Got stream successfully:', !!stream);
  } catch (err) {
    console.error('Direct service call failed:', err);
  }
}

testDirectService()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
