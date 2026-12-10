# Kejetia hosted mobile wrapper: architecture and release gates

## Decision

Use the existing hosted Kejetia Online Mall website as the web experience inside Android and iOS apps. Keep the Next.js server, MongoDB-backed API routes, authentication, dynamic rendering, and nonce-based Content Security Policy on the hosted service.

This is a hosted-web wrapper decision, **not** a static-export decision. Do not add `output: "export"` to Next.js and do not attempt to bundle the current server-dependent app into Capacitor's `out` directory.

## Important Capacitor limitation

The current `capacitor.config.ts` sets `webDir: "out"`, but the regular build is a dynamic Next.js production build and does not create a static export. The app layout uses request-time rendering for CSP nonces, and the application has server API routes.

Capacitor's v8 configuration reference describes `server.url` as intended for live-reload servers and explicitly says it is **not intended for production**. Do not make a production wrapper by simply hard-coding `server.url` to the live Kejetia website. A hosted production wrapper needs an intentionally designed native shell and navigation/security policy, or a documented, supported architecture with an explicit risk review.

Official references:
- [Capacitor v8 configuration](https://capacitorjs.com/docs/v8/config)
- [Capacitor v8 live reload](https://capacitorjs.com/docs/v8/guides/live-reload)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play Developer Policy Center](https://play.google.com/about/developer-content-policy/)

## Repository findings

- `capacitor.config.ts` points at `out`.
- `npm run build` runs `next build` plus CSP and brand-asset assertions; it does not run `next export`.
- The application intentionally uses dynamic rendering for nonce-based CSP and includes server-side API routes.
- The existing mobile scripts (`mobile:add`, `mobile:sync`, and `mobile:build`) do not, by themselves, prove that a working native app has been produced.
- This mismatch exists on `main`; it is not caused by PR #917.

## Proposed implementation sequence

1. **Keep the native shell separate from the seller conversation carousel change.** PR #917 was merged independently; do not couple that UI feature to the mobile implementation.
2. **Choose the production wrapper implementation.** Prefer a minimal, maintained native Android WebView / iOS WKWebView shell (or a vetted plugin that explicitly supports production remote content) over Capacitor's live-reload-only `server.url` setting. Keep the web app hosted on the existing HTTPS origin.
3. **Use strict origin allowlisting.**
   - Permit only the exact production Kejetia HTTPS origin inside the app WebView.
   - Open external origins in the system browser; do not allow arbitrary navigation in the privileged WebView.
   - Reject HTTP, unexpected schemes, userinfo, deceptive subdomains, and untrusted redirect destinations.
   - Handle `tel:`, `mailto:`, and approved WhatsApp links via explicit scheme allowlists and user action.
4. **Authentication and session handling.**
   - Verify sign-in, sign-out, password reset, email/OTP verification, MFA, session expiry, and return/deep-link flows on real devices.
   - Do not put access tokens, secrets, or credentials in the app bundle, URL query strings, or logs.
   - Validate cookie attributes, CSRF protections, and origin restrictions for the WebView context.
5. **Native permissions and data access.**
   - Request camera, photo, geolocation, notifications, and other permissions only when a feature needs them and after a clear explanation.
   - Keep location restricted to the seller-verification use case; camera and microphone must not be granted by default.
   - Test file uploads, downloads, phone calls, WhatsApp links, sharing, keyboard behavior, back navigation, and safe-area layout.
6. **Resilience and observability.**
   - Provide a branded offline/network-error screen and a retry action without exposing stack traces or server internals.
   - Avoid caching authenticated or sensitive pages in shared caches; verify logout and account switching clear appropriate state.
   - Verify TLS, certificate errors, CSP, external-link behavior, and production logging.
7. **Store policy and payments review before submission.**
   - Add clear app-specific utility beyond a bare website wrapper (for example, well-integrated share/contact actions, relevant notifications, and platform-appropriate navigation) where supported.
   - Review Apple's minimum-functionality rule and current Google Play policies before submitting; approval cannot be guaranteed.
   - Have counsel/product review whether vendor subscriptions or other digital services accessible in the app trigger Apple/Google billing requirements. Do not assume web Paystack checkout is automatically permitted inside a store-distributed app.
   - Complete privacy disclosures, data-safety forms, account deletion/contact requirements, reviewer demo access, and accurate store metadata.
8. **Release gates.**
   - Add Android and iOS projects only through reproducible, versioned tooling.
   - Run Android emulator and iOS simulator/device smoke tests, including a clean install and upgrade path.
   - Test production build artifacts against the configured entry origin and verify no development/live-reload URL is present.
   - Run dependency/security scans and inspect generated native manifests/plists for excessive permissions or unsafe navigation.
   - Obtain explicit approval before production deployment or store submission.

## Acceptance checklist

- [ ] The mobile build does not rely on static-exporting the current Next.js app.
- [ ] No production build contains a Capacitor live-reload URL.
- [ ] Only the approved HTTPS Kejetia origin is rendered in the privileged WebView.
- [ ] External links and custom schemes are safely handed off.
- [ ] Authentication, OTP/MFA, cookies, sign-out, and deep links pass real-device tests.
- [ ] Permissions are least-privilege and requested contextually.
- [ ] Offline/error states and sensitive-data handling are tested.
- [ ] Apple and Google store-policy, privacy, and payment requirements have been reviewed.
- [ ] Android and iOS builds are reproducible and independently smoke-tested.
- [ ] Production deployment and store submission remain gated on explicit approval.

## Scope

This decision record is documentation only. It does not change `capacitor.config.ts`, create native projects, configure production URLs, deploy the website, or submit an app. It remains separate from the already-merged seller conversation carousel change. The next code change should implement the selected native wrapper in a separate, reviewable branch after its platform implementation and payment-policy approach are confirmed.


## CI freshness gate

Before merging this document or any dependent mobile change, confirm the required checks ran against the current merge commit, including the latest `main` base. If `main` advances after a pull request's checks start, trigger a fresh validation run before treating older failures or passes as current. Do not bypass a genuine test or dependency-audit failure.
