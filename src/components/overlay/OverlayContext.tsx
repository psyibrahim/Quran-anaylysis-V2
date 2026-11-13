import React, { createContext, useContext, useEffect, useRef, useState, useCallback, useId } from 'react';

export type OverlayType = 'modal' | 'drawer' | 'dropdown' | 'popover' | 'tooltip' | 'toast';

export interface OverlayEntry {
  id: string;
  type: OverlayType;
  onClose?: () => void;
  lockScroll?: boolean;
}

interface OverlayContextValue {
  activeOverlays: OverlayEntry[];
  registerOverlay: (entry: OverlayEntry) => void;
  unregisterOverlay: (id: string) => void;
  isTopmostOverlay: (id: string) => boolean;
  topmostOverlayId: string | null;
}

const OverlayContext = createContext<OverlayContextValue | null>(null);

let scrollLockRefCount = 0;
let originalBodyOverflow: string | null = null;

function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  if (scrollLockRefCount === 0) {
    originalBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockRefCount++;
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return;
  scrollLockRefCount = Math.max(0, scrollLockRefCount - 1);
  if (scrollLockRefCount === 0) {
    if (originalBodyOverflow !== null) {
      document.body.style.overflow = originalBodyOverflow;
      originalBodyOverflow = null;
    } else {
      document.body.style.overflow = '';
    }
  }
}

export const OverlayProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stack, setStack] = useState<OverlayEntry[]>([]);
  const stackRef = useRef<OverlayEntry[]>([]);
  stackRef.current = stack;

  const registerOverlay = useCallback((entry: OverlayEntry) => {
    if (entry.lockScroll) {
      lockBodyScroll();
    }
    setStack((prev) => {
      // Remove any existing entry with the same id, then push new entry to top
      const filtered = prev.filter((item) => item.id !== entry.id);
      return [...filtered, entry];
    });
  }, []);

  const unregisterOverlay = useCallback((id: string) => {
    setStack((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.lockScroll) {
        unlockBodyScroll();
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const isTopmostOverlay = useCallback((id: string) => {
    if (stackRef.current.length === 0) return false;
    return stackRef.current[stackRef.current.length - 1].id === id;
  }, []);

  const topmostOverlayId = stack.length > 0 ? stack[stack.length - 1].id : null;

  // Single global keydown listener handling Escape across the entire overlay hierarchy
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const currentStack = stackRef.current;
        if (currentStack.length > 0) {
          const top = currentStack[currentStack.length - 1];
          if (top.onClose) {
            e.preventDefault();
            e.stopPropagation();
            top.onClose();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  return (
    <OverlayContext.Provider
      value={{
        activeOverlays: stack,
        registerOverlay,
        unregisterOverlay,
        isTopmostOverlay,
        topmostOverlayId
      }}
    >
      {children}
    </OverlayContext.Provider>
  );
};

export function useOverlayContext(): OverlayContextValue {
  const ctx = useContext(OverlayContext);
  if (!ctx) {
    // Graceful fallback for tests or components rendered outside provider
    return {
      activeOverlays: [],
      registerOverlay: () => {},
      unregisterOverlay: () => {},
      isTopmostOverlay: () => true,
      topmostOverlayId: null
    };
  }
  return ctx;
}

export interface OverlayRegistrationOptions {
  id?: string;
  type: OverlayType;
  isOpen: boolean;
  onClose?: () => void;
  lockScroll?: boolean;
}

/**
 * Hook to manage registration of an overlay in the central stack,
 * including Escape dismissal and body scroll locking.
 * Supports both object options and legacy positional parameters.
 */
export function useOverlayRegistration(options: OverlayRegistrationOptions): { id: string; isTopmost: boolean };
export function useOverlayRegistration(
  type: OverlayType,
  isOpen: boolean,
  onClose?: () => void,
  lockScroll?: boolean
): { id: string; isTopmost: boolean };
export function useOverlayRegistration(
  optionsOrType: OverlayRegistrationOptions | OverlayType,
  legacyIsOpen?: boolean,
  legacyOnClose?: () => void,
  legacyLockScroll?: boolean
): { id: string; isTopmost: boolean } {
  let type: OverlayType;
  let isOpen: boolean;
  let onClose: (() => void) | undefined;
  let lockScroll: boolean;
  let explicitId: string | undefined;

  if (typeof optionsOrType === 'string') {
    type = optionsOrType;
    isOpen = Boolean(legacyIsOpen);
    onClose = legacyOnClose;
    lockScroll = legacyLockScroll ?? (type === 'modal');
    explicitId = undefined;
  } else {
    type = optionsOrType.type;
    isOpen = optionsOrType.isOpen;
    onClose = optionsOrType.onClose;
    lockScroll = Boolean(optionsOrType.lockScroll);
    explicitId = optionsOrType.id;
  }



  const generatedId = useId();
  const id = explicitId || generatedId;
  const { registerOverlay, unregisterOverlay, isTopmostOverlay } = useOverlayContext();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    registerOverlay({
      id,
      type,
      lockScroll,
      onClose: () => {
        onCloseRef.current?.();
      }
    });

    return () => {
      unregisterOverlay(id);
    };
  }, [id, type, isOpen, lockScroll, registerOverlay, unregisterOverlay]);

  return {
    id,
    isTopmost: isTopmostOverlay(id)
  };
}

