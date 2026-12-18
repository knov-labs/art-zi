# Art by Zi

Artist website for Elizabeth Novak, who signs her work Zi. A static site with no build step: plain HTML, CSS and JavaScript.

- **Landing page:** full-bleed paintings that slowly pan and zoom, one word from the artist statement over each, thumbnails to jump between works.
- **Gallery:** all works with size, medium and price, plus a larger viewer with an "Inquire about this piece" button.
- **Artist statement:** on frosted glass over slow-moving art.
- **Contact:** inquiry form that copies the message for the visitor to paste into an email.

## Run it locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

(Open it through a server rather than double-clicking the file, so images and scripts load the same way as in production.)

## Where things live

| To change | Edit |
| --- | --- |
| Email, Instagram, location | `assets/js/config.js` |
| Artworks, titles, sizes, prices, landing words | `assets/js/artworks.js` |
| Artist statement text, section copy | `index.html` |
| Colors, fonts, spacing | tokens at the top of `assets/css/styles.css` |
| Painting images | `img/<id>.jpg` (the `id` in `artworks.js`) |

To add a painting: drop `img/<id>.jpg` in place and add one entry to `assets/js/artworks.js`. Set `w` and `h` to the image's pixel size.

## Deploy to GitHub Pages

1. Create the repo and push `main`.
2. In the repo, go to Settings > Pages and set Source to "GitHub Actions".
3. The included workflow (`.github/workflows/pages.yml`) publishes the site on every push to `main`.

Any static host works too (Netlify, Cloudflare Pages, Vercel): publish the repo root, no build command.

## Known gaps in this first version

- **Contact details are blank.** Add email, Instagram and location in `assets/js/config.js`.
- **The inquiry form cannot send mail by itself.** A static site has no server, so it copies the inquiry text. To make it send, connect a form service (Formspree, Netlify Forms, a Cloudflare Worker) and post to it from the submit handler in `assets/js/main.js`.
- **Image resolution.** Most images are 400 to 640 pixels wide, so they look soft when shown full screen. Higher-resolution photos (about 2500 pixels on the long edge) will sharpen the landing page and viewer. Only *Dionysus' Garden* is large enough today.
- **Signature mark.** The "Zi" logo is a vector redraw of the Z in the lower right of *Sarasavanam*, not a scan of her signature. Replace the `#zi` symbol in `index.html` (and `assets/favicon.svg`) once there is a clean signature scan to trace.
- **Titles to confirm:** "Getting Jiggy with It" (matches the filename) and "Dionysus' Garden".
- Fonts load from Google Fonts. Self-host them if you want no third-party requests.
- Social preview image (`og:image`) is not set yet; it needs an absolute URL once the domain is known.

## Rights

Artwork and statement are Elizabeth Novak's. Do not reuse them without her permission. Add a license for the code if you want one.
