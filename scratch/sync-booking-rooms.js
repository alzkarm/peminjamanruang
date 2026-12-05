const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const bookings = await prisma.booking.findMany({
    include: { rooms: true },
  });
  let synced = 0;
  for (const b of bookings) {
    if (b.roomId && (!b.rooms || b.rooms.length === 0)) {
      await prisma.booking.update({
        where: { id: b.id },
        data: { rooms: { connect: { id: b.roomId } } },
      });
      synced++;
    }
  }
  console.log(`Successfully checked ${bookings.length} bookings, synced ${synced} to multi-room relation.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
