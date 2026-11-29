import { parseSocialUrl } from "@/lib/social-embed";
import { SocialEmbedFrame } from "@/components/social-embed-frame";

/** One embedded social post (Facebook, Instagram, TikTok, LinkedIn, YouTube, X) or a plain link card. Shared by the videos page and the homepage. */
export function SocialCard({
  url,
  title,
  description,
  level = 3,
  compact = false,
}: {
  url: string;
  title?: string;
  description?: string;
  level?: 2 | 3;
  compact?: boolean;
}) {
  const Heading = `h${level}` as "h2" | "h3";
  const e = parseSocialUrl(url);
  return (
    <article className="social-card">
      {e?.kind === "embed" ? (
        <SocialEmbedFrame
          src={e.src}
          platform={e.platform}
          label={e.label}
          title={title || e.label}
          thumb={e.thumb}
          aspect={e.aspect}
          height={e.height}
          compact={compact}
        />
      ) : null}
      <div className="social-meta">
        {title && <Heading>{title}</Heading>}
        {description && <p className="social-desc">{description}</p>}
        <a href={e?.href ?? url} target="_blank" rel="noopener noreferrer">
          {e ? (e.kind === "embed" ? `Open ${e.label} ↗` : `Open on ${e.label} ↗`) : "Open link ↗"}
        </a>
      </div>
    </article>
  );
}
