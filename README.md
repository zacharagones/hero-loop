# hero-loop

A 5 KB web component for looping video backgrounds in a website hero section.

```html
<script src="https://cdn.jsdelivr.net/gh/zacharagones/hero-loop@1/hero-loop.js" defer></script>
<hero-loop src="https://edgeloop.studio/loops/a02-twisted-spine/ice/"></hero-loop>
```

That's the whole install. The element fills its parent, so give the parent a size (for example `height: 100vh`) and put your headline on top.

- **Poster first.** The still image shows at once, so the hero never flashes empty.
- **Smallest file the browser can play.** It uses AV1 where it's supported and H.264 everywhere else.
- **Phone version.** When the element is taller than it is wide, it switches to a portrait 9:16 file.
- **Saves battery and data.** It pauses when the hero scrolls off-screen or the tab is hidden.
- **Reduced motion.** Visitors who ask for reduced motion see the still image instead.
- **Transparent videos.** It can play a transparent loop over any colour, gradient or image: VP9-alpha in Chrome, Edge and Firefox, HEVC-alpha in Safari and iOS.
- **No dependencies, no build step.** It weighs 5.2 KB gzipped.

## Try it with a free loop

Three 3D loops by [Edgeloop](https://edgeloop.studio/free-hero-video-backgrounds?ref=github) are free to use on any website, commercial ones included, and can be played straight from edgeloop.studio:

| Loop | `src` |
| --- | --- |
| Twisted Spine (Ice) | `https://edgeloop.studio/loops/a02-twisted-spine/ice/` |
| Spiral Tilt (Blush) | `https://edgeloop.studio/loops/a03-spiral-tilt/blush/` |
| Cell Stream (Mono) | `https://edgeloop.studio/loops/a04-cell-stream/mono/` |

A full page to copy is in [`examples/index.html`](examples/index.html).

You can also use the player with your own videos. Host them anywhere and describe them in a `manifest.json` (see below).

## Attributes

| Attribute | Values | What it does |
| --- | --- | --- |
| `src` | URL | The loop's folder (with a `manifest.json` inside) or the manifest URL itself. |
| `background` | Any CSS background | Plays the transparent version over this colour, gradient or image. |
| `transparent` | (flag) | Plays the transparent version with no background, so your page shows through. |
| `focus` | CSS `object-position` | Where to crop, for example `right center`. The default comes from the manifest. |
| `fit` | `cover` (default), `contain` | How the video fills the element. |
| `mobile` | `auto` (default), `always`, `never` | `auto` uses the portrait file when the element is taller than wide. |
| `paused` | (flag) | Starts paused. |
| `loading` | `lazy` | Loads nothing until the element is about one screen away. Useful for galleries. |
| `glass` | `auto` (default), `lit`, `clear` | For loops that ship a glow + filter pair: how glass looks over your background. |

## Plain video tag vs hero-loop

| | `<video autoplay muted loop>` | `<hero-loop>` |
| --- | --- | --- |
| Poster before the video loads | Only if you add one | Always |
| AV1 with H.264 fallback | Manual `<source>` list | Automatic |
| Portrait file on phones | Needs media queries | Automatic |
| Pauses off-screen and in hidden tabs | No | Yes |
| Respects reduced motion | No | Yes |
| Transparent video in every browser | Two formats, by hand | Automatic |

## The manifest

`manifest.json` sits in the loop's folder. File names are relative to it. Only `desktop` is required; `mobile`, the alpha files and the posters are optional.

```json
{
  "title": "My loop",
  "focus": "right center",
  "sources": {
    "desktop": {
      "width": 1920, "height": 1080,
      "av1": "desktop-1080.av1.webm",
      "h264": "desktop-1080.h264.mp4",
      "alpha_webm": "desktop-1080.alpha.webm",
      "alpha_hevc": "desktop-1080.alpha.mov",
      "poster": { "avif": "desktop-poster.avif", "webp": "desktop-poster.webp", "alpha_webp": "desktop-poster-alpha.webp" }
    },
    "mobile": {
      "width": 1080, "height": 1920,
      "av1": "mobile-1920.av1.webm",
      "h264": "mobile-1920.h264.mp4",
      "poster": { "avif": "mobile-poster.avif", "webp": "mobile-poster.webp" }
    }
  }
}
```

If the files are on another domain, that server must send `Access-Control-Allow-Origin` for the manifest.

## React and Next.js

The element works in React as it is. For TypeScript, copy [`hero-loop.d.ts`](hero-loop.d.ts) into your project so JSX accepts `<hero-loop>`. In Next.js, load the script with `next/script` and `strategy="afterInteractive"`. A step-by-step guide is at [edgeloop.studio/guides/nextjs-hero-video-background](https://edgeloop.studio/guides/nextjs-hero-video-background?ref=github).

Guides for other builders: [Webflow](https://edgeloop.studio/guides/webflow-hero-video-background?ref=github), [Framer](https://edgeloop.studio/guides/framer-hero-video-background?ref=github), [WordPress](https://edgeloop.studio/guides/wordpress-hero-video-background?ref=github), [Shopify](https://edgeloop.studio/guides/shopify-hero-video-background?ref=github), [Squarespace](https://edgeloop.studio/guides/squarespace-hero-video-background?ref=github), [Wix](https://edgeloop.studio/guides/wix-hero-video-background?ref=github), and [transparent video backgrounds](https://edgeloop.studio/guides/transparent-video-background?ref=github).

## Browser support

Current Chrome, Edge, Firefox and Safari, on desktop and mobile. AV1 is used where the browser can decode it; H.264 plays everywhere else.

## Licence

The player code is MIT licensed (see [LICENSE](LICENSE)). The three free loops come with their own licence from Edgeloop: use them on unlimited personal, commercial and client sites, with no credit needed, but don't resell or share the video files themselves ([full terms](https://edgeloop.studio/license?ref=github)). Every other Edgeloop loop is sold with a licence at [edgeloop.studio](https://edgeloop.studio/?ref=github), and only the three free loops can be played from edgeloop.studio on other sites.
