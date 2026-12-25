import { ImageResponse } from "next/og";
import { getPost, getPosts, getSettings, siteUrl } from "@/lib/cms";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getPosts()).map((p) => ({ slug: p.slug }));
}

/** 1200x630 share card with the article's own title, for posts without a cover image. */
export async function GET(_req: Request, { params }: Props) {
  const { slug } = await params;
  const [post, settings] = await Promise.all([getPost(slug), getSettings()]);
  if (!post) return new Response("Not found", { status: 404 });

  const size = post.title.length > 90 ? 52 : post.title.length > 60 ? 60 : 70;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 76px",
          background: "#f7f8fc",
          borderLeft: "20px solid #d54835",
          color: "#0b1020",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, color: "#b53525" }}>{post.category}</div>
        <div style={{ display: "flex", fontSize: size, lineHeight: 1.18, letterSpacing: "-0.02em" }}>
          {post.title}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30 }}>
          <div style={{ display: "flex" }}>{settings.name}</div>
          <div style={{ display: "flex", color: "#475069" }}>{new URL(siteUrl()).hostname}</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      // The default is a year, "immutable": a retitled post would keep its old card.
      headers: { "Cache-Control": "public, max-age=3600" },
    }
  );
}
