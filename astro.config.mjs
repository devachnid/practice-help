import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

export default defineConfig({
  site: 'https://help.ashgrovemedicalgroup.app',
  integrations: [
    starlight({
      title: 'Practice Help',
      logo: { src: './src/assets/logo.svg', alt: 'Ashgrove Medical Group' },
      defaultLocale: 'root',
      locales: { root: { label: 'English', lang: 'en-GB' } },
      customCss: ['./src/styles/brand.css'],
      head: [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } }],
      plugins: [starlightLinksValidator()],
    }),
  ],
});
