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

The site is a shell; its content is data. At page load it reads `content/site.json` and the
images in `content/img/`, so changing content never needs a rebuild.

| To change | Edit |
| --- | --- |
| Works, prices, sold, statement, email, Instagram, location, form endpoint | `content/site.json` (use `tools/content.py`, below) |
| Painting images | `content/img/<id>.jpg` |
| Where content is read from | `contentUrl` in `assets/js/config.js` (empty means this site's own `content/`) |
| Colors, fonts, spacing | tokens at the top of `assets/css/styles.css` |

Live content is kept in a private S3 bucket behind CloudFront (`infra/content-stack.yml`),
separate from the site. The `content/` folder in this repo is the starting copy and the fallback
if the bucket cannot be reached.

### Updating content

```sh
export ARTZI_BUCKET=<bucket name from the stack outputs>   # uses the art-zi profile
```

**Gallery**
```sh
tools/content.py list
tools/content.py add --image ~/Desktop/new.jpg --title "Title" --size "24 by 36 inches" --price '$600'
tools/content.py edit sarasavanam --sold          # or --unsold, --price, --title ...
tools/content.py replace-image sarasavanam --image ~/Desktop/better.jpg
tools/content.py move fecundity 1
tools/content.py remove sarasavanam
```

**Artist statement**
```sh
tools/content.py statement show
tools/content.py statement set --file statement.txt   # paragraphs separated by a blank line
tools/content.py statement set --heading "Why do I paint?" --closing "..." --signature "..."
```
Wrap a word as `{k1|word}`, `{k2|word}` or `{k3|word}` to give it the coloured highlight.

**Works in the top banner and behind the statement**
```sh
tools/content.py featured set fecundity sarasavanam dionysus-garden   # in this order
tools/content.py featured add let-the-earth-sprout --position 2
tools/content.py featured remove fecundity
tools/content.py featured all                                          # use every work
```

**Search and sharing text** (the page title, description, social preview and structured data)
```sh
tools/content.py seo show
tools/content.py set seo.description "..."          # up to 320 characters
tools/content.py seo keywords "acrylic collage, Louisiana artist"
tools/content.py set seo.siteUrl https://her-domain.example   # once the domain is known
```

Other text: `set site.instagram "@handle"`, `set site.location "..."`, `set contact.intro "..."`,
`set site.formEndpoint <FormUrl from the art-zi-forms stack>`. The only address on the page is none: inquiries are posted to a Lambda
function (`infra/forms-stack.yml`) that emails `hello@art-zi.com`, which Cloudflare Email Routing forwards to the artist.

Images are converted to JPEG, scaled to 2400 px at most, rotated upright and stripped of location
and camera data. `ARTZI_LOCAL_DIR=<folder>` writes to a folder instead of S3 (for trying things out).
`tools/content-selftest.sh <photo.jpg>` tests the tool.

## Hosting

The site shell is a static page hosted on AWS Amplify (built from `main`, previews per pull request).
Any static host works: publish the repo root, no build command. Content does not go through the
host at all; see `infra/content-stack.yml`.

## Known gaps

- **The inquiry form is off until `site.formEndpoint` is set** (the `art-zi-forms` stack's FormUrl; needs the SES domain verified and Email Routing for hello@art-zi.com).
- **Image resolution.** Most images are 400 to 640 pixels wide, so they look soft when shown full screen. Photos of about 2500 pixels on the long edge will sharpen the landing page and viewer.
- **The page text is drawn by JavaScript.** Search engines that run it see everything; link previews (Facebook, iMessage) read only the fixed tags in `index.html`, so they show the generic title until a build step bakes the SEO fields in.
- **Signature mark.** The "Zi" logo is a vector redraw of the Z in the lower right of *Sarasavanam*; replace the `#zi` symbol in `index.html` (and `assets/favicon.svg`) with a clean scan.
- **Titles to confirm:** "Getting Jiggy with It" and "Dionysus' Garden".
- Fonts load from Google Fonts. Self-host them if you want no third-party requests.

## Rights

Artwork and statement are Elizabeth Novak's. Do not reuse them without her permission. Add a license for the code if you want one.
