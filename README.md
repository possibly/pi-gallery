# pi-gallery

An image gallery viewer for [pi](https://github.com/badlogic/pi-mono) — browse all images from the current conversation in your terminal.

![Gallery](./gallery.png)

## Installation

```bash
pi install git:github.com/possibly/pi-gallery
```

Or try without installing:

```bash
pi -e git:github.com/possibly/pi-gallery
```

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

## Terminal Support

| Terminal | Protocol |
|----------|----------|
| Kitty / Ghostty / WezTerm | Kitty graphics protocol |
| iTerm2 | iTerm2 inline image protocol |
| Other | Text fallback |

## License

MIT
