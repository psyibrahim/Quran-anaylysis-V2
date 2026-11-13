import { chromium } from '/usr/local/share/bun-global/node_modules/playwright/index.mjs';

async function runProfiling() {
  console.log('=== LAUNCHING REAL CHROMIUM FOR RUNTIME PROFILING ===\n');

  const browser = await chromium.launch({
    headless: true,
    executablePath: '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--enable-features=NetworkService,NetworkServiceInProcess'
    ]
  });

  const RUN_COUNT = 5;
  const runsData = [];

  for (let run = 1; run <= RUN_COUNT; run++) {
    console.log(`\n--- Starting Run ${run}/${RUN_COUNT} ---`);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    const page = await context.newPage();

    // Enable CDP performance metrics
    const client = await context.newCDPSession(page);
    await client.send('Performance.enable');

    // Add init script to instrument PerformanceObserver and React hooks tracking
    await page.addInitScript(() => {
      window.__PROFILER_LOGS__ = [];
      window.__PAINT_ENTRIES__ = [];
      window.__LONG_TASKS__ = [];

      // Observe paints
      try {
        const paintObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__PAINT_ENTRIES__.push({
              name: entry.name,
              startTime: entry.startTime,
              duration: entry.duration
            });
          }
        });
        paintObserver.observe({ entryTypes: ['paint'] });
      } catch (e) {}

      // Observe long tasks
      try {
        const taskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__LONG_TASKS__.push({
              name: entry.name,
              startTime: entry.startTime,
              duration: entry.duration
            });
          }
        });
        taskObserver.observe({ entryTypes: ['longtask'] });
      } catch (e) {}
    });

    // Navigate to local dev server
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    // Allow initial idle stabilization
    await page.waitForTimeout(1000);

    // Verify initial active tab is quran-reader
    const initialActive = await page.evaluate(() => {
      return {
        visitedFamilies: Array.from(document.querySelectorAll('[data-family]')).map(el => el.getAttribute('data-family')),
        activeTabPill: document.querySelector('button.bg-\\[\\#1A5C5C\\]')?.innerText?.trim() || 'unknown',
        hasMushafDirect: Boolean(document.getElementById('mushaf-dual-reading-canvas')),
        hasDiffTable: Boolean(document.querySelector('table'))
      };
    });

    console.log(`Initial state on load: hasMushafDirect=${initialActive.hasMushafDirect}, hasDiffTable=${initialActive.hasDiffTable}`);

    // Click on the "المصاحف والمقارنات" (mushaf) group button to open dropdown
    // Finding the group button by text 'المصاحف'
    const mushafGroupButton = await page.locator('button:has-text("المصاحف")').first();
    await mushafGroupButton.click();
    await page.waitForTimeout(300); // Allow dropdown menu to render

    // Find the dropdown item "مقارنة آيات المصحفين"
    const toolMenuItem = await page.locator('#group-portal-dropdown button:has-text("مقارنة آيات المصحفين")').first();
    
    // Inject precision measurement right before the click
    await page.evaluate(() => {
      window.__BENCHMARK_TIMESTAMPS__ = {
        clickTime: 0,
        rafBeforeClick: 0,
        rafAfterCommit: 0,
        paintAfterClick: 0,
        mutationRecords: 0,
        addedNodesCount: 0,
        cardNodesCount: 0
      };

      // Set up MutationObserver to track exact DOM nodes being injected
      window.__MUTATION_LOG__ = [];
      const observer = new MutationObserver((mutations) => {
        const now = performance.now();
        for (const m of mutations) {
          if (m.addedNodes.length > 0) {
            window.__BENCHMARK_TIMESTAMPS__.mutationRecords++;
            window.__BENCHMARK_TIMESTAMPS__.addedNodesCount += m.addedNodes.length;
            for (const n of m.addedNodes) {
              if (n.nodeType === 1) {
                if (n.id && (n.id.startsWith('kufi-ayah-') || n.id.startsWith('madani-ayah-'))) {
                  window.__BENCHMARK_TIMESTAMPS__.cardNodesCount++;
                }
                const subCards = n.querySelectorAll ? n.querySelectorAll('[id^="kufi-ayah-"], [id^="madani-ayah-"]').length : 0;
                window.__BENCHMARK_TIMESTAMPS__.cardNodesCount += subCards;
              }
            }
          }
        }
      });

      observer.observe(document.body, { childList: true, subtree: true });
      window.__domObserver__ = observer;
    });

    // Trigger click on "مقارنة آيات المصحفين" and measure
    const perfTiming = await page.evaluate(async () => {
      const btn = document.querySelector('#group-portal-dropdown button:has-text("مقارنة آيات المصحفين")') ||
                  Array.from(document.querySelectorAll('#group-portal-dropdown button')).find(b => b.textContent.includes('مقارنة آيات المصحفين'));
      
      const t0 = performance.now();
      window.__BENCHMARK_TIMESTAMPS__.clickTime = t0;

      // Click button
      btn.click();
      const tAfterClickSync = performance.now();

      // Wait for next animation frame (when React has committed and browser is about to paint)
      await new Promise(resolve => requestAnimationFrame(resolve));
      const tFirstRaf = performance.now();

      // Wait for second frame (when layout & first paint have completed)
      await new Promise(resolve => requestAnimationFrame(resolve));
      const tSecondRaf = performance.now();

      // Wait for microtasks and browser idle
      await new Promise(resolve => setTimeout(resolve, 300));
      const tInteractive = performance.now();

      return {
        t0,
        tAfterClickSync,
        tFirstRaf,
        tSecondRaf,
        tInteractive,
        clickToSyncEndMs: tAfterClickSync - t0,
        clickToFirstRafMs: tFirstRaf - t0,
        clickToSecondRafPaintMs: tSecondRaf - t0,
        clickToInteractiveMs: tInteractive - t0
      };
    });

    // Inspect real DOM counts inside Chromium
    const domMetrics = await page.evaluate(() => {
      // Disconnect observer
      if (window.__domObserver__) window.__domObserver__.disconnect();

      const canvas = document.getElementById('mushaf-dual-reading-canvas');
      const kufiCards = document.querySelectorAll('[id^="kufi-ayah-"]');
      const madaniCards = document.querySelectorAll('[id^="madani-ayah-"]');
      const ribbonButtons = document.querySelectorAll('.bg-\\[\\#FBF9F2\\] button, .dark\\:bg-\\[\\#172322\\] button');
      
      // Count DOM elements
      const allElements = document.querySelectorAll('*');
      const allSvg = document.querySelectorAll('svg');

      // Count text nodes using TreeWalker
      let textNodesCount = 0;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      while (walker.nextNode()) {
        if (walker.currentNode.nodeValue.trim().length > 0) {
          textNodesCount++;
        }
      }

      // Check current surah and diff status
      const surahSelect = document.querySelector('select');
      const currentSurahNum = surahSelect ? surahSelect.value : 'unknown';
      const surahTitle = document.querySelector('.font-heading.text-base')?.textContent?.trim() || '';

      // Check MushafDiffTable presence in DOM
      // MushafDiffTable header title: 'جدول فوارق المصاحف'
      const diffTableElements = Array.from(document.querySelectorAll('*')).filter(el => 
        el.textContent && el.textContent.includes('جدول فوارق المصاحف · حصر السور الخمسين')
      );
      const isDiffTableInDOM = diffTableElements.length > 0;
      const diffTableContainer = diffTableElements[0] ? diffTableElements[0].closest('[style*="display"]') : null;
      const diffTableDisplayStyle = diffTableContainer ? diffTableContainer.style.display : 'none';

      return {
        hasCanvas: Boolean(canvas),
        currentSurahNum,
        surahTitle,
        kufiCardsCount: kufiCards.length,
        madaniCardsCount: madaniCards.length,
        totalCardsCount: kufiCards.length + madaniCards.length,
        totalDOMElements: allElements.length,
        totalSvgElements: allSvg.length,
        totalTextNodes: textNodesCount,
        isDiffTableInDOM,
        diffTableDisplayStyle,
        mutationCardCount: window.__BENCHMARK_TIMESTAMPS__.cardNodesCount,
        addedNodesCount: window.__BENCHMARK_TIMESTAMPS__.addedNodesCount,
        longTasksCount: window.__LONG_TASKS__.length,
        longTasksTotalDurationMs: window.__LONG_TASKS__.reduce((acc, t) => acc + t.duration, 0)
      };
    });

    // Collect CDP performance metrics
    const cdpMetrics = await client.send('Performance.getMetrics');
    const getMetric = (name) => {
      const m = cdpMetrics.metrics.find(x => x.name === name);
      return m ? m.value : 0;
    };

    const runResult = {
      run,
      clickToSyncEndMs: perfTiming.clickToSyncEndMs,
      clickToFirstRafMs: perfTiming.clickToFirstRafMs,
      clickToSecondRafPaintMs: perfTiming.clickToSecondRafPaintMs,
      clickToInteractiveMs: perfTiming.clickToInteractiveMs,
      ...domMetrics,
      jsHeapUsedMB: (getMetric('JSHeapUsedSize') / (1024 * 1024)).toFixed(2),
      jsEventListeners: getMetric('JSEventListeners'),
      scriptDurationSec: getMetric('ScriptDuration'),
      layoutDurationSec: getMetric('LayoutDuration'),
      recalcStyleDurationSec: getMetric('RecalcStyleDuration')
    };

    runsData.push(runResult);
    console.log(`Run ${run} Result:`);
    console.log(` - Surah loaded: ${domMetrics.currentSurahNum} (${domMetrics.surahTitle})`);
    console.log(` - Kufi Cards in DOM: ${domMetrics.kufiCardsCount}, Madani Cards in DOM: ${domMetrics.madaniCardsCount}`);
    console.log(` - Total Cards: ${domMetrics.totalCardsCount}`);
    console.log(` - Total DOM Elements in Page: ${domMetrics.totalDOMElements}`);
    console.log(` - Total SVG Elements: ${domMetrics.totalSvgElements}`);
    console.log(` - MushafDiffTable present in DOM: ${domMetrics.isDiffTableInDOM} (display: ${domMetrics.diffTableDisplayStyle})`);
    console.log(` - Click to First Paint (rAF): ${perfTiming.clickToFirstRafMs.toFixed(2)} ms`);
    console.log(` - LongTasks detected: ${domMetrics.longTasksCount} (total duration: ${domMetrics.longTasksTotalDurationMs.toFixed(2)} ms)`);

    await context.close();
  }

  await browser.close();

  // Summary statistics
  const medianOf = (key) => {
    const sorted = runsData.map(r => r[key]).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const summary = {
    runs: RUN_COUNT,
    medianFirstPaintMs: medianOf('clickToFirstRafMs').toFixed(2),
    medianSecondPaintMs: medianOf('clickToSecondRafPaintMs').toFixed(2),
    medianInteractiveMs: medianOf('clickToInteractiveMs').toFixed(2),
    medianCardsCount: medianOf('totalCardsCount'),
    medianDOMElements: medianOf('totalDOMElements'),
    medianSvgElements: medianOf('totalSvgElements'),
    medianTextNodes: medianOf('totalTextNodes'),
    medianLongTasksCount: medianOf('longTasksCount'),
    medianLongTaskDurationMs: medianOf('longTasksTotalDurationMs').toFixed(2),
    runsData
  };

  console.log('\n=== COMPREHENSIVE RUNTIME PROFILING RESULTS ===');
  console.log(JSON.stringify(summary, null, 2));
}

runProfiling().catch(err => {
  console.error('Profiling error:', err);
  process.exit(1);
});
