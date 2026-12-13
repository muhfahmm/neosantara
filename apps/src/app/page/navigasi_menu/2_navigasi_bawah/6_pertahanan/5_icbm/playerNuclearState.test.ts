import assert from 'node:assert/strict';
import test from 'node:test';
import { getPlayerNuclearState } from './playerNuclearState.ts';

test('a fresh player must build the nuclear program and receives no default ICBM stock', () => {
  assert.deepEqual(
    getPlayerNuclearState({
      programNuklirActive: true,
      icbm: 400,
      icbm_jumlah: 400,
      icbm_status: true,
      icbmBuildTask: { quantity: 20 },
      icbm_consumed: 3,
      ongoingConstructions: [
        { buildingKey: 'program_nuklir' },
        { buildingKey: 'pembangkit_listrik_tenaga_nuklir' },
      ],
    }, true),
    {
      programNuklirActive: false,
      icbm: 0,
      icbm_jumlah: 0,
      icbm_status: false,
      icbmBuildTask: null,
      icbm_consumed: 0,
      ongoingConstructions: [{ buildingKey: 'pembangkit_listrik_tenaga_nuklir' }],
    },
  );
});

test('existing player nuclear progress is retained when it is not being reset', () => {
  const task = { quantity: 4, completed: false };
  assert.deepEqual(
    getPlayerNuclearState({
      programNuklirActive: true,
      icbm: 6,
      icbm_jumlah: 6,
      icbm_status: true,
      icbmBuildTask: task,
      icbm_consumed: 1,
      ongoingConstructions: [{ buildingKey: 'program_nuklir' }],
    }, false),
    {
      programNuklirActive: true,
      icbm: 6,
      icbm_jumlah: 6,
      icbm_status: true,
      icbmBuildTask: task,
      icbm_consumed: 1,
      ongoingConstructions: [{ buildingKey: 'program_nuklir' }],
    },
  );
});
