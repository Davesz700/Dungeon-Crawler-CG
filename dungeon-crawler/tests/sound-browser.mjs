import { EventBus } from '../src/core/EventBus.ts';
import { SoundManager } from '../src/core/SoundManager.ts';

const result = document.querySelector('#result');
const check = (value, message) => { if (!value) throw new Error(message); };
try {
  // Usa nós Web Audio reais, renderizados para um buffer: não depende de
  // alto-falantes nem da política de autoplay do navegador headless.
  async function render(signal, muted = false) {
    const engine = new OfflineAudioContext(1, 22050, 44100);
    const events = new EventBus();
    const sound = new SoundManager(events, {
      context: {
        currentTime: 0, state: 'running', destination: engine.destination,
        createOscillator: () => engine.createOscillator(),
        createGain: () => engine.createGain(),
      },
    });
    if (muted) sound.dispose();
    signal(events);
    const buffer = await engine.startRendering();
    sound.dispose(); events.dispose();
    return buffer.getChannelData(0);
  }
  const projectile = events => events.emit('player:attack', { kind: 'projectile' });
  const samples = await render(projectile);
  check(samples.some(value => Math.abs(value) > .01), 'ataque não gerou áudio real');
  check(samples.slice(9000).every(value => Math.abs(value) < .00001), 'nota continua depois de sua duração');
  const silent = await render(projectile, true);
  check(silent.every(value => value === 0), 'dispose permite novas notas');
  const transition = await render(events => events.emit('game:state-changed', { state: 'paused' }));
  check(transition.some(value => Math.abs(value) > .01), 'transição de estado não tem feedback sonoro');
  const blocked = await render(events => events.emit('combat:hit', {
    attackerId: 'enemy', hit: { targetId: 'player', damageDealt: 0, killed: false, blocked: true },
  }));
  check(blocked.every(value => value === 0), 'bloqueio sem dano gerou som de ferimento');
  result.textContent = 'PASS: Web Audio real, duração das notas, feedback de estado, dano nulo e dispose';
  result.dataset.status = 'passed';
} catch (error) {
  result.textContent = `FAIL: ${error.stack}`;
  result.dataset.status = 'failed';
}
