/** Neumaier summation on ordinary inputs. If a partial sum would overflow,
 * retain the same two-term expansion relative to a finite scale instead.
 * This keeps an unrequested overflowing sum from destroying a finite mean.
 * An explicit infinity retains its sign. Opposing infinities or NaN yield NaN.
 * All arithmetic uses IEEE-754 Numbers. */
export class RunningSum {
  private sum = 0;
  private correction = 0;
  protected scale: number | undefined;

  add(value: number): void {
    if (typeof value !== 'number') throw new TypeError('Expected a numeric observation');
    // Never normalize an explicit infinity by itself. Once the input contains
    // an infinity or NaN, plain addition handles all later observations.
    if (!Number.isFinite(value) || !Number.isFinite(this.sum)) {
      this.sum += value;
      this.correction = 0;
      this.scale = undefined;
      return;
    }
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

  /** Supply the positive number of observations passed to add. */
  mean(count: number): number {
    const total = this.total();
    if (Number.isFinite(total)) return total / count;
    return this.scale === undefined
      ? this.sum / count + this.correction / count
      : ((this.sum + this.correction) / count) * this.scale;
  }
}

/** Running sum with a replay path for finite samples retained by the caller. */
export class CompensatedSum extends RunningSum {
  /** A finite sample can be replayed if a partial sum overflows. Scaling by
   * a power of two preserves small residuals when large terms cancel. */
  static meanOf(values: readonly number[]): number {
    const sum = new CompensatedSum();
    for (const value of values) sum.add(value);
    if (sum.scale === undefined) return sum.mean(values.length);

    const scale = 2 ** Math.ceil(Math.log2(2 * values.length));
    const scaled = new CompensatedSum();
    let low = Infinity, high = -Infinity;
    for (const value of values) {
      scaled.add(value / scale);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    const mean = scaled.total() / (values.length / scale);
    return Math.min(high, Math.max(low, mean));
  }
}
