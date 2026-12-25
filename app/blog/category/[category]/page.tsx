import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getCategories,
  getPostsByCategory,
  getPageLinks,
  getSettings,
  absoluteUrl,
  categorySlug,
  MIN_POSTS_TO_INDEX_CATEGORY,
} from "@/lib/cms";
import { Markdown } from "@/components/markdown";
import { PostCard } from "@/components/post-card";
import { JsonLd } from "@/components/json-ld";

export const revalidate = 120;

type Props = { params: Promise<{ category: string }> };

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((c) => ({ category: categorySlug(c) }));
}

function plain(md: string) {
  return md.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const [result, links, settings] = await Promise.all([
    getPostsByCategory(category),
    getPageLinks(),
    getSettings(),
  ]);
  if (!result) return { title: "Category not found" };
  const intro = links.categoryIntros.find((c) => c.category.trim() === category)?.intro;
  const title = `${result.category} Guides and Articles | Janak Pokharel`;
  const description = intro
    ? plain(intro).slice(0, 155).replace(/\s+\S*$/, "") + "."
    : `All articles about ${result.category.toLowerCase()}, practical strategies and guides by Janak Pokharel.`;
  return {
    title,
    description,
    alternates: { canonical: `/blog/category/${category}` },
    // Thin listings (one or two posts) stay out of the index; real topic hubs are indexed.
    robots:
      result.posts.length >= MIN_POSTS_TO_INDEX_CATEGORY
        ? undefined
        : { index: false, follow: true },
    openGraph: {
      type: "website",
      siteName: settings.name,
      locale: "en_US",
      title,
      description,
      url: absoluteUrl(`/blog/category/${category}`),
      // A page-level openGraph replaces the layout's, image included.
      images: [{ url: settings.ogImage, width: 1200, height: 630, alt: settings.name }],
    },
    twitter: { card: "summary_large_image", title, description, images: [settings.ogImage] },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { category } = await params;
  const [result, categories, links] = await Promise.all([
    getPostsByCategory(category),
    getCategories(),
    getPageLinks(),
  ]);
  if (!result) notFound();
  const intro = links.categoryIntros.find((c) => c.category.trim() === category)?.intro;

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${result.category} Guides and Articles`,
    url: absoluteUrl(`/blog/category/${category}`),
    about: { "@id": `${absoluteUrl("/")}#person` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: result.posts.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: absoluteUrl(`/blog/${p.slug}`),
        name: p.title,
      })),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
      { "@type": "ListItem", position: 2, name: "Blog", item: absoluteUrl("/blog") },
      {
        "@type": "ListItem",
        position: 3,
        name: result.category,
        item: absoluteUrl(`/blog/category/${category}`),
      },
    ],
  };

  return (
    <>
      <JsonLd data={breadcrumbLd} />
      <JsonLd data={collectionLd} />
      <section className="page-hero">
        <div className="container">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span className="sep">/</span>
            <Link href="/blog">Blog</Link>
            <span className="sep">/</span>
            <span>{result.category}</span>
          </nav>
          <p className="kicker">Category</p>
          <h1>{result.category}</h1>
          <p>
            {result.posts.length} article{result.posts.length === 1 ? "" : "s"} in
            this category.
          </p>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 12 }}>
        <div className="container">
          <div className="category-filter">
            <Link href="/blog" className="chip">
              All posts
            </Link>
            {categories.map((c) => (
              <Link
                key={c}
                href={`/blog/category/${categorySlug(c)}`}
                className={`chip ${categorySlug(c) === category ? "chip-accent" : ""}`}
              >
                {c}
              </Link>
            ))}
          </div>
          {intro && (
            <div className="category-intro">
              <Markdown content={intro} />
            </div>
          )}
          <h2 className="sr-only">Articles in {result.category}</h2>
          <div className="post-grid">
            {result.posts.map((post) => (
              <PostCard key={post.slug} post={post} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
