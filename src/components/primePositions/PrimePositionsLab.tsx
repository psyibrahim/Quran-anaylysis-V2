import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Compass,
  FlaskConical,
  GitCompare,
  Hash,
  Layers,
  Map as MapIcon,
  Type,
} from 'lucide-react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { useStatisticalStandards } from '../../context/StatisticalStandardsContext';
import { getCachedQuranicPositionIndex } from '../../utils/quranicPositionIndex';
import { PrimeElementKind, PrimeScope } from '../../utils/primePositionsEngine';
import { ResearchCard } from '../ui/ResearchCard';
import { PrimeSurahsSection } from './PrimeSurahsSection';
import { PrimeVersesSection } from './PrimeVersesSection';
import { PrimeWordsSection } from './PrimeWordsSection';
import { PrimeLettersSection } from './PrimeLettersSection';
import { PrimeDistributionMap } from './PrimeDistributionMap';
import { PrimeRelationsDetector } from './PrimeRelationsDetector';
import { PrimeHypothesisLab } from './PrimeHypothesisLab';

interface PrimePositionsLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

type PrimeLabSection =
  | 'surahs'
  | 'verses'
  | 'words'
  | 'letters'
  | 'distribution'
  | 'relations'
  | 'hypotheses';

export const PrimePositionsLab: React.FC<PrimePositionsLabProps> = ({
  onOpenInReader,
}) => {
  const { corpus, activeMeta, jumpToReaderVerse } = useQuranCorpus();
  const { activeProfile } = useStatisticalStandards();

  // Reuse the canonical cached QuranicPositionIndex directly
  const index = useMemo(
    () => getCachedQuranicPositionIndex(corpus, activeProfile),
    [corpus, activeProfile]
  );

  const [activeSection, setActiveSection] = useState<PrimeLabSection>('surahs');
  const [sharedScope, setSharedScope] = useState<PrimeScope>('surah');
  const [sharedSurahNumber, setSharedSurahNumber] = useState<number>(1);

  const handleOpenInReader = (surahNumber: number, verseNumber?: number) => {
    jumpToReaderVerse(surahNumber, verseNumber);
    if (onOpenInReader) {
      onOpenInReader(surahNumber, verseNumber);
    }
  };

  const handleInspectSurahVerses = (surahNum: number) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    setActiveSection('verses');
  };

  const handleNavigateFromDistribution = (
    kind: Exclude<PrimeElementKind, 'surah'>,
    surahNum: number
  ) => {
    setSharedScope('surah');
    setSharedSurahNumber(surahNum);
    setActiveSection(kind === 'verse' ? 'verses' : kind === 'word' ? 'words' : 'letters');
  };

  const coreSections: Array<{
    id: PrimeLabSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'surahs', label: '١. السور', icon: Compass },
    { id: 'verses', label: '٢. الآيات', icon: BookOpen },
    { id: 'words', label: '٣. الكلمات', icon: Layers },
    { id: 'letters', label: '٤. الحروف', icon: Type },
  ];

  const explorationTools: Array<{
    id: PrimeLabSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'distribution', label: 'خريطة التوزيع الأولي', icon: MapIcon },
    { id: 'relations', label: 'كاشف العلاقات العددية', icon: GitCompare },
    { id: 'hypotheses', label: 'مختبر الفرضيات', icon: FlaskConical },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-2 sm:px-4 py-3 space-y-5 select-text" dir="rtl">
      {/* Header Card */}
      <ResearchCard withCorners={true} padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="w-1.5 h-6 bg-[#1A5C5C] dark:bg-[#2B7470] rounded-xs shrink-0" />
              <span className="p-1.5 rounded-[4px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20">
                <Hash className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold font-sans-arabic text-[#0F1419] dark:text-[#F4F0E7] tracking-tight">
                فهرس المواضع الأولية
              </h1>
            </div>
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] pr-3.5">
              استخراج واستكشاف السور والآيات والكلمات والحروف التي تقع مواضعها المحلية أو العامة ضمن الأعداد الأولية فوق بنية الفهرس الموضعي المعتمد
            </p>
          </div>

          {/* Active Mushaf & Statistical Standard Metadata (Zero-Pill Clean Format) */}
          <div className="flex flex-col sm:items-end gap-1.5 text-xs font-sans-arabic">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-mono tabular-nums">
              <span className="font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {activeMeta.canonicalName}
              </span>
              <span className="text-[#B8935F]">·</span>
              <span>{index.totalVerses.toLocaleString()} آية</span>
              <span className="text-[#B8935F]">·</span>
              <span>{index.totalWords.toLocaleString()} كلمة</span>
              <span className="text-[#B8935F]">·</span>
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {index.totalChars.toLocaleString()} وحدة حرفية
              </span>
            </div>
            <div className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] px-1">
              المعيار الإحصائي النشط:{' '}
              <strong className="text-[#0F1419] dark:text-[#F4F0E7]">{activeProfile.name}</strong>
              <span className="text-[#B8935F] mx-1.5">·</span>
              <span className="font-mono text-[10px]">{activeProfile.hash}</span>
            </div>
          </div>
        </div>

        {/* Two-Group Navigation Bar: Core 4 Sections + 3 Exploration Tools */}
        <div className="mt-5 pt-4 border-t border-[#DED8C9] dark:border-[#33433F] grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96]">
              الأقسام الأساسية (استخراج المواضع الأولية):
            </div>
            <div className="flex flex-wrap gap-1.5 p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
              {coreSections.map((sec) => {
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`flex-1 min-w-[90px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    <sec.icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-[#7B8885] dark:text-[#8B9B96]">
              أدوات الاستكشاف والتحليل العددي:
            </div>
            <div className="flex flex-wrap gap-1.5 p-1 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
              {explorationTools.map((tool) => {
                const active = activeSection === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveSection(tool.id)}
                    className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[4px] text-xs font-sans-arabic transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#B8935F] dark:bg-[#C5A16A] text-[#0F1419] font-bold shadow-xs'
                        : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                    }`}
                  >
                    <tool.icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </ResearchCard>

      {/* Active Section Content */}
      {activeSection === 'surahs' && (
        <PrimeSurahsSection
          index={index}
          onOpenInReader={handleOpenInReader}
          onInspectSurah={handleInspectSurahVerses}
        />
      )}

      {activeSection === 'verses' && (
        <PrimeVersesSection
          index={index}
          scope={sharedScope}
          surahNumber={sharedSurahNumber}
          onScopeChange={setSharedScope}
          onSurahChange={setSharedSurahNumber}
          onOpenInReader={handleOpenInReader}
        />
      )}

      {activeSection === 'words' && (
        <PrimeWordsSection
          index={index}
          scope={sharedScope}
          surahNumber={sharedSurahNumber}
          onScopeChange={setSharedScope}
          onSurahChange={setSharedSurahNumber}
          onOpenInReader={handleOpenInReader}
        />
      )}

      {activeSection === 'letters' && (
        <PrimeLettersSection
          index={index}
          scope={sharedScope}
          surahNumber={sharedSurahNumber}
          onScopeChange={setSharedScope}
          onSurahChange={setSharedSurahNumber}
          onOpenInReader={handleOpenInReader}
        />
      )}

      {activeSection === 'distribution' && (
        <PrimeDistributionMap
          index={index}
          onNavigateToSurahResults={handleNavigateFromDistribution}
          onOpenInReader={handleOpenInReader}
        />
      )}

      {activeSection === 'relations' && (
        <PrimeRelationsDetector
          index={index}
          onOpenInReader={handleOpenInReader}
        />
      )}

      {activeSection === 'hypotheses' && (
        <PrimeHypothesisLab
          index={index}
          activeMushafLabel={activeMeta.canonicalName}
          activeProfileId={activeProfile.id}
          activeProfileName={activeProfile.name}
          onOpenInReader={handleOpenInReader}
        />
      )}
    </div>
  );
};
