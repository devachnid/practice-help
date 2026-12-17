import { chromium, devices, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT, WORK_DIR } from './apps';
import { login, type AppKey } from './login';
import type { PersonaKey } from './personas';

export const OUT_DIR = join(ROOT, 'src', 'assets', 'captures');
export const RAW_DIR = join(WORK_DIR, 'raw');
export const MAX_CLIP_SECONDS = 40;
export const FIXED_TIME = new Date('2027-03-03T10:00:00Z');
export const DESKTOP = { width: 1280, height: 800 };
export const HIGHLIGHT_COLOUR = '#E8A33D';

// --lang makes Chromium's own widgets (date inputs) follow UK settings too.
export const launchOptions = {
  args: ['--lang=en-GB'],
  env: { ...process.env, LANGUAGE: 'en_GB', LC_ALL: 'en_GB.UTF-8' } as Record<string, string>,
  ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}),
};

export function checkDuration(seconds: number, name: string): void {
  if (seconds > MAX_CLIP_SECONDS) {
    throw new Error(`Clip "${name}" is ${seconds.toFixed(1)} s, longer than ${MAX_CLIP_SECONDS} seconds`);
  }
}

export function ffmpegArgs(raw: string, out: string): string[] {
  return [
    '-y', '-i', raw,
    '-an',
    '-c:v', 'libx264', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    out,
  ];
}

/** The one place that decides how every capture browser context looks. */
export function contextOptions(opts: { phone?: boolean; video?: boolean } = {}) {
  const base = opts.phone ? devices['iPhone 13'] : { viewport: DESKTOP };
  return {
    ...base,
    deviceScaleFactor: 2,
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    reducedMotion: 'reduce' as const,
    ...(opts.video
      ? { recordVideo: { dir: join(RAW_DIR, 'video'), size: opts.phone ? base.viewport : DESKTOP } }
      : {}),
  };
}

type Box = { x: number; y: number; width: number; height: number };
const EDGE = 3;
const BADGE = 26;

/** How a highlight is drawn. `side`: which top corner the badge sits at, outside
 *  the box ('right' when something sits just left of the control). `offset`: the
 *  gap between the element and the outline (4 px); less for tightly packed lines,
 *  so the outline stays in the gap between them. `inside`: the badge inside the
 *  outline at the left, for a wide button whose label is centred, when there is
 *  no room outside within the picture. */
export type HighlightOptions = { side?: 'left' | 'right'; offset?: number; inside?: boolean };

/** Where the outline and badge go, in viewport coordinates, kept inside the
 *  viewport. Outline sizes are outer (border-box) sizes. */
export function highlightGeometry(
  box: Box,
  viewport: { width: number; height: number },
  off = 4,
  bw = 3,
  side: 'left' | 'right' = 'left',
  inside = false,
) {
  const grow = off + bw;
  let left = box.x - grow;
  let top = box.y - grow;
  let right = box.x + box.width + grow;
  let bottom = box.y + box.height + grow;
  left = Math.max(left, EDGE);
  top = Math.max(top, EDGE);
  right = Math.min(right, viewport.width - EDGE);
  // Only clamp the bottom when the element itself is on screen vertically.
  if (box.y + box.height <= viewport.height) bottom = Math.min(bottom, viewport.height - EDGE);
  const outline = { left, top, width: right - left, height: bottom - top };
  const outsideLeft = side === 'right' ? box.x + box.width + grow - 4 : box.x - grow - 12;
  const outsideTop = box.y - grow - 12;
  const fitsOutside = !inside && outsideLeft >= EDGE && outsideLeft + BADGE <= viewport.width - EDGE && outsideTop >= EDGE;
  const badge = fitsOutside
    ? { left: outsideLeft, top: outsideTop }
    : { left: left + bw + 2, top: top + Math.max(bw + 2, (outline.height - BADGE) / 2) };
  return { outline, badge, badgeInside: !fitsOutside };
}

const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr}`);
  return r.stdout;
};

/** A browser context holding one persona's fresh session in one app. One app
 *  per context: both apps use the cookie name "sessionid" on 127.0.0.1. */
export async function personaContext(
  browser: Browser,
  persona: PersonaKey,
  app: AppKey,
  opts: { phone?: boolean; video?: boolean } = {},
): Promise<{ context: BrowserContext; baseURL: string }> {
  const c = login(persona, app);
  const baseURL = `http://127.0.0.1:${c.port}`;
  const context = await browser.newContext({ ...contextOptions(opts), baseURL });
  await context.addCookies([{ name: c.name, value: c.value, url: baseURL }]);
  return { context, baseURL };
}

/** A page frozen at the capture date. Timers keep running (setFixedTime only
 *  fixes what Date reports). */
export async function openPage(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.clock.setFixedTime(FIXED_TIME);
  return page;
}

/** PNG in .work/raw, then WebP (quality 82) in src/assets/captures. `clip` keeps one
 *  element; `rect` keeps a part of the viewport (CSS pixels). */
export async function shot(
  page: Page,
  name: string,
  opts: { fullPage?: boolean; clip?: Locator; rect?: { x: number; y: number; width: number; height: number } } = {},
): Promise<void> {
  const png = join(RAW_DIR, `${name}.png`);
  const out = join(OUT_DIR, `${name}.webp`);
  mkdirSync(dirname(png), { recursive: true });
  mkdirSync(dirname(out), { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const common = { path: png, animations: 'disabled', caret: 'hide' } as const;
  if (opts.clip) await opts.clip.screenshot(common);
  else if (opts.rect) await page.screenshot({ ...common, clip: opts.rect });
  else await page.screenshot({ ...common, fullPage: opts.fullPage ?? false });
  await clearHighlights(page);
  await sharp(png).webp({ quality: 82 }).toFile(out);
}

const HL_ATTR = 'data-capture-highlight';

/** Outline box (3 px, amber, 6 px radius, 4 px offset) and optional numbered badge. */
export async function highlight(page: Page, locator: Locator, label?: string, opts: HighlightOptions = {}): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('highlight: the element has no box (is it visible?)');
  await drawHighlight(page, box, label, opts);
}

/** One outline round two elements (a label and its value, say), from the top
 *  left of the first to the bottom right of the second. */
export async function highlightBoth(
  page: Page,
  first: Locator,
  second: Locator,
  label?: string,
  opts: HighlightOptions = {},
): Promise<void> {
  await first.scrollIntoViewIfNeeded();
  const a = await first.boundingBox();
  const b = await second.boundingBox();
  if (!a || !b) throw new Error('highlightBoth: an element has no box (is it visible?)');
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const right = Math.max(a.x + a.width, b.x + b.width);
  const bottom = Math.max(a.y + a.height, b.y + b.height);
  await drawHighlight(page, { x, y, width: right - x, height: bottom - y }, label, opts);
}

async function drawHighlight(page: Page, box: Box, label?: string, opts: HighlightOptions = {}): Promise<void> {
  const vp = page.viewportSize() ?? DESKTOP;
  const g = highlightGeometry(box, vp, opts.offset ?? 4, 3, opts.side ?? 'left', opts.inside ?? false);
  await page.evaluate(
    ({ g, label, colour, attr }) => {
      const sx = window.scrollX;
      const sy = window.scrollY;
      const mk = (css: string, text?: string) => {
        const d = document.createElement('div');
        d.setAttribute(attr, '');
        d.setAttribute('aria-hidden', 'true');
        d.style.cssText = `position:absolute;z-index:2147483647;pointer-events:none;box-sizing:border-box;${css}`;
        if (text) d.textContent = text;
        document.body.appendChild(d);
      };
      mk(
        `left:${g.outline.left + sx}px;top:${g.outline.top + sy}px;width:${g.outline.width}px;height:${g.outline.height}px;` +
          `border:3px solid ${colour};border-radius:6px;`,
      );
      if (label) {
        mk(
          `left:${g.badge.left + sx}px;top:${g.badge.top + sy}px;width:26px;height:26px;` +
            `border-radius:50%;background:${colour};color:#06283D;font:700 15px/26px system-ui,sans-serif;text-align:center;`,
          label,
        );
      }
    },
    { g, label, colour: HIGHLIGHT_COLOUR, attr: HL_ATTR },
  );
}

/** Clips only: a caption bar along the foot of the view, saying what the
 *  viewer is watching ("3. Choose the First day off"). It is a highlight
 *  overlay, so clearHighlights() removes it and a page reload drops it. */
export async function clipCaption(page: Page, text: string, avoid?: Locator): Promise<void> {
  // At the foot of the view, unless that would cover `avoid`: then at the top.
  const box = avoid ? await avoid.boundingBox() : null;
  const vp = page.viewportSize() ?? DESKTOP;
  const atTop = box !== null && box.y + box.height > vp.height - 110;
  await page.evaluate(
    ({ text, attr, atTop }) => {
      const d = document.createElement('div');
      d.setAttribute(attr, '');
      d.setAttribute('aria-hidden', 'true');
      d.style.cssText =
        `position:fixed;left:50%;${atTop ? 'top' : 'bottom'}:24px;transform:translateX(-50%);max-width:90%;z-index:2147483647;` +
        'pointer-events:none;background:#06283D;color:#fff;border-radius:8px;padding:10px 18px;' +
        'font:600 20px/1.3 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);';
      d.textContent = text;
      document.body.appendChild(d);
    },
    { text, attr: HL_ATTR, atTop },
  );
}

/** Pauses in a clip, in milliseconds: long enough to read a caption and see
 *  where the next change happens, then to see what it changed. */
export const CLIP_HOLD_BEFORE = 1600;
export const CLIP_HOLD_AFTER = 2800;

/** Clips only: one step, slow enough to follow. Outlines `target` with the
 *  caption, holds, then runs `action` (which may reload the page). */
export async function clipStep(page: Page, target: Locator, caption: string, action: () => Promise<unknown>): Promise<void> {
  await clearHighlights(page);
  await highlight(page, target);
  await clipCaption(page, caption, target);
  await page.waitForTimeout(CLIP_HOLD_BEFORE);
  await action();
  await clearHighlights(page);
}

/** Clips only: outlines what a step changed (a cost, a total) with a caption,
 *  and holds on it. */
export async function clipResult(page: Page, target: Locator, caption: string, ms = CLIP_HOLD_AFTER): Promise<void> {
  await clearHighlights(page);
  await highlight(page, target);
  await clipCaption(page, caption, target);
  await page.waitForTimeout(ms);
  await clearHighlights(page);
}

export async function clearHighlights(page: Page): Promise<void> {
  await page.evaluate((attr) => document.querySelectorAll(`[${attr}]`).forEach((e) => e.remove()), HL_ATTR);
}

/** Records fn as a clip: <name>.mp4 (H.264, no audio, at most 40 s) and
 *  <name>.poster.webp from its last frame. Pass phone: true for an iPhone 13 view. */
export async function clip(
  name: string,
  fn: (page: Page) => Promise<void>,
  persona: PersonaKey,
  app: AppKey,
  opts: { phone?: boolean } = {},
): Promise<void> {
  const browser = await chromium.launch(launchOptions);
  try {
    const { context } = await personaContext(browser, persona, app, { video: true, phone: opts.phone });
    const page = await openPage(context);
    const video = page.video()!;
    await fn(page);
    await context.close();
    const raw = await video.path();
    const out = join(OUT_DIR, `${name}.mp4`);
    mkdirSync(dirname(out), { recursive: true });
    const seconds = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).trim());
    checkDuration(seconds, name);
    run('ffmpeg', ffmpegArgs(raw, out));
    const lastPng = join(RAW_DIR, `${name}.poster.png`);
    mkdirSync(dirname(lastPng), { recursive: true });
    run('ffmpeg', ['-y', '-sseof', '-0.2', '-i', out, '-update', '1', '-frames:v', '1', lastPng]);
    await sharp(lastPng).webp({ quality: 82 }).toFile(join(OUT_DIR, `${name}.poster.webp`));
    rmSync(raw, { force: true });
  } finally {
    await browser.close();
  }
}

/** A rect (CSS pixels) from the top of `top` to the bottom of `bottom`, padded,
 *  for shot(..., { rect }). The viewport is first made as tall as the page and
 *  scrolled to the top, so the rect, highlights and screenshot all use the same
 *  coordinates. Call it before highlight(). */
export async function spanRect(page: Page, top: Locator, bottom: Locator, pad = 12) {
  const vp = page.viewportSize() ?? DESKTOP;
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > vp.height) await page.setViewportSize({ width: vp.width, height });
  await page.evaluate(() => window.scrollTo(0, 0));
  const a = await top.boundingBox();
  const b = await bottom.boundingBox();
  if (!a || !b) throw new Error('spanRect: an element has no box (is it visible?)');
  const x = Math.max(0, Math.min(a.x, b.x) - pad);
  const y = Math.max(0, a.y - pad);
  const right = Math.min(vp.width, Math.max(a.x + a.width, b.x + b.width) + pad);
  return { x, y, width: right - x, height: b.y + b.height + pad - y };
}

/** Clips only: Playwright's video draws no mouse pointer, so a drag or a
 *  right-click would look like magic. This draws one (an arrow that follows
 *  the mouse and darkens while a button is down) on every page the context
 *  opens from now on. Call it before the first goto. Capture-side only. */
export async function showPointer(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const draw = () => {
      const d = document.createElement('div');
      d.setAttribute('data-capture-pointer', '');
      d.setAttribute('aria-hidden', 'true');
      d.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:30px;z-index:2147483647;pointer-events:none;';
      d.innerHTML =
        '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M1 1 L1 23 L7 17.5 L11 27 L15 25.5 L11 16 L19 16 Z" ' +
        'fill="#06283D" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.body.appendChild(d);
      const path = d.querySelector('path')!;
      document.addEventListener('mousemove', (e) => { d.style.left = `${e.clientX - 1}px`; d.style.top = `${e.clientY - 1}px`; }, true);
      document.addEventListener('mousedown', () => path.setAttribute('fill', '#E8A33D'), true);
      document.addEventListener('mouseup', () => path.setAttribute('fill', '#06283D'), true);
    };
    if (document.body) draw();
    else document.addEventListener('DOMContentLoaded', draw);
  });
}

/** Clips only: a key the clip is about to press ("Ctrl + C"), shown for a
 *  moment as a dark label at the foot of the window, since a video shows no
 *  keyboard. Capture-side only. */
export async function keyHint(page: Page, text: string, ms = 1200): Promise<void> {
  await page.evaluate(
    ({ text, ms }) => {
      const d = document.createElement('div');
      d.setAttribute('aria-hidden', 'true');
      d.textContent = text;
      d.style.cssText =
        'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;pointer-events:none;' +
        'background:#06283D;color:#fff;font:700 22px/1 system-ui,sans-serif;padding:12px 20px;border-radius:8px;' +
        'box-shadow:0 4px 18px rgba(0,0,0,.3);';
      document.body.appendChild(d);
      setTimeout(() => d.remove(), ms);
    },
    { text, ms },
  );
  await page.waitForTimeout(500);
}

/** Moves the mouse to the middle of an element in small steps, so a clip
 *  shows the pointer travel. */
export async function moveTo(page: Page, target: Locator, steps = 15): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error('moveTo: the element has no box (is it visible?)');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
}
