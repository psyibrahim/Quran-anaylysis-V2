import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  __resetUnifiedSearchStoreForTests,
  unifiedSearchStore,
} from '../src/hooks/unifiedSearchStore';
import { useUnifiedSearchState } from '../src/hooks/useUnifiedSearchState';
import { STORAGE_KEY_ACTIVE_SEARCH_MODE } from '../src/search/presetsStorage';

interface MockStorageEnv {
  store: Map<string, string>;
  dispatchStorage: (key: string | null, newValue?: string | null) => void;
  restore: () => void;
}

function installWindowMock(initialEntries: Record<string, string> = {}): MockStorageEnv {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  const store = new Map<string, string>(Object.entries(initialEntries));
  const eventListeners = new Map<string, Set<(ev: any) => void>>();

  const localStorageMock = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };

  (globalThis as Record<string, unknown>).window = {
    localStorage: localStorageMock,
    addEventListener: (type: string, cb: (ev: any) => void) => {
      let set = eventListeners.get(type);
      if (!set) {
        set = new Set();
        eventListeners.set(type, set);
      }
      set.add(cb);
    },
    removeEventListener: (type: string, cb: (ev: any) => void) => {
      eventListeners.get(type)?.delete(cb);
    },
  };

  return {
    store,
    dispatchStorage: (key: string | null, newValue: string | null = null) => {
      const cbs = eventListeners.get('storage');
      if (!cbs) return;
      for (const cb of Array.from(cbs)) {
        cb({ key, newValue, storageArea: localStorageMock });
      }
    },
    restore: () => {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    },
  };
}

test('1. Two listeners on unifiedSearchStore both get notified on setSearchMode and getSnapshot emits one new reference', () => {
  const env = installWindowMock();
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    const initialSnap = unifiedSearchStore.getSnapshot();
    assert.equal(initialSnap.searchMode, 'orthographic');

    let countA = 0;
    let countB = 0;
    const unsubA = unifiedSearchStore.subscribe(() => {
      countA++;
    });
    const unsubB = unifiedSearchStore.subscribe(() => {
      countB++;
    });

    unifiedSearchStore.setSearchMode('mushaf_rasm');

    assert.equal(countA, 1);
    assert.equal(countB, 1);

    const updatedSnap1 = unifiedSearchStore.getSnapshot();
    const updatedSnap2 = unifiedSearchStore.getSnapshot();
    assert.equal(updatedSnap1.searchMode, 'mushaf_rasm');
    assert.notEqual(updatedSnap1, initialSnap);
    assert.equal(updatedSnap1, updatedSnap2);

    // Calling setSearchMode with same mode keeps snapshot reference & does not re-notify
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    assert.equal(countA, 1);
    assert.equal(countB, 1);
    assert.equal(unifiedSearchStore.getSnapshot(), updatedSnap1);

    unsubA();
    unsubB();
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
    env.restore();
  }
});

test('2. Calling getSnapshot twice without changes returns the exact same reference (referential stability)', () => {
  const env = installWindowMock();
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    const snap1 = unifiedSearchStore.getSnapshot();
    const snap2 = unifiedSearchStore.getSnapshot();
    assert.strictEqual(snap1, snap2);
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
    env.restore();
  }
});

test('3. Persists searchMode to mocked localStorage and reloads it after store reset', () => {
  const env = installWindowMock();
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    unifiedSearchStore.setSearchMode('mushaf_rasm');
    assert.equal(env.store.get(STORAGE_KEY_ACTIVE_SEARCH_MODE), 'mushaf_rasm');

    // Reset in-memory store WITHOUT clearing storage, then re-initialize with a different fallback initialMode
    __resetUnifiedSearchStoreForTests({ clearStorage: false });
    const reloaded = unifiedSearchStore.initialize('orthographic');
    assert.equal(reloaded.searchMode, 'mushaf_rasm');
    assert.equal(unifiedSearchStore.getSnapshot().searchMode, 'mushaf_rasm');
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
    env.restore();
  }
});

test('4. Corrupted searchMode value in localStorage falls back safely to orthographic without throwing', () => {
  const env = installWindowMock({
    [STORAGE_KEY_ACTIVE_SEARCH_MODE]: 'corrupted_invalid_mode_value_{bad_json',
  });
  __resetUnifiedSearchStoreForTests({ clearStorage: false });

  try {
    const snap = unifiedSearchStore.getSnapshot();
    assert.equal(snap.searchMode, 'orthographic');
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
    env.restore();
  }
});

test('5. Environment without window/localStorage initializes store safely and hook import succeeds without throwing', () => {
  const prevWindow = (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).window;
  __resetUnifiedSearchStoreForTests({ clearStorage: false });

  try {
    assert.equal(typeof useUnifiedSearchState, 'function');
    const snap = unifiedSearchStore.initialize('orthographic');
    assert.equal(snap.searchMode, 'orthographic');
    assert.strictEqual(unifiedSearchStore.getSnapshot(), snap);

    unifiedSearchStore.setSearchMode('mushaf_rasm');
    assert.equal(unifiedSearchStore.getSnapshot().searchMode, 'mushaf_rasm');
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: false });
    if (prevWindow !== undefined) {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }
});

test('6. Source contract: useUnifiedSearchState uses useSyncExternalStore and keeps modal booleans local', () => {
  const hookPath = path.resolve(process.cwd(), 'src/hooks/useUnifiedSearchState.ts');
  const source = fs.readFileSync(hookPath, 'utf8');

  assert.ok(source.includes('useSyncExternalStore'), 'Must use useSyncExternalStore');
  assert.equal(source.includes('useState<SearchMode>'), false, 'Must NOT keep local useState<SearchMode>');
  assert.equal(
    source.includes('useState<OrthographicRulesConfig>'),
    false,
    'Must NOT keep local useState<OrthographicRulesConfig>'
  );
  assert.equal(
    source.includes('useState<MushafRasmRulesConfig>'),
    false,
    'Must NOT keep local useState<MushafRasmRulesConfig>'
  );
  assert.ok(source.includes('useState(false)'), 'Must keep local useState(false) for modal open flags');
});

test('7. Cross-tab storage event on searchMode key updates snapshot and notifies subscribers', () => {
  const env = installWindowMock();
  __resetUnifiedSearchStoreForTests({ clearStorage: true });

  try {
    const initialSnap = unifiedSearchStore.getSnapshot();
    assert.equal(initialSnap.searchMode, 'orthographic');

    let notified = 0;
    const unsub = unifiedSearchStore.subscribe(() => {
      notified++;
    });

    env.store.set(STORAGE_KEY_ACTIVE_SEARCH_MODE, 'mushaf_rasm');
    env.dispatchStorage(STORAGE_KEY_ACTIVE_SEARCH_MODE, 'mushaf_rasm');

    assert.equal(notified, 1);
    const updatedSnap = unifiedSearchStore.getSnapshot();
    assert.equal(updatedSnap.searchMode, 'mushaf_rasm');
    assert.notEqual(updatedSnap, initialSnap);

    unsub();
  } finally {
    __resetUnifiedSearchStoreForTests({ clearStorage: true });
    env.restore();
  }
});
