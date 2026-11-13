/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Standardized Overlay Dismissal & Focus Hook
 * Provides:
 * - Outside click handling (ignoring trigger and child elements).
 * - Centralized Escape handling via overlayStack.
 * - Initial focus setting and restoration on close.
 */

import { useEffect, useRef, RefObject } from 'react';
import { overlayStack } from './overlayStack';

export interface UseOverlayDismissOptions {
  isOpen: boolean;
  onDismiss: () => void;
  overlayRef?: RefObject<HTMLElement | null>;
  triggerRef?: RefObject<HTMLElement | null>;
  overlayId: string;
  closeOnEscape?: boolean;
  closeOnOutsideClick?: boolean;
  lockScroll?: boolean;
  restoreFocus?: boolean;
  autoFocusFirst?: boolean;
}

export interface LegacyOverlayDismissOptions {
  isOpen: boolean;
  onClose: () => void;
  ignoreRefs?: (RefObject<HTMLElement | null> | null | undefined)[];
  triggerRef?: RefObject<HTMLElement | null>;
  overlayType?: string;
  id?: string;
  overlayId?: string;
  closeOnEscape?: boolean;
  closeOnOutsideClick?: boolean;
  lockScroll?: boolean;
  restoreFocus?: boolean;
  autoFocusFirst?: boolean;
}

export function useOverlayDismiss(options: UseOverlayDismissOptions): void;
export function useOverlayDismiss(ref: RefObject<HTMLElement | null>, options: LegacyOverlayDismissOptions): void;
export function useOverlayDismiss(
  arg1: UseOverlayDismissOptions | RefObject<HTMLElement | null>,
  arg2?: LegacyOverlayDismissOptions
): void {
  const isRef = Boolean(arg1 && typeof arg1 === 'object' && 'current' in arg1);
  const overlayRef = isRef ? (arg1 as RefObject<HTMLElement | null>) : (arg1 as UseOverlayDismissOptions).overlayRef;
  const opts = isRef ? arg2! : (arg1 as UseOverlayDismissOptions);

  const isOpen = opts?.isOpen ?? false;
  const onDismiss = isRef 
    ? ((opts as LegacyOverlayDismissOptions)?.onClose || (() => {}))
    : ((opts as UseOverlayDismissOptions)?.onDismiss || (() => {}));
  const triggerRef = opts?.triggerRef || (isRef ? (opts as LegacyOverlayDismissOptions)?.ignoreRefs?.[0] as RefObject<HTMLElement | null> : undefined);
  const overlayId = ('overlayId' in (opts || {}) && (opts as UseOverlayDismissOptions).overlayId) 
    ? (opts as UseOverlayDismissOptions).overlayId 
    : ((opts as LegacyOverlayDismissOptions)?.id || 'overlay');
  const closeOnEscape = opts?.closeOnEscape ?? true;
  const closeOnOutsideClick = opts?.closeOnOutsideClick ?? true;
  const lockScroll = opts?.lockScroll ?? false;
  const restoreFocus = opts?.restoreFocus ?? true;
  const autoFocusFirst = opts?.autoFocusFirst ?? false;

  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  // 1. Manage overlay stack registration (Escape handling + Body scroll lock)
  useEffect(() => {
    if (!isOpen) return;

    if (restoreFocus && typeof document !== 'undefined') {
      previousActiveElementRef.current = document.activeElement as HTMLElement | null;
    }

    const unregister = overlayStack.register({
      id: overlayId,
      onDismiss: closeOnEscape ? onDismiss : undefined,
      lockScroll,
    });

    return () => {
      unregister();
      if (restoreFocus && previousActiveElementRef.current && typeof previousActiveElementRef.current.focus === 'function') {
        // Small delay to allow react unmount animation to settle
        requestAnimationFrame(() => {
          previousActiveElementRef.current?.focus();
        });
      }
    };
  }, [isOpen, overlayId, closeOnEscape, onDismiss, lockScroll, restoreFocus]);

  // 2. Handle outside click
  useEffect(() => {
    if (!isOpen || !closeOnOutsideClick) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (!target) return;

      // Ignore if click is within the overlay container
      if (overlayRef?.current && overlayRef.current.contains(target)) {
        return;
      }

      // Ignore if click is within the trigger button
      if (triggerRef?.current && triggerRef.current.contains(target)) {
        return;
      }

      onDismiss();
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [isOpen, closeOnOutsideClick, overlayRef, triggerRef, onDismiss]);

  // 3. Optional auto-focus first focusable element
  useEffect(() => {
    if (!isOpen || !autoFocusFirst || !overlayRef?.current) return;

    const focusable = overlayRef.current.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable) {
      focusable.focus();
    }
  }, [isOpen, autoFocusFirst, overlayRef]);
}
