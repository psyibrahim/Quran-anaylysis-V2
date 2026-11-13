/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Centralized Overlay Stack & Body Scroll Lock Manager
 * Ensures:
 * 1. Escape key dismisses only the topmost active overlay (nested modals/popovers safe).
 * 2. Proper body scroll lock with counter so nested modals do not prematurely unlock body scroll.
 */

interface OverlayEntry {
  id: string;
  onDismiss?: () => void;
  priority?: number; // Higher number = higher priority
  lockScroll?: boolean;
}

class OverlayManager {
  private stack: OverlayEntry[] = [];
  private originalBodyOverflow: string | null = null;
  private keydownListenerAttached = false;

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (this.stack.length > 0) {
        // Find topmost entry with an onDismiss callback
        const top = this.stack[this.stack.length - 1];
        if (top && top.onDismiss) {
          e.preventDefault();
          e.stopPropagation();
          top.onDismiss();
        }
      }
    }
  };

  private ensureListener() {
    if (typeof window === 'undefined') return;
    if (!this.keydownListenerAttached) {
      window.addEventListener('keydown', this.handleKeyDown, { capture: true });
      this.keydownListenerAttached = true;
    }
  }

  private updateScrollLock() {
    if (typeof document === 'undefined') return;
    const hasLockingOverlay = this.stack.some(entry => entry.lockScroll);
    if (hasLockingOverlay) {
      if (this.originalBodyOverflow === null) {
        this.originalBodyOverflow = document.body.style.overflow;
      }
      document.body.style.overflow = 'hidden';
    } else {
      if (this.originalBodyOverflow !== null) {
        document.body.style.overflow = this.originalBodyOverflow;
        this.originalBodyOverflow = null;
      }
    }
  }

  register(entry: OverlayEntry): () => void {
    this.ensureListener();
    // Remove if already exists with same ID to avoid duplicates
    this.stack = this.stack.filter(item => item.id !== entry.id);
    this.stack.push(entry);
    this.updateScrollLock();

    return () => {
      this.unregister(entry.id);
    };
  }

  unregister(id: string) {
    this.stack = this.stack.filter(item => item.id !== id);
    this.updateScrollLock();
  }

  isTop(id: string): boolean {
    if (this.stack.length === 0) return false;
    return this.stack[this.stack.length - 1].id === id;
  }

  getStackLength(): number {
    return this.stack.length;
  }

  getActiveIds(): string[] {
    return this.stack.map(e => e.id);
  }
}

export const overlayStack = new OverlayManager();
