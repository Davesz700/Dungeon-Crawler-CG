import type { InputSource } from "../contracts/input";

export class InputManager implements InputSource {
  private readonly held = new Set<string>();
  private readonly pending = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly target: Window;

  constructor(target: Window = window) {
    this.target = target;
    target.addEventListener("keydown", this.onKeyDown);
    target.addEventListener("keyup", this.onKeyUp);
    target.addEventListener("blur", this.onBlur);
  }

  update(): void {
    this.pressed.clear();
    for (const code of this.pending) this.pressed.add(code);
    this.pending.clear();
  }

  isKeyDown(code: string): boolean {
    return this.held.has(code);
  }

  wasKeyPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  reset(): void {
    this.held.clear();
    this.pending.clear();
    this.pressed.clear();
  }

  dispose(): void {
    this.target.removeEventListener("keydown", this.onKeyDown);
    this.target.removeEventListener("keyup", this.onKeyUp);
    this.target.removeEventListener("blur", this.onBlur);
    this.reset();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    // Um reset de estado não transforma a repetição de Escape em nova pressão.
    if (event.repeat) return;
    if (!this.held.has(event.code)) this.pending.add(event.code);
    this.held.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private readonly onBlur = (): void => { this.reset(); };
}
