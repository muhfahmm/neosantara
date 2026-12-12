export type Choice = 'HARD_POWER' | 'SOFT_POWER' | 'CONCESSION';
export type ConfirmedPolicyType = 'tax' | 'price' | 'subsidy';
export type NegotiationStatus = 'ongoing' | 'success' | 'riot' | 'walkout';

export interface NegotiationText {
  key: string;
  params?: Record<string, string | number>;
}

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
  text: NegotiationText | string;
}

export interface NegotiationResponse {
  status: NegotiationStatus;
  npc_state: NPCState;
  player_state: PlayerState;
  npc_response: NegotiationText;
  choices: ChoiceOption[] | null;
  events: NegotiationText[];
}

const CHOICES: Choice[] = ['HARD_POWER', 'SOFT_POWER', 'CONCESSION'];
const SUCCESS_TRUST = 80;
const RIOT_ANGER = 100;

const ACTION_EFFECTS: Record<Choice, { anger: number; trust: number; patience: number; budget: number }> = {
  HARD_POWER: { anger: 20, trust: -15, patience: -1, budget: 0 },
  SOFT_POWER: { anger: -10, trust: 8, patience: -1, budget: 0 },
  CONCESSION: { anger: -18, trust: 22, patience: 0, budget: -20_000 },
};

const USER_OPENERS = Array.from({ length: 10 }, (_, index) =>
  `side_inbox.demo.negotiationLines.userOpeners.${index}`
);
const USER_SUBJECTS: Record<Choice, string[]> = {
  HARD_POWER: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.userSubjects.HARD_POWER.${index}`),
  SOFT_POWER: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.userSubjects.SOFT_POWER.${index}`),
  CONCESSION: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.userSubjects.CONCESSION.${index}`),
};
const NPC_OPENERS = Array.from({ length: 10 }, (_, index) =>
  `side_inbox.demo.negotiationLines.npcOpeners.${index}`
);
const NPC_SUBJECTS: Record<Choice, string[]> = {
  HARD_POWER: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.npcSubjects.HARD_POWER.${index}`),
  SOFT_POWER: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.npcSubjects.SOFT_POWER.${index}`),
  CONCESSION: Array.from({ length: 6 }, (_, index) => `side_inbox.demo.negotiationLines.npcSubjects.CONCESSION.${index}`),
};
const SUCCESS_SUBJECTS = [0, 1].map(index => `side_inbox.demo.negotiationLines.successSubjects.${index}`);

const POLICY_EFFECTS: Record<ConfirmedPolicyType, { anger: number; trust: number; subjectKey: string }> = {
  tax: { anger: -12, trust: 16, subjectKey: 'side_inbox.demo.negotiationLines.policySubjects.tax' },
  price: { anger: -14, trust: 18, subjectKey: 'side_inbox.demo.negotiationLines.policySubjects.price' },
  subsidy: { anger: -18, trust: 22, subjectKey: 'side_inbox.demo.negotiationLines.policySubjects.subsidy' },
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

function randomText(openers: string[], subjects: string[], npc: NPCState): NegotiationText {
  const options = openers.flatMap(openerKey => subjects.map(subjectKey => ({
    openerKey,
    subjectKey,
    id: `${openerKey}|${subjectKey}`,
  })));
  const previous = npc.memory.last_text;
  const available = options.filter(text => text.id !== previous);
  const pool = available.length > 0 ? available : options;
  const selected = pool[Math.floor(Math.random() * pool.length)];
  npc.memory.last_text = selected.id;
  return {
    key: 'side_inbox.demo.negotiationLines.sentence',
    params: { openerKey: selected.openerKey, subjectKey: selected.subjectKey },
  };
}

function choiceText(choice: Choice, npc: NPCState): NegotiationText {
  return randomText(USER_OPENERS, USER_SUBJECTS[choice], npc);
}

function reactionText(choice: Choice, status: NegotiationStatus, npc: NPCState): NegotiationText {
  if (status === 'success') return randomText(NPC_OPENERS, SUCCESS_SUBJECTS, npc);
  if (status === 'riot') return { key: 'side_inbox.demo.negotiationLines.riotResponse' };
  if (status === 'walkout') return { key: 'side_inbox.demo.negotiationLines.walkoutResponse' };
  return randomText(NPC_OPENERS, NPC_SUBJECTS[choice], npc);
}

function normalizeState(npc: NPCState): void {
  npc.anger_level = Math.max(0, Math.min(100, npc.anger_level));
  npc.trust_level = Math.max(0, Math.min(100, npc.trust_level));
  npc.patience = Math.max(0, npc.patience);
}

function getEvents(npc: NPCState): NegotiationText[] {
  if (npc.anger_level < 80 || npc.trust_level > 20) return [];
  const events = [{ key: 'side_inbox.demo.negotiationLines.events.blockade' }];
  if (npc.anger_level >= 90) events.push({ key: 'side_inbox.demo.negotiationLines.events.clashes' });
  if (npc.anger_level >= 100) events.push({ key: 'side_inbox.demo.negotiationLines.events.riot' });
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
  response: NegotiationText,
  events: NegotiationText[],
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
    : 'side_inbox.demo.negotiationLines.noDetailedChanges';
  const events = getEvents(npc);
  const responseKeyByStatus: Record<NegotiationStatus, string> = {
    riot: 'side_inbox.demo.negotiationLines.policyResponses.riot',
    walkout: 'side_inbox.demo.negotiationLines.policyResponses.walkout',
    success: 'side_inbox.demo.negotiationLines.policyResponses.success',
    ongoing: 'side_inbox.demo.negotiationLines.policyResponses.ongoing',
  };
  const response: NegotiationText = {
    key: responseKeyByStatus[status],
    params: {
      demand: demandText,
      actionSummary,
      subjectKey: effects.subjectKey,
    },
  };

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
