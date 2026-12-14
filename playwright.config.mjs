import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./e2e', outputDir:'.local/browser-tests', workers:1, reporter:'list', timeout:60000,
  use:{ channel:process.env.THIRDPASS_BROWSER || 'chrome', viewport:{width:1360,height:960} }
});
