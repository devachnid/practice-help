import type { ImageMetadata } from 'astro';

const images = import.meta.glob<{ default: ImageMetadata }>(['../assets/captures/**/*.webp', '!../assets/captures/**/*.poster.webp']);
const posters = import.meta.glob<{ default: ImageMetadata }>('../assets/captures/**/*.poster.webp');
const videos = import.meta.glob<string>('../assets/captures/**/*.mp4', { query: '?url', import: 'default' });

const key = (name: string, ext: string) => `../assets/captures/${name}${ext}`;

function missing(name: string): never {
  throw new Error(`No capture named ${name}`);
}

/** A still capture ("area/name") as image metadata. Throws at build time if there is no such file. */
export async function loadShot(name: string): Promise<ImageMetadata> {
  const load = images[key(name, '.webp')];
  if (!load) missing(name);
  return (await load()).default;
}

/** A clip capture: the mp4 URL and its poster image. Throws at build time if either file is missing. */
export async function loadClip(name: string): Promise<{ video: string; poster: ImageMetadata }> {
  const video = videos[key(name, '.mp4')];
  const poster = posters[key(name, '.poster.webp')];
  if (!video || !poster) missing(name);
  return { video: await video(), poster: (await poster()).default };
}
