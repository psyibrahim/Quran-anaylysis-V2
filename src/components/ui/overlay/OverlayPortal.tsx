/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Standardized Overlay Portal Component
 * Mounts overlays cleanly into a dedicated singleton `<div id="overlay-root">`
 * placed directly under `document.body` to break free from ancestor stacking contexts,
 * overflow:hidden containers, and CSS transforms.
 */

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const OVERLAY_ROOT_ID = 'overlay-root';

function getOrCreateOverlayRoot(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let root = document.getElementById(OVERLAY_ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = OVERLAY_ROOT_ID;
    root.setAttribute('dir', 'rtl');
    // Ensure the container itself doesn't trap clicks or obscure page layout
    root.style.position = 'relative';
    root.style.zIndex = 'var(--z-modal, 70)';
    document.body.appendChild(root);
  }
  return root;
}

export interface OverlayPortalProps {
  children: React.ReactNode;
  containerId?: string;
}

export const OverlayPortal: React.FC<OverlayPortalProps> = ({ children, containerId }) => {
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (containerId) {
      setMountNode(document.getElementById(containerId) || getOrCreateOverlayRoot());
    } else {
      setMountNode(getOrCreateOverlayRoot());
    }
  }, [containerId]);

  if (!mountNode) return null;

  return createPortal(children, mountNode);
};
