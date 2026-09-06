import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { SITE_DESCRIPTION, SITE_TITLE } from "../consts";
import { byNewest, withBase } from "../utils/posts";

export async function GET(context) {
  const posts = (await getCollection("posts", ({ data }) => !data.draft)).sort(byNewest);
  return rss({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    site: new URL(withBase("/"), context.site).href,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.published,
      link: withBase(`/posts/${post.id}/`),
    })),
  });
}
