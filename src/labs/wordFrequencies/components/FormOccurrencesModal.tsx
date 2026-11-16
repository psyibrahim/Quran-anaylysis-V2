import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Modal } from '../../../components/overlay/Modal';
import { tokenizeAyah } from '../../../search/tokenizer';
import { getRawCorpusForRiwayah } from '../corpusLoader';
import { Riwayah, WordOccurrence } from '../types';

export interface FormOccurrencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  occurrences: readonly WordOccurrence[];
  riwayah: Riwayah;
  surahNamesMap: ReadonlyMap<number, string>;
}

interface GroupedAyahOccurrences {
  key: string;
  surah: number;
  ayah: number;
  wordIndices: Set<number>;
  matchCount: number;
}

const MODAL_PAGE_SIZE = 30;

function renderHighlightedAyah(
  ayahText: string,
  surah: number,
  ayah: number,
  wordIndices: ReadonlySet<number>
): React.ReactNode {
  if (!ayahText) return null;
  const tokens = tokenizeAyah(ayahText, surah, ayah);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.startOffset > cursor) {
      parts.push(ayahText.slice(cursor, tok.startOffset));
    }
    const slice = ayahText.slice(tok.startOffset, tok.endOffset);
    if (tok.wordIndex !== null && wordIndices.has(tok.wordIndex)) {
      parts.push(
        <mark
          key={`${surah}:${ayah}:${i}`}
          className="px-1 py-0.5 rounded-[4px] bg-[#E8F1EF] text-[#1A5C5C] dark:bg-[#183130] dark:text-[#C5A16A] border border-[#1A5C5C]/25 dark:border-[#C5A16A]/35"
        >
          {slice}
        </mark>
      );
    } else {
      parts.push(slice);
    }
    cursor = tok.endOffset;
  }

  if (cursor < ayahText.length) {
    parts.push(ayahText.slice(cursor));
  }

  return parts;
}

export const FormOccurrencesModal: React.FC<FormOccurrencesModalProps> = ({
  isOpen,
  onClose,
  title,
  occurrences,
  riwayah,
  surahNamesMap,
}) => {
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setPage(1);
    }
  }, [isOpen, title, occurrences]);

  const ayahLookup = useMemo(() => {
    const map = new Map<string, { surahName?: string; textUthmani: string }>();
    if (!isOpen) return map;
    const rawSurahs = getRawCorpusForRiwayah(riwayah);
    for (const s of rawSurahs) {
      for (const a of s.ayahs) {
        map.set(`${s.number}:${a.numberInSurah}`, {
          surahName: s.name,
          textUthmani: a.textUthmani,
        });
      }
    }
    return map;
  }, [isOpen, riwayah]);

  const groupedAyahs: readonly GroupedAyahOccurrences[] = useMemo(() => {
    const groups = new Map<string, GroupedAyahOccurrences>();
    for (const occ of occurrences) {
      const key = `${occ.surah}:${occ.ayah}`;
      let entry = groups.get(key);
      if (!entry) {
        entry = {
          key,
          surah: occ.surah,
          ayah: occ.ayah,
          wordIndices: new Set<number>(),
          matchCount: 0,
        };
        groups.set(key, entry);
      }
      if (!entry.wordIndices.has(occ.wordIndex)) {
        entry.wordIndices.add(occ.wordIndex);
        entry.matchCount += 1;
      }
    }
    return Array.from(groups.values());
  }, [occurrences]);

  const totalPages = Math.max(1, Math.ceil(groupedAyahs.length / MODAL_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleAyahs = useMemo(() => {
    const start = (safePage - 1) * MODAL_PAGE_SIZE;
    return groupedAyahs.slice(start, start + MODAL_PAGE_SIZE);
  }, [groupedAyahs, safePage]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="3xl"
      ariaLabel={`مواضع ${title} في القرآن الكريم`}
      className="bg-[#F7F4EA] dark:bg-[#101817] border-[#DED8C9] dark:border-[#33433F] text-[#0F1419] dark:text-[#F4F0E7]"
    >
      {/* رأس النافذة */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="min-w-0 flex items-baseline gap-3 flex-wrap">
          <h2 className="font-quran text-2xl text-[#0F1419] dark:text-[#F4F0E7] truncate">
            {title}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
            {occurrences.length.toLocaleString('en-US')} موضع
            <span className="text-[#B8935F] mx-1.5" aria-hidden="true">·</span>
            {groupedAyahs.length.toLocaleString('en-US')} آية
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة المواضع"
          className="p-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9]/50 dark:hover:bg-[#23302D] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* قائمة الآيات */}
      <div
        className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3"
        data-testid="form-occurrences-modal-body"
      >
        {visibleAyahs.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#53605E] dark:text-[#B7C1BC]">
            لا توجد مواضع متاحة لهذه الصيغة.
          </div>
        ) : (
          visibleAyahs.map(item => {
            const ayahData = ayahLookup.get(item.key);
            const resolvedSurahName =
              surahNamesMap.get(item.surah) || ayahData?.surahName || `سورة ${item.surah}`;

            return (
              <article
                key={item.key}
                className="rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#53605E] dark:text-[#B7C1BC] border-b border-[#E8E2D6] dark:border-[#23302D] pb-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                      {resolvedSurahName}
                    </span>
                    <span className="text-[#B8935F]" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      الآية {item.ayah.toLocaleString('en-US')}
                    </span>
                  </div>
                  {item.matchCount > 1 && (
                    <span className="font-mono tabular-nums text-[11px] text-[#7B8885] dark:text-[#8B9B96]">
                      {item.matchCount} مواضع في الآية
                    </span>
                  )}
                </div>

                <p className="font-quran text-xl leading-[2.2] text-[#0F1419] dark:text-[#F4F0E7] select-text">
                  {ayahData
                    ? renderHighlightedAyah(
                        ayahData.textUthmani,
                        item.surah,
                        item.ayah,
                        item.wordIndices
                      )
                    : 'النص غير متاح'}
                </p>
              </article>
            );
          })
        )}
      </div>

      {/* التذييل والترقيم */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-t border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322]">
        <div className="flex items-center gap-2 text-xs">
          {totalPages > 1 && (
            <>
              <button
                type="button"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                aria-label="الصفحة السابقة"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[#53605E] dark:text-[#B7C1BC]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="p-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] disabled:opacity-40 cursor-pointer"
                aria-label="الصفحة التالية"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-[6px] bg-[#1A5C5C] hover:bg-[#134747] dark:bg-[#2B7470] text-white text-xs font-bold cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </Modal>
  );
};
