import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmPolicyWithNpc, negotiateChoice, type NPCState, type PlayerState } from './dialogTerbukaEngine.ts';

function createStates(
  npcOverrides: Partial<NPCState> = {},
  playerOverrides: Partial<PlayerState> = {},
): [NPCState, PlayerState] {
  return [
    { anger_level: 75, trust_level: 30, patience: 3, memory: {}, ...npcOverrides },
    { budget: 100_000, ...playerOverrides },
  ];
}

test('negotiation choices update copied state and keep response options while ongoing', async () => {
  const [npc, player] = createStates();
  const result = await negotiateChoice('HARD_POWER', npc, player);

  assert.equal(result.npc_state.anger_level, 95);
  assert.equal(result.npc_state.trust_level, 15);
  assert.equal(result.npc_state.patience, 4);
  assert.equal(result.npc_state.memory.HARD_POWER, 1);
  assert.equal(typeof result.npc_state.memory.last_text, 'string');
  assert.equal(result.player_state.budget, 100_000);
  assert.equal(result.status, 'ongoing');
  assert.equal(result.choices?.length, 3);
  assert.equal(result.choices?.[0].text && typeof result.choices[0].text !== 'string'
    ? result.choices[0].text.key
    : '', 'side_inbox.demo.negotiationLines.sentence');
  assert.equal(result.events[0]?.key, 'side_inbox.demo.negotiationLines.events.blockade');
  assert.deepEqual(npc.memory, {});
  assert.equal(player.budget, 100_000);
});

test('concessions reject insufficient budgets without mutating caller state', async () => {
  const [npc, player] = createStates({}, { budget: 19_999 });

  await assert.rejects(
    negotiateChoice('CONCESSION', npc, player),
    /Anggaran tidak mencukupi/,
  );
  assert.equal(player.budget, 19_999);
  assert.deepEqual(npc.memory, {});
});

test('policy confirmations update trust, memory and terminal response', async () => {
  const [npc, player] = createStates({ anger_level: 90, trust_level: 70 });
  const result = await confirmPolicyWithNpc(
    'price',
    'turunkan harga pangan',
    ['subsidi beras'],
    npc,
    player,
  );

  assert.equal(result.status, 'success');
  assert.equal(result.npc_state.anger_level, 76);
  assert.equal(result.npc_state.trust_level, 88);
  assert.equal(result.npc_state.memory.confirmed_policy_count, 1);
  assert.equal(result.npc_state.memory.last_confirmed_policy, 'price');
  assert.equal(result.npc_response.key, 'side_inbox.demo.negotiationLines.policyResponses.success');
  assert.equal(result.npc_response.params?.actionSummary, 'subsidi beras');
  assert.equal(result.choices, null);
  assert.equal(result.player_state.budget, player.budget);
  assert.deepEqual(npc.memory, {});
});
