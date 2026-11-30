import React, { useMemo, useState } from 'react';
import { BookOpen, ArrowUpDown, Search } from 'lucide-react';
import { QuranicPositionIndex } from '../../utils/quranicPositionIndex';
import { extractPrimeSurahs } from '../../utils/primePositionsEngine';
import { formatSurahName } from '../../utils/arabic';
import { ResearchCard } from '../ui/ResearchCard';
import { SectionHeader } from '../ui/SectionHeader';
import { StatChip } from '../ui/StatChip';

interface PrimeSurahsSectionProps {
  index: QuranicPositionIndex;
  onOpenInReader: (surahNumber: number, verseNumber?: number) => void;
  onInspectSurah?: (surahNumber: number) => void;
}

type SurahSortKey = 'number' | 'verses' | 'words' | 'chars';

export const PrimeSurahsSection: React.FC<PrimeSurahsSectionProps> = ({
  index,
  onOpenInReader,
  onInspectSurah,
}) => {
  const [sortBy, setSortBy] = useState<SurahSortKey>('number');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [revelationFilter, setRevelationFilter] = useState<'all' | 'meccan' | 'medinan'>('all');
  const [searchText, setSearchText] = useState('');

  const primeSurahs = useMemo(() => extractPrimeSurahs(index), [index]);

  const filteredAndSorted = useMemo(() => {
    const q = searchText.trim();
    const filtered = primeSurahs.filter((item) => {
      if (revelationFilter === 'meccan' && !item.bounds.isMeccan) return false;
      if (revelationFilter === 'medinan' && item.bounds.isMeccan) return false;
      if (q) {
        const cleanName = formatSurahName(item.bounds.surahName);
        if (!cleanName.includes(q) && !item.bounds.surahName.includes(q) && String(item.surahNumber) !== q) {
          return false;
        }
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'verses':
          return (a.bounds.totalVerses - b.bounds.totalVerses) * mult;
        case 'words':
          return (a.bounds.totalWords - b.bounds.totalWords) * mult;
        case 'chars':
          return (a.bounds.totalChars - b.bounds.totalChars) * mult;
        default:
          return (a.surahNumber - b.surahNumber) * mult;
      }
    });
  }, [primeSurahs, revelationFilter, searchText, sortBy, sortDir]);

  const totalStats = useMemo(() => {
    let verses = 0;
    let words = 0;
    let chars = 0;
    for (const s of primeSurahs) {
      verses += s.bounds.totalVerses;
      words += s.bounds.totalWords;
      chars += s.bounds.totalChars;
    }
    return { verses, words, chars };
  }, [primeSurahs]);

  const handleSortClick = (key: SurahSortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'number' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-4">
      <ResearchCard padding="md">
        <SectionHeader
          title="السور ذات الأرقام الأولية في المصحف"
          subtitle="السور التي يقع رقم ترتيبها في المصحف (من 1 إلى 114) ضمن مجموعة الأعداد الأولية (بدءاً من سورة البقرة #2 حتى سورة الفلق #113)"
          badge={`${primeSurahs.length} سورة أولية`}
        />

        {/* Summary KPIs */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <StatChip label="عدد السور الأولية" value={primeSurahs.length} unit="من 114" variant="teal" />
          <StatChip label="نسبة السور" value={`${((primeSurahs.length / 114) * 100).toFixed(1)}%`} variant="gold" />
          <StatChip label="مجموع آياتها" value={totalStats.verses.toLocaleString()} variant="neutral" />
          <StatChip label="مجموع كلماتها" value={totalStats.words.toLocaleString()} variant="neutral" />
          <StatChip label="مجموع حروفها" value={totalStats.chars.toLocaleString()} variant="neutral" />
        </div>

        {/* Filter and Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[6px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#7B8885] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="تصفية باسم السورة أو رقمها..."
                className="w-full pr-8 pl-3 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FFFFFF] dark:bg-[#172322] text-xs text-[#0F1419] dark:text-[#F4F0E7] focus:outline-none focus:border-[#1A5C5C]"
              />
            </div>

            <div className="inline-flex rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-0.5">
              {([
                { id: 'all', label: 'الكل' },
                { id: 'meccan', label: 'مكية' },
                { id: 'medinan', label: 'مدنية' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRevelationFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-[4px] text-xs font-sans-arabic cursor-pointer transition-colors ${
                    revelationFilter === opt.id
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] font-bold'
                      : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#7B8885] dark:text-[#8B9B96] font-bold ml-1">ترتيب حسب:</span>
            {([
              { key: 'number', label: 'رقم السورة' },
              { key: 'verses', label: 'الآيات' },
              { key: 'words', label: 'الكلمات' },
              { key: 'chars', label: 'الحروف' },
            ] as const).map((btn) => {
              const active = sortBy === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => handleSortClick(btn.key)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-xs border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#1A5C5C] dark:bg-[#2B7470] text-[#F4F0E7] border-[#1A5C5C] font-bold'
                      : 'bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/50'
                  }`}
                >
                  <span>{btn.label}</span>
                  {active && (
                    <ArrowUpDown className="w-3 h-3" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </ResearchCard>

      {/* Results Table / Cards */}
      {filteredAndSorted.length === 0 ? (
        <ResearchCard padding="lg" className="text-center text-sm text-[#53605E] dark:text-[#B7C1BC]">
          لا توجد سور أولية مطابقة لمعايير التصفية المحددة.
        </ResearchCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredAndSorted.map((item) => (
            <ResearchCard key={item.surahNumber} padding="md" className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="text-xs text-[#7B8885] dark:text-[#8B9B96] font-sans-arabic flex items-center gap-1.5">
                      <span className="font-mono tabular-nums font-bold text-[#1A5C5C] dark:text-[#79A9A0]">
                        سورة #{item.surahNumber}
                      </span>
                      <span className="text-[#B8935F]">·</span>
                      <span>{item.bounds.isMeccan ? 'مكية' : 'مدنية'}</span>
                    </div>
                    <h3 className="text-lg font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
                      {formatSurahName(item.bounds.surahName)}
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-[4px] bg-[#F7F2E8] dark:bg-[#262118] text-[#8C6B37] dark:text-[#C5A16A] border border-[#B8935F]/30 shrink-0">
                    أولي #{item.surahNumber}
                  </span>
                </div>

                <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC] mb-3">
                  {item.reasonText}
                </p>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-[6px] bg-[#F1ECE0]/70 dark:bg-[#121C1B] border border-[#DED8C9]/70 dark:border-[#33433F]/70 text-center">
                  <div>
                    <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">الآيات</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7]">
                      {item.bounds.totalVerses.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">الكلمات</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#1A5C5C] dark:text-[#79A9A0]">
                      {item.bounds.totalWords.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#7B8885] dark:text-[#8B9B96]">الحروف</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-[#8C6B37] dark:text-[#C5A16A]">
                      {item.bounds.totalChars.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DED8C9]/60 dark:border-[#33433F]/60 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenInReader(item.surahNumber, 1)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] bg-[#1A5C5C]/10 hover:bg-[#1A5C5C]/20 text-[#1A5C5C] dark:text-[#79A9A0] border border-[#1A5C5C]/20 font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>فتح في المصحف</span>
                </button>

                {onInspectSurah && (
                  <button
                    type="button"
                    onClick={() => onInspectSurah(item.surahNumber)}
                    className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:border-[#1A5C5C]/50 cursor-pointer transition-colors"
                  >
                    فحص آياتها الأولية
                  </button>
                )}
              </div>
            </ResearchCard>
          ))}
        </div>
      )}
    </div>
  );
};
