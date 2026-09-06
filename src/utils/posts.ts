import type { CollectionEntry } from "astro:content";

export type Post = CollectionEntry<"posts">;

export const byNewest = (a: Post, b: Post) =>
  b.data.published.valueOf() - a.data.published.valueOf();

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat("en-IE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);

export const getReadingTime = (body: string) => {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
};

/** Prefix a site-absolute path ("/about/") with the configured base URL. */
export const withBase = (path: string) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
};
