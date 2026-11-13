import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useQuranCorpus } from '../../context/QuranCorpusContext';
import { 
  MutashabihatGroup, 
  SimilarityCategory, 
  ReviewStatus, 
  SIMILARITY_CATEGORY_LABELS, 
  REVIEW_STATUS_LABELS, 
  REVIEW_STATUS_COLORS 
} from '../../types/mutashabihat';
import { 
  getCuratedMutashabihatGroups, 
  discoverCorpusMutashabihat 
} from '../../utils/mutashabihatEngine';
import { getSharedSearchEngine, parseSearchQuery } from '../../search';
import { useUnifiedSearchState } from '../../hooks/useUnifiedSearchState';
import { SearchModeControl } from '../search/SearchModeControl';
import { 
  loadUserGroups, 
  saveUserGroup, 
  deleteUserGroup, 
  duplicateUserGroup,
  loadFavorites, 
  toggleFavorite, 
  loadApprovedGroupIds, 
  setGroupApproved, 
  loadReviewRecords,
  exportMutashabihatData,
  importMutashabihatData
} from '../../utils/mutashabihatStorage';
import { MutashabihatComparisonWorkspace } from './MutashabihatComparisonWorkspace';
import { MutashabihatQuranMap } from './MutashabihatQuranMap';
import { MutashabihatReviewTracker } from './MutashabihatReviewTracker';
import { MutashabihatGroupEditorModal } from './MutashabihatGroupEditorModal';
import { 
  Search, 
  Filter, 
  Plus, 
  Sparkles, 
  Star, 
  BookOpen, 
  GitCompare, 
  MapPin, 
  Award, 
  Clock, 
  RotateCcw, 
  Download, 
  Upload, 
  CheckCircle2, 
  Layers, 
  ChevronRight,
  BookmarkCheck,
  AlertCircle,
  Copy,
  Trash2,
  FileEdit,
  Palette,
  X
} from 'lucide-react';
import { formatSurahName } from '../../utils/arabic';

interface MutashabihatLabProps {
  onOpenInReader?: (surahNumber: number, verseNumber?: number) => void;
}

export const MutashabihatLab: React.FC<MutashabihatLabProps> = ({ onOpenInReader }) => {
  const { corpus } = useQuranCorpus();
  const unifiedSearch = useUnifiedSearchState('orthographic');
  const searchEngine = useMemo(() => getSharedSearchEngine(), []);

  // Active sub-tab: 'library' (المسار اليدوي) | 'workspace' (مساحة المقارنة والتلوين) | 'map' (الخريطة) | 'tracker' (سجل الإتقان) | 'discovery' (الاكتشاف الآلي الاختياري)
  const [subTab, setSubTab] = useState<'library' | 'workspace' | 'map' | 'tracker' | 'discovery'>('library');

  // Selected group for comparison & detail view
  const [selectedGroup, setSelectedGroup] = useState<MutashabihatGroup | null>(null);

  // Group creation / editing modal state
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [groupToEdit, setGroupToEdit] = useState<MutashabihatGroup | null>(null);

  // Storage states
  const [userGroups, setUserGroups] = useState<MutashabihatGroup[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [approvedIds, setApprovedIds] = useState<Set<string>>(new Set());
  const [reviewRecords, setReviewRecords] = useState<Record<string, any>>({});

  // Backup Modal state
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Discovery engine state (isolated optional track)
  const [discoveredGroups, setDiscoveredGroups] = useState<MutashabihatGroup[]>([]);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveryStats, setDiscoveryStats] = useState<{ totalIndexedVerses: number; totalCandidatesFound: number } | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SimilarityCategory | 'all'>('all');
  const [surahFilter, setSurahFilter] = useState<number | 'all'>('all');
  const [juzFilter, setJuzFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'user' | 'curated' | 'favorites'>('all');
  const [sortOrder, setSortOrder] = useState<'default' | 'occurrences_desc' | 'title_asc'>('default');

  // Load baseline and user groups on start
  const refreshStorageData = useCallback(() => {
    setUserGroups(loadUserGroups());
    setFavorites(loadFavorites());
    setApprovedIds(loadApprovedGroupIds());
    setReviewRecords(loadReviewRecords());
  }, []);

  useEffect(() => {
    refreshStorageData();
  }, [refreshStorageData]);

  // Curated scholarly baseline groups
  const curatedGroups = useMemo(() => {
    if (!corpus || corpus.length === 0) return [];
    return getCuratedMutashabihatGroups(corpus);
  }, [corpus]);

  // Run discovery on-demand without wiping user data
  const handleRunDiscovery = () => {
    if (!corpus || corpus.length === 0) return;
    setIsDiscovering(true);
    setTimeout(() => {
      const disc = discoverCorpusMutashabihat(corpus, 4, 7, 30);
      setDiscoveredGroups(disc.groups);
      setDiscoveryStats({
        totalIndexedVerses: disc.totalIndexedVerses,
        totalCandidatesFound: disc.totalCandidatesFound
      });
      setIsDiscovering(false);
    }, 100);
  };

  // Combine manual user groups and curated baseline (without auto-mixing engine candidates into manual library)
  const manualAndCuratedGroups = useMemo(() => {
    const list: MutashabihatGroup[] = [];
    const addedIds = new Set<string>();

    // 1. User manual groups take first priority
    for (const g of userGroups) {
      list.push({
        ...g,
        isFavorite: favorites.has(g.id),
        isApproved: true
      });
      addedIds.add(g.id);
    }

    // 2. Curated baseline groups
    for (const g of curatedGroups) {
      if (!addedIds.has(g.id)) {
        list.push({
          ...g,
          isFavorite: favorites.has(g.id),
          isApproved: true
        });
        addedIds.add(g.id);
      }
    }

    return list;
  }, [userGroups, curatedGroups, favorites]);

  // Set default selected group if none selected
  useEffect(() => {
    if (!selectedGroup && manualAndCuratedGroups.length > 0) {
      setSelectedGroup(manualAndCuratedGroups[0]);
    }
  }, [manualAndCuratedGroups, selectedGroup]);

  const parsedSearchQuery = useMemo(() => parseSearchQuery(searchQuery), [searchQuery]);

  // Filtered & Sorted groups for library
  const filteredGroups = useMemo(() => {
    const query = searchQuery.trim();

    let groups = manualAndCuratedGroups;

    // Search query filter (Unified Two-Mode Quranic Search Engine)
    if (query) {
      if (parsedSearchQuery.kind === 'invalid') {
        return [];
      }
      const verseOpts = {
        mode: unifiedSearch.searchMode,
        orthographicRules: unifiedSearch.orthographicRules,
        mushafRasmRules: unifiedSearch.mushafRasmRules,
      };
      const metaOpts = {
        mode: 'orthographic' as const,
        orthographicRules: unifiedSearch.orthographicRules,
      };

      groups = groups.filter(g => {
        const matchTitle = searchEngine.isTextMatch(g.title, query, metaOpts);
        const matchPhrase = searchEngine.isTextMatch(g.commonPhrase, query, verseOpts);
        const matchDesc = g.description ? searchEngine.isTextMatch(g.description, query, metaOpts) : false;
        const matchSurah = g.occurrences.some(o => searchEngine.isTextMatch(o.surahName, query, metaOpts));
        const matchAyahText = g.occurrences.some(o => searchEngine.isTextMatch(o.textUthmani, query, verseOpts));
        return matchTitle || matchPhrase || matchDesc || matchSurah || matchAyahText;
      });
    }

    return groups.filter(g => {
      // Category filter
      if (categoryFilter !== 'all' && g.category !== categoryFilter) {
        return false;
      }

      // Surah filter
      if (surahFilter !== 'all' && !g.surahs.includes(surahFilter)) {
        return false;
      }

      // Juz filter
      if (juzFilter !== 'all' && !g.occurrences.some(o => o.juz === juzFilter)) {
        return false;
      }

      // Review status filter
      if (statusFilter !== 'all') {
        const status = reviewRecords[g.id]?.status || 'not_started';
        if (status !== statusFilter) return false;
      }

      // Source filter
      if (sourceFilter === 'user' && g.source !== 'user') return false;
      if (sourceFilter === 'curated' && g.source === 'user') return false;
      if (sourceFilter === 'favorites' && !g.isFavorite) return false;

      return true;
    }).sort((a, b) => {
      if (sortOrder === 'occurrences_desc') {
        return b.occurrences.length - a.occurrences.length;
      }
      if (sortOrder === 'title_asc') {
        return a.title.localeCompare(b.title, 'ar');
      }
      return 0;
    });
  }, [manualAndCuratedGroups, searchQuery, unifiedSearch.searchMode, unifiedSearch.orthographicRules, unifiedSearch.mushafRasmRules, searchEngine, categoryFilter, surahFilter, juzFilter, statusFilter, sourceFilter, sortOrder, reviewRecords]);

  // Summary statistics
  const overviewStats = useMemo(() => {
    let manualCount = userGroups.length;
    let curatedCount = curatedGroups.length;
    let totalOccurrences = 0;
    let masteredCount = 0;
    let inProgressCount = 0;
    let needsReinforceCount = 0;
    let notStartedCount = 0;

    for (const g of manualAndCuratedGroups) {
      totalOccurrences += g.occurrences.length;

      const st = reviewRecords[g.id]?.status || 'not_started';
      if (st === 'mastered') masteredCount++;
      else if (st === 'in_progress') inProgressCount++;
      else if (st === 'needs_reinforcement') needsReinforceCount++;
      else notStartedCount++;
    }

    return {
      totalGroups: manualAndCuratedGroups.length,
      manualCount,
      curatedCount,
      totalOccurrences,
      masteredCount,
      inProgressCount,
      needsReinforceCount,
      notStartedCount
    };
  }, [manualAndCuratedGroups, userGroups, curatedGroups, reviewRecords]);

  // Toggle favorite
  const handleToggleFavorite = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFavorite(groupId);
    refreshStorageData();
  };

  const handleOpenWorkspace = (group: MutashabihatGroup) => {
    setSelectedGroup(group);
    setSubTab('workspace');
  };

  const handleSaveGroup = (saved: MutashabihatGroup) => {
    saveUserGroup(saved);
    refreshStorageData();
    setSelectedGroup(saved);
  };

  const handleDeleteGroup = (groupId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (window.confirm('هل أنت متأكد من رغبتك بحذف هذه المجموعة؟')) {
      deleteUserGroup(groupId);
      refreshStorageData();
      if (selectedGroup?.id === groupId) {
        setSelectedGroup(manualAndCuratedGroups[0] || null);
      }
    }
  };

  const handleDuplicateGroup = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const cloned = duplicateUserGroup(groupId);
    if (cloned) {
      refreshStorageData();
      setSelectedGroup(cloned);
    }
  };

  // Adopt a candidate from engine into user library
  const handleAdoptCandidate = (candidate: MutashabihatGroup) => {
    const newGroup: MutashabihatGroup = {
      ...candidate,
      id: `user_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      source: 'user',
      isApproved: true,
      updatedAt: new Date().toISOString()
    };
    saveUserGroup(newGroup);
    refreshStorageData();
    setSelectedGroup(newGroup);
    setSubTab('workspace');
  };

  // Export data handler
  const handleExportData = () => {
    const dataStr = exportMutashabihatData();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quran_mutashabihat_backup_${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Import data handler
  const handleImportSubmit = () => {
    if (!importJsonText.trim()) return;
    const res = importMutashabihatData(importJsonText);
    if (res.success) {
      setBackupMessage({ type: 'success', text: res.message });
      refreshStorageData();
      setTimeout(() => {
        setIsBackupModalOpen(false);
        setBackupMessage(null);
        setImportJsonText('');
      }, 1500);
    } else {
      setBackupMessage({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="w-full space-y-4 font-sans-arabic min-w-0">
      {/* 1. Header & Quick Analytics Dashboard */}
      <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-4 border-b border-[#DED8C9] dark:border-[#33433F]">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 sm:p-2 rounded-[6px] bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#B8935F]/20 dark:text-[#C5A16A]">
                <Palette className="w-5 h-5" />
              </span>
              <h1 className="text-xl font-bold font-heading text-[#0F1419] dark:text-[#F4F0E7]">
                مختبر المتشابهات والتلوين القرآني اليدوي
              </h1>
            </div>
            <p className="text-sm text-[#53605E] dark:text-[#B7C1BC] mt-1 max-w-2xl leading-relaxed">
              تحديد يدوي دقيق لأوجه التشابه والاختلاف، وتلوين حر ومخصص للألفاظ والمقاطع القرآنية في النص العثماني، مع إمكانية المقارنة والتنظيم وتتبع الإتقان.
            </p>
          </div>

          {/* Action buttons: New Manual Group & Backup */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => { setGroupToEdit(null); setEditorModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-sm font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] shadow-2xs cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء وتلوين مجموعة جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => setIsBackupModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-xs font-medium border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#53605E] dark:text-[#B7C1BC] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] transition-colors cursor-pointer"
              title="تصدير واستيراد النسخ الاحتياطية لمجموعاتك وتلويناتك"
            >
              <Download className="w-3.5 h-3.5" />
              <span>النسخ الاحتياطي والتصدير</span>
            </button>
          </div>
        </div>

        {/* 6 Key Performance Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-4">
          <div className="p-2.5 sm:p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC]">المجموعات المعتمدة</span>
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {overviewStats.totalGroups}
            </div>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block mt-0.5">
              ({overviewStats.manualCount} يدوية · {overviewStats.curatedCount} تراثية)
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC]">المواضع المفهرسة</span>
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {overviewStats.totalOccurrences}
            </div>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block mt-0.5">
              موضع قرآني مدرج
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-[6px] bg-emerald-500/10 dark:bg-emerald-950/25 border border-emerald-600/30 dark:border-emerald-700/40">
            <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold">المتقنة (محفوظة)</span>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300 mt-0.5">
              {overviewStats.masteredCount}
            </div>
            <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 block mt-0.5">
              تم تثبيتها بنجاح
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-[6px] bg-amber-500/10 dark:bg-amber-950/25 border border-amber-600/30 dark:border-amber-700/40">
            <span className="text-[11px] text-amber-800 dark:text-amber-300 font-bold">قيد المراجعة</span>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-800 dark:text-amber-300 mt-0.5">
              {overviewStats.inProgressCount}
            </div>
            <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80 block mt-0.5">
              نشطة في جدول الحفظ
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-[6px] bg-rose-500/10 dark:bg-rose-950/25 border border-rose-600/30 dark:border-rose-700/40">
            <span className="text-[11px] text-rose-800 dark:text-rose-300 font-bold">تحتاج تثبيتاً</span>
            <div className="text-lg font-bold font-mono tabular-nums text-rose-800 dark:text-rose-300 mt-0.5">
              {overviewStats.needsReinforceCount}
            </div>
            <span className="text-[10px] text-rose-700/80 dark:text-rose-400/80 block mt-0.5">
              ورد فيها أخطاء
            </span>
          </div>

          <div className="p-2.5 sm:p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F]">
            <span className="text-[11px] font-medium text-[#53605E] dark:text-[#B7C1BC]">لم تبدأ بعد</span>
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F1419] dark:text-[#F4F0E7] mt-0.5">
              {overviewStats.notStartedCount}
            </div>
            <span className="text-[10px] text-[#7B8885] dark:text-[#8B9B96] block mt-0.5">
              في قائمة الانتظار
            </span>
          </div>
        </div>
      </div>

      {/* 2. Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F1ECE0] dark:bg-[#121C1B] rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubTab('library')}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-[4px] text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
            subTab === 'library'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
              : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>المكتبة ومجموعاتي اليدوية ({manualAndCuratedGroups.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('workspace')}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-[4px] text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
            subTab === 'workspace'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
              : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <GitCompare className="w-4 h-4" />
          <span>مساحة المقارنة والتلوين {selectedGroup ? `(«${selectedGroup.title.slice(0, 18)}...»)` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('map')}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-[4px] text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
            subTab === 'map'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
              : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>خريطة المواضع بالمصحف</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('tracker')}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-[4px] text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
            subTab === 'tracker'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
              : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>سجل المراجعة والإتقان</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('discovery')}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-[4px] text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
            subTab === 'discovery'
              ? 'bg-[#1A5C5C] text-[#F4F0E7] dark:bg-[#2B7470] dark:text-[#F4F0E7] shadow-2xs'
              : 'text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7]'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>الاكتشاف الآلي الاختياري</span>
        </button>
      </div>

      {/* 3. Sub-Tab Body */}

      {/* A. LIBRARY TAB (PRIMARY MANUAL WORKSPACE) */}
      {subTab === 'library' && (
        <div className="space-y-3.5">
          {/* Search & Filter Toolbar */}
          <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-3 sm:p-4 shadow-2xs space-y-2.5">
            {/* Search Input */}
            <div className="space-y-1">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[#7B8885] dark:text-[#8B9B96]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بكلمة أو عبارة أو سورة أو عنوان مجموعة (مثلاً: بغير الحق، هدى وبشرى، البقرة)..."
                  className="w-full pr-9 pl-3 py-2 text-sm rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] placeholder:text-[#7B8885] focus:outline-none focus:ring-1 focus:ring-[#1A5C5C]"
                />
              </div>
              {searchQuery.trim() && parsedSearchQuery.kind === 'invalid' && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 font-sans-arabic">
                  {parsedSearchQuery.error}
                </p>
              )}
            </div>

            <SearchModeControl
              compact
              mode={unifiedSearch.searchMode}
              onModeChange={unifiedSearch.setSearchMode}
              rules={unifiedSearch.orthographicRules}
              presets={unifiedSearch.presets}
              activePresetId={unifiedSearch.activePresetId}
              isCustomModified={unifiedSearch.isCustomModified}
              isSettingsOpen={unifiedSearch.isSettingsOpen}
              onToggleSettings={() => unifiedSearch.setIsSettingsOpen(v => !v)}
              onUpdateRule={unifiedSearch.updateRule}
              onApplyPreset={unifiedSearch.applyPreset}
              onSavePreset={unifiedSearch.savePreset}
              onDeletePreset={unifiedSearch.deletePreset}
              onResetDefaults={unifiedSearch.resetDefaultRules}
              mushafRasmRules={unifiedSearch.mushafRasmRules}
              isRasmCustomModified={unifiedSearch.isRasmCustomModified}
              isRasmSettingsOpen={unifiedSearch.isRasmSettingsOpen}
              onToggleRasmSettings={() => unifiedSearch.setIsRasmSettingsOpen(v => !v)}
              onUpdateMushafRasmRule={unifiedSearch.updateMushafRasmRule}
              onResetMushafRasmDefaults={unifiedSearch.resetDefaultMushafRasmRules}
              onInsertRasmChar={(ch) => setSearchQuery(prev => prev + ch)}
            />

            {/* Filters Row */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
              {/* Category */}
              <select
                aria-label="تصفية حسب نوع التشابه"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
              >
                <option value="all">كل أنواع التشابه</option>
                {Object.entries(SIMILARITY_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>

              {/* Surah Filter */}
              <select
                aria-label="تصفية حسب السورة"
                value={surahFilter}
                onChange={(e) => setSurahFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
              >
                <option value="all">كل السور</option>
                {corpus.map(s => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {formatSurahName(s.name)}
                  </option>
                ))}
              </select>

              {/* Juz Filter */}
              <select
                aria-label="تصفية حسب الجزء"
                value={juzFilter}
                onChange={(e) => setJuzFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
              >
                <option value="all">كل الأجزاء</option>
                {Array.from({ length: 30 }, (_, i) => i + 1).map(j => (
                  <option key={j} value={j}>الجزء {j}</option>
                ))}
              </select>

              {/* Review Status Filter */}
              <select
                aria-label="تصفية حسب حالة المراجعة"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] outline-none"
              >
                <option value="all">كل حالات المراجعة</option>
                {Object.entries(REVIEW_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>

              {/* Source Filter: User vs Curated */}
              <select
                aria-label="تصفية حسب المصدر"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-bold outline-none"
              >
                <option value="all">جميع المجموعات ({manualAndCuratedGroups.length})</option>
                <option value="user">مجموعاتي اليدوية ({userGroups.length})</option>
                <option value="curated">المراجع التراثية ({curatedGroups.length})</option>
                <option value="favorites">المفضلة ⭐ ({favorites.size})</option>
              </select>

              {/* Reset filter button */}
              {(searchQuery || categoryFilter !== 'all' || surahFilter !== 'all' || juzFilter !== 'all' || statusFilter !== 'all' || sourceFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                    setSurahFilter('all');
                    setJuzFilter('all');
                    setStatusFilter('all');
                    setSourceFilter('all');
                  }}
                  className="px-2 py-1 text-xs text-rose-700 dark:text-rose-400 hover:underline cursor-pointer mr-auto"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>
          </div>

          {/* Groups Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredGroups.length === 0 ? (
              <div className="col-span-full p-10 text-center bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F]">
                <AlertCircle className="w-9 h-9 mx-auto text-[#7B8885] dark:text-[#8B9B96] mb-2" />
                <h3 className="font-bold text-[#0F1419] dark:text-[#F4F0E7] text-base">
                  لم يتم العثور على أي نتائج مطابقة
                </h3>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1">
                  يمكنك إنشاء مجموعة جديدة وتلوين ألفاظها يدوياً من زر «إنشاء وتلوين مجموعة جديدة».
                </p>
              </div>
            ) : (
              filteredGroups.map(group => {
                const review = reviewRecords[group.id] || { status: 'not_started' as ReviewStatus };
                const isSelected = selectedGroup?.id === group.id;

                // Total colored ranges across this group's occurrences
                const totalRangesCount = group.occurrences.reduce((sum, o) => sum + (o.ranges?.length || 0), 0);

                return (
                  <div
                    key={group.id}
                    onClick={() => handleOpenWorkspace(group)}
                    className={`p-3.5 sm:p-4 rounded-[8px] border transition-colors cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#1A5C5C] dark:border-[#C5A16A] ring-1 ring-[#1A5C5C]/30 bg-[#F1ECE0] dark:bg-[#1A2826] shadow-2xs'
                        : 'bg-[#FBF9F2] dark:bg-[#172322] border-[#DED8C9] dark:border-[#33433F] hover:border-[#1A5C5C]/40 dark:hover:border-[#2B7470]/60 shadow-2xs'
                    }`}
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {group.source === 'user' ? (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] font-bold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-600/30">
                              يدوية ✍️
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] font-medium bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-600/30">
                              تراثية 📜
                            </span>
                          )}

                          <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#B8935F]/20 dark:text-[#C5A16A]">
                            {SIMILARITY_CATEGORY_LABELS[group.category]}
                          </span>

                          <span className={`text-[10px] px-1.5 py-0.5 rounded-[4px] font-bold border ${REVIEW_STATUS_COLORS[review.status]?.bg || ''} ${REVIEW_STATUS_COLORS[review.status]?.text || ''} ${REVIEW_STATUS_COLORS[review.status]?.border || ''}`}>
                            {REVIEW_STATUS_LABELS[review.status]}
                          </span>
                        </div>

                        {/* Favorite button */}
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(group.id, e)}
                          className="p-1 text-[#7B8885] hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                          title={group.isFavorite ? 'إزالة من المفضلة' : 'تثبيت في المفضلة'}
                        >
                          <Star className={`w-4 h-4 ${group.isFavorite ? 'fill-amber-500 text-amber-500' : ''}`} />
                        </button>
                      </div>

                      {/* Title & Common Phrase */}
                      <h3 className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] font-sans-arabic leading-snug line-clamp-1">
                        {group.title}
                      </h3>

                      <p className="mt-1.5 text-xs text-[#0F1419] dark:text-[#F4F0E7] font-quran bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 p-2 rounded-[6px] truncate leading-relaxed">
                        « {group.commonPhrase} »
                      </p>

                      {group.differencesSummary && (
                        <p className="mt-2 text-[11px] text-[#53605E] dark:text-[#B7C1BC] line-clamp-2 leading-relaxed">
                          {group.differencesSummary}
                        </p>
                      )}
                    </div>

                    {/* Bottom Metadata & Group Actions */}
                    <div className="mt-3 pt-2.5 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between text-xs text-[#53605E] dark:text-[#B7C1BC]">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] font-mono tabular-nums">
                          {group.occurrences.length} مواضع
                        </span>
                        {totalRangesCount > 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-[4px] bg-[#B8935F]/15 text-[#8C6B37] dark:text-[#C5A16A] font-medium">
                            {totalRangesCount} تلوينات
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {/* Duplicate Button */}
                        <button
                          type="button"
                          onClick={(e) => handleDuplicateGroup(group.id, e)}
                          className="p-1 rounded-[4px] text-[#53605E] hover:text-[#0F1419] dark:text-[#B7C1BC] dark:hover:text-[#F4F0E7] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                          title="نسخ المجموعة"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>

                        {/* Edit Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGroupToEdit(group);
                            setEditorModalOpen(true);
                          }}
                          className="p-1 rounded-[4px] text-[#53605E] hover:text-[#1A5C5C] dark:hover:text-[#C5A16A] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                          title="تعديل وتلوين المجموعة"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                        </button>

                        {/* Delete Button for user groups */}
                        {group.source === 'user' && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteGroup(group.id, e)}
                            className="p-1 rounded-[4px] text-[#53605E] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                            title="حذف المجموعة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <div className="flex items-center gap-0.5 text-[#1A5C5C] dark:text-[#C5A16A] font-bold mr-1">
                          <span>المقارنة</span>
                          <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* B. WORKSPACE TAB */}
      {subTab === 'workspace' && selectedGroup && (
        <MutashabihatComparisonWorkspace
          group={selectedGroup}
          onOpenInReader={onOpenInReader}
          onEditGroup={(g) => { setGroupToEdit(g); setEditorModalOpen(true); }}
          onStatusChange={() => refreshStorageData()}
        />
      )}

      {/* C. MAP TAB */}
      {subTab === 'map' && (
        <MutashabihatQuranMap
          selectedGroup={selectedGroup}
          allGroups={manualAndCuratedGroups}
          onOpenInReader={onOpenInReader}
          onSelectGroup={(g) => { setSelectedGroup(g); setSubTab('workspace'); }}
        />
      )}

      {/* D. REVIEW TRACKER TAB */}
      {subTab === 'tracker' && (
        <MutashabihatReviewTracker
          groups={manualAndCuratedGroups}
          reviews={reviewRecords}
          onOpenGroup={(g) => { setSelectedGroup(g); setSubTab('workspace'); }}
          onReviewsUpdated={refreshStorageData}
        />
      )}

      {/* E. DISCOVERY TAB (COMPLETELY OPTIONAL TRACK) */}
      {subTab === 'discovery' && (
        <div className="space-y-3.5">
          <div className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <div>
                <h3 className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>محرك الاكتشاف الآلي الاختياري</span>
                </h3>
                <p className="text-xs text-[#53605E] dark:text-[#B7C1BC] mt-1 max-w-xl">
                  أداة اقتراح منفصلة لا تفرض أي نتيجة على مجموعاتك اليدوية. يمكنك تصفح العبارات المقترحة واعتماد ما تراه مناسباً لنقله إلى مكتبتك اليدوية وتلوينه بحرية.
                </p>
              </div>

              <button
                type="button"
                disabled={isDiscovering}
                onClick={handleRunDiscovery}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] shadow-2xs transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`} />
                <span>{isDiscovering ? 'جارٍ الفحص...' : 'فحص نص المصحف لاكتشاف عبارات'}</span>
              </button>
            </div>

            {discoveryStats && (
              <div className="flex items-center gap-4 pt-3 text-xs text-[#53605E] dark:text-[#B7C1BC]">
                <span>تم فحص: {discoveryStats.totalIndexedVerses} آية</span>
                <span>المرشحات المكتشفة: {discoveryStats.totalCandidatesFound}</span>
              </div>
            )}
          </div>

          {/* Discovered Candidates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {discoveredGroups.length === 0 ? (
              <div className="col-span-full p-10 text-center bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] text-[#53605E] dark:text-[#B7C1BC] text-sm">
                اضغط على زر «فحص نص المصحف لاكتشاف عبارات» لتوليد اقتراحات جديدة دون أي تأثير على مكتبتك اليدوية.
              </div>
            ) : (
              discoveredGroups.map((cand) => (
                <div
                  key={cand.id}
                  className="bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#DED8C9]/70 dark:border-[#33433F]/70 text-xs">
                      <span className="text-[10px] px-1.5 py-0.5 rounded-[4px] font-mono bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 text-[#53605E] dark:text-[#B7C1BC]">
                        {SIMILARITY_CATEGORY_LABELS[cand.category]}
                      </span>
                      <span className="text-[#7B8885] dark:text-[#8B9B96] font-mono text-[11px]">
                        {cand.occurrences.length} مواضع
                      </span>
                    </div>

                    <h4 className="font-bold text-sm text-[#0F1419] dark:text-[#F4F0E7]">
                      {cand.title}
                    </h4>
                    <p className="mt-1.5 font-quran text-xs text-[#0F1419] dark:text-[#F4F0E7] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9]/60 dark:border-[#33433F]/60 p-2 rounded-[6px] truncate leading-relaxed">
                      « {cand.commonPhrase} »
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#DED8C9]/70 dark:border-[#33433F]/70 flex items-center justify-between text-xs">
                    <span className="text-[#7B8885] dark:text-[#8B9B96]">مرشح غير معتمد</span>
                    <button
                      type="button"
                      onClick={() => handleAdoptCandidate(cand)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C]/10 text-[#1A5C5C] dark:bg-[#B8935F]/20 dark:text-[#C5A16A] hover:bg-[#1A5C5C]/20 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>اعتماد وإضافة لمكتبتي</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Group Creator / Editor Modal */}
      {editorModalOpen && (
        <MutashabihatGroupEditorModal
          isOpen={editorModalOpen}
          onClose={() => setEditorModalOpen(false)}
          corpus={corpus}
          groupToEdit={groupToEdit}
          onSave={handleSaveGroup}
          onDelete={handleDeleteGroup}
        />
      )}

      {/* Backup & Export/Import Modal */}
      {isBackupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans-arabic">
          <div className="w-full max-w-lg bg-[#FBF9F2] dark:bg-[#172322] rounded-[8px] border border-[#DED8C9] dark:border-[#33433F] p-4 sm:p-5 shadow-xl space-y-3.5">
            <div className="flex items-center justify-between pb-3 border-b border-[#DED8C9] dark:border-[#33433F]">
              <h3 className="font-bold text-base text-[#0F1419] dark:text-[#F4F0E7] flex items-center gap-2">
                <Download className="w-4 h-4 text-[#1A5C5C] dark:text-[#C5A16A]" />
                <span>النسخ الاحتياطي ونقل البيانات والتلوينات</span>
              </h3>
              <button
                type="button"
                onClick={() => { setIsBackupModalOpen(false); setBackupMessage(null); }}
                className="text-[#7B8885] hover:text-[#0F1419] dark:hover:text-[#F4F0E7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {backupMessage && (
              <div className={`p-2.5 rounded-[6px] text-xs flex items-center gap-2 ${
                backupMessage.type === 'success' 
                  ? 'bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border border-emerald-600/30' 
                  : 'bg-rose-500/15 text-rose-900 dark:text-rose-200 border border-rose-600/30'
              }`}>
                <span>{backupMessage.text}</span>
              </div>
            )}

            {/* Export action */}
            <div className="p-3 rounded-[6px] bg-[#F7F4EA] dark:bg-[#121C1B] border border-[#DED8C9] dark:border-[#33433F] space-y-2">
              <span className="font-bold text-xs text-[#0F1419] dark:text-[#F4F0E7] block">
                تصدير نسخة احتياطية كاملة (JSON)
              </span>
              <p className="text-[11px] text-[#53605E] dark:text-[#B7C1BC]">
                يشمل جميع مجموعاتك اليدوية وتلويناتها ولوحة الألوان وملاحظات وسجلات المراجعة.
              </p>
              <button
                type="button"
                onClick={handleExportData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] shadow-2xs transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل ملف النسخة الاحتياطية</span>
              </button>
            </div>

            {/* Import action */}
            <div className="space-y-2 pt-1 text-xs">
              <span className="font-bold text-[#0F1419] dark:text-[#F4F0E7] block">
                استيراد نسخة احتياطية سابقة
              </span>
              <textarea
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder="الصق محتوى ملف JSON هنا لاستيراده..."
                rows={4}
                className="w-full p-2.5 rounded-[6px] border border-[#DED8C9] dark:border-[#33433F] bg-[#F7F4EA] dark:bg-[#121C1B] text-[#0F1419] dark:text-[#F4F0E7] font-mono text-[11px] outline-none focus:ring-1 focus:ring-[#1A5C5C]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBackupModalOpen(false)}
                  className="px-3 py-1.5 rounded-[6px] text-[#53605E] dark:text-[#B7C1BC] hover:bg-[#F1ECE0] dark:hover:bg-[#121C1B] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={!importJsonText.trim()}
                  onClick={handleImportSubmit}
                  className="px-4 py-1.5 rounded-[6px] font-bold bg-[#1A5C5C] text-[#F4F0E7] hover:bg-[#144848] dark:bg-[#2B7470] dark:hover:bg-[#358A85] dark:text-[#F4F0E7] border border-[#144848] dark:border-[#24615E] disabled:opacity-40 cursor-pointer shadow-2xs"
                >
                  استيراد البيانات
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
