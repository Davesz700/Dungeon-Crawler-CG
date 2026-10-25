/** Consulta central de teclas por KeyboardEvent.code; sem regras de gameplay. */
export interface InputSource {
  isKeyDown(code: string): boolean;
  wasKeyPressed(code: string): boolean;
}
