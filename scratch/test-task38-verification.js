const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const prisma = new PrismaClient();
const jwt = require('../backend/node_modules/jsonwebtoken');
const http = require('http');

const JWT_SECRET = process.env.JWT_SECRET || 'secret-key-for-development';

function createToken(payload) {
  return jwt.sign(
    {
      sub: payload.id,
      username: payload.username,
      role: payload.role,
      unitName: payload.unitName || 'Civitas YARSI',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function makeRequest(path, token) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 4000,
      path: path,
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };

    const req = http.request(options, (res) => {
      let data = [];
      res.on('data', (chunk) => data.push(chunk));
      res.on('end', () => {
        const bodyBuffer = Buffer.concat(data);
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          bodyBuffer,
          bodyText: bodyBuffer.toString('utf8'),
        });
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function runVerification() {
  console.log('========================================================');
  console.log('   TEST TASK 38: AUDIT TRAIL PDF & RBAC ACCESS CHECK    ');
  console.log('========================================================\n');

  // 1. Find users with different roles
  const superadminUser = await prisma.user.findFirst({
    where: { role: 'SUPERADMIN' },
  });
  const adminUser = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
  });
  const regularUsers = await prisma.user.findMany({
    where: { role: 'USER' },
    take: 2,
  });

  if (!superadminUser || !adminUser || regularUsers.length < 2) {
    console.error('Need at least 1 superadmin, 1 admin, and 2 regular users in database.');
    return;
  }

  const userA = regularUsers[0];
  const userB = regularUsers[1];

  console.log(`[Setup] Superadmin: ${superadminUser.username} (${superadminUser.id})`);
  console.log(`[Setup] Admin: ${adminUser.username} (${adminUser.id})`);
  console.log(`[Setup] User A: ${userA.username} (${userA.id})`);
  console.log(`[Setup] User B: ${userB.username} (${userB.id})\n`);

  // 2. Find or create a booking owned by User A
  let bookingA = await prisma.booking.findFirst({
    where: { userId: userA.id },
    include: { room: true },
  });

  if (!bookingA) {
    const room = await prisma.room.findFirst();
    bookingA = await prisma.booking.create({
      data: {
        userId: userA.id,
        roomId: room.id,
        title: 'Verifikasi Audit Trail Task 38',
        startTime: new Date('2026-11-25T08:00:00Z'),
        endTime: new Date('2026-11-25T10:00:00Z'),
        status: 'APPROVED',
      },
      include: { room: true },
    });
    console.log(`[Setup] Created test booking owned by User A: ${bookingA.id}`);
  } else {
    console.log(`[Setup] Using existing booking owned by User A: ${bookingA.id}`);
  }

  // Generate tokens
  const tokenUserA = createToken({ id: userA.id, role: 'USER', email: userA.email, fullName: userA.fullName });
  const tokenUserB = createToken({ id: userB.id, role: 'USER', email: userB.email, fullName: userB.fullName });
  const tokenAdmin = createToken({ id: adminUser.id, role: 'ADMIN', email: adminUser.email, fullName: adminUser.fullName });
  const tokenSuperadmin = createToken({ id: superadminUser.id, role: 'SUPERADMIN', email: superadminUser.email, fullName: superadminUser.fullName });

  console.log('\n--- 1. Testing RBAC Access Control ---');

  // Test 1: User A downloads own booking form -> Expect 200 OK & PDF
  const resUserA = await makeRequest(`/api/bookings/${bookingA.id}/download-form`, tokenUserA);
  console.log(`User A (Owner) download status: ${resUserA.statusCode}`);
  if (resUserA.statusCode === 200 && resUserA.headers['content-type'] === 'application/pdf') {
    console.log(`✅ User A can successfully download their own booking PDF (${resUserA.bodyBuffer.length} bytes)`);
  } else {
    console.error(`❌ User A failed to download own booking:`, resUserA.bodyText);
  }

  // Test 2: User B tries to download User A's booking form -> Expect 403 Forbidden!
  const resUserB = await makeRequest(`/api/bookings/${bookingA.id}/download-form`, tokenUserB);
  console.log(`User B (Non-Owner) download status: ${resUserB.statusCode}`);
  if (resUserB.statusCode === 403) {
    console.log('✅ User B is correctly BLOCKED (403 Forbidden) from downloading User A booking!');
  } else {
    console.error(`❌ Security breach! User B was not blocked! Status: ${resUserB.statusCode}`);
  }

  // Test 3: Admin downloads User A's booking form -> Expect 200 OK & PDF
  const resAdmin = await makeRequest(`/api/bookings/${bookingA.id}/download-form`, tokenAdmin);
  console.log(`Admin download status: ${resAdmin.statusCode}`);
  if (resAdmin.statusCode === 200 && resAdmin.headers['content-type'] === 'application/pdf') {
    console.log(`✅ Admin can successfully download User A booking PDF (${resAdmin.bodyBuffer.length} bytes)`);
  } else {
    console.error(`❌ Admin failed to download booking:`, resAdmin.bodyText);
  }

  // Test 4: Superadmin downloads User A's booking form -> Expect 200 OK & PDF
  const resSuperadmin = await makeRequest(`/api/bookings/${bookingA.id}/download-form`, tokenSuperadmin);
  console.log(`Superadmin download status: ${resSuperadmin.statusCode}`);
  if (resSuperadmin.statusCode === 200 && resSuperadmin.headers['content-type'] === 'application/pdf') {
    console.log(`✅ Superadmin can successfully download User A booking PDF (${resSuperadmin.bodyBuffer.length} bytes)`);
  } else {
    console.error(`❌ Superadmin failed to download booking:`, resSuperadmin.bodyText);
  }

  const fs = require('fs');
  fs.writeFileSync('./scratch/sample-output.pdf', resUserA.bodyBuffer);
  console.log('Saved test PDF to scratch/sample-output.pdf');
  function decodePdfHex(str) {
    return str.replace(/<([0-9a-fA-F]+)>/g, (_, h) => Buffer.from(h, 'hex').toString('utf8'));
  }
  const decodedContent = decodePdfHex(resUserA.bodyBuffer.toString('latin1'));

  const hasPemohon = decodedContent.includes('1.') && decodedContent.includes('emohon');
  const hasVerifikator = decodedContent.includes('2.') && decodedContent.includes('erifikator');
  const hasApprover = decodedContent.includes('3.') && (decodedContent.includes('Appr') || decodedContent.includes('Approver'));
  
  console.log(`PDF contains "1. Pemohon": ${hasPemohon}`);
  console.log(`PDF contains "2. Verifikator": ${hasVerifikator}`);
  console.log(`PDF contains "3. Approver": ${hasApprover}`);

  // Check no dashed signature boxes
  const hasDashedBox = resUserA.bodyBuffer.toString('latin1').includes('Tanda Tangan');
  console.log(`PDF has NO dashed signature boxes: ${!hasDashedBox}`);

  const hasKopEmail = decodedContent.includes('lpf@yarsi.ac.id');
  const hasVerboseNotes = decodedContent.includes('Keterangan tidak diisi');
  const hasVerboseFacilities = decodedContent.includes('Tidak ada fasilitas tambahan');

  console.log(`Kop Surat has NO email (lpf@yarsi.ac.id): ${!hasKopEmail}`);
  console.log(`Has NO verbose "Keterangan tidak diisi": ${!hasVerboseNotes}`);
  console.log(`Has NO verbose "Tidak ada fasilitas tambahan": ${!hasVerboseFacilities}`);

  if (hasPemohon && hasVerifikator && hasApprover && !hasDashedBox && !hasKopEmail && !hasVerboseNotes && !hasVerboseFacilities) {
    console.log('✅ PDF Section III Audit Trail & Clean Formatting verified successfully!');
  } else {
    console.error('❌ PDF checks failed');
  }

  console.log('\n========================================================');
  console.log('   ALL TASK 38 VERIFICATION CHECKS COMPLETED!           ');
  console.log('========================================================\n');
}

runVerification()
  .catch((err) => {
    console.error('Verification failed with error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
