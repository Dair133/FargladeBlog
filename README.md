# FarGlade Devlog

A small static development blog built with Astro. Posts live in `src/content/posts` and are written in Markdown.

## Local development

```sh
npm install
npm run dev
```

## Production build

```sh
npm run build
npm run preview
```

Before deploying, replace the placeholder details in `src/consts.ts`, update the `site` URL in `astro.config.mjs`, and replace the sample post content and images.

The generated `dist` directory can be deployed to any static host. Presets for GitHub Pages and Cloudflare Pages are included in `.github/workflows/deploy.yml` and `wrangler.jsonc`.
