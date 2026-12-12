import { DemonstrasiNotification } from '../demonstrasiEkonomiLogic';
import { terbitkanBeritaAI } from '@/app/logic/npc_ai_brain/core/aiNewsBridge';
import { NotificationMessage } from '@/app/page/menus/inbox/logic/1_notifikasi_kepuasan_dan_peringkat/1_kepuasan/kepuasanLogic';
import { DetailOpsiBubarkan, OPSI_BUBARKAN_MASSA } from './opsiBubarkanMassaConfig';
import { createInboxNotificationText, getDefaultInboxText } from '../../../notificationMessage';

export const APARAT_OPERATION_COST = 5000000; // Default fallback 5.000.000 NEO

export interface AparatOperationResult {
 success: boolean;
 cost: number;
 isRiot: boolean; // True jika gagal / berubah menjadi kerusuhan massal
 casualties: number; // Total korban jiwa yang mengurangi populasi negara (deadCount)
 deadCount: number; // Jumlah korban tewas
 injuredCount: number; // Jumlah korban luka-luka
 kepuasanPenalty: number; // Kepuasan berkurang
 ratingPenalty: number; // Peringkat presiden berkurang
 resultModal: {
 title: string;
 message: string;
 titleParams?: Record<string, string | number>;
 messageParams?: Record<string, string | number>;
 type: 'success' | 'error';
 };
 hasHamCondemnation: boolean; // Jika terkena kecaman HAM
 updatedNotification: DemonstrasiNotification;
 extraNotifications: NotificationMessage[];
 affectedCountries: string[]; // Negara HAM yang hubungannya turun -20
}

/**
 * Logika Eksekusi Operasi Aparat (Hard Power):
 * Mendukung 5 Opsi Pembubaran Massa:
 * 1. Water Cannon (50.000 NEO, 40% efektif, 0 korban)
 * 2. Gas Air Mata (100.000 NEO, 70% efektif, 1-3% luka/sesak)
 * 3. Jam Malam & Blokade (150.000 NEO, 75% efektif, 0 korban)
 * 4. Brimob (200.000 NEO, 85% efektif, 5-12% luka/tewas)
 * 5. Militer (300.000 NEO, 95% efektif, 20-35% tewas/kritis)
 */
export function executeAparatOperation({
 notification,
 currentBudget,
 tingkatKeamanan = 50,
 populasi = 50000000,
 currentDateStr = new Date().toISOString().slice(0, 10),
 playerCountry = '',
 selectedOption,
}: {
 notification: DemonstrasiNotification;
 currentBudget: number;
 tingkatKeamanan?: number;
 populasi?: number;
 currentDateStr?: string;
 playerCountry?: string;
 selectedOption?: DetailOpsiBubarkan;
}): {
 canProceed: boolean;
 errorMessage?: string;
 errorParams?: Record<string, string | number>;
 result?: AparatOperationResult;
} {
 const option = selectedOption || OPSI_BUBARKAN_MASSA[2]; // Fallback Brimob
 const optionName = getDefaultInboxText(option.title);
 const operationalCost = option.cost;

 if (currentBudget < operationalCost) {
 return {
 canProceed: false,
 errorMessage: 'side_inbox.demo.operation.insufficientBudget',
 errorParams: {
  operationNameKey: option.title,
  currentBudget,
  requiredBudget: operationalCost,
 },
 };
 }

 // 1. Roll peluang berhasil berdasarkan efektivitas opsi
 const roll = Math.random() * 100;
 // Jika tingkat keamanan sangat rendah (<40), kurangi peluang sebesar 15%
 const securityPenalty = tingkatKeamanan < 40 ? 15 : 0;
 const effectiveChance = Math.max(10, option.effectivenessPercent - securityPenalty);
 const isSuccess = roll <= effectiveChance;
 const isRiot = !isSuccess;

 // 2. Hitung Korban Luka & Tewas berdasarkan persentase dari total massa demonstran
 const currentMassa = Number(notification.demonstratorCount || 50000);
 const [minCasPct, maxCasPct] = option.casualtyPercentRange;
 let totalAffected = 0;
 let deadCount = 0;
 let injuredCount = 0;

 if (maxCasPct > 0) {
 const rolledPct = Math.random() * (maxCasPct - minCasPct) + minCasPct;
 // Jika gagal / ricuh, persentase korban bertambah 25% (relatif)
 const finalPct = isRiot ? rolledPct * 1.25 : rolledPct;
 totalAffected = Math.max(1, Math.round((finalPct / 100) * currentMassa));

 // Proporsi Tewas vs Luka-luka sesuai metode:
 if (option.id === 'gas_air_mata') {
 // Gas air mata: mayoritas luka/sesak/terinjak, sangat sedikit tewas (<5%)
 deadCount = isRiot ? Math.round(totalAffected * 0.05) : 0;
 injuredCount = Math.max(0, totalAffected - deadCount);
 } else if (option.id === 'brimob') {
 // Brimob: 15% tewas (benturan fatal/peluru karet jarak dekat), 85% luka-luka
 deadCount = Math.round(totalAffected * (isRiot ? 0.25 : 0.15));
 injuredCount = Math.max(0, totalAffected - deadCount);
 } else if (option.id === 'militer') {
 // Militer: 60% tewas (senjata api berat / rantis), 40% luka berat
 deadCount = Math.round(totalAffected * (isRiot ? 0.70 : 0.55));
 injuredCount = Math.max(0, totalAffected - deadCount);
 } else {
 injuredCount = totalAffected;
 deadCount = 0;
 }
 } else if (isRiot) {
 // Water cannon atau jam malam jika ricuh tetap ada korban luka akibat lemparan batu / terinjak
 injuredCount = Math.round(currentMassa * 0.005); // 0.5% luka ringan
 deadCount = 0;
 }

 const casualties = deadCount; // Mengurangi populasi riil negara

 // 3. Logika Penurunan / Pertambahan Massa Demonstran
 // - Water Cannon: Mengurangi 30% massa (tersisa 70%)
 // - Gas Air Mata: Mengurangi 60% massa (tersisa 40%)
 // - Aparat Antirusuh / Brimob: Mengurangi 90% massa (tersisa 10%)
 // - Militer: Mengurangi 95% s/d 100% massa (tersisa 0%)
 // - Jam Malam: Mengurangi 80% massa (tersisa 20%)
 // - Jika GAGAL (Riot): Jumlah massa justru bertambah +20% karena simpati publik
 let remainingMassa = currentMassa;

 if (isRiot) {
 // Massa bertambah 20%
 remainingMassa = Math.round(currentMassa * 1.2);
 } else {
 if (option.id === 'water_cannon') {
 remainingMassa = Math.round(currentMassa * 0.7); // Mengurangi 30%
 } else if (option.id === 'gas_air_mata') {
 remainingMassa = Math.round(currentMassa * 0.4); // Mengurangi 60%
 } else if (option.id === 'brimob') {
 remainingMassa = Math.round(currentMassa * 0.1); // Mengurangi 90%
 } else if (option.id === 'militer') {
 remainingMassa = 0; // Mengurangi 100%
 } else if (option.id === 'jam_malam') {
 remainingMassa = Math.round(currentMassa * 0.2); // Mengurangi 80%
 } else {
 remainingMassa = 0;
 }
 }

 // 4. Status dan Penalti
 // Jika gagal, kepuasan & rating berkurang lebih banyak
 const kepuasanPenalty = isRiot ? option.kepuasanPenalty + 10 : option.kepuasanPenalty;
 const ratingPenalty = isRiot ? option.ratingPenalty + 5 : option.ratingPenalty;
 const nextStatus = isRiot ? 'kerusuhan' : (remainingMassa > 0 && option.id === 'water_cannon' ? 'aktif' : 'selesai');

 const updatedNotification: DemonstrasiNotification = {
 ...notification,
 demo_status: nextStatus,
 demonstratorCount: remainingMassa,
 };

 const extraNotifications: NotificationMessage[] = [{
 ...notification,
 id: `laporan-operasi-aparat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 title: getDefaultInboxText(isRiot
  ? 'side_inbox.demo.operation.clashTitle'
  : 'side_inbox.demo.operation.reportTitle'),
 titleKey: isRiot
  ? 'side_inbox.demo.operation.clashTitle'
  : 'side_inbox.demo.operation.reportTitle',
 sender: getDefaultInboxText('side_inbox.demo.operation.sender'),
 senderKey: 'side_inbox.demo.operation.sender',
 ...createInboxNotificationText(
  isRiot
   ? 'side_inbox.demo.operation.clashMessage'
   : 'side_inbox.demo.operation.reportMessage',
  {
   operationName: optionName,
   operationNameKey: option.title,
   injuredCount,
   remainingMassa,
  },
  { operationName: option.title },
 ),
 timestamp: currentDateStr,
 type: 'kepuasan',
 value: 0,
 isRead: false,
 tradeType: 'demonstrasi_rakyat',
 demo_status: isRiot ? 'kerusuhan' : 'selesai',
 demonstratorCount: remainingMassa,
 } as NotificationMessage];

 // Jika Kerusuhan: Munculkan Notifikasi Kerusakan Infrastruktur di Inbox
 if (isRiot) {
 const infrastructureMessageKey = 'side_inbox.demo.operation.infrastructureMessage';
 extraNotifications.push({
 id: `infrastruktur-rusak-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 title: getDefaultInboxText('side_inbox.demo.operation.infrastructureTitle'),
 titleKey: 'side_inbox.demo.operation.infrastructureTitle',
 sender: getDefaultInboxText('side_inbox.demo.operation.infrastructureSender'),
 senderKey: 'side_inbox.demo.operation.infrastructureSender',
 ...createInboxNotificationText(
  infrastructureMessageKey,
  { operationName: optionName, operationNameKey: option.title },
  { operationName: option.title },
 ),
 timestamp: currentDateStr,
 type: 'kesejahteraan',
 value: 0,
 isRead: false,
 });
 }

 // 4. Publikasikan Berita di Menu News
 terbitkanBeritaAI({
 id: `news-aparat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 type: 'update_geopolitik',
 category: 'operasi_militer',
 headline: isRiot
  ? 'side_news.headlines.aparatOperationFailure'
  : 'side_news.headlines.aparatOperationSuccess',
 content: isRiot
  ? 'side_news.contents.aparatOperationFailure'
  : 'side_news.contents.aparatOperationSuccess',
 timestamp: currentDateStr,
 dateStr: currentDateStr,
 countryName: playerCountry,
 operationName: option.title,
 casualties,
 });

 // 5. Roll Risiko Kecaman Internasional (HAM & PBB)
 const affectedCountries: string[] = [];
 const triggerUn = option.unNotificationRisk === 'high' || option.unNotificationRisk === 'sanctions' || (option.unNotificationRisk === 'low' && Math.random() < 0.5);

 if (triggerUn) {
 const PRO_HUMAN_RIGHTS_COUNTRIES = [
 'Amerika Serikat',
 'Inggris',
 'Jerman',
 'Prancis',
 'Kanada',
 'Australia',
 'Belanda',
 'Swedia',
 ];
 const candidates = PRO_HUMAN_RIGHTS_COUNTRIES.filter(c => c.toLowerCase() !== playerCountry.toLowerCase());
 const count = option.unNotificationRisk === 'sanctions' ? 6 : Math.floor(Math.random() * 3) + 3;
 const shuffled = [...candidates].sort(() => 0.5 - Math.random());
 affectedCountries.push(...shuffled.slice(0, count));

 const isSanctionMeeting = option.unNotificationRisk === 'sanctions';

 extraNotifications.push({
 id: `pbb-ham-condemn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
 title: getDefaultInboxText(isSanctionMeeting
  ? 'side_inbox.demo.operation.unSanctionsTitle'
  : 'side_inbox.demo.operation.unCondemnationTitle'),
 titleKey: isSanctionMeeting
  ? 'side_inbox.demo.operation.unSanctionsTitle'
  : 'side_inbox.demo.operation.unCondemnationTitle',
 sender: getDefaultInboxText('side_inbox.demo.operation.unSender'),
 senderKey: 'side_inbox.demo.operation.unSender',
 ...createInboxNotificationText(
  isSanctionMeeting
   ? 'side_inbox.demo.operation.unSanctionsMessage'
   : 'side_inbox.demo.operation.unCondemnationMessage',
  {
   country: playerCountry,
   operationName: optionName,
   operationNameKey: option.title,
   casualties,
   affectedCountryCount: affectedCountries.length,
  },
  { operationName: option.title },
 ),
 timestamp: currentDateStr,
 type: 'peringkat',
 value: 0,
 isRead: false,
 });
 }

 // 6. Buat ResultModal response
 const resultModal = isRiot
 ? {
 title: 'side_inbox.demo.operation.resultRiotTitle',
 message: option.id === 'water_cannon'
  ? 'side_inbox.demo.operation.resultWaterCannonFailure'
  : 'side_inbox.demo.operation.resultOperationFailure',
 titleParams: {},
 messageParams: {
  operationNameKey: option.title,
  casualties,
  kepuasanPenalty,
  ratingPenalty,
 },
 type: 'error' as const,
 }
 : {
 title: 'side_inbox.demo.operation.resultSuccessTitle',
 message: casualties > 0
  ? 'side_inbox.demo.operation.resultSuccessWithCasualties'
  : 'side_inbox.demo.operation.resultSuccessNoCasualties',
 titleParams: {},
 messageParams: {
  operationNameKey: option.title,
  casualties,
  kepuasanPenalty,
  ratingPenalty,
 },
 type: 'success' as const,
 };

 return {
 canProceed: true,
 result: {
 success: isSuccess,
 cost: operationalCost,
 isRiot,
 casualties,
 deadCount,
 injuredCount,
 kepuasanPenalty,
 ratingPenalty,
 resultModal,
 hasHamCondemnation: triggerUn,
 updatedNotification,
 extraNotifications,
 affectedCountries,
 },
 };
}
