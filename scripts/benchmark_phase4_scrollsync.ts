import { performance } from 'perf_hooks';

// Mock DOM elements with property read/write tracking
class InstrumentedScrollElement {
  public scrollHeight: number;
  public clientHeight: number;
  private _scrollTop: number = 0;
  public onScrollCallback: (() => void) | null = null;

  public readCount: number = 0;
  public writeCount: number = 0;

  constructor(scrollHeight: number, clientHeight: number) {
    this.scrollHeight = scrollHeight;
    this.clientHeight = clientHeight;
  }

  get scrollTop(): number {
    this.readCount++;
    return this._scrollTop;
  }

  set scrollTop(val: number) {
    this.writeCount++;
    this._scrollTop = Math.max(0, Math.min(val, this.maxScroll));
    if (this.onScrollCallback) {
      this.onScrollCallback();
    }
  }

  get maxScroll(): number {
    this.readCount += 2; // scrollHeight and clientHeight
    return Math.max(0, this.scrollHeight - this.clientHeight);
  }

  resetCounts() {
    this.readCount = 0;
    this.writeCount = 0;
  }
}

// Legacy implementation as existed in MushafComparisonLab.tsx
class LegacyScrollSync {
  public kufiEl: InstrumentedScrollElement;
  public madaniEl: InstrumentedScrollElement;
  public isScrolling: boolean = false;
  public isSyncLocked: boolean = true;
  public isProgrammatic: boolean = false;

  public totalCalculations: number = 0;

  constructor(kufiEl: InstrumentedScrollElement, madaniEl: InstrumentedScrollElement) {
    this.kufiEl = kufiEl;
    this.madaniEl = madaniEl;

    this.kufiEl.onScrollCallback = () => this.handleKufiScroll();
    this.madaniEl.onScrollCallback = () => this.handleMadaniScroll();
  }

  handleKufiScroll() {
    if (!this.isSyncLocked || this.isScrolling || this.isProgrammatic) return;
    this.isScrolling = true;
    this.totalCalculations++;
    const maxK = this.kufiEl.maxScroll;
    if (maxK > 0) {
      const ratio = this.kufiEl.scrollTop / maxK;
      const maxM = this.madaniEl.maxScroll;
      this.madaniEl.scrollTop = ratio * maxM;
    }
    this.isScrolling = false;
  }

  handleMadaniScroll() {
    if (!this.isSyncLocked || this.isScrolling || this.isProgrammatic) return;
    this.isScrolling = true;
    this.totalCalculations++;
    const maxM = this.madaniEl.maxScroll;
    if (maxM > 0) {
      const ratio = this.madaniEl.scrollTop / maxM;
      const maxK = this.kufiEl.maxScroll;
      this.kufiEl.scrollTop = ratio * maxK;
    }
    this.isScrolling = false;
  }
}

// Optimized implementation with rAF coalescing and source isolation
class OptimizedScrollSync {
  public kufiEl: InstrumentedScrollElement;
  public madaniEl: InstrumentedScrollElement;
  public isSyncLocked: boolean = true;
  public isProgrammatic: boolean = false;
  public scrollSource: 'kufi' | 'madani' | null = null;
  public pendingSync: { target: 'kufi' | 'madani'; ratio: number } | null = null;
  public rafScheduled: boolean = false;
  public resetTimer: any = null;

  public totalCalculations: number = 0;
  public suppressedEchoes: number = 0;

  constructor(kufiEl: InstrumentedScrollElement, madaniEl: InstrumentedScrollElement) {
    this.kufiEl = kufiEl;
    this.madaniEl = madaniEl;

    this.kufiEl.onScrollCallback = () => this.handleKufiScroll();
    this.madaniEl.onScrollCallback = () => this.handleMadaniScroll();
  }

  handleKufiScroll() {
    if (!this.isSyncLocked || this.isProgrammatic) return;
    if (this.scrollSource === 'madani') {
      this.suppressedEchoes++;
      return;
    }
    this.scrollSource = 'kufi';
    this.totalCalculations++;

    const maxK = this.kufiEl.maxScroll;
    const ratio = maxK > 0 ? Math.min(1, Math.max(0, this.kufiEl.scrollTop / maxK)) : 0;
    this.pendingSync = { target: 'madani', ratio };
    this.rafScheduled = true;
  }

  handleMadaniScroll() {
    if (!this.isSyncLocked || this.isProgrammatic) return;
    if (this.scrollSource === 'kufi') {
      this.suppressedEchoes++;
      return;
    }
    this.scrollSource = 'madani';
    this.totalCalculations++;

    const maxM = this.madaniEl.maxScroll;
    const ratio = maxM > 0 ? Math.min(1, Math.max(0, this.madaniEl.scrollTop / maxM)) : 0;
    this.pendingSync = { target: 'kufi', ratio };
    this.rafScheduled = true;
  }

  flushRaf() {
    if (!this.rafScheduled || !this.pendingSync) return;
    this.rafScheduled = false;
    const { target, ratio } = this.pendingSync;
    this.pendingSync = null;

    if (target === 'madani') {
      const maxM = this.madaniEl.maxScroll;
      const targetTop = Math.round(ratio * maxM);
      if (this.madaniEl.scrollTop !== targetTop) {
        this.madaniEl.scrollTop = targetTop;
      }
    } else if (target === 'kufi') {
      const maxK = this.kufiEl.maxScroll;
      const targetTop = Math.round(ratio * maxK);
      if (this.kufiEl.scrollTop !== targetTop) {
        this.kufiEl.scrollTop = targetTop;
      }
    }
  }

  endScroll() {
    this.scrollSource = null;
  }
}

// Benchmark Suite
function runBenchmark() {
  const NUM_EVENTS = 1000;
  const EVENTS_PER_FRAME = 20; // 50 frames total
  const RUNS = 5;

  const legacyTimes: number[] = [];
  const optimizedTimes: number[] = [];
  let legacyWrites = 0;
  let optimizedWrites = 0;
  let legacyReads = 0;
  let optimizedReads = 0;
  let suppressedEchoes = 0;

  for (let run = 0; run < RUNS; run++) {
    // 1. Benchmark Legacy
    const kElLeg = new InstrumentedScrollElement(15000, 640);
    const mElLeg = new InstrumentedScrollElement(16500, 640);
    const legacy = new LegacyScrollSync(kElLeg, mElLeg);

    const t0 = performance.now();
    for (let i = 1; i <= NUM_EVENTS; i++) {
      kElLeg.scrollTop = (i / NUM_EVENTS) * kElLeg.maxScroll;
    }
    const t1 = performance.now();
    legacyTimes.push(t1 - t0);
    if (run === 0) {
      legacyWrites = mElLeg.writeCount;
      legacyReads = kElLeg.readCount + mElLeg.readCount;
    }

    // 2. Benchmark Optimized
    const kElOpt = new InstrumentedScrollElement(15000, 640);
    const mElOpt = new InstrumentedScrollElement(16500, 640);
    const opt = new OptimizedScrollSync(kElOpt, mElOpt);

    const t2 = performance.now();
    for (let i = 1; i <= NUM_EVENTS; i++) {
      kElOpt.scrollTop = (i / NUM_EVENTS) * kElOpt.maxScroll;
      // In real browser, rAF fires every ~16ms (e.g. every 20 fast wheel ticks)
      if (i % EVENTS_PER_FRAME === 0) {
        opt.flushRaf();
      }
    }
    opt.flushRaf();
    opt.endScroll();
    const t3 = performance.now();
    optimizedTimes.push(t3 - t2);
    if (run === 0) {
      optimizedWrites = mElOpt.writeCount;
      optimizedReads = kElOpt.readCount + mElOpt.readCount;
      suppressedEchoes = opt.suppressedEchoes;
    }
  }

  const median = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  const medianLegacy = median(legacyTimes);
  const medianOpt = median(optimizedTimes);
  const speedup = (medianLegacy / medianOpt).toFixed(2);
  const writeReduction = (((legacyWrites - optimizedWrites) / legacyWrites) * 100).toFixed(1);
  const readReduction = (((legacyReads - optimizedReads) / legacyReads) * 100).toFixed(1);

  console.log(JSON.stringify({
    numEvents: NUM_EVENTS,
    eventsPerFrame: EVENTS_PER_FRAME,
    runs: RUNS,
    medianLegacyMs: medianLegacy.toFixed(3),
    medianOptMs: medianOpt.toFixed(3),
    speedup: `${speedup}x`,
    legacyWrites,
    optimizedWrites,
    writeReduction: `${writeReduction}%`,
    legacyReads,
    optimizedReads,
    readReduction: `${readReduction}%`,
    suppressedEchoes
  }, null, 2));
}

runBenchmark();
