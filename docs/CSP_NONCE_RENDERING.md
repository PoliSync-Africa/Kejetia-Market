# Nonce CSP and App Router rendering

Kejetia Market middleware creates a fresh Content Security Policy nonce for each HTML response and forwards the policy to Next.js. Next.js needs request-time rendering to add the matching nonce to its generated framework/bootstrap scripts.

The root layout contains shared client-side UI (`PwaRegister`, `GlobalWorkspaceMenu`, `SupportButton`, and `VisitorSignInPrompt`) that is present across the App Router. The root layout therefore exports `dynamic = "force-dynamic"` so the nonce policy and framework scripts remain compatible on buyer, seller, advertiser, Super Admin, recovery, and other pages.

Do not add a route-segment config export to a `"use client"` page: Next.js only honors those settings in server-component pages/layouts and route handlers. The build command runs `scripts/assert-csp-dynamic-rendering.mjs`, which fails if critical interactive routes appear in Next.js's static prerender manifest.

## Performance trade-off

This intentionally prevents static HTML prerendering for routes underneath the root layout. It preserves nonce-based CSP and avoids weakening the script policy to make cached HTML execute. Reassess static-rendering opportunities only after the shared client layout and CSP design are separated safely. A free Render instance can also sleep during inactivity; this code change does not change the Render plan or remove its cold-start delay.

## Catalogue and logo states

The home page now distinguishes catalogue loading, catalogue request failure, a genuinely empty catalogue, and a search/filter with no matches. The empty-catalogue state does not create preview listings: the public catalogue must continue to show active items from approved sellers only. The header's small local logo uses the direct public asset path instead of the Next.js image optimizer because production logs reported repeated optimizer failures for that logo.
