import React, { useState, useMemo } from 'react';
import { MutashabihatGroup, QuranLocation } from '../../types/mutashabihat';
import { BookOpen, MapPin, Eye, ExternalLink } from 'lucide-react';
import { formatSurahName } from '../../utils/arabic';

interface MutashabihatQuranMapProps {
  selectedGroup: MutashabihatGroup | null;
  allGroups: MutashabihatGroup[];
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
  onSelectGroup?: (group: MutashabihatGroup) => void;
}

export const MutashabihatQuranMap: React.FC<MutashabihatQuranMapProps> = ({
  selectedGroup,
  allGroups,
  onOpenInReader,
  onSelectGroup
}) => {
  const [mapScope, setMapScope] = useState<'surahs' | 'juz' | 'hizb'>('surahs');
  const [activeCell, setActiveCell] = useState<{ id: number; name: string } | null>(null);

  // Map of surah occurrences
  const surahOccurrencesMap = useMemo(() => {
    const map = new Map<number, QuranLocation[]>();
    const targetGroups = selectedGroup ? [selectedGroup] : allGroups;

    for (const group of targetGroups) {
      for (const loc of group.occurrences) {
        if (!map.has(loc.surahNumber)) {
          map.set(loc.surahNumber, []);
        }
        map.get(loc.surahNumber)!.push(loc);
      }
    }
    return map;
  }, [selectedGroup, allGroups]);

  // Map of Juz occurrences (1 to 30)
  const juzOccurrencesMap = useMemo(() => {
    const map = new Map<number, QuranLocation[]>();
    const targetGroups = selectedGroup ? [selectedGroup] : allGroups;

    for (const group of targetGroups) {
      for (const loc of group.occurrences) {
        if (!map.has(loc.juz)) {
          map.set(loc.juz, []);
        }
        map.get(loc.juz)!.push(loc);
      }
    }
    return map;
  }, [selectedGroup, allGroups]);

  // Map of Hizb occurrences (1 to 60)
  const hizbOccurrencesMap = useMemo(() => {
    const map = new Map<number, QuranLocation[]>();
    const targetGroups = selectedGroup ? [selectedGroup] : allGroups;

    for (const group of targetGroups) {
      for (const loc of group.occurrences) {
        if (!map.has(loc.hizb)) {
          map.set(loc.hizb, []);
        }
        map.get(loc.hizb)!.push(loc);
      }
    }
    return map;
  }, [selectedGroup, allGroups]);

  // Selected cell's occurrences
  const cellOccurrences = useMemo(() => {
    if (!activeCell) return [];
    if (mapScope === 'surahs') {
      return surahOccurrencesMap.get(activeCell.id) || [];
    }
    if (mapScope === 'juz') {
      return juzOccurrencesMap.get(activeCell.id) || [];
    }
    return hizbOccurrencesMap.get(activeCell.id) || [];
  }, [activeCell, mapScope, surahOccurrencesMap, juzOccurrencesMap, hizbOccurrencesMap]);

  return (
    <div className="w-full bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-6 shadow-xs">
      {/* Header and Scope Selector */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-[#DED8C9] dark:border-[#33433F]">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#C5A16A]">
              <MapPin className="w-4 h-4" />
            </span>
            <h3 className="text-base sm:text-lg font-bold text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic">
              خريطة انتشار المواضع المتشابهة في المصحف
            </h3>
          </div>
          <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1">
            {selectedGroup 
              ? `عرض مواضع المجموعة الحالية: «${selectedGroup.title}» (${selectedGroup.occurrences.length} موضع)`
              : `عرض جميع المواضع القرآنية المفهرسة عبر المصحف الشريف`}
          </p>
        </div>

        {/* Scope selector buttons */}
        <div className="flex items-center gap-1 p-1 bg-[#F1ECE0] dark:bg-[#121C1B] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs font-medium">
          <button
            type="button"
            onClick={() => { setMapScope('surahs'); setActiveCell(null); }}
            className={`px-3 py-1.5 rounded-[4px] transition-colors cursor-pointer ${
              mapScope === 'surahs' 
                ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs font-bold' 
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            السور (114)
          </button>
          <button
            type="button"
            onClick={() => { setMapScope('juz'); setActiveCell(null); }}
            className={`px-3 py-1.5 rounded-[4px] transition-colors cursor-pointer ${
              mapScope === 'juz' 
                ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs font-bold' 
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            الأجزاء (30)
          </button>
          <button
            type="button"
            onClick={() => { setMapScope('hizb'); setActiveCell(null); }}
            className={`px-3 py-1.5 rounded-[4px] transition-colors cursor-pointer ${
              mapScope === 'hizb' 
                ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs font-bold' 
                : 'text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7]'
            }`}
          >
            الأحزاب (60)
          </button>
        </div>
      </div>

      {/* Grid Rendering */}
      <div className="mt-4">
        {mapScope === 'surahs' && (
          <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-19 gap-1.5 max-h-[380px] overflow-y-auto p-1">
            {Array.from({ length: 114 }, (_, i) => i + 1).map((sNum) => {
              const occs = surahOccurrencesMap.get(sNum) || [];
              const hasOcc = occs.length > 0;
              const isSelected = activeCell?.id === sNum;

              return (
                <button
                  key={sNum}
                  type="button"
                  onClick={() => setActiveCell({ id: sNum, name: `سورة رقم ${sNum}` })}
                  className={`flex flex-col items-center justify-center p-1.5 rounded-[4px] text-xs transition-all border cursor-pointer ${
                    isSelected
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-2 ring-[#1A5C5C]/30 bg-[#1A5C5C]/15 dark:bg-[#B8935F]/25 text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                      : hasOcc
                      ? 'bg-emerald-500/15 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-900 dark:text-emerald-200 font-bold hover:bg-emerald-500/25'
                      : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2625]'
                  }`}
                  title={`السورة ${sNum}: ${occs.length} موضع`}
                >
                  <span className="text-[10px] opacity-75 font-mono">{sNum}</span>
                  {hasOcc && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 mt-0.5"></span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {mapScope === 'juz' && (
          <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 gap-2 p-1">
            {Array.from({ length: 30 }, (_, i) => i + 1).map((jNum) => {
              const occs = juzOccurrencesMap.get(jNum) || [];
              const hasOcc = occs.length > 0;
              const isSelected = activeCell?.id === jNum;

              return (
                <button
                  key={jNum}
                  type="button"
                  onClick={() => setActiveCell({ id: jNum, name: `الجزء ${jNum}` })}
                  className={`flex flex-col items-center justify-center p-3 rounded-[6px] text-xs transition-all border cursor-pointer ${
                    isSelected
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-2 ring-[#1A5C5C]/30 bg-[#1A5C5C]/15 dark:bg-[#B8935F]/25 text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                      : hasOcc
                      ? 'bg-emerald-500/15 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-900 dark:text-emerald-200 font-bold hover:bg-emerald-500/25'
                      : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2625]'
                  }`}
                >
                  <span className="font-bold">جزء {jNum}</span>
                  <span className="text-[11px] opacity-75 mt-1 font-mono">
                    {occs.length > 0 ? `${occs.length} موضع` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {mapScope === 'hizb' && (
          <div className="grid grid-cols-6 sm:grid-cols-10 md:grid-cols-12 gap-1.5 max-h-[360px] overflow-y-auto p-1">
            {Array.from({ length: 60 }, (_, i) => i + 1).map((hNum) => {
              const occs = hizbOccurrencesMap.get(hNum) || [];
              const hasOcc = occs.length > 0;
              const isSelected = activeCell?.id === hNum;

              return (
                <button
                  key={hNum}
                  type="button"
                  onClick={() => setActiveCell({ id: hNum, name: `الحزب ${hNum}` })}
                  className={`flex flex-col items-center justify-center p-2 rounded-[4px] text-xs transition-all border cursor-pointer ${
                    isSelected
                      ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-2 ring-[#1A5C5C]/30 bg-[#1A5C5C]/15 dark:bg-[#B8935F]/25 text-[#0F1419] dark:text-[#F4F0E7] font-bold'
                      : hasOcc
                      ? 'bg-emerald-500/15 dark:bg-emerald-950/40 border-emerald-600/30 text-emerald-900 dark:text-emerald-200 font-bold hover:bg-emerald-500/25'
                      : 'bg-[#F7F4EA] dark:bg-[#121C1B] border-[#DED8C9] dark:border-[#33433F] text-[#7B8885] dark:text-[#8B9B96] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2625]'
                  }`}
                >
                  <span className="font-bold text-[11px]">حزب {hNum}</span>
                  <span className="text-[10px] opacity-75 mt-0.5 font-mono">
                    {occs.length > 0 ? `${occs.length}` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail panel when a cell is clicked */}
      {activeCell && (
        <div className="mt-4 p-4 rounded-[8px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1A5C5C] dark:bg-[#C5A16A]"></span>
              <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                {activeCell.name}: {cellOccurrences.length} موضع متشابه
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setActiveCell(null)}
              className="text-xs text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] cursor-pointer"
            >
              إغلاق التفصيل
            </button>
          </div>

          {cellOccurrences.length === 0 ? (
            <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] py-2">
              لا توجد مواضع مسجلة ضمن هذه السورة/التقسيم في نطاق التصفية الحالي.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[220px] overflow-y-auto">
              {cellOccurrences.map((loc, idx) => (
                <div 
                  key={`${loc.surahNumber}-${loc.verseNumber}-${idx}`}
                  className="p-3 bg-[#FBF9F2] dark:bg-[#172322] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                        {formatSurahName(loc.surahName)} · الآية {loc.verseNumber}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 text-[#53605E] dark:text-[#B7C1BC]">
                        جزء {loc.juz} · حزب {loc.hizb}
                      </span>
                    </div>
                    <p className="font-arabic font-quran text-sm text-[#0F1419] dark:text-[#F4F0E7] leading-relaxed truncate">
                      {loc.textUthmani}
                    </p>
                  </div>
                  {onOpenInReader && (
                    <button
                      type="button"
                      onClick={() => onOpenInReader(loc.surahNumber, loc.verseNumber)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-[#DED8C9] dark:border-[#33433F] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer shrink-0"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>فتح بالمصحف</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
