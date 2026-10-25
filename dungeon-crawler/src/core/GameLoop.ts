export interface FrameScheduler {
  request(callback: (timestamp: number) => void): number;
  cancel(id: number): void;
}

const browserScheduler: FrameScheduler = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/** Único proprietário de requestAnimationFrame. Timestamps em ms, delta em s. */
export class GameLoop {
  private frameId: number | null = null;
  private previousTime: number | null = null;
  private running = false;
  private readonly update: (deltaTime: number) => void;
  private readonly scheduler: FrameScheduler;
  private readonly maxDeltaTime: number;

  constructor(
    update: (deltaTime: number) => void,
    scheduler: FrameScheduler = browserScheduler,
    maxDeltaTime = 0.1,
  ) {
    if (!Number.isFinite(maxDeltaTime) || maxDeltaTime <= 0) {
      throw new Error("maxDeltaTime deve ser positivo e finito.");
    }
    this.update = update;
    this.scheduler = scheduler;
    this.maxDeltaTime = maxDeltaTime;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.previousTime = null;
    this.frameId = this.scheduler.request(this.tick);
  }

  stop(): void {
    this.running = false;
    if (this.frameId !== null) this.scheduler.cancel(this.frameId);
    this.frameId = null;
    this.previousTime = null;
  }

  dispose(): void {
    this.stop();
  }

  private readonly tick = (timestamp: number): void => {
    if (!this.running) return;
    this.frameId = null;
    const elapsed = this.previousTime === null ? 0 : (timestamp - this.previousTime) / 1000;
    this.previousTime = timestamp;
    const deltaTime = Number.isFinite(elapsed) ? Math.max(0, Math.min(elapsed, this.maxDeltaTime)) : 0;
    try {
      this.update(deltaTime);
    } catch (error) {
      this.stop();
      throw error;
    }
    if (this.running) this.frameId = this.scheduler.request(this.tick);
  };
}
