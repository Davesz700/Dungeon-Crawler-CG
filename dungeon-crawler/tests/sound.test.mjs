import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../src/core/EventBus.ts';
import { GameStateManager } from '../src/core/GameState.ts';
import { SoundManager } from '../src/core/SoundManager.ts';

function setup(options = {}) {
  const voices = [], gains = [];
  let closed = 0, resumed = 0;
  const context = {
    state: 'running', currentTime: 0, destination: {},
    resume: async () => { resumed++; }, close: async () => { closed++; },
    createOscillator: () => {
      const voice = {
        type: 'sine', frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => {}, start: () => {}, stop: () => {},
        disconnected: 0, disconnect() { this.disconnected++; }, onended: null,
      };
      voices.push(voice); return voice;
    },
    createGain: () => {
      const gain = {
        gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
        connect: () => {}, disconnected: 0, disconnect() { this.disconnected++; },
      };
      gains.push(gain); return gain;
    },
  };
  const events = new EventBus(), sound = new SoundManager(events, { context, ...options });
  return { context, events, sound, voices, gains, closed: () => closed, resumed: () => resumed };
}

test('som responde a ataque, dano e coleta; golpe sem dano não toca dano', () => {
  const s = setup();
  s.events.emit('player:attack', { kind: 'melee' });
  s.events.emit('combat:hit', { attackerId: 'enemy', hit: { targetId: 'player', damageDealt: 5, killed: false } });
  s.events.emit('item:collected', { itemId: 'pickup-1', name: 'Poção', type: 'potion' });
  assert.deepEqual(s.voices.map(v => v.type), ['square', 'sawtooth', 'sine']);
  s.events.emit('combat:hit', { attackerId: 'enemy', hit: { targetId: 'player', damageDealt: 0, killed: false, blocked: true } });
  assert.equal(s.voices.length, 3);
  s.sound.dispose(); s.events.dispose();
});

test('teclado e botões produzem som pela transição aceita, não pela intenção recusada', () => {
  const s = setup(), states = new GameStateManager(s.events);
  s.events.on('ui:start-game', () => states.transition('playing'));
  s.events.on('ui:pause', () => states.transition('paused'));
  s.events.emit('ui:start-game', { playerClass: 'warrior' });
  assert.equal(s.voices.length, 1, 'um som ao iniciar');
  states.transition('paused'); // Escape usa diretamente a transição do Core.
  assert.equal(s.voices.length, 2, 'pausa por teclado também toca');
  s.events.emit('ui:pause');
  assert.equal(s.voices.length, 2, 'estado já pausado não toca outra vez');
  states.transition('playing');
  assert.equal(s.voices.length, 3);
  s.sound.dispose(); s.events.dispose();
});

test('fim da nota, pausa e dispose desconectam recursos e encerram o contexto uma vez', () => {
  const s = setup();
  s.events.emit('player:attack', { kind: 'projectile' });
  s.voices[0].onended();
  assert.equal(s.voices[0].disconnected, 1); assert.equal(s.gains[0].disconnected, 1);
  s.events.emit('player:attack', { kind: 'melee' });
  s.events.emit('game:state-changed', { state: 'paused' });
  assert.equal(s.voices[1].disconnected, 1);
  s.sound.dispose(); s.sound.dispose(); s.sound.unlock();
  assert.equal(s.closed(), 1);
  const count = s.voices.length;
  s.events.emit('player:attack', { kind: 'melee' });
  assert.equal(s.voices.length, count);
  assert.ok(s.voices.every(v => v.disconnected === 1));
  assert.ok(s.gains.every(g => g.disconnected === 1));
  s.events.dispose();
});

test('áudio suspenso, indisponível ou com rejeição assíncrona não interrompe o jogo', async () => {
  const s = setup(); s.context.state = 'suspended';
  s.context.resume = () => Promise.reject(new Error('áudio bloqueado'));
  s.context.close = () => Promise.reject(new Error('contexto indisponível'));
  assert.doesNotThrow(() => s.sound.unlock());
  s.events.emit('player:attack', { kind: 'melee' });
  assert.equal(s.voices.length, 0);
  s.sound.dispose(); s.events.dispose();
  await new Promise(resolve => setImmediate(resolve));
  const events = new EventBus();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: class { constructor() { throw new Error('sem dispositivo'); } } });
    const sound = new SoundManager(events);
    assert.doesNotThrow(() => events.emit('ui:start-game', { playerClass: 'mage' }));
    assert.doesNotThrow(() => events.emit('player:attack', { kind: 'projectile' }));
    sound.dispose();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'AudioContext', descriptor); else delete globalThis.AudioContext;
    events.dispose();
  }
});
