export type Choice = 'HARD_POWER' | 'SOFT_POWER' | 'CONCESSION';
export type ConfirmedPolicyType = 'tax' | 'price' | 'subsidy';
export type NegotiationStatus = 'ongoing' | 'success' | 'riot' | 'walkout';

export interface NPCState {
  anger_level: number;
  trust_level: number;
  patience: number;
  memory: Record<string, number | string>;
}

export interface PlayerState {
  budget: number;
}

export interface ChoiceOption {
  choice: Choice;
  text: string;
}

export interface NegotiationResponse {
  status: NegotiationStatus;
  npc_state: NPCState;
  player_state: PlayerState;
  npc_response: string;
  choices: ChoiceOption[] | null;
  events: string[];
}

const CHOICES: Choice[] = ['HARD_POWER', 'SOFT_POWER', 'CONCESSION'];
const SUCCESS_TRUST = 80;
const RIOT_ANGER = 100;

const ACTION_EFFECTS: Record<Choice, { anger: number; trust: number; patience: number; budget: number }> = {
  HARD_POWER: { anger: 20, trust: -15, patience: -1, budget: 0 },
  SOFT_POWER: { anger: -10, trust: 8, patience: -1, budget: 0 },
  CONCESSION: { anger: -18, trust: 22, patience: 0, budget: -20_000 },
};

const USER_OPENERS = [
  'Tegaskan', 'Sampaikan', 'Umumkan', 'Tetapkan', 'Berikan',
  'Nyatakan', 'Ajukan', 'Buka', 'Dorong', 'Pastikan',
];
const USER_SUBJECTS: Record<Choice, string[]> = {
  HARD_POWER: [
    'batas anggaran pemerintah', 'penolakan tuntutan penuh', 'peringatan sebelum forum ditutup',
    'larangan blokade jalan', 'penertiban aksi yang mengganggu layanan publik', 'garis merah kebijakan fiskal',
  ],
  SOFT_POWER: [
    'meja kerja harga pangan', 'jadwal negosiasi tiga hari', 'audit bersama atas distribusi beras',
    'forum perwakilan buruh dan pemerintah', 'laporan terbuka tentang PPN', 'mediasi dengan tokoh masyarakat',
  ],
  CONCESSION: [
    'subsidi beras bagi keluarga rentan', 'bantuan tunai darurat', 'evaluasi tarif PPN kebutuhan pokok',
    'dana stabilisasi harga pasar', 'keringanan pajak usaha kecil', 'program pangan murah pekan ini',
  ],
};

const NPC_OPENERS = [
  'Massa menilai', 'Kami mendengar', 'Para pekerja merasa', 'Warga meminta', 'Perwakilan lapangan melihat',
  'Keluarga yang terdampak menunggu', 'Aliansi buruh menegaskan', 'Masyarakat di lapangan merasakan',
  'Kami perlu memastikan', 'Rakyat ingin melihat',
];
const NPC_SUBJECTS: Record<Choice, string[]> = {
  HARD_POWER: [
    'tekanan tidak akan menurunkan harga pangan', 'ancaman bukan jawaban atas beban hidup',
    'penertiban tanpa solusi akan memperbesar ketegangan', 'penolakan total membuat kepercayaan semakin tipis',
    'pemerintah perlu mendengar sebelum mengambil langkah keras',
    'forum ini tidak boleh berubah menjadi ruang intimidasi',
  ],
  SOFT_POWER: [
    'jadwal yang jelas akan memberi kami alasan untuk menahan massa',
    'dialog perlu disertai target yang dapat diawasi', 'transparansi adalah awal untuk memulihkan kepercayaan',
    'kami siap bekerja sama bila ada penanggung jawab yang pasti',
    'waktu dapat diberikan bila kebutuhan mendesak tetap ditangani',
    'langkah ini perlu segera dibuktikan di lapangan',
  ],
  CONCESSION: [
    'langkah nyata ini memberi harapan bagi keluarga yang kesulitan',
    'bantuan segera dapat meredakan keadaan di lapangan',
    'komitmen ini perlu dikawal sampai benar-benar diterima warga',
    'kami menghargai keberanian pemerintah mengambil tindakan',
    'kepercayaan mulai tumbuh ketika kebijakan berpihak pada kebutuhan pokok',
    'massa akan menilai realisasi, bukan hanya pengumuman',
  ],
};

const SUCCESS_SUBJECTS = [
  'kesepakatan ini diterima; kami akan mengawal pelaksanaannya',
  'jalan damai terbuka dan massa akan membubarkan diri dengan tertib',
];

const POLICY_EFFECTS: Record<ConfirmedPolicyType, { anger: number; trust: number; subject: string }> = {
  tax: { anger: -12, trust: 16, subject: 'kebijakan pajak' },
  price: { anger: -14, trust: 18, subject: 'harga barang pokok' },
  subsidy: { anger: -18, trust: 22, subject: 'alokasi subsidi' },
};

function copyAndValidateState(npc: NPCState, player: PlayerState): [NPCState, PlayerState] {
  if (!Number.isInteger(npc.anger_level) || npc.anger_level < 0 || npc.anger_level > 100) {
    throw new RangeError('anger_level harus berupa bilangan bulat antara 0 dan 100.');
  }
  if (!Number.isInteger(npc.trust_level) || npc.trust_level < 0 || npc.trust_level > 100) {
    throw new RangeError('trust_level harus berupa bilangan bulat antara 0 dan 100.');
  }
  if (!Number.isInteger(npc.patience) || npc.patience < 0) {
    throw new RangeError('patience harus berupa bilangan bulat yang tidak negatif.');
  }
  if (!npc.memory || typeof npc.memory !== 'object' || Array.isArray(npc.memory)) {
    throw new TypeError('memory harus berupa objek.');
  }
  if (!Number.isSafeInteger(player.budget) || player.budget < 0) {
    throw new RangeError('budget harus berupa bilangan bulat yang tidak negatif.');
  }

  return [
    { ...npc, memory: { ...npc.memory } },
    { ...player },
  ];
}

function randomText(openers: string[], subjects: string[], npc: NPCState): string {
  const options = openers.flatMap(opener => subjects.map(subject => `${opener} ${subject}.`));
  const previous = npc.memory.last_text;
  const available = options.filter(text => text !== previous);
  const pool = available.length > 0 ? available : options;
  const text = pool[Math.floor(Math.random() * pool.length)];
  npc.memory.last_text = text;
  return text;
}

function choiceText(choice: Choice, npc: NPCState): string {
  return randomText(USER_OPENERS, USER_SUBJECTS[choice], npc);
}

function reactionText(choice: Choice, status: NegotiationStatus, npc: NPCState): string {
  if (status === 'success') return randomText(NPC_OPENERS, SUCCESS_SUBJECTS, npc);
  if (status === 'riot') return 'Penolakan ini memicu kerusuhan. Negosiasi gagal.';
  if (status === 'walkout') return 'Kesabaran kami habis. Perwakilan massa meninggalkan forum.';
  return randomText(NPC_OPENERS, NPC_SUBJECTS[choice], npc);
}

function normalizeState(npc: NPCState): void {
  npc.anger_level = Math.max(0, Math.min(100, npc.anger_level));
  npc.trust_level = Math.max(0, Math.min(100, npc.trust_level));
  npc.patience = Math.max(0, npc.patience);
}

function getEvents(npc: NPCState): string[] {
  if (npc.anger_level < 80 || npc.trust_level > 20) return [];
  const events = ['Massa memblokade akses menuju pusat pemerintahan.'];
  if (npc.anger_level >= 90) events.push('Bentrok sporadis mulai terjadi di sekitar lokasi aksi.');
  if (npc.anger_level >= 100) events.push('Kerusuhan meluas; fasilitas umum terancam rusak.');
  return events;
}

function getStatus(npc: NPCState): NegotiationStatus {
  if (npc.trust_level >= SUCCESS_TRUST) return 'success';
  if (npc.anger_level >= RIOT_ANGER) return 'riot';
  if (npc.patience === 0) return 'walkout';
  return 'ongoing';
}

function finishNegotiation(
  status: NegotiationStatus,
  response: string,
  events: string[],
  npc: NPCState,
  player: PlayerState,
): NegotiationResponse {
  const choices = status === 'ongoing'
    ? CHOICES.map(choice => ({ choice, text: choiceText(choice, npc) }))
    : null;
  return {
    status,
    npc_state: npc,
    player_state: player,
    npc_response: response,
    choices,
    events,
  };
}

function applyChoice(choice: Choice, npcInput: NPCState, playerInput: PlayerState): NegotiationResponse {
  if (!CHOICES.includes(choice)) throw new RangeError('Pilihan negosiasi tidak valid.');
  const [npc, player] = copyAndValidateState(npcInput, playerInput);
  const effects = ACTION_EFFECTS[choice];
  const cost = -effects.budget;
  if (player.budget < cost) throw new RangeError('Anggaran tidak mencukupi untuk memenuhi tuntutan.');

  player.budget += effects.budget;
  npc.anger_level += effects.anger;
  npc.trust_level += effects.trust;
  npc.patience -= effects.patience;
  const previousCount = npc.memory[choice] ?? 0;
  if (typeof previousCount !== 'number' || !Number.isFinite(previousCount)) {
    throw new TypeError(`Memory untuk ${choice} harus berupa angka.`);
  }
  npc.memory[choice] = previousCount + 1;
  normalizeState(npc);

  const status = getStatus(npc);
  return finishNegotiation(status, reactionText(choice, status, npc), getEvents(npc), npc, player);
}

function applyPolicyConfirmation(
  policyType: ConfirmedPolicyType,
  demandText: string,
  policyChanges: string[],
  npcInput: NPCState,
  playerInput: PlayerState,
): NegotiationResponse {
  if (!(policyType in POLICY_EFFECTS)) throw new RangeError('Jenis kebijakan tidak valid.');
  if (typeof demandText !== 'string' || demandText.length < 1 || demandText.length > 300) {
    throw new RangeError('Teks tuntutan harus terdiri dari 1 hingga 300 karakter.');
  }
  if (!Array.isArray(policyChanges) || policyChanges.length > 20 || policyChanges.some(change => typeof change !== 'string')) {
    throw new RangeError('Perubahan kebijakan harus berupa daftar maksimal 20 teks.');
  }

  const [npc, player] = copyAndValidateState(npcInput, playerInput);
  const effects = POLICY_EFFECTS[policyType];
  npc.anger_level += effects.anger;
  npc.trust_level += effects.trust;
  const previousCount = npc.memory.confirmed_policy_count ?? 0;
  if (typeof previousCount !== 'number' || !Number.isFinite(previousCount)) {
    throw new TypeError('confirmed_policy_count harus berupa angka.');
  }
  npc.memory.confirmed_policy_count = previousCount + 1;
  npc.memory.last_confirmed_policy = policyType;
  normalizeState(npc);

  const status = getStatus(npc);
  const actionSummary = policyChanges.length > 0
    ? policyChanges.join('; ')
    : 'belum ada perubahan rinci yang dicatat';
  const events = getEvents(npc);
  let response: string;

  if (status === 'riot') {
    response = `Kami mendengar pemerintah mengonfirmasi tuntutan “${demandText}”, termasuk ${actionSummary}. Namun, kemarahan massa masih memuncak; pengumuman ini belum cukup untuk menghentikan kerusuhan.`;
  } else if (status === 'walkout') {
    response = `Kami mencatat konfirmasi atas “${demandText}” terkait ${effects.subject} (${actionSummary}), tetapi kesabaran perwakilan sudah habis. Kami meninggalkan forum dan akan menunggu bukti pelaksanaan di lapangan.`;
  } else if (status === 'success') {
    response = `Kami menerima konfirmasi pemerintah atas tuntutan “${demandText}”. Perubahan ${effects.subject} yang dicatat adalah ${actionSummary}. Kami akan menyampaikan kesepakatan ini kepada massa dan mengawal pelaksanaannya.`;
  } else {
    response = `Kami mencatat pemerintah mengonfirmasi tuntutan “${demandText}”. Untuk ${effects.subject}, perubahan yang disampaikan adalah ${actionSummary}. Ini langkah yang relevan; kami akan menunggu pelaksanaannya dan meminta perwakilan rakyat ikut mengawasi.`;
  }

  return finishNegotiation(status, response, events, npc, player);
}

export async function negotiateChoice(
  choice: Choice,
  npcState: NPCState,
  playerState: PlayerState,
): Promise<NegotiationResponse> {
  return applyChoice(choice, npcState, playerState);
}

export async function confirmPolicyWithNpc(
  policyType: ConfirmedPolicyType,
  demandText: string,
  policyChanges: string[],
  npcState: NPCState,
  playerState: PlayerState,
): Promise<NegotiationResponse> {
  return applyPolicyConfirmation(policyType, demandText, policyChanges, npcState, playerState);
}
