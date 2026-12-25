"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/track";

function eventFor(href: string): string | null {
  if (/^tel:/i.test(href)) return "call_click";
  if (/^mailto:/i.test(href)) return "email_click";
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|m\.me)\//i.test(href)) return "chat_click";
  return null;
}

/**
 * Counts taps on phone, WhatsApp and email links anywhere on the public site,
 * including links written inside CMS text. A tap is not a finished call or
 * chat, so these are kept apart from the contact form's generate_lead.
 */
export function LeadTracker() {
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      const name = link && eventFor(link.getAttribute("href") ?? "");
      if (name) trackEvent(name, { link_page: window.location.pathname });
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
