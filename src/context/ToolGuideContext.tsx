import React, { createContext, useContext, useState } from 'react';
import { ActiveTab } from '../types';

interface ToolGuideContextType {
  isOpen: boolean;
  activeToolId: ActiveTab | null;
  openGuide: (toolId?: ActiveTab) => void;
  closeGuide: () => void;
}

const ToolGuideContext = createContext<ToolGuideContextType | undefined>(undefined);

export const ToolGuideProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeToolId, setActiveToolId] = useState<ActiveTab | null>(null);

  const openGuide = (toolId?: ActiveTab) => {
    if (toolId) setActiveToolId(toolId);
    setIsOpen(true);
  };

  const closeGuide = () => {
    setIsOpen(false);
  };

  return (
    <ToolGuideContext.Provider value={{ isOpen, activeToolId, openGuide, closeGuide }}>
      {children}
    </ToolGuideContext.Provider>
  );
};

export function useToolGuide() {
  const context = useContext(ToolGuideContext);
  if (!context) {
    return {
      isOpen: false,
      activeToolId: null,
      openGuide: () => {},
      closeGuide: () => {}
    };
  }
  return context;
}

export const ADVANCED_SECTIONS_ORDER = [
  'conceptual-intro',
  'research-spectrum',
  'interface-anatomy',
  'guided-tours',
  'visual-reading',
  'glossary',
  'faq-troubleshooting'
] as const;
