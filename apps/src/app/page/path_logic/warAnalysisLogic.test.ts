import assert from 'node:assert/strict';
import test from 'node:test';
import {
  combineMilitaryAidWithDefender,
  getElapsedWarDays,
  isPlayerWarWinner,
  rollWarDurationDays,
} from './warAnalysisLogic.ts';

test('war duration rolls to an inclusive 3-5 game days', () => {
  assert.equal(rollWarDurationDays(() => 0), 3);
  assert.equal(rollWarDurationDays(() => 0.34), 4);
  assert.equal(rollWarDurationDays(() => 0.99), 5);
  assert.throws(() => rollWarDurationDays(() => 1), RangeError);
});

test('elapsed war duration is measured by calendar days', () => {
  assert.equal(
    getElapsedWarDays(new Date(2026, 0, 1, 23), new Date(2026, 0, 4, 1)),
    3,
  );
});

test('military aid counts a target-side victory as the player-side victory', () => {
  assert.equal(isPlayerWarWinner('target', false, true), true);
  assert.equal(isPlayerWarWinner('attacker', false, true), false);
  assert.equal(isPlayerWarWinner('attacker', false, false), true);
});

test('military aid is added to the defender side using deployed percentages', () => {
  const result = combineMilitaryAidWithDefender({
    defenderDetail: {
      country: 'Aljazair',
      armada: { darat: { tank_tempur_utama: 10 } },
      militarySupportCountries: ['Mali'],
    },
    defenderBreakdown: [
      { groupId: 'darat', dataKey: 'tank_tempur_utama', quantity: 10, totalPower: 100 },
    ],
    aidBreakdown: [
      { groupId: 'darat', dataKey: 'tank_tempur_utama', quantity: 20, totalPower: 400 },
      { groupId: 'darat', dataKey: 'pasukan_infanteri', quantity: 100, totalPower: 100 },
      { groupId: 'darat', dataKey: 'apc_ifv', quantity: 1, totalPower: 80 },
    ],
    deploymentConfig: { tank_tempur_utama: 50, barak: 25, apc_ifv: 50 },
    supportCountry: 'Kanada',
  });

  assert.equal(result.addedPower, 305);
  assert.deepEqual(result.detail, {
    country: 'Aljazair',
    armada: {
      darat: {
        tank_tempur_utama: 20,
        pasukan_infanteri: 25,
        apc_ifv: 1,
      },
      laut: {},
      udara: {},
    },
    militarySupportCountries: ['Mali', 'Kanada'],
  });
});
