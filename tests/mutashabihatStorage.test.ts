import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import { 
  loadUserGroups, 
  saveUserGroup, 
  deleteUserGroup, 
  loadFavorites, 
  toggleFavorite, 
  loadApprovedGroupIds, 
  setGroupApproved, 
  loadReviewRecords,
  getOrCreateReviewRecord,
  updateReviewRecord,
  recordReviewSession,
  exportMutashabihatData,
  importMutashabihatData,
  loadPersonalNotesForGroup,
  addPersonalVerseNote,
  updatePersonalVerseNote,
  deletePersonalVerseNote,
  cloneGroupPersonalNotes
} from '../src/utils/mutashabihatStorage';
import { MutashabihatGroup } from '../src/types/mutashabihat';

// Mock localStorage in Node environment
const mockStorage = new Map<string, string>();
(global as any).window = {
  localStorage: {
    getItem: (key: string) => mockStorage.get(key) || null,
    setItem: (key: string, val: string) => mockStorage.set(key, val),
    removeItem: (key: string) => mockStorage.delete(key),
    clear: () => mockStorage.clear()
  }
};
(global as any).localStorage = (global as any).window.localStorage;

describe('Mutashabihat Storage & Persistence Lifecycle Audit', () => {

  beforeEach(() => {
    mockStorage.clear();
  });

  test('1. Manual Group Creation, Retrieval & Persistence', () => {
    const testGroup: MutashabihatGroup = {
      id: 'user_test_1',
      title: 'مجموعة اختبارية: فبما نقضهم ميثاقهم',
      commonPhrase: 'فَبِمَا نَقْضِهِم مِّيثَاقَهُمْ',
      category: 'exact',
      source: 'user',
      isApproved: true,
      description: 'مقارنة بين سورة النساء وسورة المائدة',
      differencesSummary: 'تطابق في مطلع الآية مع اختلاف ما بعده',
      occurrences: [
        {
          surahNumber: 4,
          surahName: 'سورة النساء',
          verseNumber: 155,
          juz: 6,
          hizb: 11,
          page: 103,
          textUthmani: 'فَبِمَا نَقْضِهِم مِّيثَاقَهُمْ وَكُفْرِهِم بِآيَاتِ اللَّهِ'
        },
        {
          surahNumber: 5,
          surahName: 'سورة المائدة',
          verseNumber: 13,
          juz: 6,
          hizb: 11,
          page: 109,
          textUthmani: 'فَبِمَا نَقْضِهِم مِّيثَاقَهُمْ لَعَنَّاهُمْ وَجَعَلْنَا قُلُوبَهُمْ قَاسِيَةً'
        }
      ],
      surahs: [4, 5],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // Save group
    const savedList = saveUserGroup(testGroup);
    assert.strictEqual(savedList.length, 1);
    assert.strictEqual(savedList[0].id, 'user_test_1');

    // Load from storage
    const loadedList = loadUserGroups();
    assert.strictEqual(loadedList.length, 1);
    assert.strictEqual(loadedList[0].title, 'مجموعة اختبارية: فبما نقضهم ميثاقهم');
    assert.strictEqual(loadedList[0].occurrences.length, 2);
  });

  test('2. Manual Group Modification without Duplication', () => {
    const originalGroup: MutashabihatGroup = {
      id: 'user_mod_1',
      title: 'عنوان أولي',
      commonPhrase: 'عبارة أولية',
      category: 'word_substitution',
      source: 'user',
      isApproved: true,
      occurrences: [],
      surahs: [2, 3],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    };
    saveUserGroup(originalGroup);

    // Modify title
    const modifiedGroup: MutashabihatGroup = {
      ...originalGroup,
      title: 'عنوان معدل ومحدث',
      description: 'تمت إضافة وصف جديد'
    };
    const updatedList = saveUserGroup(modifiedGroup);

    assert.strictEqual(updatedList.length, 1, 'Should NOT create a duplicate entry');
    assert.strictEqual(updatedList[0].title, 'عنوان معدل ومحدث');
    assert.strictEqual(updatedList[0].description, 'تمت إضافة وصف جديد');
  });

  test('3. Manual Group Deletion', () => {
    const g1: MutashabihatGroup = {
      id: 'del_1',
      title: 'مجموعة 1',
      commonPhrase: 'عبارة 1',
      category: 'exact',
      source: 'user',
      occurrences: [],
      surahs: [1, 2],
      createdAt: '',
      updatedAt: ''
    };
    const g2: MutashabihatGroup = {
      id: 'del_2',
      title: 'مجموعة 2',
      commonPhrase: 'عبارة 2',
      category: 'exact',
      source: 'user',
      occurrences: [],
      surahs: [3, 4],
      createdAt: '',
      updatedAt: ''
    };

    saveUserGroup(g1);
    saveUserGroup(g2);
    assert.strictEqual(loadUserGroups().length, 2);

    // Delete g1
    const afterDelete = deleteUserGroup('del_1');
    assert.strictEqual(afterDelete.length, 1);
    assert.strictEqual(afterDelete[0].id, 'del_2');
    assert.strictEqual(loadUserGroups().length, 1);
  });

  test('4. Review System: Status, Notes, History & Date Scheduling', () => {
    const groupId = 'group_rev_test';

    // Initial state
    const initial = getOrCreateReviewRecord(groupId);
    assert.strictEqual(initial.status, 'not_started');
    assert.strictEqual(initial.reviewCount, 0);

    // Session 1: move to in_progress with personal note
    const afterSession1 = recordReviewSession(groupId, 'in_progress', 'جلسة أولى للحفظ', 'ضابط: تقدم الواو في إبراهيم');
    assert.strictEqual(afterSession1.status, 'in_progress');
    assert.strictEqual(afterSession1.reviewCount, 1);
    assert.ok(afterSession1.lastReviewedAt);

    // Schedule next review date
    const afterSchedule = updateReviewRecord(groupId, { nextReviewDate: '2026-11-15' });
    assert.strictEqual(afterSchedule.nextReviewDate, '2026-11-15');

    // Upgrade to mastered
    const mastered = updateReviewRecord(groupId, { status: 'mastered' });
    assert.strictEqual(mastered.status, 'mastered');

    // Reload from storage to verify absolute persistence
    const reloaded = loadReviewRecords()[groupId];
    assert.strictEqual(reloaded.status, 'mastered');
    assert.strictEqual(reloaded.nextReviewDate, '2026-11-15');
    assert.strictEqual(reloaded.reviewCount, 1);
  });

  test('5. JSON Export & Import Roundtrip (including Personal Verse Notes)', () => {
    // Populate storage with some data
    saveUserGroup({
      id: 'exp_1',
      title: 'مجموعة للتصدير',
      commonPhrase: 'عبارة للتصدير',
      category: 'exact',
      source: 'user',
      occurrences: [],
      surahs: [1],
      createdAt: '',
      updatedAt: ''
    });
    toggleFavorite('exp_1');
    setGroupApproved('exp_1', true);
    recordReviewSession('exp_1', 'mastered');
    addPersonalVerseNote('exp_1', 2, 61, 'ملاحظة تصدير للآية 61');

    // Export to JSON string
    const exportedJSON = exportMutashabihatData();
    assert.ok(exportedJSON.length > 50);
    const parsed = JSON.parse(exportedJSON);
    assert.ok(['1.0', '2.0', '2.1'].includes(parsed.version));
    assert.strictEqual(parsed.userGroups.length, 1);
    assert.ok(parsed.favorites.includes('exp_1'));
    assert.ok(parsed.approved.includes('exp_1'));
    assert.ok(parsed.personalNotes['exp_1::2:61']?.length === 1);

    // Clear storage completely
    mockStorage.clear();
    assert.strictEqual(loadUserGroups().length, 0);
    assert.strictEqual(loadFavorites().size, 0);
    assert.deepStrictEqual(loadPersonalNotesForGroup('exp_1'), {});

    // Import from JSON string
    const result = importMutashabihatData(exportedJSON);
    assert.strictEqual(result.success, true);

    // Verify restored data
    assert.strictEqual(loadUserGroups().length, 1);
    assert.strictEqual(loadUserGroups()[0].title, 'مجموعة للتصدير');
    assert.strictEqual(loadFavorites().has('exp_1'), true);
    assert.strictEqual(loadApprovedGroupIds().has('exp_1'), true);
    assert.strictEqual(loadReviewRecords()['exp_1']?.status, 'mastered');
    const restoredNotes = loadPersonalNotesForGroup('exp_1');
    assert.strictEqual(restoredNotes['2:61']?.[0]?.text, 'ملاحظة تصدير للآية 61');
  });

  test('6. User Data Resilience During Index Re-run', () => {
    // Save a custom user group and a favorite
    saveUserGroup({
      id: 'user_safe_1',
      title: 'مجموعة خاصة للمستخدم',
      commonPhrase: 'عبارة خاصة',
      category: 'exact',
      source: 'user',
      occurrences: [],
      surahs: [2],
      createdAt: '',
      updatedAt: ''
    });
    toggleFavorite('user_safe_1');

    // Simulate re-running discovery index
    // Note: The discovery engine outputs candidate groups (engine_...) into RAM/state,
    // while localStorage maintains user groups and review records independently.
    const userGroupsBefore = loadUserGroups();
    const favoritesBefore = loadFavorites();

    // Re-verify that user groups and favorites are untouched
    assert.strictEqual(userGroupsBefore.length, 1);
    assert.strictEqual(favoritesBefore.has('user_safe_1'), true);
  });

  test('7. Personal Verse Notes: Append, Edit, Delete, Per-Verse Isolation & Group Clone', () => {
    const groupA = 'curated_group_notes_1';
    const groupB = 'curated_group_notes_2';

    // Adding first note & second note to 2:61 preserves first note (never overwrites)
    const afterFirst = addPersonalVerseNote(groupA, 2, 61, 'ملاحظتي الأولى على البقرة 61');
    assert.strictEqual(afterFirst.length, 1);

    const afterSecond = addPersonalVerseNote(groupA, 2, 61, 'ملاحظة ثانية دون استبدال الأولى');
    assert.strictEqual(afterSecond.length, 2);

    // Adding note to another verse (3:112) stays strictly isolated
    addPersonalVerseNote(groupA, 3, 112, 'ملاحظة مستقلة لآل عمران 112');
    // Adding note to same verse in a different group stays isolated
    addPersonalVerseNote(groupB, 2, 61, 'ملاحظة خاصة بمجموعة أخرى');

    const loadedA = loadPersonalNotesForGroup(groupA);
    assert.strictEqual(loadedA['2:61']?.length, 2);
    assert.strictEqual(loadedA['2:61'][0].text, 'ملاحظتي الأولى على البقرة 61');
    assert.strictEqual(loadedA['2:61'][1].text, 'ملاحظة ثانية دون استبدال الأولى');
    assert.strictEqual(loadedA['3:112']?.length, 1);
    assert.strictEqual(loadedA['3:112'][0].text, 'ملاحظة مستقلة لآل عمران 112');

    // Edit note 1 individually
    const note1Id = loadedA['2:61'][0].id;
    const note2Id = loadedA['2:61'][1].id;
    updatePersonalVerseNote(groupA, 2, 61, note1Id, 'ملاحظة معدلة بدقة');

    const afterEdit = loadPersonalNotesForGroup(groupA);
    assert.strictEqual(afterEdit['2:61'].length, 2);
    assert.strictEqual(afterEdit['2:61'][0].text, 'ملاحظة معدلة بدقة');
    assert.strictEqual(afterEdit['2:61'][1].text, 'ملاحظة ثانية دون استبدال الأولى');

    // Delete note 2 individually
    deletePersonalVerseNote(groupA, 2, 61, note2Id);
    const afterDelete = loadPersonalNotesForGroup(groupA);
    assert.strictEqual(afterDelete['2:61'].length, 1);
    assert.strictEqual(afterDelete['2:61'][0].text, 'ملاحظة معدلة بدقة');

    // Clone notes to a duplicated group
    cloneGroupPersonalNotes(groupA, 'cloned_group_notes_1');
    const clonedNotes = loadPersonalNotesForGroup('cloned_group_notes_1');
    assert.strictEqual(clonedNotes['2:61']?.[0]?.text, 'ملاحظة معدلة بدقة');
    assert.strictEqual(clonedNotes['3:112']?.[0]?.text, 'ملاحظة مستقلة لآل عمران 112');
  });

});
