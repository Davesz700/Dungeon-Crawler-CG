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

test('música toca em loop durante a partida e o volume persiste', () => {
  const values = new Map([['dungeon-crawler.music-volume', '0.4']]);
  const music = {
    loop: false,
    volume: 0,
    currentTime: 12,
    paused: true,
    playCalls: 0,
    pauseCalls: 0,
    play() {
      this.playCalls++;
      this.paused = false;
      return Promise.resolve();
    },
    pause() {
      this.pauseCalls++;
      this.paused = true;
    },
  };
  const events = new EventBus();
  const sound = new SoundManager(events, {
    music,
    storage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  });
  const volumes = [];
  events.on('audio:music-volume-changed', ({ volume }) => volumes.push(volume));

  assert.equal(music.loop, true);
  assert.equal(music.volume, 0.4);
  events.emit('game:state-changed', { state: 'playing' });
  assert.equal(music.playCalls, 1);
  events.emit('game:state-changed', { state: 'paused' });
  assert.equal(music.pauseCalls, 0);

  sound.setMusicVolume(0.65);
  assert.equal(music.volume, 0.65);
  assert.equal(values.get('dungeon-crawler.music-volume'), '0.65');
  assert.deepEqual(volumes, [0.65]);

  events.emit('game:state-changed', { state: 'game-over' });
  assert.equal(music.pauseCalls, 1);
  assert.equal(music.currentTime, 0);
  events.emit('game:state-changed', { state: 'playing' });
  assert.equal(music.playCalls, 2);

  sound.dispose();
  assert.equal(music.pauseCalls, 2);
  events.dispose();
});
