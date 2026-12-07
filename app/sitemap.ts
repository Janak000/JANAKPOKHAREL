import type { MetadataRoute } from "next";
import { getPosts, getServices, getSocialFeed, absoluteUrl, categorySlug, MIN_POSTS_TO_INDEX_CATEGORY } from "@/lib/cms";
import { VIDEOS_PATH } from "@/lib/social-embed";

export const revalidate = 3600;

/**
 * lastModified is emitted ONLY where a real content date exists.
 * Service rows use services.updated_at, set by a DB trigger on every edit.
 * Category pages are noindex (thin listings) and are left out entirely.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, services, social] = await Promise.all([getPosts(), getServices(), getSocialFeed()]);

  // Static pages take the newest real content date instead of a hardcoded one.
  const latest = new Date(
    Math.max(
      0,
      ...posts.map((p) => +new Date(p.updatedAt)),
      ...services.map((s) => (s.updatedAt ? +new Date(s.updatedAt) : 0))
    )
  );

  const staticPages: MetadataRoute.Sitemap = [
    "/",
    "/about",
    "/services",
    "/portfolio",
    "/blog",
    "/contact",
  ]
    // The videos page is noindex while empty, so only list it once it has posts.
    .concat(social.items.length > 0 ? [VIDEOS_PATH] : [])
    .map((path) => ({ url: absoluteUrl(path), lastModified: latest }));

  const servicePages: MetadataRoute.Sitemap = services.map((s) => ({
    url: absoluteUrl(`/services/${s.slug}`),
    ...(s.updatedAt ? { lastModified: new Date(s.updatedAt) } : {}),
  }));

  const postPages: MetadataRoute.Sitemap = posts.map((p) => ({
    url: absoluteUrl(`/blog/${p.slug}`),
    lastModified: new Date(p.updatedAt),
  }));

  // Category pages with enough posts are real topic hubs and are indexed; thin ones are not listed.
  const byCategory = new Map<string, number[]>();
  for (const p of posts) {
    const k = categorySlug(p.category);
    byCategory.set(k, [...(byCategory.get(k) ?? []), +new Date(p.updatedAt)]);
  }
  const categoryPages: MetadataRoute.Sitemap = [...byCategory.entries()]
    .filter(([, dates]) => dates.length >= MIN_POSTS_TO_INDEX_CATEGORY)
    .map(([slug, dates]) => ({
      url: absoluteUrl(`/blog/category/${slug}`),
      lastModified: new Date(Math.max(...dates)),
    }));

  return [...staticPages, ...servicePages, ...postPages, ...categoryPages];
}
