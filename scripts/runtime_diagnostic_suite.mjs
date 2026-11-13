import { chromium } from '/usr/local/share/bun-global/node_modules/playwright/index.mjs';

async function executeRuntimeSuite() {
  console.log('=== STARTING RUNTIME DIAGNOSTIC SUITE IN CHROMIUM ===\n');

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
  const runs = [];

  for (let r = 1; r <= RUN_COUNT; r++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // Enable CDP Performance domain
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    // Instrument the page prior to load
    await page.addInitScript(() => {
      window.__REACT_RENDER_EVENTS__ = [];
      window.__LONG_TASKS__ = [];
      window.__DOM_INJECTIONS__ = [];

      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            window.__LONG_TASKS__.push({
              name: entry.name,
              startTime: entry.startTime,
              duration: entry.duration
            });
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      } catch (e) {}
    });

    // Navigate to local dev server
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600); // Settle initial load

    // 1. Initial State Check before opening the tool
    const preClickState = await page.evaluate(() => {
      const mushafLabEl = document.getElementById('mushaf-dual-reading-canvas');
      const diffTableEl = document.querySelector('table');
      return {
        isMushafLabMounted: Boolean(mushafLabEl),
        isDiffTableMounted: Boolean(diffTableEl),
        totalDomNodes: document.querySelectorAll('*').length
      };
    });

    // Open dropdown menu
    await page.locator('button[title*="عرض أدوات قسم المصاحف"]').click();
    await page.waitForTimeout(300);

    // 2. Set up high-resolution DOM mutation observer & performance timestamps
    await page.evaluate(() => {
      window.__TIMELINE__ = {
        clickStart: 0,
        clickSyncEnd: 0,
        firstMutation: 0,
        lastMutation: 0,
        firstRaf: 0,
        secondRaf: 0,
        interactive: 0,
        mutationsCount: 0,
        nodesAdded: 0,
        surahStates: []
      };

      const obs = new MutationObserver((mutations) => {
        const now = performance.now();
        if (window.__TIMELINE__.firstMutation === 0) {
          window.__TIMELINE__.firstMutation = now;
        }
        window.__TIMELINE__.lastMutation = now;
        window.__TIMELINE__.mutationsCount += mutations.length;

        for (const m of mutations) {
          window.__TIMELINE__.nodesAdded += m.addedNodes.length;
        }

        // Check if surah number changed during DOM mutations
        const sel = document.querySelector('select');
        if (sel && sel.value) {
          if (!window.__TIMELINE__.surahStates.includes(sel.value)) {
            window.__TIMELINE__.surahStates.push(sel.value);
          }
        }
      });

      obs.observe(document.body, { childList: true, subtree: true });
      window.__mutObs__ = obs;
    });

    // 3. Trigger Click on "مقارنة آيات المصحفين" and measure
    const timing = await page.evaluate(async () => {
      const toolBtn = Array.from(document.querySelectorAll('button')).find(b => 
        b.innerText.includes('مقارنة آيات المصحفين')
      );

      const t0 = performance.now();
      window.__TIMELINE__.clickStart = t0;

      // Click
      toolBtn.click();
      window.__TIMELINE__.clickSyncEnd = performance.now();

      // Wait for React to finish rendering and committing to DOM, scheduled on rAF
      await new Promise(res => requestAnimationFrame(res));
      window.__TIMELINE__.firstRaf = performance.now();

      // Wait for next rAF (when the browser compositor actually paints the pixels)
      await new Promise(res => requestAnimationFrame(res));
      window.__TIMELINE__.secondRaf = performance.now();

      // Short wait for event loop to clear and become idle for interaction
      await new Promise(res => setTimeout(res, 250));
      window.__TIMELINE__.interactive = performance.now();

      if (window.__mutObs__) window.__mutObs__.disconnect();

      return {
        clickStart: window.__TIMELINE__.clickStart,
        clickSyncEnd: window.__TIMELINE__.clickSyncEnd,
        firstMutation: window.__TIMELINE__.firstMutation,
        lastMutation: window.__TIMELINE__.lastMutation,
        firstRaf: window.__TIMELINE__.firstRaf,
        secondRaf: window.__TIMELINE__.secondRaf,
        interactive: window.__TIMELINE__.interactive,
        mutationsCount: window.__TIMELINE__.mutationsCount,
        nodesAdded: window.__TIMELINE__.nodesAdded,
        surahStates: window.__TIMELINE__.surahStates
      };
    });

    // 4. Detailed DOM Census & Verification
    const postCensus = await page.evaluate(() => {
      const kufiCards = document.querySelectorAll('[id^="kufi-ayah-"]');
      const madaniCards = document.querySelectorAll('[id^="madani-ayah-"]');
      const allElements = document.querySelectorAll('*');
      const svgElements = document.querySelectorAll('svg');

      // Count text nodes
      let textNodes = 0;
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) {
        if (tw.currentNode.nodeValue.trim().length > 0) textNodes++;
      }

      // Check current surah
      const sel = document.querySelector('select');
      const surahNum = sel ? sel.value : 'unknown';
      const surahTitle = document.querySelector('.font-heading.text-base')?.textContent?.trim() || '';

      // Check MushafDiffTable in DOM
      // Look for the specific table element or header of MushafDiffTable
      const diffTableHeader = Array.from(document.querySelectorAll('h2')).find(h => 
        h.textContent.includes('جدول فوارق المصاحف')
      );
      const isDiffTableMounted = Boolean(diffTableHeader);
      const diffTableContainer = diffTableHeader ? diffTableHeader.closest('[style*="display"]') : null;
      const diffTableDisplayStyle = diffTableContainer ? diffTableContainer.style.display : 'none';
      const diffTableElementsCount = diffTableContainer ? diffTableContainer.querySelectorAll('*').length : 0;

      // Check if all cards exist in DOM prior to scrolling
      const kufiContainer = document.querySelector('div[class*="overflow-y-auto"]');
      const containerScrollTop = kufiContainer ? kufiContainer.scrollTop : -1;
      const containerScrollHeight = kufiContainer ? kufiContainer.scrollHeight : -1;

      return {
        currentSurahNum: surahNum,
        surahTitle,
        kufiCardsCount: kufiCards.length,
        madaniCardsCount: madaniCards.length,
        totalCardsCount: kufiCards.length + madaniCards.length,
        totalDomElements: allElements.length,
        totalSvgElements: svgElements.length,
        totalTextNodes: textNodes,
        isDiffTableMounted,
        diffTableDisplayStyle,
        diffTableElementsCount,
        containerScrollTop,
        containerScrollHeight,
        longTasks: window.__LONG_TASKS__ || []
      };
    });

    // CDP Performance metrics
    const metricsRes = await cdp.send('Performance.getMetrics');
    const getMetric = (name) => {
      const item = metricsRes.metrics.find(x => x.name === name);
      return item ? item.value : 0;
    };

    const jsExecutionDurationMs = (getMetric('ScriptDuration') * 1000);
    const layoutDurationMs = (getMetric('LayoutDuration') * 1000);
    const recalcStyleDurationMs = (getMetric('RecalcStyleDuration') * 1000);
    const jsHeapUsedMB = (getMetric('JSHeapUsedSize') / (1024 * 1024));

    // Phase intervals
    const clickToSyncMs = timing.clickSyncEnd - timing.clickStart;
    const clickToFirstMutationMs = timing.firstMutation > 0 ? (timing.firstMutation - timing.clickStart) : 0;
    const clickToLastMutationMs = timing.lastMutation > 0 ? (timing.lastMutation - timing.clickStart) : 0;
    const clickToFirstPaintMs = timing.firstRaf - timing.clickStart;
    const clickToSecondPaintMs = timing.secondRaf - timing.clickStart;
    const clickToInteractiveMs = timing.interactive - timing.clickStart;

    const runData = {
      run: r,
      preClickState,
      timing: {
        clickToSyncMs,
        clickToFirstMutationMs,
        clickToLastMutationMs,
        clickToFirstPaintMs,
        clickToSecondPaintMs,
        clickToInteractiveMs
      },
      postCensus,
      cdp: {
        jsExecutionDurationMs,
        layoutDurationMs,
        recalcStyleDurationMs,
        jsHeapUsedMB
      }
    };

    runs.push(runData);

    console.log(`Run ${r}:`);
    console.log(`  - Surah loaded: ${postCensus.currentSurahNum} (${postCensus.surahTitle})`);
    console.log(`  - Surah States Observed during transition: [${timing.surahStates.join(', ')}]`);
    console.log(`  - Cards in DOM: ${postCensus.totalCardsCount} (${postCensus.kufiCardsCount} Kufi + ${postCensus.madaniCardsCount} Madani)`);
    console.log(`  - Total DOM Elements: ${postCensus.totalDomElements}, Text Nodes: ${postCensus.totalTextNodes}, SVGs: ${postCensus.totalSvgElements}`);
    console.log(`  - MushafDiffTable Mounted in DOM: ${postCensus.isDiffTableMounted} (display: ${postCensus.diffTableDisplayStyle}, child nodes: ${postCensus.diffTableElementsCount})`);
    console.log(`  - Click to Sync End: ${clickToSyncMs.toFixed(2)} ms`);
    console.log(`  - Click to Last DOM Mutation: ${clickToLastMutationMs.toFixed(2)} ms`);
    console.log(`  - Click to First Visible Paint (rAF 1): ${clickToFirstPaintMs.toFixed(2)} ms`);
    console.log(`  - Click to Composited Paint (rAF 2): ${clickToSecondPaintMs.toFixed(2)} ms`);
    console.log(`  - Click to Interactive: ${clickToInteractiveMs.toFixed(2)} ms`);
    console.log(`  - Long Tasks count: ${postCensus.longTasks.length}`);

    await context.close();
  }

  await browser.close();

  // Compute Medians
  const median = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };

  const report = {
    totalRuns: RUN_COUNT,
    medianClickToSyncMs: median(runs.map(r => r.timing.clickToSyncMs)).toFixed(2),
    medianClickToFirstMutationMs: median(runs.map(r => r.timing.clickToFirstMutationMs)).toFixed(2),
    medianClickToLastMutationMs: median(runs.map(r => r.timing.clickToLastMutationMs)).toFixed(2),
    medianClickToFirstPaintMs: median(runs.map(r => r.timing.clickToFirstPaintMs)).toFixed(2),
    medianClickToSecondPaintMs: median(runs.map(r => r.timing.clickToSecondPaintMs)).toFixed(2),
    medianClickToInteractiveMs: median(runs.map(r => r.timing.clickToInteractiveMs)).toFixed(2),
    medianTotalCardsCount: median(runs.map(r => r.postCensus.totalCardsCount)),
    medianTotalDomElements: median(runs.map(r => r.postCensus.totalDomElements)),
    medianTotalSvgElements: median(runs.map(r => r.postCensus.totalSvgElements)),
    medianTotalTextNodes: median(runs.map(r => r.postCensus.totalTextNodes)),
    medianDiffTableChildElements: median(runs.map(r => r.postCensus.diffTableElementsCount)),
    runs
  };

  const fs = await import('fs');
  fs.writeFileSync('scripts/profiling_report.json', JSON.stringify(report, null, 2));
  console.log('\n=== RUNTIME DIAGNOSTIC COMPLETE ===');
  console.log(JSON.stringify(report, null, 2));
}

executeRuntimeSuite().catch(err => {
  console.error('Suite error:', err);
  process.exit(1);
});
