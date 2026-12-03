/**
 * Skrip uji manual Midtrans Core API Sandbox.
 *
 * Prasyarat:
 * 1. Set MIDTRANS_SERVER_KEY (Sandbox) di apps/.env.local
 * 2. Jalankan server lokal (`npm run dev` atau `npm run api:dev`)
 * 3. Jalankan:
 *    node scripts/test-midtrans-sandbox.mjs --token "<FIREBASE_ID_TOKEN>" --package coin_pkg_1 --method qris
 *
 * Untuk simulasi bayar di Midtrans Sandbox Simulator:
 * - QRIS: https://simulator.sandbox.midtrans.com/qris/index (paste qrImageUrl)
 * - VA BCA/BNI/BRI/Permata/CIMB: https://simulator.sandbox.midtrans.com/bca/va/index (paste vaNumber)
 */

const args = process.argv.slice(2);
function getArg(flag, fallback = '') {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const baseUrl = getArg('--url', 'http://localhost:3000').replace(/\/+$/, '');
const token = getArg('--token', process.env.FIREBASE_TEST_TOKEN || '');
const packageId = getArg('--package', 'coin_pkg_1');
const paymentType = getArg('--method', 'qris');
const bank = getArg('--bank', paymentType === 'bank_transfer' ? 'bca' : '');

if (!token) {
  console.error('Harap sertakan --token "<FIREBASE_ID_TOKEN>" atau set env FIREBASE_TEST_TOKEN.');
  process.exit(1);
}

const body = bank ? { packageId, paymentType, bank } : { packageId, paymentType };

console.log(`Mengirim POST ${baseUrl}/api/shop/checkout ...`);
const res = await fetch(`${baseUrl}/api/shop/checkout`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  },
  body: JSON.stringify(body),
});

const data = await res.json();
console.log('HTTP', res.status);
console.log(JSON.stringify(data, null, 2));

if (res.ok && data.orderId) {
  console.log('\nLangkah uji Sandbox Simulator:');
  if (data.payment?.qrImageUrl) {
    console.log('1. Buka https://simulator.sandbox.midtrans.com/qris/index');
    console.log('2. Masukkan URL QR:', data.payment.qrImageUrl);
  } else if (data.payment?.vaNumber) {
    console.log('1. Buka https://simulator.sandbox.midtrans.com/bca/va/index (sesuaikan bank)');
    console.log('2. Masukkan Nomor VA:', data.payment.vaNumber);
  }
  console.log(`3. Cek status: GET ${baseUrl}/api/shop/order/${data.orderId}`);
}
