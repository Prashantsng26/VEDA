const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  
  // iPhone 14 size
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

  console.log('Navigating to http://localhost:3000/create...');
  try {
    await page.goto('http://localhost:3000/create', { waitUntil: 'networkidle0', timeout: 30000 });
    console.log('Page loaded successfully.');
    
    await page.screenshot({ path: 'screenshot_mobile_create.png', fullPage: true });
    console.log('Mobile screenshot saved as screenshot_mobile_create.png');
  } catch (err) {
    console.error('Failed to load page:', err);
  } finally {
    await browser.close();
  }
})();
