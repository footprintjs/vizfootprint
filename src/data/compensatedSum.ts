/** Neumaier summation on ordinary inputs. If a partial sum would overflow,
 * retain the same two-term expansion relative to a finite scale instead.
 * This keeps an unrequested overflowing sum from destroying a finite mean.
 * All arithmetic remains IEEE-754 Number arithmetic, not arbitrary precision. */
export class CompensatedSum {
  private sum = 0;
  private correction = 0;
  private scale: number | undefined;

  add(value: number): void {
    if (this.scale !== undefined) { this.addScaled(value); return; }
    const next = this.sum + value;
    const error = Number.isFinite(next) ? (Math.abs(this.sum) >= Math.abs(value)
      ? (this.sum - next) + value : (value - next) + this.sum) : Infinity;
    const correction = this.correction + error;
    if (Number.isFinite(next) && Number.isFinite(correction)) {
      this.sum = next; this.correction = correction;
      return;
    }
    const previous = this.sum;
    const residual = this.correction;
    this.sum = 0; this.correction = 0;
    this.scale = Math.max(Math.abs(previous), Math.abs(residual), Math.abs(value));
    this.addScaled(previous); this.addScaled(residual); this.addScaled(value);
  }

  private addScaled(value: number): void {
    const magnitude = Math.abs(value);
    if (magnitude > this.scale!) {
      const ratio = this.scale! / magnitude;
      this.sum *= ratio; this.correction *= ratio; this.scale = magnitude;
    }
    const normalized = value / this.scale!;
    const next = this.sum + normalized;
    this.correction += Math.abs(this.sum) >= Math.abs(normalized)
      ? (this.sum - next) + normalized : (normalized - next) + this.sum;
    this.sum = next;
  }

  total(): number {
    const total = this.sum + this.correction;
    return this.scale === undefined ? total : total * this.scale;
  }

  mean(count: number): number {
    const total = this.total();
    if (Number.isFinite(total)) return total / count;
    return this.scale === undefined
      ? this.sum / count + this.correction / count
      : ((this.sum + this.correction) / count) * this.scale;
  }
}
