import React, { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { SECTION_GUIDES, SectionGuide } from '../data/sectionGuides';

const GUIDE_ALIASES: Record<string, string> = {
  'dashboard': 'quran-normalization-pipeline',
  'position-explorer': 'quran-normalization-pipeline',
  'prime-positions': 'quran-normalization-pipeline',
  'meccan-medinan-lab': 'meccan-medinan',
  'mushaf-diff-table': 'mushaf-comparison',
  'mushaf-direct': 'mushaf-comparison',
  'word-comparator': 'word-comparator-lab',
  'word-frequencies': 'lexical-richness-lab',
  'letters-phonetics': 'letters-phonetics-lab',
  'letters-heatmap': 'letters-lab-matrix',
  'letters-comparator': 'comparator-letters-table',
  'letters-extremes': 'letters-lab-extrema',
  'letters-diacritics': 'letters-lab-diacritics',
  'letters-cumulative': 'letters-lab-cumulative',
  'similarity-closest': 'similarity-closest-finder',
  'similarity-matrix': 'similarity-matrix-114',
  'openings-families': 'openings-and-families-lab',
  'verse-endings': 'verse-endings-lab',
  'lexical-richness': 'lexical-richness-lab',
  'surah-detail-overview': 'surah-detail-overview',
  'similarity-clusters': 'similarity-sahaba-clusters',
  'similarity-sahaba-clusters': 'similarity-sahaba-clusters',
  'similarity-clusters-list': 'similarity-sahaba-clusters',
  'statistical-standards': 'quran-normalization-pipeline',
  'mutashabihat-lab': 'quran-normalization-pipeline'
};

function resolveGuideId(rawId?: string): string {
  if (!rawId) return 'quran-normalization-pipeline';
  const target = GUIDE_ALIASES[rawId] || rawId;
  return SECTION_GUIDES[target] ? target : 'quran-normalization-pipeline';
}

interface QueryDrawerContextType {
  isOpen: boolean;
  activeGuideId: string | null;
  activeGuide: SectionGuide | null;
  openQuery: (guideId?: string) => void;
  closeQuery: () => void;
  selectGuide: (guideId: string) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  selectedCategory: string;
  setSelectedCategory: (category: string) => void;
  allGuides: SectionGuide[];
}

const QueryDrawerContext = createContext<QueryDrawerContextType | undefined>(undefined);

export const QueryDrawerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeGuideId, setActiveGuideId] = useState<string | null>('quran-normalization-pipeline');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');

  const allGuides = useMemo(() => {
    return Object.values(SECTION_GUIDES);
  }, []);

  const activeGuide = useMemo(() => {
    if (!activeGuideId) return SECTION_GUIDES['quran-normalization-pipeline'] || allGuides[0] || null;
    return SECTION_GUIDES[activeGuideId] || SECTION_GUIDES['quran-normalization-pipeline'] || allGuides[0] || null;
  }, [activeGuideId, allGuides]);

  const openQuery = useCallback((guideId?: string) => {
    if (guideId) {
      const resolved = resolveGuideId(guideId);
      setActiveGuideId(resolved);
    } else if (!activeGuideId) {
      setActiveGuideId('quran-normalization-pipeline');
    }
    setIsOpen(true);
  }, [activeGuideId]);

  const closeQuery = useCallback(() => {
    setIsOpen(false);
  }, []);

  const selectGuide = useCallback((guideId: string) => {
    const resolved = resolveGuideId(guideId);
    if (SECTION_GUIDES[resolved]) {
      setActiveGuideId(resolved);
    }
  }, []);

  return (
    <QueryDrawerContext.Provider
      value={{
        isOpen,
        activeGuideId,
        activeGuide,
        openQuery,
        closeQuery,
        selectGuide,
        searchTerm,
        setSearchTerm,
        selectedCategory,
        setSelectedCategory,
        allGuides
      }}
    >
      {children}
    </QueryDrawerContext.Provider>
  );
};

export const useQueryDrawer = () => {
  const context = useContext(QueryDrawerContext);
  if (!context) {
    throw new Error('useQueryDrawer must be used within a QueryDrawerProvider');
  }
  return context;
};
