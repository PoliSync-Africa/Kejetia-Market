# Kejetia Market email branding (BIMI)

## Repository assets

All files below are trimmed, centred and resized copies of the original artwork.
The original file is never edited, recoloured or redrawn.

| Purpose | File | Size |
| --- | --- | --- |
| Original artwork (retained source; never edit) | `/public/kejetia-market-horizontal-source.JPG` | Original source |
| Browser tab icon (all tab sizes in one file) | `/public/favicon.ico` | 16, 32, 48 |
| Browser tab icon (PNG, transparent) | `/public/favicon-16x16.png` | 16x16 |
| Browser tab icon (PNG, transparent) | `/public/favicon-32x32.png` | 32x32 |
| iPhone / iPad home-screen icon | `/public/apple-touch-icon.png` | 180x180 |
| Android / Chrome install icon | `/public/icon-192.png`, `/public/icon-512.png` | 192, 512 |
| Round-mask install icon | `/public/icon-maskable-512.png` | 512x512 |
| Link-sharing picture (WhatsApp, Facebook, X, LinkedIn) | `/public/og-image.png` | 1200x630 |
| Square logo for email and social profiles | `/public/kejetia-logo-square-512.png`, `/public/kejetia-logo-square-1024.png` | 512, 1024 |
| Responsive horizontal storefront logos | `/public/kejetia-market-logo-240.webp` through `/public/kejetia-market-logo-1140.webp` | 240–1140 px wide |

The tab icon, iPhone icon and sharing picture are wired up in
`src/app/layout.tsx`; the install icons are wired up in
`public/manifest.webmanifest`.

## BIMI is not ready yet

BIMI cannot be published from the files in this repository. Two things are still
missing:

1. **A vector file of the registered mark.** BIMI only accepts an SVG in the
   SVG Tiny PS profile. The files above are bitmaps, and a bitmap cannot be
   converted into a compliant vector. The original drawing file (`.AI`, `.EPS`
   or `.SVG`) must come from whoever produced the registered logo. Nothing here
   may be redrawn by hand to imitate it.
2. **A certificate.** BIMI needs a Verified Mark Certificate (VMC) or Common
   Mark Certificate (CMC) issued for the registered trademark.

Once both exist, place the vector at `/public/bimi.svg` and keep it served from
`https://kejetiaonlinemall.com/bimi.svg` over HTTPS with HTTP 200.

## VMC certificate limitation
Do not create or upload a self-signed or placeholder VMC. A Verified Mark Certificate must be issued by an eligible certificate authority after its trademark and brand-ownership checks. Obtain the certificate from an approved issuer, host the issued PEM file at a stable public HTTPS URL, and then add that exact URL to the BIMI DNS record.

## DMARC prerequisite
The current suggested DMARC value `p=none` is monitoring-only and is not sufficient for BIMI enforcement. Before changing to `p=quarantine` or `p=reject`, verify SPF and DKIM, review DMARC reports, and confirm all legitimate sending services authenticate correctly. Roll out enforcement carefully to avoid disrupting legitimate mail.
