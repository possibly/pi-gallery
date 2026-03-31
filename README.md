# pi-gallery

A [pi](https://github.com/badlogic/pi-mono) extension that lets you browse images from the current conversation.

## Installation

Copy `.pi/extensions/gallery.ts` to your global pi extensions directory:

```bash
cp .pi/extensions/gallery.ts ~/.pi/agent/extensions/gallery.ts
```

Then reload pi with `/reload`.

## Usage

```
/gallery
```

Opens an image viewer showing all images the agent has read (or you have attached) in the current conversation. Re-run `/gallery` to pick up new images.

## Navigation

| Key | Action |
|-----|--------|
| `←` / `h` | Previous image |
| `→` / `l` | Next image |
| `esc` | Close |

## Terminal support

- **Kitty / Ghostty / WezTerm** — Kitty graphics protocol
- **iTerm2** — iTerm2 inline image protocol
- **Other** — text fallback
