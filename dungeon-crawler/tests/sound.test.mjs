import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../src/core/EventBus.ts';
import { SoundManager } from '../src/core/SoundManager.ts';

test('som sintético responde a ataque, dano, coleta e interface', () => {
  const calls = [];
  const context = {
    state: 'running',
    currentTime: 0,
    destination: {},
    resume: async () => {},
    close: async () => {},
    createOscillator: () => ({
      type: 'sine',
      frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: () => {},
      start: () => calls.push('start'),
      stop: () => calls.push('stop'),
    }),
    createGain: () => ({
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: () => {},
    }),
  };
  const events = new EventBus();
  const sound = new SoundManager(events, { context });

  events.emit('player:attack', { kind: 'melee' });
  events.emit('combat:hit', { attackerId: 'enemy', hit: { targetId: 'player', damageDealt: 5, killed: false }, position: { x: 0, y: 0, z: 0 } });
  events.emit('item:collected', { itemId: 'pickup-1', name: 'Poção', type: 'potion' });
  events.emit('ui:inventory-action', { kind: 'toggle' });

  assert.equal(calls.filter(call => call === 'start').length, 4);
  sound.dispose();
  events.dispose();
});
