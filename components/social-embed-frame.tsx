"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { SocialPlatform } from "@/lib/social-embed";

type Props = {
  src: string;
  platform: SocialPlatform;
  label: string;
  title: string;
  thumb?: string;
  /** CSS aspect-ratio of the player, or a fixed pixel height for tall embeds. */
  aspect?: string;
  height?: number;
  /** Short placeholder before the tap, so a row of cards stays even. */
  compact?: boolean;
};

const ICON: Record<SocialPlatform, string> = {
  facebook: "facebook",
  instagram: "instagram",
  tiktok: "tiktok",
  linkedin: "linkedin",
  youtube: "youtube",
  x: "brand-x",
};

/**
 * Click-to-load embed. Third-party players (YouTube alone is about 1 MB of
 * script) used to load as soon as the page did, which dragged down the mobile
 * speed score on every page that showed a post. Now only a light placeholder
 * is rendered, and the real player loads when the visitor taps it.
 */
export function SocialEmbedFrame({ src, platform, label, title, thumb, aspect, height, compact }: Props) {
  const [loaded, setLoaded] = useState(false);
  const real = aspect ? { aspectRatio: aspect } : { height };

  if (loaded) {
    return (
      <div className="social-frame" style={real}>
        <iframe
          src={platform === "youtube" ? `${src}?autoplay=1&rel=0` : src}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    );
  }

  return (
    <div className="social-frame" style={compact ? { aspectRatio: "4 / 3" } : real}>
      <button
        type="button"
        className={`social-facade social-facade-${platform}`}
        onClick={() => setLoaded(true)}
        aria-label={`${platform === "youtube" ? "Play" : "Load"} ${label}: ${title}`}
      >
        {thumb && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" width={480} height={360} loading="lazy" decoding="async" />
        )}
        <span className="social-facade-play">
          <Icon name={ICON[platform]} size={26} />
        </span>
        <span className="social-facade-label">
          {platform === "youtube" || platform === "tiktok" ? "Play video" : `Tap to load ${label.toLowerCase()}`}
        </span>
      </button>
    </div>
  );
}
