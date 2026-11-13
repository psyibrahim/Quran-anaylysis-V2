import React, { useState, useEffect } from 'react';
import { QuranSurahCorpus } from '../../types';
import { 
  MutashabihatGroup, 
  QuranLocation, 
  SimilarityCategory, 
  SIMILARITY_CATEGORY_LABELS,
  ColorPaletteItem,
  WordHighlightRange
} from '../../types/mutashabihat';
import { createQuranLocation } from '../../utils/mutashabihatEngine';
import { 
  loadColorPalette, 
  saveColorPalette, 
  addColorPaletteItem, 
  updateColorPaletteItem, 
  deleteColorPaletteItem 
} from '../../utils/mutashabihatStorage';
import { ColorPaletteManager } from './ColorPaletteManager';
import { QuranVerseColorWorkbench } from './QuranVerseColorWorkbench';
import { 
  X, 
  Plus, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  Check, 
  AlertCircle, 
  BookOpen, 
  Palette, 
  Layers, 
  FileText, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft,
  Eye
} from 'lucide-react';
import { formatSurahName } from '../../utils/arabic';
import { resolveColorItem, getRgbaFromHex } from '../../utils/mutashabihatColorEngine';

interface MutashabihatGroupEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  corpus: QuranSurahCorpus[];
  groupToEdit?: MutashabihatGroup | null;
  onSave: (group: MutashabihatGroup) => void;
  onDelete?: (groupId: string) => void;
}

type StepKey = 'info' | 'locations' | 'coloring' | 'review';

export const MutashabihatGroupEditorModal: React.FC<MutashabihatGroupEditorModalProps> = ({
  isOpen,
  onClose,
  corpus,
  groupToEdit,
  onSave,
  onDelete
}) => {
  // Current active wizard step
  const [activeStep, setActiveStep] = useState<StepKey>('info');

  // Step 1: Info State
  const [title, setTitle] = useState(groupToEdit?.title || '');
  const [commonPhrase, setCommonPhrase] = useState(groupToEdit?.commonPhrase || '');
  const [category, setCategory] = useState<SimilarityCategory>(groupToEdit?.category || 'unclassified');
  const [customCategoryName, setCustomCategoryName] = useState(groupToEdit?.customCategoryName || '');
  const [description, setDescription] = useState(groupToEdit?.description || '');
  const [differencesSummary, setDifferencesSummary] = useState(groupToEdit?.differencesSummary || '');

  // Step 2: Locations State
  interface EditableLocation {
    surahNumber: number;
    verseNumber: number;
    note: string;
    textUthmani: string;
    juz: number;
    hizb: number;
    page: number;
    ranges: WordHighlightRange[];
  }

  const [locations, setLocations] = useState<EditableLocation[]>(() => {
    if (groupToEdit && groupToEdit.occurrences.length > 0) {
      return groupToEdit.occurrences.map(o => ({
        surahNumber: o.surahNumber,
        verseNumber: o.verseNumber,
        note: o.notes || '',
        textUthmani: o.textUthmani,
        juz: o.juz,
        hizb: o.hizb,
        page: o.page,
        ranges: o.ranges || []
      }));
    }
    // Default initial location: Al-Baqarah 61
    const defaultSurah = corpus.find(s => s.number === 2) || corpus[0];
    const defaultAyah = defaultSurah?.ayahs[60] || defaultSurah?.ayahs[0];
    return [
      {
        surahNumber: 2,
        verseNumber: 61,
        note: '',
        textUthmani: defaultAyah?.textUthmani || '',
        juz: 1,
        hizb: 2,
        page: 9,
        ranges: []
      }
    ];
  });

  // Step 3: Coloring State
  const [activeLocationIndex, setActiveLocationIndex] = useState<number>(0);
  const [palette, setPalette] = useState<ColorPaletteItem[]>(() => loadColorPalette());
  const [selectedColorId, setSelectedColorId] = useState<string | null>(() => palette[0]?.id || null);

  const [errorMessage, setErrorMessage] = useState('');
  const [autoSaveNotification, setAutoSaveNotification] = useState(false);

  // Sync palette from storage
  const reloadPalette = () => {
    const updated = loadColorPalette();
    setPalette(updated);
    if (!selectedColorId && updated.length > 0) {
      setSelectedColorId(updated[0].id);
    }
  };

  // Helper to resolve Uthmani text when changing surah or verse
  const updateLocationSurahVerse = (index: number, surahNumber: number, verseNumber: number) => {
    const surah = corpus.find(s => s.number === surahNumber);
    if (!surah) return;
    const clampedVerse = Math.max(1, Math.min(verseNumber, surah.ayahs.length));
    const ayah = surah.ayahs.find(a => a.numberInSurah === clampedVerse);

    setLocations(prev => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        surahNumber,
        verseNumber: clampedVerse,
        textUthmani: ayah?.textUthmani || '',
        juz: ayah?.juz || 1,
        hizb: ayah?.hizb || 1,
        page: ayah?.page || 1
      };
      return next;
    });
  };

  if (!isOpen) return null;

  // Add new location
  const handleAddLocation = () => {
    const last = locations[locations.length - 1];
    const newSurahNum = last ? last.surahNumber : 2;
    const newVerseNum = last ? Math.min(last.verseNumber + 1, 286) : 1;
    const surah = corpus.find(s => s.number === newSurahNum) || corpus[0];
    const ayah = surah.ayahs.find(a => a.numberInSurah === newVerseNum) || surah.ayahs[0];

    const newLoc: EditableLocation = {
      surahNumber: newSurahNum,
      verseNumber: newVerseNum,
      note: '',
      textUthmani: ayah?.textUthmani || '',
      juz: ayah?.juz || 1,
      hizb: ayah?.hizb || 1,
      page: ayah?.page || 1,
      ranges: []
    };

    setLocations(prev => [...prev, newLoc]);
    setActiveLocationIndex(locations.length);
  };

  // Remove location
  const handleRemoveLocation = (index: number) => {
    if (locations.length <= 1) {
      setErrorMessage('يجب أن تحتوي المجموعة على موضع واحد على الأقل');
      return;
    }
    setLocations(prev => prev.filter((_, i) => i !== index));
    if (activeLocationIndex >= index && activeLocationIndex > 0) {
      setActiveLocationIndex(activeLocationIndex - 1);
    }
    setErrorMessage('');
  };

  // Move location up/down
  const handleMoveLocation = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= locations.length) return;

    setLocations(prev => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });

    if (activeLocationIndex === index) {
      setActiveLocationIndex(targetIdx);
    } else if (activeLocationIndex === targetIdx) {
      setActiveLocationIndex(index);
    }
  };

  // Update ranges for active location
  const handleRangesChange = (newRanges: WordHighlightRange[]) => {
    setLocations(prev => {
      const next = [...prev];
      if (next[activeLocationIndex]) {
        next[activeLocationIndex] = {
          ...next[activeLocationIndex],
          ranges: newRanges
        };
      }
      return next;
    });
  };

  // Palette handlers
  const handleAddColor = (item: { name: string; color: string }) => {
    const updated = addColorPaletteItem(item);
    setPalette(updated);
    setSelectedColorId(updated[updated.length - 1]?.id || null);
  };

  const handleUpdateColor = (colorId: string, patch: { name?: string; color?: string }) => {
    const updated = updateColorPaletteItem(colorId, patch);
    setPalette(updated);
  };

  const handleDeleteColor = (colorId: string) => {
    const res = deleteColorPaletteItem(colorId);
    setPalette(res.newPalette);
    if (selectedColorId === colorId) {
      setSelectedColorId(res.newPalette[0]?.id || null);
    }
    // Update local ranges if affected
    setLocations(prev => prev.map(loc => ({
      ...loc,
      ranges: loc.ranges.map(r => r.colorId === colorId ? { ...r, colorId: res.newPalette[0]?.id || 'color_shared' } : r)
    })));
  };

  // Save Group Handler
  const handleSave = () => {
    if (!title.trim()) {
      setErrorMessage('يرجى إدخال عنوان للمجموعة');
      setActiveStep('info');
      return;
    }

    if (locations.length === 0) {
      setErrorMessage('يجب إضافة موضع قرآني واحد على الأقل');
      setActiveStep('locations');
      return;
    }

    // Resolve full QuranLocation objects
    const resolvedLocations: QuranLocation[] = [];
    const surahSet = new Set<number>();

    for (const loc of locations) {
      const surah = corpus.find(s => s.number === loc.surahNumber);
      const ayah = surah?.ayahs.find(a => a.numberInSurah === loc.verseNumber);

      if (!surah || !ayah) {
        setErrorMessage(`تعذر العثور على سورة رقم ${loc.surahNumber} آية ${loc.verseNumber} في المتن القرآني`);
        return;
      }

      resolvedLocations.push({
        surahNumber: loc.surahNumber,
        surahName: surah.name,
        verseNumber: loc.verseNumber,
        juz: ayah.juz,
        hizb: ayah.hizb,
        page: ayah.page,
        textUthmani: ayah.textUthmani,
        notes: loc.note.trim() || undefined,
        ranges: loc.ranges || []
      });
      surahSet.add(loc.surahNumber);
    }

    const savedGroup: MutashabihatGroup = {
      id: groupToEdit ? groupToEdit.id : `user_${Date.now()}`,
      title: title.trim(),
      commonPhrase: commonPhrase.trim() || title.trim(),
      category,
      customCategoryName: category === 'unclassified' ? customCategoryName.trim() : undefined,
      source: 'user',
      isApproved: true,
      description: description.trim() || undefined,
      differencesSummary: differencesSummary.trim() || undefined,
      occurrences: resolvedLocations,
      surahs: Array.from(surahSet).sort((a, b) => a - b),
      createdAt: groupToEdit ? groupToEdit.createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    onSave(savedGroup);
    onClose();
  };

  const stepsList: Array<{ key: StepKey; label: string; number: number }> = [
    { key: 'info', label: '1. معلومات المجموعة', number: 1 },
    { key: 'locations', label: '2. المواضع القرآنية', number: 2 },
    { key: 'coloring', label: '3. التلوين والتحليل', number: 3 },
    { key: 'review', label: '4. المراجعة والحفظ', number: 4 }
  ];

  const currentLoc = locations[activeLocationIndex] || locations[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs font-sans-arabic">
      <div className="w-full max-w-3xl lg:max-w-4xl max-h-[85vh] bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] shadow-2xl flex flex-col overflow-hidden my-auto animate-in fade-in duration-150">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-2.5 sm:px-5 sm:py-3 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
              <span className="p-1 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#C5A16A]">
                <Layers className="w-4 h-4" />
              </span>
              <span>{groupToEdit ? 'تعديل وتلوين مجموعة المتشابهات' : 'إنشاء وتلوين مجموعة متشابهات جديدة'}</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-[#53605E] dark:text-[#B7C1BC] mt-0.5">
              مختبر التلوين اليدوي: تحديد الكلمات والمقاطع القرآنية بدقة وإبراز أوجه الاختلاف والتشابه
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[6px] text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
            title="إغلاق النافذة"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* 4-Step Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-[#DED8C9] dark:border-[#33433F] bg-[#F1ECE0] dark:bg-[#121C1B] text-xs shrink-0">
          {stepsList.map(step => (
            <button
              key={step.key}
              type="button"
              onClick={() => setActiveStep(step.key)}
              className={`py-2 px-1.5 font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 text-center truncate ${
                activeStep === step.key
                  ? 'border-[#1A5C5C] dark:border-[#C5A16A] text-[#1A5C5C] dark:text-[#C5A16A] bg-[#FBF9F2] dark:bg-[#172322]'
                  : 'border-transparent text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
              }`}
            >
              <span className="hidden sm:inline">{step.label}</span>
              <span className="sm:hidden">{step.number}</span>
            </button>
          ))}
        </div>

        {/* Modal Body: Internal scrolling container strictly contained */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 md:p-5 space-y-3">
          {errorMessage && (
            <div className="p-2.5 rounded-[6px] bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* STEP 1: GROUP INFO */}
          {activeStep === 'info' && (
            <div className="space-y-2.5 sm:space-y-3 max-w-2xl mx-auto">
              <div className="p-2.5 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                💡 <span className="font-bold">ملاحظة منهجية:</span> كل الحقول هنا اختيارية عدا العنوان، ويمكنك ترك الوصف أو التصنيف فارغاً أو اختيار «غير مصنف».
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                  عنوان المجموعة *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => { setTitle(e.target.value); setErrorMessage(''); }}
                  placeholder="مثال: قتل الأنبياء: بغير الحق أم بغير حق"
                  className="w-full px-3 py-1.5 text-xs sm:text-sm rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] focus:ring-1 focus:ring-[#1A5C5C] dark:focus:ring-[#C5A16A] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                    تصنيف نوع التشابه (اختياري)
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SimilarityCategory)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] focus:ring-1 focus:ring-[#1A5C5C] dark:focus:ring-[#C5A16A] outline-none cursor-pointer"
                  >
                    {Object.entries(SIMILARITY_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>

                {category === 'unclassified' && (
                  <div>
                    <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                      اسم تصنيف يدوي (اختياري)
                    </label>
                    <input
                      type="text"
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      placeholder="مثال: تشابه قصصي / حوار موسى وفرعون"
                      className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                  العبارة المشتركة أو الكلمة الجامعة (اختياري)
                </label>
                <input
                  type="text"
                  value={commonPhrase}
                  onChange={(e) => setCommonPhrase(e.target.value)}
                  placeholder="مثال: ويقتلون النبيين بغير"
                  className="w-full px-3 py-1.5 text-xs font-quran rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                  وصف عام للمجموعة (اختياري)
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="مثال: دراسة مقارنة بين صيغ القتل بالحق وبغير حق في سورتي البقرة وآل عمران..."
                  rows={2}
                  className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7] mb-0.5">
                  ملخص الفروق أو ضابط الحفظ (اختياري)
                </label>
                <textarea
                  value={differencesSummary}
                  onChange={(e) => setDifferencesSummary(e.target.value)}
                  placeholder="مثال: في البقرة جاءت معرفة «الحق»، وفي آل عمران منكرة «بغير حق»..."
                  rows={2}
                  className="w-full px-2.5 py-1.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
                />
              </div>
            </div>
          )}

          {/* STEP 2: LOCATIONS MANAGEMENT */}
          {activeStep === 'locations' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#DED8C9] dark:border-[#33433F]">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    المواضع القرآنية ({locations.length})
                  </h4>
                  <p className="text-[10px] sm:text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                    أضف المواضع التي ترغب بمقارنتها وتلوينها. يمكنك إضافة موضع واحد كمسودة، أو موضعين فأكثر للمقارنة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddLocation}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134646] dark:bg-[#2B7470] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة موضع</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {locations.map((loc, idx) => {
                  const surah = corpus.find(s => s.number === loc.surahNumber);
                  const totalAyahs = surah?.ayahs.length || 286;

                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-[4px] bg-[#1A5C5C]/15 dark:bg-[#2B7470]/25 text-[#1A5C5C] dark:text-[#C5A16A] flex items-center justify-center text-[11px] font-bold font-mono">
                            {idx + 1}
                          </span>

                          {/* Surah Selector */}
                          <select
                            value={loc.surahNumber}
                            onChange={(e) => updateLocationSurahVerse(idx, Number(e.target.value), 1)}
                            className="px-2 py-1 text-xs font-bold rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] cursor-pointer"
                          >
                            {corpus.map(s => (
                              <option key={s.number} value={s.number}>
                                {s.number}. {formatSurahName(s.name)} ({s.ayahs.length} آية)
                              </option>
                            ))}
                          </select>

                          {/* Verse Selector */}
                          <div className="flex items-center gap-1 text-xs">
                            <span className="text-[#53605E] dark:text-[#B7C1BC] font-bold text-[11px]">الآية:</span>
                            <input
                              type="number"
                              min={1}
                              max={totalAyahs}
                              value={loc.verseNumber}
                              onChange={(e) => updateLocationSurahVerse(idx, loc.surahNumber, Number(e.target.value))}
                              className="w-14 px-1.5 py-0.5 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7] text-center font-mono font-bold"
                            />
                            <span className="text-[#7B8885] dark:text-[#8B9B96] text-[10px]">من {totalAyahs}</span>
                          </div>
                        </div>

                        {/* Order & Delete buttons */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveLocation(idx, 'up')}
                            disabled={idx === 0}
                            className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7] disabled:opacity-30 cursor-pointer"
                            title="تحريك لأعلى"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLocation(idx, 'down')}
                            disabled={idx === locations.length - 1}
                            className="p-1 rounded text-[#7B8885] hover:text-[#0F1419] dark:text-[#8B9B96] dark:hover:text-[#F4F0E7] disabled:opacity-30 cursor-pointer"
                            title="تحريك لأسفل"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {locations.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLocation(idx)}
                              className="p-1 text-[#7B8885] hover:text-rose-500 cursor-pointer mr-0.5"
                              title="حذف هذا الموضع"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Verse Text Preview */}
                      <div className="p-2.5 rounded-[6px] bg-[#FAF8F2] dark:bg-[#101A19] border border-[#DED8C9] dark:border-[#2A3B37] font-quran text-[#0F1419] dark:text-[#F4F0E7] text-xs sm:text-sm leading-relaxed max-h-24 overflow-y-auto">
                        « {loc.textUthmani} »
                      </div>

                      {/* Note for this location */}
                      <div>
                        <input
                          type="text"
                          value={loc.note}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLocations(prev => {
                              const next = [...prev];
                              next[idx] = { ...next[idx], note: val };
                              return next;
                            });
                          }}
                          placeholder="ملاحظة خاصة بهذا الموضع (اختياري)..."
                          className="w-full px-2.5 py-1 text-xs rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#FBF9F2] dark:bg-[#172322] text-[#0F1419] dark:text-[#F4F0E7]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: INTERACTIVE COLORING WORKBENCH */}
          {activeStep === 'coloring' && (
            <div className="space-y-2.5">
              {/* Location Switcher Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#DED8C9] dark:border-[#33433F]">
                <span className="text-[11px] font-bold text-[#53605E] dark:text-[#B7C1BC] shrink-0">الموضع الحالي للتلوين:</span>
                {locations.map((loc, idx) => {
                  const surah = corpus.find(s => s.number === loc.surahNumber);
                  const isCurrent = activeLocationIndex === idx;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveLocationIndex(idx)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                        isCurrent
                          ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] shadow-xs'
                          : 'bg-[#F1ECE0] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#DED8C9] dark:hover:bg-[#1A2625]'
                      }`}
                    >
                      <span>{idx + 1}. {formatSurahName(surah?.name || '')} ({loc.verseNumber})</span>
                      {loc.ranges && loc.ranges.length > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Color Palette Manager in Compact Mode */}
              <ColorPaletteManager
                palette={palette}
                selectedColorId={selectedColorId}
                onSelectColor={(id) => setSelectedColorId(id)}
                onAddColor={handleAddColor}
                onUpdateColor={handleUpdateColor}
                onDeleteColor={handleDeleteColor}
                compact={true}
              />

              {/* Interactive Verse Canvas in Compact Mode */}
              {currentLoc && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F1419] dark:text-[#F4F0E7]">
                    <span>
                      {formatSurahName(corpus.find(s => s.number === currentLoc.surahNumber)?.name || '')} — الآية {currentLoc.verseNumber}
                    </span>
                    <span className="text-[#53605E] dark:text-[#B7C1BC] text-[11px] font-mono">
                      {currentLoc.ranges?.length || 0} مقاطع ملونة
                    </span>
                  </div>

                  <QuranVerseColorWorkbench
                    textUthmani={currentLoc.textUthmani}
                    ranges={currentLoc.ranges || []}
                    palette={palette}
                    selectedColorId={selectedColorId}
                    onRangesChange={handleRangesChange}
                    onSelectColor={(id) => setSelectedColorId(id)}
                    compact={true}
                  />
                </div>
              )}
            </div>
          )}

          {/* STEP 4: REVIEW & SAVE */}
          {activeStep === 'review' && (
            <div className="space-y-3">
              <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
                <h4 className="font-bold text-xs sm:text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                  {title || 'مجموعة بدون عنوان'}
                </h4>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                  <span className="px-2 py-0.5 rounded-[4px] font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#2B7470]/20 dark:text-[#C5A16A]">
                    {SIMILARITY_CATEGORY_LABELS[category]}
                  </span>
                  {customCategoryName && (
                    <span>({customCategoryName})</span>
                  )}
                  <span>· {locations.length} مواضع قرآنية</span>
                </div>
              </div>

              {/* Color Legend for this group */}
              <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-[#FBF9F2] dark:bg-[#172322] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] text-xs">
                <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-[11px]">مفتاح الألوان:</span>
                {palette.map((colorItem) => (
                  <div key={colorItem.id} className="flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] text-[11px]">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: colorItem.color }} />
                    <span className="text-[#0F1419] dark:text-[#F4F0E7] font-medium">{colorItem.name}</span>
                  </div>
                ))}
              </div>

              {/* Side by side or stacked view of all locations */}
              <div className="space-y-2.5">
                {locations.map((loc, idx) => {
                  const surah = corpus.find(s => s.number === loc.surahNumber);
                  return (
                    <div key={idx} className="p-3 rounded-[6px] bg-[#FBF9F2] dark:bg-[#172322] border border-[#DED8C9] dark:border-[#33433F] space-y-1.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-[#DED8C9] dark:border-[#33433F] text-xs">
                        <span className="font-bold text-[#1A5C5C] dark:text-[#C5A16A]">
                          {idx + 1}. {formatSurahName(surah?.name || '')} · الآية {loc.verseNumber} (جزء {loc.juz})
                        </span>
                        <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px]">
                          {loc.ranges?.length || 0} تلوينات
                        </span>
                      </div>

                      {/* Read-only color display */}
                      <QuranVerseColorWorkbench
                        textUthmani={loc.textUthmani}
                        ranges={loc.ranges || []}
                        palette={palette}
                        selectedColorId={selectedColorId}
                        onRangesChange={() => {}}
                        onSelectColor={() => {}}
                        readOnly={true}
                        compact={true}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls: Always visible, firmly pinned */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-t border-[#DED8C9] dark:border-[#33433F] flex items-center justify-between bg-[#FBF9F2] dark:bg-[#172322] shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2625] transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            {groupToEdit && onDelete && groupToEdit.source === 'user' && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('هل أنت متأكد من رغبتك بحذف هذه المجموعة بالكامل؟')) {
                    onDelete(groupToEdit.id);
                    onClose();
                  }
                }}
                className="px-3 py-1.5 rounded-[6px] text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                حذف المجموعة
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {activeStep !== 'info' && (
              <button
                type="button"
                onClick={() => {
                  if (activeStep === 'locations') setActiveStep('info');
                  else if (activeStep === 'coloring') setActiveStep('locations');
                  else if (activeStep === 'review') setActiveStep('coloring');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#1A2625] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>السابق</span>
              </button>
            )}

            {activeStep !== 'review' ? (
              <button
                type="button"
                onClick={() => {
                  if (activeStep === 'info') setActiveStep('locations');
                  else if (activeStep === 'locations') setActiveStep('coloring');
                  else if (activeStep === 'coloring') setActiveStep('review');
                }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#134646] dark:bg-[#2B7470] transition-colors cursor-pointer"
              >
                <span>التالي</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-1.5 rounded-[6px] text-xs font-bold bg-emerald-700 text-[#F4F0E7] hover:bg-emerald-800 dark:bg-emerald-600 transition-colors cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>حفظ المجموعة</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
