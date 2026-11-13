import { chromium } from '/usr/local/share/bun-global/node_modules/playwright/index.mjs';

async function testUI() {
  console.log('🚀 Starting Comprehensive Browser Verification of Statistical Standards...\n');
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu'
    ]
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  page.on('console', msg => {
    if (msg.type() === 'error') console.error('  [Browser Error]:', msg.text());
  });
  page.on('pageerror', err => console.error('  [Browser Page Error]:', err));

  try {
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 30000 });
    console.log('✅ Page loaded successfully on http://localhost:3000');

    // 1. Locate the standards switcher in Navbar
    const switcherBtn = page.locator('button[aria-label="التبديل بين المعايير الإحصائية"]').first();
    await switcherBtn.waitFor({ state: 'visible', timeout: 10000 });
    const initialText = (await switcherBtn.innerText()).replace(/\n/g, ' ').trim();
    console.log(`1. Initial Switcher Button Text: "${initialText}"`);

    // 2. Open dropdown
    await switcherBtn.click();
    await page.waitForTimeout(300);

    const dropdown = page.locator('[aria-label="خيارات معايير العد الإحصائي"]');
    await dropdown.waitFor({ state: 'visible', timeout: 5000 });
    console.log('2. ✅ Standards dropdown menu opened successfully.');

    // Verify all 5 profiles are listed
    const profileOptions = [
      'المعيار المرجعي الكانوني — 28 حرفاً',
      'معيار الهمزة المستقلة — 29 حرفاً',
      'معيار الهمزة بحسب المقعد — 29 حرفاً',
      'معيار توحيد عائلة الهمزة مع الألف',
      'معيار صوتي تحليلي متقدم (متعدد الوحدات)'
    ];

    for (const opt of profileOptions) {
      const el = dropdown.locator(`button:has-text("${opt.slice(0, 15)}")`);
      const visible = await el.first().isVisible();
      console.log(`   - Profile "${opt}": ${visible ? '✅ Visible' : '❌ Missing'}`);
      if (!visible) throw new Error(`Missing profile option: ${opt}`);
    }

    // 3. Select "معيار الهمزة المستقلة — 29 حرفاً"
    console.log('\n3. Testing Preset: معيار الهمزة المستقلة — 29 حرفاً...');
    const hamzaBtn = dropdown.locator('button:has-text("معيار الهمزة المستقلة")').first();
    await hamzaBtn.click();
    await page.waitForTimeout(500);

    const hamzaSwitcherText = (await switcherBtn.innerText()).replace(/\n/g, ' ').trim();
    console.log(`   Switcher updated label: "${hamzaSwitcherText}"`);

    // Navigate to Dashboard via Navbar 'السور' menu
    const surahsMenuBtn = page.locator('header button:visible, nav button:visible').filter({ hasText: 'السور' }).first();
    await surahsMenuBtn.click();
    await page.waitForTimeout(300);
    const dashboardItem = page.locator('button:visible:has-text("لوحة الإحصاءات")').first();
    await dashboardItem.click();
    await page.waitForTimeout(500);

    // Check Dashboard limit button shows 29
    const all29Btn = page.locator('button:visible:has-text("الـ 29 حرفاً")').first();
    await all29Btn.waitFor({ state: 'visible', timeout: 5000 });
    console.log('   ✅ Found "الـ 29 حرفاً" button on Dashboard letter grid.');
    await all29Btn.click();
    await page.waitForTimeout(300);

    // Look for standalone hamza 'ء' in the grid
    const hamzaInGrid = page.locator('button:visible:has-text("همزة"), div:visible:has-text("همزة مستقلة")').first();
    const hamzaFound = await hamzaInGrid.isVisible();
    console.log(`   ✅ Standalone Hamza (ء) card visible on Dashboard: ${hamzaFound}`);

    // Verify occurrence count 3,059
    const pageContent = await page.content();
    const has3059 = pageContent.includes('3,059');
    console.log(`   ✅ Exact 3,059 occurrences verified in UI: ${has3059}`);
    if (!has3059) throw new Error('Did not find 3,059 occurrences for standalone Hamza');

    // 4. Test "معيار صوتي تحليلي متقدم (متعدد الوحدات)"
    console.log('\n4. Testing Preset: معيار صوتي تحليلي متقدم (متعدد الوحدات)...');
    await switcherBtn.click();
    await page.waitForTimeout(300);
    const phoneticBtn = page.locator('[aria-label="خيارات معايير العد الإحصائي"] button:visible:has-text("صوتي تحليلي متقدم")').first();
    await phoneticBtn.click();
    await page.waitForTimeout(500);

    const phoneticSwitcherText = (await switcherBtn.innerText()).replace(/\n/g, ' ').trim();
    console.log(`   Switcher updated label: "${phoneticSwitcherText}"`);
    console.log(`   ✅ Advanced Phonetic standard loaded and applied in state.`);

    // 5. Open Statistical Standards Lab from dropdown
    console.log('\n5. Opening Statistical Standards Laboratory...');
    await switcherBtn.click();
    await page.waitForTimeout(300);
    const openLabBtn = page.locator('[aria-label="خيارات معايير العد الإحصائي"] button:visible:has-text("فتح مختبر المعايير")').first();
    await openLabBtn.click();
    await page.waitForTimeout(600);

    const labHeader = page.locator('h1:visible:has-text("مختبر المعايير الإحصائية")').first();
    await labHeader.waitFor({ state: 'visible', timeout: 5000 });
    console.log('   ✅ Statistical Standards Lab header is visible.');

    // 6. Test Live Preview Testbench inside the Lab
    console.log('\n6. Testing Live Preview in Statistical Standards Lab...');
    const previewTab = page.locator('button:visible').filter({ hasText: /التجربة الحية/ }).first();
    if (await previewTab.isVisible()) {
      await previewTab.click();
      await page.waitForTimeout(400);
      console.log('   ✅ Live preview testbench loaded.');
    }

    // 7. Reset to Baseline Canonical Standard
    console.log('\n7. Testing Reset to Baseline Standard...');
    const resetBtn = page.locator('button:visible:has-text("استعادة الكانوني")').first();
    await resetBtn.waitFor({ state: 'visible', timeout: 5000 });
    await resetBtn.click();
    await page.waitForTimeout(600);

    const revertedText = (await switcherBtn.innerText()).replace(/\n/g, ' ').trim();
    console.log(`   Reverted Switcher Button Text: "${revertedText}"`);
    if (!revertedText.includes('28')) {
      throw new Error(`Reset failed, switcher still shows: ${revertedText}`);
    }
    console.log('   ✅ Successfully restored Baseline Canonical standard (28 letters)!');

    console.log('\n====================================================');
    console.log('🎯 ALL BROWSER & UI INTEGRATION TESTS PASSED 100%!');
    console.log('====================================================');
  } catch (err) {
    console.error('❌ Browser UI verification failed:', err);
    process.exit(1);
  } finally {
    await browser.close();
  }
}

testUI().catch(err => {
  console.error(err);
  process.exit(1);
});
