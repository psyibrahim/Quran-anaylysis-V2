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

  const activeSectionMeta =
    [...coreSections, ...explorationTools].find((s) => s.id === activeSection) ?? coreSections[0];

  return (
    <div
      className="w-full max-w-7xl mx-auto px-2 sm:px-4 py-4 space-y-5 select-text bg-[#FAF8F2] dark:bg-[#101817] text-[#122B2A] dark:text-[#F4F0E7]"
      dir="rtl"
    >
      {/* Clean Academic Editorial Header & Two-Track Navigation */}
      <header className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] overflow-hidden">
        <div className="px-4 py-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="p-1.5 rounded-[5px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/25">
                <Hash className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold font-sans-arabic text-[#122B2A] dark:text-[#F4F0E7] tracking-tight">
                فهرس المواضع الأولية
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#162E2D] dark:text-[#B7C1BC] leading-relaxed">
              مختبر استكشاف المواضع المحلية والعامة التي تقع أرقامها ضمن الأعداد الأولية فوق بنية الفهرس الموضعي المعتمد
            </p>
          </div>

          {/* Active Mushaf & Statistical Standard Metadata (Hairline Typographic Context) */}
          <div className="flex flex-col lg:items-end gap-1 text-xs font-sans-arabic shrink-0">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[#122B2A] dark:text-[#F4F0E7]">
              <span className="font-sans-arabic font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                {activeMeta.canonicalName}
              </span>
              <span className="text-[#C5A16A]">·</span>
              <span>{index.totalVerses.toLocaleString()} آية</span>
              <span className="text-[#C5A16A]">·</span>
              <span>{index.totalWords.toLocaleString()} كلمة</span>
              <span className="text-[#C5A16A]">·</span>
              <span className="font-bold text-[#8C6B37] dark:text-[#C5A16A]">
                {index.totalChars.toLocaleString()} وحدة حرفية
              </span>
            </div>
            <div className="text-[11px] text-[#4D6260] dark:text-[#B7C1BC]">
              المعيار الإحصائي النشط:{' '}
              <strong className="text-[#122B2A] dark:text-[#F4F0E7]">{activeProfile.name}</strong>
              <span className="text-[#C5A16A] mx-1.5">·</span>
              <span className="font-mono text-[10px]">{activeProfile.hash}</span>
            </div>
          </div>
        </div>

        {/* Navigation Band: Core 4 Extraction Levels + 3 Exploration Tools */}
        <div className="px-4 py-3.5 sm:px-6 bg-[#F5F2E9] dark:bg-[#121C1B] grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
              الأقسام الأساسية (استخراج المواضع الأولية)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {coreSections.map((sec) => {
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#FAF8F2] border-[#1A5C5C] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]'
                    }`}
                  >
                    <sec.icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-bold text-[#4D6260] dark:text-[#8B9B96]">
              أدوات الاستكشاف والتحليل العددي
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {explorationTools.map((tool) => {
                const active = activeSection === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveSection(tool.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[6px] text-xs font-sans-arabic border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#C5A16A] text-[#122B2A] border-[#B38E55] font-bold'
                        : 'bg-[#FAF8F2] dark:bg-[#172322] text-[#162E2D] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#C5A16A]'
                    }`}
                  >
                    <tool.icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Orientation Breadcrumb Bar */}
        <div className="px-4 py-2 sm:px-6 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FAF8F2] dark:bg-[#101817] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4D6260] dark:text-[#8B9B96]">
          <div className="flex items-center gap-1.5">
            <span>الموضع الحالي:</span>
            <strong className="text-[#1A5C5C] dark:text-[#79A9A0]">{activeSectionMeta.label}</strong>
          </div>
          <span>مصدر البيانات: الفهرس الموضعي المعتمد ({activeMeta.name})</span>
        </div>
      </header>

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
