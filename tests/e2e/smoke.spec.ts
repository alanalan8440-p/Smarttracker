import { test, expect } from '@playwright/test';

test.describe('BEAST MODE smoke & PWA checks', () => {
  test('landing page renders brand identity and navigation CTAs', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('BEAST MODE').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Get Started/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Sign In/i }).first()).toBeVisible();
  });

  test('manifest.webmanifest is served with valid installability fields', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.name).toContain('BEAST MODE');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBeTruthy();
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  test('service worker script is reachable without cache', async ({ request }) => {
    const res = await request.get('/sw.js');
    expect(res.ok()).toBeTruthy();
    const body = await res.text();
    expect(body).toContain("addEventListener('push'");
    expect(body).toContain("addEventListener('notificationclick'");
  });

  test('dispatch endpoint rejects unauthorized calls', async ({ request }) => {
    const res = await request.post('/api/notifications/dispatch');
    expect([401, 503]).toContain(res.status());
  });
});

