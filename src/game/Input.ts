export class InputController {
  readonly keys = new Set<string>();
  harvesting = false;
  lookX = 0;
  lookY = 0;
  private locked = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private gameplay: () => boolean,
    private action: (key: string) => void,
    private harvestStart: () => void,
    private wheel: (direction: number) => void,
    private lockChange: (locked: boolean) => void,
  ) {
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('mousemove', this.mouseMove);
    window.addEventListener('mouseup', this.mouseUp);
    document.addEventListener('pointerlockchange', this.pointerChange);
    canvas.addEventListener('mousedown', this.mouseDown);
    canvas.addEventListener('wheel', this.mouseWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.prevent);
  }

  private prevent = (event: Event) => event.preventDefault();
  private keyDown = (event: KeyboardEvent) => {
    if (!this.gameplay() && event.code !== 'Escape') return;
    this.keys.add(event.code);
    if (event.code === 'Space') event.preventDefault();
    if (!event.repeat) this.action(event.code);
  };
  private keyUp = (event: KeyboardEvent) => { this.keys.delete(event.code); };
  private mouseDown = (event: MouseEvent) => {
    if (event.button !== 0 || !this.gameplay()) return;
    this.harvesting = true;
    if (document.pointerLockElement !== this.canvas) void this.canvas.requestPointerLock();
    this.harvestStart();
  };
  private mouseUp = (event: MouseEvent) => { if (event.button === 0) this.harvesting = false; };
  private mouseMove = (event: MouseEvent) => {
    if (!this.gameplay() || document.pointerLockElement !== this.canvas) return;
    this.lookX += event.movementX; this.lookY += event.movementY;
  };
  private mouseWheel = (event: WheelEvent) => {
    if (!this.gameplay()) return;
    event.preventDefault(); this.wheel(Math.sign(event.deltaY));
  };
  private pointerChange = () => {
    this.locked = document.pointerLockElement === this.canvas;
    if (!this.locked) { this.harvesting = false; this.keys.clear(); }
    this.lockChange(this.locked);
  };

  requestLock(): void { if (document.pointerLockElement !== this.canvas) void this.canvas.requestPointerLock(); }
  releaseLock(): void { if (document.pointerLockElement) document.exitPointerLock(); }
  isLocked(): boolean { return this.locked; }
  consumeLook(): { x: number; y: number } { const value = { x: this.lookX, y: this.lookY }; this.lookX = 0; this.lookY = 0; return value; }
  clear(): void { this.keys.clear(); this.harvesting = false; this.lookX = 0; this.lookY = 0; }
  dispose(): void {
    window.removeEventListener('keydown', this.keyDown); window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('mousemove', this.mouseMove); window.removeEventListener('mouseup', this.mouseUp);
    document.removeEventListener('pointerlockchange', this.pointerChange);
    this.canvas.removeEventListener('mousedown', this.mouseDown); this.canvas.removeEventListener('wheel', this.mouseWheel);
    this.canvas.removeEventListener('contextmenu', this.prevent);
  }
}
