# Kejetia Market PWA

Kejetia Market's Progressive Web App is the installable experience for supported mobile and desktop browsers. It uses the existing hosted Next.js application and backend; it does not create a second database or bypass server-side authentication and payment verification.

## Installing on iPhone

1. Open https://kejetiaonlinemall.com directly in Safari.
2. Tap Safari's Share button.
3. Choose **Add to Home Screen**. If it is not visible, scroll the Share sheet and check its available actions.
4. Keep the suggested name, **Kejetia Market**, and tap **Add**.
5. Open the new Home Screen icon.

The homepage displays a prominent orange-bordered installation panel with the iPhone steps visible immediately. Safari does not expose the same programmatic install prompt used by some other browsers, so iPhone users follow Apple's manual Home Screen flow. On supported Chromium browsers, the panel can offer the browser's native install prompt.

## Push notifications

Installation prompts and push notifications are different capabilities. A website cannot use a push notification to ask a visitor to install an iPhone web app before the visitor has installed it and opted into notifications. On iOS/iPadOS, web push is available to eligible Home Screen web apps after the user grants permission.

The current PWA implementation does not contain a push subscription API, VAPID configuration, subscription storage, or server-side push delivery. Do not show a successful “notifications enabled” state until that infrastructure is implemented and verified. Push notifications require a separate, permission-based implementation and server delivery setup.

## Offline and security boundaries

- The service worker may cache same-origin static assets, but does not intercept navigations, API requests, cross-origin requests, or non-GET requests.
- Authenticated pages, account data, inventory, cart state, checkout, payments and orders remain server-authoritative.
- Do not report a payment as successful until the server has verified it with the payment provider.
- Offline access is intentionally limited; this implementation does not promise offline checkout or full offline shopping.
- Push notifications require a separate, permission-based implementation and server delivery setup; the install prompt alone does not enable them.

## Verification checklist

Before enabling this experience in production, verify on physical devices and a staging deployment:

- iPhone Safari: install instructions, Home Screen icon, standalone launch, navigation, sign-in and sign-out.
- Android Chrome: native install prompt where supported and standalone launch.
- Desktop browser: install prompt where supported and no prompt after installation.
- Service worker: update lifecycle and static asset caching; confirm API, checkout and authenticated responses are never cached.
- Run repository tests, typecheck, lint and production build.
- Verify that all manifest icon paths return successful responses and display the correct artwork.

No production deployment is performed by this branch.
