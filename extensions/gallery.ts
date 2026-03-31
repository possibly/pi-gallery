/**
 * pi-gallery
 *
 * Browses images found in the current pi conversation.
 *
 * Usage:  /gallery
 *
 * Keys:   ←/→  or  h/l  — previous / next image
 *         esc            — close
 *
 * Re-run /gallery to pick up images added since the viewer was last opened.
 */

import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import {
  Image,
  matchesKey,
  truncateToWidth,
  encodeITerm2,
  calculateImageRows,
  getCellDimensions,
  getImageDimensions,
  deleteAllKittyImages,
  getCapabilities,
} from "@mariozechner/pi-tui";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GalleryImage {
  data: string;      // base64-encoded
  mimeType: string;
  path: string;      // file path or "user attachment"
  timestamp: string; // ISO string from session entry
  entryId: string;   // session tree entry ID
}

// ─── Session scanning ─────────────────────────────────────────────────────────

function collectImages(ctx: { sessionManager: { getBranch(): any[] } }): GalleryImage[] {
  const images: GalleryImage[] = [];
  const entries = ctx.sessionManager.getBranch();

  // Build toolCallId → file path map from assistant messages so we can label
  // tool-result images with the path that was passed to `read`.
  const pathByToolCallId = new Map<string, string>();
  for (const entry of entries) {
    if (entry.type !== "message") continue;
    const msg = entry.message;
    if (msg?.role !== "assistant" || !Array.isArray(msg.content)) continue;
    for (const part of msg.content) {
      if (part?.type === "toolCall" && (part.name === "read" || part.name === "Read")) {
        pathByToolCallId.set(part.id, part.arguments?.path ?? "unknown");
      }
    }
  }

  for (const entry of entries) {
    if (entry.type !== "message") continue;
    const msg = entry.message;

    if (msg?.role === "toolResult" && Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part?.type === "image" && part.data) {
          images.push({
            data: part.data,
            mimeType: part.mimeType ?? "image/png",
            path: pathByToolCallId.get(msg.toolCallId) ?? "image",
            timestamp: entry.timestamp ?? "",
            entryId: entry.id,
          });
        }
      }
    }

    if (msg?.role === "user" && Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part?.type === "image" && part.data) {
          images.push({
            data: part.data,
            mimeType: part.mimeType ?? "image/png",
            path: "user attachment",
            timestamp: entry.timestamp ?? "",
            entryId: entry.id,
          });
        }
      }
    }
  }

  return images;
}

// ─── Image rendering ──────────────────────────────────────────────────────────

// Max rows any image may occupy. All slots are padded to SLOT_HEIGHT so the
// component always returns the same line count, preventing TUI cursor drift.
const MAX_IMG_HEIGHT = 20;
const SLOT_HEIGHT = MAX_IMG_HEIGHT + 1; // +1 absorbs minor rounding differences

/**
 * Returns terminal lines for one image at the given width.
 *
 * iTerm2: we call encodeITerm2 directly with an explicit integer row count.
 *   Using height:"auto" lets iTerm2 choose its own height, which can differ
 *   from calculateImageRows and causes one-row cursor drift per navigation.
 *   An explicit integer forces iTerm2 to advance exactly that many rows.
 *
 * Kitty: delegate to the Image component. Stale images are cleared separately
 *   via deleteAllKittyImages() in the render callback.
 */
function renderImageLines(img: GalleryImage, width: number): string[] {
  const caps = getCapabilities();
  const maxWidth = Math.max(1, width - 2);

  if (!caps.images) {
    return [`[Image: ${img.path}]`];
  }

  const dims = getImageDimensions(img.data, img.mimeType) ?? { widthPx: 800, heightPx: 600 };
  const rows = Math.min(MAX_IMG_HEIGHT, calculateImageRows(dims, maxWidth, getCellDimensions()));

  if (caps.images === "iterm2") {
    const sequence = encodeITerm2(img.data, { width: maxWidth, height: rows });
    const moveUp = rows > 1 ? `\x1b[${rows - 1}A` : "";
    const lines: string[] = Array(rows - 1).fill("");
    lines.push(moveUp + sequence);
    return lines;
  }

  return new Image(
    img.data,
    img.mimeType,
    { fallbackColor: (s: string) => s },
    { maxWidthCells: maxWidth, maxHeightCells: MAX_IMG_HEIGHT },
  ).render(width);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

// ─── Extension ────────────────────────────────────────────────────────────────

export default function (pi: ExtensionAPI) {
  pi.registerCommand("gallery", {
    description: "Browse images from the current conversation  (re-run to refresh)",
    handler: async (_args, ctx) => {
      const images = collectImages(ctx);

      if (images.length === 0) {
        ctx.ui.notify("No images found in this conversation.", "info");
        return;
      }

      await ctx.ui.custom<void>((tui, theme, _kb, done) => {
        let index = images.length - 1; // open on most recent
        const isKitty = getCapabilities().images === "kitty";

        // Rendered lines cached per (index, width) — navigating back is instant.
        const cache = new Map<string, string[]>();

        function getSlot(idx: number, width: number): string[] {
          const key = `${idx}:${width}`;
          if (cache.has(key)) return cache.get(key)!;
          const imgLines = renderImageLines(images[idx], width);
          const pad = Math.max(0, SLOT_HEIGHT - imgLines.length);
          const slot = [...Array(pad).fill(""), ...imgLines];
          cache.set(key, slot);
          return slot;
        }

        return {
          render(width: number): string[] {
            const img = images[index];
            const slot = [...getSlot(index, width)];

            // Kitty images persist in a separate graphics plane; explicitly
            // delete before drawing the next one to prevent ghosting.
            if (isKitty && slot.length > 0) {
              slot[0] = deleteAllKittyImages() + slot[0];
            }

            const pos  = theme.fg("accent", theme.bold(`${index + 1}/${images.length}`));
            const sep  = theme.fg("dim", "  ·  ");
            const name = theme.fg("text", img.path);
            const time = theme.fg("muted", formatTimestamp(img.timestamp));
            const id   = theme.fg("dim", `#${img.entryId}`);

            return [
              truncateToWidth(`  ${pos}${sep}${name}`, width),
              truncateToWidth(`  ${time}${sep}${id}`, width),
              ...slot,
            ];
          },

          invalidate() {
            cache.clear();
          },

          handleInput(data: string) {
            if (matchesKey(data, "escape")) {
              done(undefined);
              return;
            }
            let moved = false;
            if (matchesKey(data, "left") || matchesKey(data, "h")) {
              if (index > 0) { index--; moved = true; }
            } else if (matchesKey(data, "right") || matchesKey(data, "l")) {
              if (index < images.length - 1) { index++; moved = true; }
            }
            if (moved) tui.requestRender();
          },
        };
      });
    },
  });
}
