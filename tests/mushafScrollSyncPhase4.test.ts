import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('Phase 4: MushafComparisonLab Scroll Synchronization Architecture Suite', () => {

  // Mock DOM Element representation for scroll testing
  class MockScrollElement {
    public scrollHeight: number;
    public clientHeight: number;
    public scrollTop: number = 0;
    public onScrollCallback: (() => void) | null = null;
    public scrollEventCount: number = 0;

    constructor(scrollHeight: number, clientHeight: number) {
      this.scrollHeight = scrollHeight;
      this.clientHeight = clientHeight;
    }

    get maxScroll(): number {
      return Math.max(0, this.scrollHeight - this.clientHeight);
    }

    triggerScroll(newTop: number) {
      this.scrollTop = Math.max(0, Math.min(newTop, this.maxScroll));
      this.scrollEventCount++;
      if (this.onScrollCallback) {
        this.onScrollCallback();
      }
    }
  }

  // Implementation of the optimized Scroll Sync Manager
  class OptimizedScrollSyncManager {
    public isSyncLocked: boolean = true;
    public isProgrammaticScroll: boolean = false;
    public scrollSource: 'kufi' | 'madani' | null = null;
    public pendingSync: { target: 'kufi' | 'madani'; ratio: number } | null = null;
    public rafId: any = null;
    public resetTimer: any = null;

    public kufiEl: MockScrollElement;
    public madaniEl: MockScrollElement;

    // Metrics tracking
    public rAFScheduledCount: number = 0;
    public rAFExecutedCount: number = 0;
    public domWritesCount: number = 0;
    public suppressedEchoCount: number = 0;

    // Custom rAF and timer mocks for deterministic testing
    public pendingFrames: Array<() => void> = [];
    public pendingTimers: Array<{ id: number; fn: () => void; time: number }> = [];
    private timerCounter: number = 0;

    constructor(kufiEl: MockScrollElement, madaniEl: MockScrollElement) {
      this.kufiEl = kufiEl;
      this.madaniEl = madaniEl;

      this.kufiEl.onScrollCallback = () => this.handleKufiScroll();
      this.madaniEl.onScrollCallback = () => this.handleMadaniScroll();
    }

    requestMockAnimationFrame(cb: () => void): number {
      this.rAFScheduledCount++;
      this.pendingFrames.push(cb);
      return this.pendingFrames.length;
    }

    cancelMockAnimationFrame(id: number) {
      this.pendingFrames = [];
      this.rafId = null;
    }

    setMockTimeout(cb: () => void, delay: number): number {
      const id = ++this.timerCounter;
      this.pendingTimers.push({ id, fn: cb, time: delay });
      return id;
    }

    clearMockTimeout(id: number) {
      this.pendingTimers = this.pendingTimers.filter(t => t.id !== id);
    }

    flushPendingFrame() {
      if (this.pendingFrames.length > 0) {
        const frame = this.pendingFrames.shift();
        this.rAFExecutedCount++;
        this.rafId = null;
        if (frame) frame();
      }
    }

    flushPendingTimers() {
      const timers = [...this.pendingTimers];
      this.pendingTimers = [];
      this.resetTimer = null;
      timers.forEach(t => t.fn());
    }

    handleKufiScroll() {
      if (!this.isSyncLocked || this.isProgrammaticScroll) return;
      if (this.scrollSource === 'madani') {
        this.suppressedEchoCount++;
        return;
      }
      this.scrollSource = 'kufi';

      const maxK = this.kufiEl.maxScroll;
      const ratio = maxK > 0 ? Math.min(1, Math.max(0, this.kufiEl.scrollTop / maxK)) : 0;
      this.pendingSync = { target: 'madani', ratio };

      if (this.rafId === null) {
        this.rafId = this.requestMockAnimationFrame(() => this.applyScrollSync());
      }

      this.scheduleSourceReset();
    }

    handleMadaniScroll() {
      if (!this.isSyncLocked || this.isProgrammaticScroll) return;
      if (this.scrollSource === 'kufi') {
        this.suppressedEchoCount++;
        return;
      }
      this.scrollSource = 'madani';

      const maxM = this.madaniEl.maxScroll;
      const ratio = maxM > 0 ? Math.min(1, Math.max(0, this.madaniEl.scrollTop / maxM)) : 0;
      this.pendingSync = { target: 'kufi', ratio };

      if (this.rafId === null) {
        this.rafId = this.requestMockAnimationFrame(() => this.applyScrollSync());
      }

      this.scheduleSourceReset();
    }

    applyScrollSync() {
      if (!this.isSyncLocked || this.isProgrammaticScroll || !this.pendingSync) return;
      const { target, ratio } = this.pendingSync;
      this.pendingSync = null;

      if (target === 'madani') {
        const maxM = this.madaniEl.maxScroll;
        const targetTop = Math.round(ratio * maxM);
        if (this.madaniEl.scrollTop !== targetTop) {
          this.domWritesCount++;
          // Triggering scroll on the other element simulates browser native behavior
          this.madaniEl.triggerScroll(targetTop);
        }
      } else if (target === 'kufi') {
        const maxK = this.kufiEl.maxScroll;
        const targetTop = Math.round(ratio * maxK);
        if (this.kufiEl.scrollTop !== targetTop) {
          this.domWritesCount++;
          // Triggering scroll on the other element simulates browser native behavior
          this.kufiEl.triggerScroll(targetTop);
        }
      }
    }

    scheduleSourceReset() {
      if (this.resetTimer !== null) {
        this.clearMockTimeout(this.resetTimer);
      }
      this.resetTimer = this.setMockTimeout(() => {
        this.scrollSource = null;
        this.resetTimer = null;
      }, 40);
    }

    destroy() {
      if (this.rafId !== null) {
        this.cancelMockAnimationFrame(this.rafId);
      }
      if (this.resetTimer !== null) {
        this.clearMockTimeout(this.resetTimer);
      }
      this.scrollSource = null;
      this.pendingSync = null;
    }
  }

  // Implementation of Legacy Scroll Sync for comparison
  class LegacyScrollSyncManager {
    public isSyncLocked: boolean = true;
    public isProgrammaticScroll: boolean = false;
    public isScrolling: boolean = false;

    public kufiEl: MockScrollElement;
    public madaniEl: MockScrollElement;

    public domWritesCount: number = 0;
    public loopTriggersCount: number = 0;

    constructor(kufiEl: MockScrollElement, madaniEl: MockScrollElement) {
      this.kufiEl = kufiEl;
      this.madaniEl = madaniEl;

      this.kufiEl.onScrollCallback = () => this.handleKufiScroll();
      this.madaniEl.onScrollCallback = () => this.handleMadaniScroll();
    }

    handleKufiScroll() {
      if (!this.isSyncLocked || this.isScrolling || this.isProgrammaticScroll) {
        if (this.isScrolling) this.loopTriggersCount++;
        return;
      }
      this.isScrolling = true;
      const maxK = this.kufiEl.maxScroll;
      if (maxK > 0) {
        const ratio = this.kufiEl.scrollTop / maxK;
        const maxM = this.madaniEl.maxScroll;
        this.domWritesCount++;
        this.madaniEl.triggerScroll(ratio * maxM);
      }
      // Legacy resets synchronously or next tick without source isolation
      this.isScrolling = false;
    }

    handleMadaniScroll() {
      if (!this.isSyncLocked || this.isScrolling || this.isProgrammaticScroll) {
        if (this.isScrolling) this.loopTriggersCount++;
        return;
      }
      this.isScrolling = true;
      const maxM = this.madaniEl.maxScroll;
      if (maxM > 0) {
        const ratio = this.madaniEl.scrollTop / maxM;
        const maxK = this.kufiEl.maxScroll;
        this.domWritesCount++;
        this.kufiEl.triggerScroll(ratio * maxK);
      }
      this.isScrolling = false;
    }
  }

  test('1. Zero-Drift & Proportional Accuracy across 0%, 25%, 50%, 75%, 100%', () => {
    // Kufi has total scrollable height 10,000 (clientHeight 640 -> maxScroll 9360)
    // Madani has total scrollable height 11,200 (clientHeight 640 -> maxScroll 10560)
    const kufiEl = new MockScrollElement(10000, 640);
    const madaniEl = new MockScrollElement(11200, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    const positions = [
      { percentage: 0.0, expectedKufi: 0, expectedMadani: 0 },
      { percentage: 0.25, expectedKufi: Math.round(0.25 * 9360), expectedMadani: Math.round(0.25 * 10560) },
      { percentage: 0.50, expectedKufi: Math.round(0.50 * 9360), expectedMadani: Math.round(0.50 * 10560) },
      { percentage: 0.75, expectedKufi: Math.round(0.75 * 9360), expectedMadani: Math.round(0.75 * 10560) },
      { percentage: 1.00, expectedKufi: 9360, expectedMadani: 10560 }
    ];

    for (const pos of positions) {
      // Scroll Kufi
      kufiEl.triggerScroll(pos.expectedKufi);
      manager.flushPendingFrame();
      manager.flushPendingTimers();

      assert.equal(kufiEl.scrollTop, pos.expectedKufi, `Kufi position should match ${pos.percentage * 100}%`);
      assert.equal(madaniEl.scrollTop, pos.expectedMadani, `Madani position should match ${pos.percentage * 100}%`);

      // Test reverse: Scroll Madani
      madaniEl.triggerScroll(pos.expectedMadani);
      manager.flushPendingFrame();
      manager.flushPendingTimers();

      assert.equal(kufiEl.scrollTop, pos.expectedKufi, `Reverse Kufi position should match ${pos.percentage * 100}%`);
      assert.equal(madaniEl.scrollTop, pos.expectedMadani, `Reverse Madani position should match ${pos.percentage * 100}%`);
    }
  });

  test('2. Frame-Coalescing: Rapid burst of 60 scroll events coalesces into 1 rAF render', () => {
    const kufiEl = new MockScrollElement(8000, 640);
    const madaniEl = new MockScrollElement(8400, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    // Simulate 60 rapid scroll events within a single 16ms animation frame
    for (let i = 1; i <= 60; i++) {
      kufiEl.triggerScroll(i * 20); // 20px, 40px, ..., 1200px
    }

    assert.equal(manager.rAFScheduledCount, 1, 'Only 1 rAF frame should be requested for 60 events in one frame');
    assert.equal(manager.domWritesCount, 0, 'No DOM writes should happen prior to rAF execution');

    // Flush the animation frame
    manager.flushPendingFrame();

    assert.equal(manager.rAFExecutedCount, 1, 'Exactly 1 rAF executed');
    assert.equal(manager.domWritesCount, 1, 'Exactly 1 DOM write executed for the entire burst of 60 events');

    // The target Madani element should accurately reflect the FINAL (60th) event position
    const finalRatio = 1200 / kufiEl.maxScroll;
    const expectedMadaniTop = Math.round(finalRatio * madaniEl.maxScroll);
    assert.equal(madaniEl.scrollTop, expectedMadaniTop, 'Target should match latest event in burst');
  });

  test('3. Feedback Loop & Echo Suppression: Prevents reverse ping-pong sync', () => {
    const kufiEl = new MockScrollElement(6000, 640);
    const madaniEl = new MockScrollElement(6500, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    // Initial state
    assert.equal(manager.scrollSource, null);

    // User scrolls Kufi
    kufiEl.triggerScroll(1500);
    assert.equal(manager.scrollSource, 'kufi');

    // rAF fires and updates Madani. Madani's native scroll event triggers handleMadaniScroll
    manager.flushPendingFrame();

    // The echo event from Madani should be identified and suppressed by scrollSource === 'kufi'
    assert.ok(manager.suppressedEchoCount >= 1, 'Echo scroll event from Madani must be cleanly suppressed');
    assert.equal(manager.scrollSource, 'kufi', 'Source must remain kufi during the gesture');

    // Flush settling timer
    manager.flushPendingTimers();
    assert.equal(manager.scrollSource, null, 'Source must cleanly reset to null after idle');
  });

  test('4. Lock Toggle: Disabling isSyncLocked decouples columns completely', () => {
    const kufiEl = new MockScrollElement(5000, 640);
    const madaniEl = new MockScrollElement(5000, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    // Disable sync
    manager.isSyncLocked = false;

    // Scroll Kufi
    kufiEl.triggerScroll(2000);
    manager.flushPendingFrame();

    assert.equal(kufiEl.scrollTop, 2000);
    assert.equal(madaniEl.scrollTop, 0, 'Madani must NOT move when isSyncLocked is false');
    assert.equal(manager.rAFScheduledCount, 0, 'No rAF should be scheduled when lock is false');

    // Scroll Madani independently
    madaniEl.triggerScroll(1200);
    manager.flushPendingFrame();

    assert.equal(madaniEl.scrollTop, 1200);
    assert.equal(kufiEl.scrollTop, 2000, 'Kufi must remain unchanged when Madani moves while unlocked');
  });

  test('5. Programmatic Jump: isProgrammaticScroll prevents sync collision', () => {
    const kufiEl = new MockScrollElement(5000, 640);
    const madaniEl = new MockScrollElement(5000, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    manager.isProgrammaticScroll = true;

    kufiEl.triggerScroll(3000);
    manager.flushPendingFrame();

    assert.equal(madaniEl.scrollTop, 0, 'Madani should not sync while programmatic jump is in progress');
    assert.equal(manager.rAFScheduledCount, 0, 'No rAF scheduled during programmatic scroll');
  });

  test('6. Unmount & Cleanup: Cancels pending rAF and timer without memory leak', () => {
    const kufiEl = new MockScrollElement(5000, 640);
    const madaniEl = new MockScrollElement(5000, 640);
    const manager = new OptimizedScrollSyncManager(kufiEl, madaniEl);

    kufiEl.triggerScroll(500);
    assert.equal(manager.pendingFrames.length, 1);
    assert.equal(manager.pendingTimers.length, 1);

    // Destroy component
    manager.destroy();

    assert.equal(manager.pendingFrames.length, 0, 'Pending frames must be canceled on unmount');
    assert.equal(manager.pendingTimers.length, 0, 'Pending timers must be canceled on unmount');
    assert.equal(manager.rafId, null);
    assert.equal(manager.scrollSource, null);
  });
});
