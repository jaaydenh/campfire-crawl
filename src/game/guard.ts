// Perfect blocks use host simulation time. Replaying movement on a guest cannot refresh the window.
const WINDOW_MS = 180;
const RESET_MS = 500;

export class Guard {
  private held = false;
  private until = 0;
  private ready = 0;

  /** A fresh button press is required, even when a wind-up or dash lowered the shield. */
  update(now: number, pressed: boolean, raised: boolean): void {
    if (!raised || !pressed) this.until = 0;
    else if (!this.held && now >= this.ready) {
      this.until = now + WINDOW_MS;
      this.ready = now + RESET_MS;
    }
    this.held = pressed;
  }

  /** One counter per raise. Ordinary protection and facing are checked by the caller. */
  take(now: number): boolean {
    if (now >= this.until) return false;
    this.until = 0;
    return true;
  }
}
