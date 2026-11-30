import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HighlightedQuranText } from '../src/components/search/HighlightedQuranText';
import {
  buildLayeredHighlightSpans,
  FINGERPRINT_HIGHLIGHT_CLASS,
} from '../src/search';
import {
  BASELINE_STANDARD_PROFILE,
  COMPOUND_LAAM_ALIF_PROFILE,
  DOTLESS_CATEGORIES_PROFILE,
  analyzeTextWithStandard,
  findPairedLaamAlifIndex,
  isLaamAlifBoundaryChar,
  isLaamAlifSkippableMark,
} from '../src/utils/statisticalStandardsEngine';
import { extractCategoryHighlightSpans } from '../src/utils/fingerprintLetterHighlight';
import { transformQuranTextForDisplay } from '../src/utils/dotlessDisplay';
import type { QuranSurahCorpus } from '../src/types';
import type { StatisticalStandardProfile } from '../src/types/statisticalStandards';

function loadCorpus(relPath: string): QuranSurahCorpus[] {
  const fullPath = path.resolve(process.cwd(), relPath);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  return Array.isArray(raw) ? raw : raw.surahs;
}

const HAFS_CORPUS = loadCorpus('src/data/quranCorpus.json');
const WARSH_CORPUS = loadCorpus('src/data/madani/quranCorpus_madani.json');

function getAyah(corpus: QuranSurahCorpus[], surahNum: number, ayahNum: number) {
  const surah = corpus.find(s => s.number === surahNum);
  assert.ok(surah, `Surah ${surahNum} must exist`);
  const ayah = surah.ayahs.find(a => a.numberInSurah === ayahNum);
  assert.ok(ayah, `Ayah ${surahNum}:${ayahNum} must exist`);
  return ayah;
}

function installMinimalDomShim() {
  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLSpanElement: (globalThis as any).HTMLSpanElement,
    HTMLDivElement: (globalThis as any).HTMLDivElement,
    HTMLIFrameElement: (globalThis as any).HTMLIFrameElement,
    HTMLInputElement: (globalThis as any).HTMLInputElement,
    HTMLSelectElement: (globalThis as any).HTMLSelectElement,
    HTMLTextAreaElement: (globalThis as any).HTMLTextAreaElement,
    HTMLButtonElement: (globalThis as any).HTMLButtonElement,
    SVGElement: (globalThis as any).SVGElement,
    Element: (globalThis as any).Element,
    Node: (globalThis as any).Node,
    NodeFilter: (globalThis as any).NodeFilter,
    getComputedStyle: (globalThis as any).getComputedStyle,
    ResizeObserver: (globalThis as any).ResizeObserver,
    MutationObserver: (globalThis as any).MutationObserver,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT,
  };

  class MockNode {
    nodeType: number;
    nodeName: string;
    childNodes: MockNode[] = [];
    parentNode: MockNode | null = null;
    ownerDocument: any = null;
    nodeValue: string | null = null;
    constructor(nodeType: number, nodeName: string) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
    }
    get parentElement(): any {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }
    appendChild(child: MockNode) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(newNode: MockNode, refNode: MockNode | null) {
      if (!refNode) return this.appendChild(newNode);
      if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
      const idx = this.childNodes.indexOf(refNode);
      newNode.parentNode = this;
      if (idx === -1) this.childNodes.push(newNode);
      else this.childNodes.splice(idx, 0, newNode);
      return newNode;
    }
    removeChild(child: MockNode) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.childNodes.length ? this.parentNode.childNodes[idx + 1] : null;
    }
    contains(other: MockNode | null): boolean {
      let cur: MockNode | null = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get textContent(): string {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue || '';
      return this.childNodes.map(c => c.textContent).join('');
    }
    set textContent(val: string) {
      this.childNodes = [];
      if (val) {
        const txt = new MockNode(3, '#text');
        txt.nodeValue = String(val);
        txt.ownerDocument = this.ownerDocument;
        this.appendChild(txt);
      }
    }
  }

  class MockElement extends MockNode {
    tagName: string;
    attributes = new Map<string, string>();
    style: Record<string, any> = {};
    _classes = new Set<string>();
    clientWidth = 800;
    clientHeight = 100;
    constructor(tagName: string, doc: any) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
    }
    get classList() {
      const self = this;
      return {
        add(...names: string[]) { names.forEach(n => self._classes.add(n)); },
        remove(...names: string[]) { names.forEach(n => self._classes.delete(n)); },
        contains(n: string) { return self._classes.has(n); },
      };
    }
    get className() { return Array.from(this._classes).join(' '); }
    set className(val: string) { this._classes = new Set(String(val || '').split(/\s+/).filter(Boolean)); }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, String(value));
      if (name === 'class') this.className = value;
    }
    getAttribute(name: string) { return this.attributes.get(name) ?? null; }
    removeAttribute(name: string) { this.attributes.delete(name); }
    addEventListener() {}
    removeEventListener() {}
    getBoundingClientRect() {
      return { top: 0, left: 0, bottom: 32, right: 400, width: 400, height: 32, x: 0, y: 0, toJSON: () => ({}) };
    }
  }

  const doc: any = {
    nodeType: 9,
    nodeName: '#document',
    documentElement: null as any,
    body: null as any,
    createElement: (tag: string) => new MockElement(tag, doc),
    createElementNS: (_ns: string, tag: string) => new MockElement(tag, doc),
    createTextNode: (text: string) => {
      const n = new MockNode(3, '#text');
      n.nodeValue = String(text);
      n.ownerDocument = doc;
      return n;
    },
    createComment: (text: string) => {
      const n = new MockNode(8, '#comment');
      n.nodeValue = String(text);
      n.ownerDocument = doc;
      return n;
    },
    createRange: () => {
      let s = 0;
      let e = 0;
      return {
        setStart(_node: any, offset: number) { s = offset; },
        setEnd(_node: any, offset: number) { e = offset; },
        getClientRects() {
          const width = Math.max(8, (e - s) * 6);
          const left = 10 + s * 6;
          return [{ left, top: 4, right: left + width, bottom: 26, width, height: 22, x: left, y: 4 }];
        },
      };
    },
    createTreeWalker(root: MockNode) {
      const texts: MockNode[] = [];
      const walk = (n: MockNode) => {
        for (const c of n.childNodes) {
          if (c.nodeType === 3) texts.push(c);
          else walk(c);
        }
      };
      walk(root);
      let idx = -1;
      return { nextNode: () => { idx++; return texts[idx] || null; } };
    },
    addEventListener() {},
    removeEventListener() {},
    contains(other: any) { return doc.documentElement.contains(other); },
    activeElement: null as any,
  };
  doc.documentElement = new MockElement('html', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.body);

  const win: any = {
    document: doc,
    HTMLElement: MockElement,
    HTMLIFrameElement: MockElement,
    HTMLInputElement: MockElement,
    HTMLSelectElement: MockElement,
    HTMLTextAreaElement: MockElement,
    HTMLButtonElement: MockElement,
    HTMLDivElement: MockElement,
    HTMLSpanElement: MockElement,
    SVGElement: MockElement,
    Element: MockElement,
    Node: MockNode,
    getComputedStyle: () => ({ position: 'static', fontSize: '20px', direction: 'rtl', overflowX: 'visible', getPropertyValue: () => '' }),
    addEventListener() {},
    removeEventListener() {},
    CSS: undefined,
  };
  doc.defaultView = win;

  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).Node = MockNode;
  (globalThis as any).Element = MockElement;
  (globalThis as any).HTMLElement = MockElement;
  (globalThis as any).HTMLSpanElement = MockElement;
  (globalThis as any).HTMLDivElement = MockElement;
  (globalThis as any).HTMLIFrameElement = MockElement;
  (globalThis as any).HTMLInputElement = MockElement;
  (globalThis as any).HTMLSelectElement = MockElement;
  (globalThis as any).HTMLTextAreaElement = MockElement;
  (globalThis as any).HTMLButtonElement = MockElement;
  (globalThis as any).SVGElement = MockElement;
  (globalThis as any).NodeFilter = { SHOW_TEXT: 4 };
  (globalThis as any).getComputedStyle = win.getComputedStyle;
  (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as any).MutationObserver = class { observe() {} disconnect() {} };
  (globalThis as any).requestAnimationFrame = (cb: Function) => { cb(0); return 1; };
  (globalThis as any).cancelAnimationFrame = () => {};

  return {
    doc,
    restore() {
      Object.entries(saved).forEach(([k, v]) => {
        if (v === undefined) delete (globalThis as any)[k];
        else (globalThis as any)[k] = v;
      });
    },
  };
}

test('1. Surah Ad-Duha (93): Hafs = 5/5 and Warsh = 6/6 under COMPOUND_LAAM_ALIF and DOTLESS_CATEGORIES', () => {
  const profiles: Array<[string, StatisticalStandardProfile]> = [
    ['COMPOUND_LAAM_ALIF_PROFILE', COMPOUND_LAAM_ALIF_PROFILE],
    ['DOTLESS_CATEGORIES_PROFILE', DOTLESS_CATEGORIES_PROFILE],
  ];

  const hafsS93 = HAFS_CORPUS.find(s => s.number === 93)!;
  const warshS93 = WARSH_CORPUS.find(s => s.number === 93)!;

  for (const [profileName, profile] of profiles) {
    let hafsUnits = 0;
    let hafsSpans = 0;
    for (const ayah of hafsS93.ayahs) {
      const res = analyzeTextWithStandard(ayah.textUthmani, profile);
      const sp = extractCategoryHighlightSpans(ayah.textUthmani, 'laam_alif', profile, 'لا');
      assert.equal(
        sp.length,
        res.categoryCounts['laam_alif'] || 0,
        `${profileName} Hafs 93:${ayah.numberInSurah} span count must equal unit count`
      );
      hafsUnits += res.categoryCounts['laam_alif'] || 0;
      hafsSpans += sp.length;
    }
    assert.equal(hafsUnits, 5, `${profileName} Hafs Surah 93 must have 5 laam_alif units`);
    assert.equal(hafsSpans, 5, `${profileName} Hafs Surah 93 must have 5 highlight spans`);

    // Verify recovered Ayah 7 (ضَآلًّۭا) and Ayah 8 (عَآئِلًۭا)
    for (const ayahNum of [7, 8]) {
      const ayah = getAyah(HAFS_CORPUS, 93, ayahNum);
      const res = analyzeTextWithStandard(ayah.textUthmani, profile);
      const sp = extractCategoryHighlightSpans(ayah.textUthmani, 'laam_alif', profile, 'لا');
      assert.equal(res.categoryCounts['laam_alif'], 1, `Hafs 93:${ayahNum} must count 1 laam_alif`);
      assert.equal(sp.length, 1, `Hafs 93:${ayahNum} must extract 1 highlight span`);
      const slice = ayah.textUthmani.slice(sp[0].rawStart, sp[0].rawEnd);
      assert.ok(slice.startsWith('\u0644') && slice.endsWith('\u0627'), `Hafs 93:${ayahNum} slice "${slice}" must span ل..ا`);
    }

    // Verify Ayah 4: وَلَلْءَاخِرَةُ itself is NOT merged (separated by standalone hamza ء U+0621),
    // while ٱلْأُولَىٰ at the end of Ayah 4 IS the single laam_alif in 93:4
    const isolated93a4Word = 'وَلَلْءَاخِرَةُ';
    assert.equal(analyzeTextWithStandard(isolated93a4Word, profile).categoryCounts['laam_alif'] || 0, 0, 'وَلَلْءَاخِرَةُ must NOT merge across ء');
    assert.equal(extractCategoryHighlightSpans(isolated93a4Word, 'laam_alif', profile, 'لا').length, 0);

    const hafs93a4 = getAyah(HAFS_CORPUS, 93, 4);
    const res93a4 = analyzeTextWithStandard(hafs93a4.textUthmani, profile);
    const sp93a4 = extractCategoryHighlightSpans(hafs93a4.textUthmani, 'laam_alif', profile, 'لا');
    assert.equal(res93a4.categoryCounts['laam_alif'] || 0, 1, 'Hafs 93:4 has 1 laam_alif in ٱلْأُولَىٰ only');
    assert.equal(sp93a4.length, 1);
    const word93a4End = hafs93a4.textUthmani.indexOf(isolated93a4Word) + isolated93a4Word.length;
    assert.ok(sp93a4[0].rawStart >= word93a4End, 'Span in 93:4 must NOT intersect وَلَلْءَاخِرَةُ');

    // Warsh / Madani Surah 93
    let warshUnits = 0;
    let warshSpans = 0;
    for (const ayah of warshS93.ayahs) {
      const res = analyzeTextWithStandard(ayah.textUthmani, profile);
      const sp = extractCategoryHighlightSpans(ayah.textUthmani, 'laam_alif', profile, 'لا');
      assert.equal(
        sp.length,
        res.categoryCounts['laam_alif'] || 0,
        `${profileName} Warsh 93:${ayah.numberInSurah} span count must equal unit count`
      );
      warshUnits += res.categoryCounts['laam_alif'] || 0;
      warshSpans += sp.length;
    }
    assert.equal(warshUnits, 6, `${profileName} Warsh Surah 93 must have 6 laam_alif units`);
    assert.equal(warshSpans, 6, `${profileName} Warsh Surah 93 must have 6 highlight spans`);
  }
});

test('2. Corpus edge cases (2:26, 4:60, 7:46 in Hafs; 22:4 in Warsh) and full-corpus engine-to-span parity', () => {
  const edgeCases: Array<{
    corpus: QuranSurahCorpus[];
    surah: number;
    ayah: number;
    fragment: string;
    minExpected: number;
    label: string;
  }> = [
    { corpus: HAFS_CORPUS, surah: 2, ayah: 26, fragment: 'مَثَلًۭا', minExpected: 4, label: 'Hafs 2:26 (U+06ED)' },
    { corpus: HAFS_CORPUS, surah: 4, ayah: 60, fragment: 'ضَلَٰلًۢا', minExpected: 1, label: 'Hafs 4:60 (U+06E2)' },
    { corpus: HAFS_CORPUS, surah: 7, ayah: 46, fragment: 'كُلًّۢا', minExpected: 2, label: 'Hafs 7:46 (U+0651+U+064B+U+06E2)' },
    { corpus: WARSH_CORPUS, surah: 22, ayah: 4, fragment: 'تَوَلّ۪اهُ', minExpected: 1, label: 'Warsh 22:4 (U+0651+U+06EA)' },
  ];

  for (const item of edgeCases) {
    const ayah = getAyah(item.corpus, item.surah, item.ayah);
    assert.ok(ayah.textUthmani.includes(item.fragment), `${item.label} must contain ${item.fragment}`);

    const fragAnalysis = analyzeTextWithStandard(item.fragment, COMPOUND_LAAM_ALIF_PROFILE);
    const fragSpans = extractCategoryHighlightSpans(item.fragment, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
    assert.equal(fragAnalysis.categoryCounts['laam_alif'], 1, `${item.fragment} alone must produce 1 laam_alif`);
    assert.equal(fragSpans.length, 1, `${item.fragment} alone must produce 1 highlight span`);
    assert.equal(item.fragment.slice(fragSpans[0].rawStart, fragSpans[0].rawEnd).startsWith('\u0644'), true);
    assert.equal(item.fragment.slice(fragSpans[0].rawStart, fragSpans[0].rawEnd).endsWith('\u0627'), true);

    const ayahAnalysis = analyzeTextWithStandard(ayah.textUthmani, COMPOUND_LAAM_ALIF_PROFILE);
    const ayahSpans = extractCategoryHighlightSpans(ayah.textUthmani, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
    assert.ok((ayahAnalysis.categoryCounts['laam_alif'] || 0) >= item.minExpected);
    assert.equal(ayahSpans.length, ayahAnalysis.categoryCounts['laam_alif'] || 0, `${item.label} ayah span/unit parity`);

    const fragIdx = ayah.textUthmani.indexOf(item.fragment);
    const fragCovered = ayahSpans.some(
      sp => sp.rawStart >= fragIdx && sp.rawEnd <= fragIdx + item.fragment.length
    );
    assert.ok(fragCovered, `${item.label}: span must cover target word "${item.fragment}" in full ayah`);
  }

  // Also test U+06E3, U+06EB, U+06EC in skippable helper & full pipeline
  for (const mark of ['\u06E3', '\u06EB', '\u06EC']) {
    const synthetic = `ل${mark}ا`;
    const res = analyzeTextWithStandard(synthetic, COMPOUND_LAAM_ALIF_PROFILE);
    const sp = extractCategoryHighlightSpans(synthetic, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
    assert.equal(res.categoryCounts['laam_alif'], 1, `Mark U+${mark.codePointAt(0)!.toString(16).toUpperCase()} must be skipped`);
    assert.equal(sp.length, 1);
    assert.equal(synthetic.slice(sp[0].rawStart, sp[0].rawEnd), synthetic);
  }

  // Full corpus audit across all 114 surahs of Hafs and Warsh
  let hafsTotal = 0;
  for (const s of HAFS_CORPUS) {
    for (const a of s.ayahs) {
      const cnt = analyzeTextWithStandard(a.textUthmani, COMPOUND_LAAM_ALIF_PROFILE).categoryCounts['laam_alif'] || 0;
      const sp = extractCategoryHighlightSpans(a.textUthmani, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
      assert.equal(sp.length, cnt, `Hafs ${s.number}:${a.numberInSurah} highlight/count parity`);
      hafsTotal += cnt;
    }
  }
  assert.equal(hafsTotal, 4381, 'Hafs full corpus total laam_alif must equal 4,381');

  let warshTotal = 0;
  for (const s of WARSH_CORPUS) {
    for (const a of s.ayahs) {
      const cnt = analyzeTextWithStandard(a.textUthmani, COMPOUND_LAAM_ALIF_PROFILE).categoryCounts['laam_alif'] || 0;
      const sp = extractCategoryHighlightSpans(a.textUthmani, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
      assert.equal(sp.length, cnt, `Warsh ${s.number}:${a.numberInSurah} highlight/count parity`);
      warshTotal += cnt;
    }
  }
  assert.equal(warshTotal, 4639, 'Warsh full corpus total laam_alif must equal 4,639');
});

test('3. Word, waqf, and base-letter boundary guards prevent false Laam-Alif merges', () => {
  const boundaryMarks = [
    ' ', '\n', '\t',
    '\u06D6', // ۖ
    '\u06D7', // ۗ
    '\u06D8', // ۘ
    '\u06D9', // ۙ
    '\u06DA', // ۚ
    '\u06DB', // ۛ
    '\u06DC', // ۜ
    '\u06DD', // ۝
    '\u06DE', // ۞
    '\u06DF', // ۟
    '\u06E0', // ۠
    '\u06E1', // ۡ
    '\u06E4', // ۤ
    '\u06E8', // ۨ
    '\u06E9', // ۩
    '،', '؛', '.', '؟', '!', ':', '﴾', '﴿',
  ];

  for (const sep of boundaryMarks) {
    const sample = `قُلْ${sep}أَنَا`;
    const res = analyzeTextWithStandard(sample, COMPOUND_LAAM_ALIF_PROFILE);
    const sp = extractCategoryHighlightSpans(sample, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
    assert.equal(res.categoryCounts['laam_alif'] || 0, 0, `Separator "${sep}" must block Laam-Alif merge`);
    assert.equal(sp.length, 0);
    if (sep.trim().length > 0 && isLaamAlifBoundaryChar(sep)) {
      assert.equal(isLaamAlifSkippableMark(sep), false, `Boundary char "${sep}" must never be marked skippable`);
    }
  }

  // Intervening base characters or small letter carriers
  for (const mid of ['ء', 'ب', 'م', '\u06E5', '\u06E6', '\u06E7']) {
    const sample = `لَ${mid}ا`;
    assert.equal(findPairedLaamAlifIndex(Array.from(sample), 0), -1, `Base/small char "${mid}" must stop pairing`);
    assert.equal(analyzeTextWithStandard(sample, COMPOUND_LAAM_ALIF_PROFILE).categoryCounts['laam_alif'] || 0, 0);
  }

  // U+06EA is NOT a boundary when stripWaqfSigns=false, and IS skippable inside a word
  assert.equal(isLaamAlifBoundaryChar('\u06EA'), false);
  assert.equal(isLaamAlifSkippableMark('\u06EA'), true);
  assert.equal(isLaamAlifSkippableMark('\u06ED'), true);
  assert.equal(isLaamAlifSkippableMark('\u06E2'), true);

  // Also ensure baseline profile (laam_alif disabled) never triggers laam_alif
  assert.equal(analyzeTextWithStandard('ضَآلًّۭا', BASELINE_STANDARD_PROFILE).categoryCounts['laam_alif'], undefined);
});

test('4. Visual highlight spans & rendered DOM rects work across display modes (normal, stripTashkeel, mushaf, dotless)', async () => {
  const samples = [
    { label: 'Hafs 93:7', text: getAyah(HAFS_CORPUS, 93, 7).textUthmani, expectedCount: 1 },
    { label: 'Hafs 93:8', text: getAyah(HAFS_CORPUS, 93, 8).textUthmani, expectedCount: 1 },
    { label: 'Hafs 4:60', text: getAyah(HAFS_CORPUS, 4, 60).textUthmani, expectedCount: 1 },
    { label: 'Warsh 22:4', text: getAyah(WARSH_CORPUS, 22, 4).textUthmani, expectedCount: 1 },
  ];

  const displayModes = [
    { name: 'normal', opts: { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: false } },
    { name: 'stripTashkeel', opts: { removeDots: false, noonMode: 'dotted' as const, stripTashkeel: true } },
    { name: 'dotless', opts: { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: false } },
    { name: 'dotless_stripTashkeel', opts: { removeDots: true, noonMode: 'dotless' as const, stripTashkeel: true } },
  ];

  const dom = installMinimalDomShim();
  const container = dom.doc.createElement('div');
  dom.doc.body.appendChild(container);
  const root = createRoot(container as any);

  const collectRects = () => {
    const out: Array<{ left: number; width: number; start: number; end: number }> = [];
    const walk = (n: any) => {
      if (!n) return;
      if (n.getAttribute && n.getAttribute('data-testid') === 'exact-search-highlight-rect') {
        out.push({
          left: parseFloat(n.style.left),
          width: parseFloat(n.style.width),
          start: Number(n.getAttribute('data-match-start')),
          end: Number(n.getAttribute('data-match-end')),
        });
      }
      if (n.childNodes) {
        for (const c of n.childNodes) walk(c);
      }
    };
    walk(container);
    return out;
  };

  try {
    for (const s of samples) {
      const rawSpans = extractCategoryHighlightSpans(s.text, 'laam_alif', COMPOUND_LAAM_ALIF_PROFILE, 'لا');
      assert.equal(rawSpans.length, s.expectedCount, `${s.label}: raw laam_alif spans count`);

      for (const mode of displayModes) {
        const transformed = transformQuranTextForDisplay(s.text, mode.opts);
        const mappedSpans = rawSpans.map(transformed.mapSpan);
        const layered = buildLayeredHighlightSpans(transformed.text, mappedSpans);
        assert.equal(layered.length, s.expectedCount, `${s.label} (${mode.name}): layered span count`);
        for (const seg of layered) {
          assert.ok(seg.text.startsWith('\u0644'), `${s.label} (${mode.name}): segment "${seg.text}" starts with ل`);
          assert.ok(/[\u0627\u0623\u0625\u0622\u0671\u0672\u0673]/.test(seg.text), `${s.label} (${mode.name}): segment "${seg.text}" contains Alif`);
        }

        await act(async () => {
          root.render(
            React.createElement(HighlightedQuranText, {
              text: transformed.text,
              spans: mappedSpans,
              markClassName: FINGERPRINT_HIGHLIGHT_CLASS,
            })
          );
        });

        const rects = collectRects();
        assert.equal(rects.length, s.expectedCount, `${s.label} (${mode.name}): rendered DOM highlight rect count`);
        for (const r of rects) {
          assert.ok(r.width > 0, `${s.label} (${mode.name}): rendered rect must have positive width`);
          assert.ok(r.end > r.start, `${s.label} (${mode.name}): rendered rect offsets must span non-empty range`);
        }
      }
    }
  } finally {
    await act(async () => { root.unmount(); });
    dom.restore();
  }
});
