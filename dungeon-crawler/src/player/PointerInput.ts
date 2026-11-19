/**
 * Mouse e Pointer Lock do jogador. O teclado continua no InputManager do Core.
 * Os eventos só acumulam intenções; o Player as consome no update().
 */
export class PointerInput {
  private readonly element: HTMLElement;
  private readonly listeners = new AbortController();
  private enabled = false;
  private lookX = 0;
  private lookY = 0;
  private attackQueued = false;
  private blockHeld = false;
  private lockLost = false;
  private releasingLock = false;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  initialize(): void {
    const signal = this.listeners.signal;
    const doc = this.element.ownerDocument;
    this.element.addEventListener("click", this.onClick, { signal });
    this.element.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
    doc.addEventListener("mousemove", this.onMouseMove, { signal });
    doc.addEventListener("mousedown", this.onMouseDown, { signal });
    doc.addEventListener("mouseup", this.onMouseUp, { signal });
    doc.addEventListener("pointerlockchange", this.onLockChange, { signal });
  }

  get isLocked(): boolean {
    return this.element.ownerDocument.pointerLockElement === this.element;
  }

  get isBlockHeld(): boolean {
    return this.blockHeld && this.isLocked;
  }

  /** Ativo apenas em "playing". Ao desativar, solta o mouse e descarta intenções. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.clear();
    if (enabled) this.requestLock();
    else if (this.isLocked) {
      this.releasingLock = true;
      this.element.ownerDocument.exitPointerLock();
    }
  }

  consumeLook(): { x: number; y: number } {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }

  consumeAttack(): boolean {
    const queued = this.attackQueued;
    this.attackQueued = false;
    return queued;
  }

  /** true uma vez quando o navegador soltou o mouse durante o jogo (ex.: Esc). */
  consumeLockLost(): boolean {
    const lost = this.lockLost;
    this.lockLost = false;
    return lost;
  }

  dispose(): void {
    this.enabled = false;
    this.listeners.abort();
    if (this.isLocked) this.element.ownerDocument.exitPointerLock();
    this.clear();
  }

  private clear(): void {
    this.lookX = 0;
    this.lookY = 0;
    this.attackQueued = false;
    this.blockHeld = false;
    this.lockLost = false;
  }

  private requestLock(): void {
    // Pode falhar sem gesto do usuário; o clique no canvas tenta de novo.
    try {
      Promise.resolve(this.element.requestPointerLock()).then(() => {
        if (!this.enabled && this.isLocked) {
          this.releasingLock = true;
          this.element.ownerDocument.exitPointerLock();
        }
      }).catch(() => undefined);
    } catch {
      /* navegador recusou o lock; o jogo segue sem mouse travado */
    }
  }

  private readonly onClick = (): void => {
    if (this.enabled && !this.isLocked) this.requestLock();
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.enabled || !this.isLocked) return;
    if (Math.abs(event.movementX) > 500 || Math.abs(event.movementY) > 500) return;
    this.lookX += event.movementX;
    this.lookY += event.movementY;
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    if (!this.enabled || !this.isLocked) return;
    if (event.button === 0) this.attackQueued = true;
    if (event.button === 2) this.blockHeld = true;
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    if (event.button === 2) this.blockHeld = false;
  };

  private readonly onLockChange = (): void => {
    if (this.isLocked) return;
    this.blockHeld = false;
    if (this.releasingLock) {
      this.releasingLock = false;
      return;
    }
    if (this.enabled) this.lockLost = true;
  };
}
