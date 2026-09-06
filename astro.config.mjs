import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// Deployed as a GitHub Pages project site: https://dair133.github.io/FargladeBlog/
export default defineConfig({
  site: "https://dair133.github.io",
  base: "/FargladeBlog",
  trailingSlash: "always",
  integrations: [sitemap()],
  markdown: {
    shikiConfig: {
      theme: "github-dark-default",
      wrap: true,
    },
  },
});
