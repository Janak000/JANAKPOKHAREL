import type {
  PageLinks,
  FooterColumn,
  FooterContent,
  SocialFeed,
  AboutContent,
  BlogSettings,
  ContactContent,
  Hero,
  HomeContent,
  PortfolioPageContent,
  Post,
  Project,
  ResumeEntry,
  Service,
  ServicesPageContent,
  SiteSettings,
} from "./types";
import {
  fallbackPageLinks,
  fallbackFooter,
  fallbackSocialFeed,
  fallbackAbout,
  fallbackBlogSettings,
  fallbackContact,
  fallbackHero,
  fallbackHome,
  fallbackPortfolioPage,
  fallbackPosts,
  fallbackProjects,
  fallbackResume,
  fallbackServices,
  fallbackServicesPage,
  fallbackSettings,
} from "./fallback-content";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const cmsEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const REVALIDATE_SECONDS = 120;

/**
 * A single failed fetch used to be indistinguishable from "no CMS configured",
 * so one transient error during an ISR regeneration replaced a page with
 * hardcoded fallback content and cached that for the full revalidate window.
 * Observed live: roughly one request in six served fallback copy, which means
 * Googlebot can crawl the wrong version of a page at random.
 *
 * Two changes: retry once before giving up, and let callers tell a genuine
 * failure apart from an unconfigured CMS.
 */
export class CmsUnavailableError extends Error {
  constructor(path: string) {
    super(`CMS fetch failed: ${path}`);
    this.name = "CmsUnavailableError";
  }
}

async function rest<T>(path: string): Promise<T | null> {
  if (!cmsEnabled) return null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        headers: {
          apikey: SUPABASE_ANON_KEY as string,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        next: { revalidate: REVALIDATE_SECONDS, tags: ["content"] },
      });
      if (res.ok) return (await res.json()) as T;
    } catch {
      // fall through to retry
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 250));
  }

  throw new CmsUnavailableError(path);
}

/**
 * Used by the content-critical getters. When the CMS is configured but
 * unreachable we rethrow, so Next keeps serving the last good generated page
 * instead of overwriting it with fallback copy. Fallbacks are then only for a
 * site with no CMS credentials at all.
 */
async function restOrNull<T>(path: string): Promise<T | null> {
  try {
    return await rest<T>(path);
  } catch (err) {
    if (err instanceof CmsUnavailableError && !cmsEnabled) return null;
    throw err;
  }
}

async function getBlock<T>(key: string, fallback: T): Promise<T> {
  const rows = await restOrNull<{ data: T }[]>(
    `content_blocks?key=eq.${key}&select=data&limit=1`
  );
  if (rows && rows.length > 0 && rows[0].data) {
    return { ...fallback, ...rows[0].data };
  }
  return fallback;
}

/**
 * Profile links pasted from a phone carry share and tracking parameters
 * (Facebook's ?mibextid=...&share_url=...). Search engines match profiles by
 * URL, so keep only the profile address. profile.php needs its id parameter.
 */
export function cleanProfileUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    const id = u.pathname.endsWith("/profile.php") ? u.searchParams.get("id") : null;
    return `${u.origin}${u.pathname}${id ? `?id=${encodeURIComponent(id)}` : ""}`;
  } catch {
    return url;
  }
}

const PROFILE_HOSTS =
  /(^|\.)(facebook|linkedin|youtube|instagram|tiktok|x|twitter|threads|github|pinterest)\.(com|net)$/i;

/** The owner's public profiles, for schema.org sameAs: real profiles only, no duplicates. */
export function profileUrls(settings: SiteSettings, socials: { url: string }[]): string[] {
  const all = [settings.facebook, settings.linkedin, ...socials.map((s) => s.url)]
    .filter((u) => /^https?:\/\//i.test(u?.trim() ?? ""))
    .map(cleanProfileUrl);
  const seen = new Set<string>();
  return all.filter((u) => {
    let host = "";
    try {
      const parsed = new URL(u);
      host = parsed.hostname;
      // Single posts, videos and share links are not profiles.
      if (/^\/($|watch|share|sharer|p\/|reel\/|shorts\/)/i.test(parsed.pathname)) return false;
    } catch {
      return false;
    }
    const key = u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();
    if (!PROFILE_HOSTS.test(host) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function getSettings(): Promise<SiteSettings> {
  const settings = await getBlock("settings", fallbackSettings);

  // Defensive trim. The stored `role` was " SEO & Ads Analyst " (leading and
  // trailing spaces), which leaked into <title> as "Janak Pokharel |  SEO &
  // Ads Analyst  in Nepal" - double spaces - and into llms.txt and the JSON-LD
  // jobTitle. Trimming here fixes every consumer at once, and keeps the site
  // clean even if the value is re-saved with padding from the CMS.
  const clean = <T,>(v: T): T =>
    typeof v === "string" ? (v.trim().replace(/\s+/g, " ") as unknown as T) : v;

  return {
    ...settings,
    name: clean(settings.name),
    shortName: clean(settings.shortName),
    role: clean(settings.role),
    tagline: clean(settings.tagline),
    description: clean(settings.description),
    location: clean(settings.location),
    facebook: cleanProfileUrl(settings.facebook ?? ""),
    linkedin: cleanProfileUrl(settings.linkedin ?? ""),
    // A field saved blank in the CMS overrides the default, so restore it:
    // a blank image makes og:image point at the home page, and a blank GA4 ID
    // would silently stop lead tracking.
    ogImage: settings.ogImage?.trim() || fallbackSettings.ogImage,
    gaId: settings.gaId?.trim() || fallbackSettings.gaId,
  };
}

/** Text, sources and related-service rules for service and blog pages. */
export async function getPageLinks(): Promise<PageLinks> {
  const d = await getBlock("pageLinks", fallbackPageLinks);
  return {
    ...d,
    sources: (d.sources ?? []).filter(
      (r) => r?.page?.trim() && r?.label?.trim() && /^https?:\/\//i.test(r?.url?.trim() ?? "")
    ),
    relatedServices: (d.relatedServices ?? []).filter((r) => r?.post?.trim() && r?.services?.trim()),
    categoryIntros: (d.categoryIntros ?? fallbackPageLinks.categoryIntros).filter((r) => r?.category?.trim() && r?.intro?.trim()),
  };
}

export function sourcesFor(d: PageLinks, page: string) {
  return d.sources
    .filter((r) => r.page.trim() === page)
    .map((r) => ({ label: r.label.trim(), url: r.url.trim() }));
}

export function relatedServiceSlugs(d: PageLinks, post: string): string[] | undefined {
  const row = d.relatedServices.find((r) => r.post.trim() === post);
  return row ? row.services.split(",").map((x) => x.trim()).filter(Boolean) : undefined;
}

/** "Label | /url" per line. Lines without both parts are ignored, never rendered broken. */
function parseLinks(text: string): { label: string; href: string }[] {
  return String(text ?? "")
    .split("\n")
    .map((line) => {
      const i = line.lastIndexOf("|");
      if (i < 0) return null;
      const label = line.slice(0, i).trim();
      const href = line.slice(i + 1).trim();
      // Only site paths and http(s) links; blocks javascript: and similar.
      return label && /^(\/|https?:\/\/|mailto:|tel:)/i.test(href) ? { label, href } : null;
    })
    .filter((x): x is { label: string; href: string } => x !== null);
}

export type ResolvedFooter = Omit<FooterContent, "columns"> & { columns: FooterColumn[] };

export async function getFooter(): Promise<ResolvedFooter> {
  const f = await getBlock("footer", fallbackFooter);
  return {
    ...f,
    socials: (f.socials ?? []).filter((x) => /^https?:\/\//i.test(x?.url?.trim() ?? "")),
    columns: (f.columns ?? [])
      .map((c) => ({ title: (c.title ?? "").trim(), links: parseLinks(c.links) }))
      .filter((c) => c.title && c.links.length > 0),
  };
}

/**
 * The first version of the editor saved its old placeholder text into the
 * database. Treat those exact old values as "not customised" so the improved
 * defaults apply; anything the owner has really written is kept.
 */
const OLD_SOCIAL_DEFAULTS: Partial<Record<keyof SocialFeed, string>> = {
  metaTitle: "Videos and Social Posts | Janak Pokharel",
  metaDescription:
    "Instagram posts, reels, YouTube videos and Facebook posts by Janak Pokharel on SEO, Google Ads and digital marketing in Nepal.",
  kicker: "Social",
  title: "Videos and social posts",
  intro: "Short videos and posts on SEO, ads and digital marketing, from Instagram, YouTube and Facebook.",
};

export async function getSocialFeed(): Promise<SocialFeed> {
  const f = await getBlock("social", fallbackSocialFeed);
  const fixed = { ...f } as Record<string, unknown>;
  for (const [k, old] of Object.entries(OLD_SOCIAL_DEFAULTS)) {
    if (fixed[k] === old) fixed[k] = (fallbackSocialFeed as Record<string, unknown>)[k];
  }
  const out = fixed as unknown as SocialFeed;
  return { ...out, items: (out.items ?? []).filter((i) => i?.url?.trim()), faqs: out.faqs ?? [] };
}

export function getHero(): Promise<Hero> {
  return getBlock("hero", fallbackHero);
}

export function getAbout(): Promise<AboutContent> {
  return getBlock("about", fallbackAbout);
}

export function getContact(): Promise<ContactContent> {
  return getBlock("contact", fallbackContact);
}

export function getBlogSettings(): Promise<BlogSettings> {
  return getBlock("blog", fallbackBlogSettings);
}

export function getHome(): Promise<HomeContent> {
  return getBlock("home", fallbackHome);
}

export function getServicesPage(): Promise<ServicesPageContent> {
  return getBlock("servicesPage", fallbackServicesPage);
}

export function getPortfolioPage(): Promise<PortfolioPageContent> {
  return getBlock("portfolioPage", fallbackPortfolioPage);
}

type ServiceRow = {
  id: string;
  slug: string;
  icon: string;
  title: string;
  h1: string | null;
  short_description: string;
  body_md: string;
  meta_title: string | null;
  meta_description: string | null;
  sort_order: number;
  published: boolean;
  updated_at?: string | null;
};

export async function getServices(): Promise<Service[]> {
  const rows = await restOrNull<ServiceRow[]>(
    "services?published=eq.true&order=sort_order.asc&select=*"
  );
  if (!rows || rows.length === 0) return fallbackServices;
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    icon: r.icon,
    title: r.title,
    h1: r.h1 ?? undefined,
    shortDescription: r.short_description,
    body: r.body_md,
    metaTitle: r.meta_title ?? undefined,
    metaDescription: r.meta_description ?? undefined,
    sortOrder: r.sort_order,
    published: r.published,
    updatedAt: r.updated_at ?? undefined,
  }));
}

export async function getService(slug: string): Promise<Service | null> {
  const services = await getServices();
  return services.find((s) => s.slug === slug) ?? null;
}

type ProjectRow = {
  id: string;
  title: string;
  category: string;
  description: string;
  image_src: string;
  image_alt: string;
  tags: string[] | null;
  result: string | null;
  sort_order: number;
  published: boolean;
};

export async function getProjects(): Promise<Project[]> {
  const rows = await rest<ProjectRow[]>(
    "projects?published=eq.true&order=sort_order.asc&select=*"
  );
  if (!rows || rows.length === 0) return fallbackProjects;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: r.category,
    description: r.description,
    imageSrc: r.image_src,
    imageAlt: r.image_alt,
    tags: r.tags ?? [],
    result: r.result ?? undefined,
    sortOrder: r.sort_order,
    published: r.published,
  }));
}

type ResumeRow = {
  id: string;
  kind: "experience" | "education" | "certification";
  title: string;
  subtitle: string;
  href: string | null;
  points: string[] | null;
  sort_order: number;
};

export async function getResume(): Promise<ResumeEntry[]> {
  const rows = await rest<ResumeRow[]>(
    "resume_entries?order=kind.asc,sort_order.asc&select=*"
  );
  if (!rows || rows.length === 0) return fallbackResume;
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    subtitle: r.subtitle,
    href: r.href ?? undefined,
    points: r.points ?? [],
    sortOrder: r.sort_order,
  }));
}

type PostRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  tags: string[] | null;
  excerpt: string;
  meta_title: string | null;
  meta_description: string;
  cover_image: string | null;
  read_time: string;
  hero_intro: string;
  body_md: string;
  faqs: { question: string; answer: string }[] | null;
  featured: boolean;
  published: boolean;
  published_at: string;
  updated_at: string;
};

function mapPost(r: PostRow): Post {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    category: r.category,
    tags: r.tags ?? [],
    excerpt: r.excerpt,
    metaTitle: r.meta_title ?? undefined,
    metaDescription: r.meta_description,
    coverImage: r.cover_image ?? undefined,
    readTime: r.read_time,
    heroIntro: r.hero_intro,
    body: r.body_md,
    faqs: r.faqs ?? [],
    featured: r.featured,
    published: r.published,
    publishedAt: r.published_at,
    updatedAt: r.updated_at,
  };
}

export async function getPosts(): Promise<Post[]> {
  const rows = await rest<PostRow[]>(
    "posts?published=eq.true&order=published_at.desc&select=*"
  );
  if (!rows || rows.length === 0) return fallbackPosts;
  return rows.map(mapPost);
}

export async function getPost(slug: string): Promise<Post | null> {
  const posts = await getPosts();
  return posts.find((p) => p.slug === slug) ?? null;
}

export async function getCategories(): Promise<string[]> {
  const posts = await getPosts();
  return Array.from(new Set(posts.map((p) => p.category)));
}

export function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export async function getPostsByCategory(slug: string): Promise<{ category: string; posts: Post[] } | null> {
  const posts = await getPosts();
  const matched = posts.filter((p) => categorySlug(p.category) === slug);
  if (matched.length === 0) return null;
  return { category: matched[0].category, posts: matched };
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

export function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ||
    "https://janakpokharel.com.np"
  );
}

export function absoluteUrl(path: string): string {
  // Cover images are stored as full Supabase URLs. Prefixing those with the
  // site address produced a broken image link in the article JSON-LD.
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/** A category page is only worth indexing once it lists enough articles. */
export const MIN_POSTS_TO_INDEX_CATEGORY = 3;
