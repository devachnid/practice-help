import type { Browser, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { contextOptions, highlight, openPage, shot } from '../helpers';
import { manage, readPins, resetApps, sessionKey, stopApps } from '../apps';
import { login } from '../login';
import { PERSONAS, personaEmail } from '../personas';

test.beforeAll(async () => {
  test.setTimeout(180_000);
  await resetApps();
});
test.afterAll(async () => {
  await stopApps();
});

const pins = readPins();
// Practice HR on "localhost", not 127.0.0.1: a passkey needs a host name (an IP
// address is not a valid passkey domain, and the login page would show that error).
const HR = `http://localhost:${pins['practice-hr'].port}`;
const SC = `http://127.0.0.1:${pins['shift-central'].port}`;
const SOPHIE = PERSONAS.employee.email;

/** A fresh, signed-out context, as a person sees the app before signing in.
 *  Practice HR's login card is narrow: a 720-wide window keeps it readable. */
async function signedOut(browser: Browser, baseURL: string): Promise<Page> {
  const options = contextOptions();
  const viewport = baseURL === HR ? { width: 720, height: 900 } : options.viewport;
  const context = await browser.newContext({ ...options, viewport, baseURL });
  return openPage(context);
}

/** A persona's login.py session in Practice HR, on the localhost address. */
async function hrAs(browser: Browser, persona: 'employee' | 'pm'): Promise<Page> {
  const c = login(persona, 'hr');
  const context = await browser.newContext({ ...contextOptions(), baseURL: HR });
  await context.addCookies([{ name: c.name, value: c.value, url: HR }]);
  return openPage(context);
}

/** Gives Sophie a passkey through her Account page, as she would add one. A
 *  virtual authenticator stands in for the device's own prompt. */
async function addPasskeyForSophie(browser: Browser, name: string): Promise<void> {
  const page = await hrAs(browser, 'employee');
  await page.goto('/accounts/account/');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
  const form = page.locator('#passkey-form');
  await form.getByLabel('Passkey name').fill(name);
  await form.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
  await page.context().close();
}

/** Runs Python in Practice HR's shell (capture env, same clock) and returns its last line. */
function hrShell(code: string, env: Record<string, string> = {}): string {
  const r = manage('practice-hr', ['shell', '-c', code], env);
  if (r.status !== 0) throw new Error(`practice-hr shell failed: ${r.stderr}`);
  return r.stdout.trim().split('\n').pop()!.trim();
}

/** The path of an emailed password link for a login, minted as the app mints it
 *  (accounts/mail.py). With a password set first it is a reset link; without one,
 *  an invitation. */
function passwordLink(email: string, setPassword: boolean): string {
  return hrShell(
    [
      'import os',
      'from django.contrib.auth import get_user_model',
      'from django.contrib.auth.tokens import default_token_generator',
      'from django.urls import reverse',
      'from django.utils.encoding import force_bytes',
      'from django.utils.http import urlsafe_base64_encode',
      'u = get_user_model().objects.get(email__iexact=os.environ["LINK_EMAIL"])',
      'if os.environ["LINK_SET_PASSWORD"] == "1":',
      '    u.set_password("capture-only-" + os.urandom(8).hex()); u.save()',
      'print(reverse("password_reset_confirm", kwargs={"uidb64": urlsafe_base64_encode(force_bytes(u.pk)), "token": default_token_generator.make_token(u)}))',
    ].join('\n'),
    { LINK_EMAIL: email, LINK_SET_PASSWORD: setPassword ? '1' : '0' },
  );
}

test('sign-in: the two login pages, a wrong password, a first sign-in and not yet on the rota', async ({ browser }) => {
  // Shift Central's login page offers only the practice account.
  const sc = await signedOut(browser, SC);
  await sc.goto('/accounts/login/');
  const practice = sc.getByRole('link', { name: 'Sign in with the practice account' });
  await expect(practice).toBeVisible();
  await highlight(sc, practice, '1');
  await shot(sc, 'getting-started/sign-in-1', { clip: sc.locator('.auth-card') });

  // Practice HR's Log in page (the hand-off itself is not run).
  const hr = await signedOut(browser, HR);
  await hr.goto('/accounts/login/');
  await expect(hr.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(hr.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
  await highlight(hr, hr.locator('#login-form'), '2');
  await shot(hr, 'getting-started/sign-in-2', { clip: hr.locator('.auth-wrap') });

  // A wrong password.
  await hr.getByLabel('Email').fill(SOPHIE);
  await hr.getByLabel('Password').fill('not-the-password');
  await hr.getByRole('button', { name: 'Log in', exact: true }).click();
  const error = hr.locator('.auth-card .errorlist, .auth-card .field-error').first();
  await expect(error).toBeVisible();
  await highlight(hr, error);
  await shot(hr, 'getting-started/sign-in-3', { clip: hr.locator('.auth-wrap') });

  // The first sign-in: the invitation link's page (Ines Costa has never set a password).
  const invite = await signedOut(browser, HR);
  await invite.goto(passwordLink(personaEmail('Ines', 'Costa'), false));
  await expect(invite.getByRole('heading', { name: /Welcome/ })).toBeVisible();
  await highlight(invite, invite.getByRole('button', { name: 'Set password and sign in' }), '3');
  await shot(invite, 'getting-started/sign-in-4', { clip: invite.locator('.auth-wrap') });

  // A login that names no person in Shift Central.
  const key = sessionKey('shift-central', personaEmail('Ines', 'Costa'), false, true);
  const waitCtx = await browser.newContext({ ...contextOptions(), baseURL: SC });
  await waitCtx.addCookies([{ name: 'sessionid', value: key, url: SC }]);
  const waiting = await openPage(waitCtx);
  await waiting.goto('/');
  await expect(waiting).toHaveURL(/\/accounts\/not-on-rota\/$/);
  await expect(waiting.getByRole('heading', { name: "You're not yet on the rota" })).toBeVisible();
  await shot(waiting, 'getting-started/sign-in-5', { clip: waiting.locator('.auth-card') });
});

test('add-a-passkey: the offer after signing in, the Account page and the passkey listed', async ({ browser }) => {
  const page = await hrAs(browser, 'employee');
  await page.setViewportSize({ width: 1024, height: 360 });
  await page.goto('/');
  const nudge = page.locator('#passkey-nudge');
  await expect(nudge).toBeVisible();
  await highlight(page, nudge.getByRole('button', { name: 'Add a passkey' }));
  await shot(page, 'getting-started/add-a-passkey-1');

  // The other way in: your email address at the top right opens Account.
  await page.getByRole('button', { name: 'Not now' }).click();
  const me = page.getByRole('link', { name: SOPHIE });
  await highlight(page, me); // no badge: there is no room beside it, and it would cover the address
  await shot(page, 'getting-started/add-a-passkey-2');
  await me.click();
  await expect(page.getByRole('heading', { name: 'Account' })).toBeVisible();

  // A virtual authenticator stands in for the device's own prompt, which is not shown.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true },
  });
  await page.setViewportSize({ width: 760, height: 900 });
  const card = page.locator('.card', { has: page.locator('#passkey-form') });
  const form = page.locator('#passkey-form');
  await form.getByLabel('Passkey name').fill('My laptop');
  await highlight(page, form, '2');
  await shot(page, 'getting-started/add-a-passkey-3', { clip: card });

  await form.getByRole('button', { name: 'Add a passkey' }).click();
  const row = page.getByRole('row', { name: /My laptop/ });
  await expect(row).toBeVisible();
  await highlight(page, row);
  await shot(page, 'getting-started/add-a-passkey-4', { clip: card });
});

test('forgotten-password: the link, the form, the email page, a new password and a lockout', async ({ browser }) => {
  const page = await signedOut(browser, HR);
  await page.goto('/accounts/login/');
  const forgot = page.getByRole('link', { name: 'Forgotten your password?' });
  await highlight(page, forgot, '1');
  await shot(page, 'getting-started/forgotten-password-1', { clip: page.locator('.auth-wrap') });

  await forgot.click();
  await expect(page.getByRole('heading', { name: 'Forgotten your password?' })).toBeVisible();
  await page.getByLabel('Email').fill(SOPHIE);
  await highlight(page, page.getByRole('button', { name: 'Send me a link' }), '2');
  await shot(page, 'getting-started/forgotten-password-2', { clip: page.locator('.auth-wrap') });

  // No email relay in the capture: the app shows the same page either way.
  await page.getByRole('button', { name: 'Send me a link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await shot(page, 'getting-started/forgotten-password-3', { clip: page.locator('.auth-wrap') });

  // The link in "Reset your Practice HR password" (Sophie given a password first).
  // She has a passkey too, made here, so the page offers Also remove all my passkeys.
  await addPasskeyForSophie(browser, 'Work PC');
  const reset = await signedOut(browser, HR);
  await reset.goto(passwordLink(SOPHIE, true));
  await expect(reset.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  await expect(reset.getByLabel('Also remove all my passkeys')).toBeVisible();
  await highlight(reset, reset.getByRole('button', { name: 'Change password and sign in' }), '4');
  await shot(reset, 'getting-started/forgotten-password-4', { clip: reset.locator('.auth-wrap') });

  // Five wrong passwords: Too many attempts.
  const locked = await signedOut(browser, HR);
  for (let i = 0; i < 6; i++) {
    await locked.goto('/accounts/login/');
    await locked.getByLabel('Email').fill(SOPHIE);
    await locked.getByLabel('Password').fill(`wrong-${i}`);
    await locked.getByRole('button', { name: 'Log in', exact: true }).click();
    if (await locked.getByRole('heading', { name: 'Too many attempts' }).isVisible()) break;
  }
  await expect(locked.getByRole('heading', { name: 'Too many attempts' })).toBeVisible();
  await highlight(locked, locked.locator('.auth-card ul'));
  await shot(locked, 'getting-started/forgotten-password-5', { clip: locked.locator('.auth-wrap') });
});

test('finding-your-way: the menus of both apps, as an employee and as a manager', async ({ browser, asPersona }) => {
  for (const [persona, n] of [['employee', 1], ['pm', 2]] as const) {
    const hr = await hrAs(browser, persona);
    // Keep the passkey offer away (it shows only to some browsers, just after
    // signing in): the snooze the Not now button sets, set before the page loads.
    await hr.addInitScript(() => localStorage.setItem('rota-passkey-snooze', '99999999999999'));
    await hr.setViewportSize({ width: 1280, height: 260 });
    await hr.goto('/');
    await expect(hr.locator('#passkey-nudge')).toBeHidden();
    // The left part only: the menu, without the email address and Log out at the far right.
    await shot(hr, `getting-started/finding-your-way-hr-${n}`, { rect: { x: 0, y: 0, width: 720, height: 140 } });
  }
  for (const [persona, n] of [['employee', 1], ['pm', 2]] as const) {
    const sc = await asPersona(persona, 'sc');
    await sc.setViewportSize({ width: 800, height: 640 });
    await sc.goto('/rota/');
    await sc.locator('.nav-item[data-nav="time-off"]').hover();
    await expect(sc.locator('.nav-item[data-nav="time-off"] .nav-flyout')).toBeVisible();
    await shot(sc, `getting-started/finding-your-way-sc-${n}`);
  }
});

test('put-shift-central-on-your-phone: the bottom bar, Menu and the Notifications page', async ({ phone }) => {
  const page = await phone('employee', 'sc');
  await page.goto('/rota/');
  const bar = page.locator('.sidebar');
  await expect(bar.locator('.phone-menu summary')).toBeVisible();
  await highlight(page, bar); // no badge: it would cover Rota
  await shot(page, 'getting-started/put-shift-central-on-your-phone-1');

  await bar.locator('.phone-menu summary').click();
  const notifications = page.locator('.phone-menu-panel').getByRole('link', { name: 'Notifications', exact: true });
  await notifications.scrollIntoViewIfNeeded();
  await highlight(page, notifications); // no badge: it would cover the label
  await shot(page, 'getting-started/put-shift-central-on-your-phone-2');

  await notifications.click();
  await expect(page.getByRole('heading', { name: 'Notifications on this phone' })).toBeVisible();
  await expect(page.getByText('Phone notifications are not switched on for this practice yet.')).toBeVisible();
  await shot(page, 'getting-started/put-shift-central-on-your-phone-3');
});
