/**
 * Auth session heuristic.
 *
 * Best-effort detection of whether the persistent profile is still logged in to
 * staging.asi1.ai. This is intentionally a heuristic: it never touches the
 * Google login flow, never enters credentials, and returns `false` on any error
 * so the caller can prompt the developer to run `pnpm auth:setup`.
 */

import type { Page } from 'playwright';
import type { LaunchLensConfig } from '@launchlens/shared';

/**
 * Navigate to staging and guess whether we are authenticated.
 *
 * IMPORTANT: the public ASI:One landing page renders a chat composer ("Ask
 * anything") even when logged OUT, so "a composer exists" is NOT sufficient
 * proof of auth. The reliable tell is the top-nav "Log in" / "Sign up" CTA,
 * which is replaced by the account/avatar menu once you are signed in.
 *
 * Signals (in priority order):
 *  - redirected to accounts.google.com                       → NOT authenticated
 *  - a visible "Log in" / "Sign up" / "Sign in" affordance   → NOT authenticated
 *  - no login CTA AND an app composer is rendered            → authenticated
 */
export async function isAuthenticated(
  page: Page,
  config: LaunchLensConfig,
): Promise<boolean> {
  try {
    await page.goto(config.stagingUrl, { waitUntil: 'domcontentloaded' });
    // Give the SPA a moment to render its shell.
    await page.waitForTimeout(2500).catch(() => {});

    // Hard signal: a redirect to Google sign-in means we are logged out.
    if (/accounts\.google\.com/i.test(page.url())) return false;

    // Logged-OUT signal takes priority over the composer: a visible login/signup
    // affordance means we are not authenticated, even though a composer is shown.
    const loginCta = page.getByText(/\b(log\s?in|sign\s?in|sign\s?up)\b/i);
    const ctaCount = await loginCta.count().catch(() => 0);
    for (let i = 0; i < Math.min(ctaCount, 6); i += 1) {
      if (await loginCta.nth(i).isVisible().catch(() => false)) return false;
    }

    // No visible login CTA + an app composer ⇒ an authenticated session.
    const composer = page.locator('textarea, [contenteditable="true"]');
    if ((await composer.count().catch(() => 0)) > 0) return true;

    // Could not confirm an authenticated shell — treat as not authenticated.
    return false;
  } catch {
    return false;
  }
}
