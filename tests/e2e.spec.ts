import { test, expect } from '@playwright/test';

test('App should load and show Dashboard', async ({ page }) => {
  // Assuming Vite runs on port 1420 by default for Tauri
  await page.goto('http://localhost:1420/');

  // Check if the Dashboard title is visible
  await expect(page.locator('h1')).toContainText('Dashboard');
  
  // Check if there are some basic elements
  await expect(page.locator('text=Proyectos Totales')).toBeVisible();
});
