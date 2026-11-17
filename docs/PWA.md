# Kejetia Market PWA

Kejetia Market's Progressive Web App is the installable experience for supported mobile and desktop browsers. It uses the existing hosted Next.js application and backend; it does not create a second database or bypass server-side authentication and payment verification.

## Installing on iPhone

1. Open https://kejetiaonlinemall.com directly in Safari.
2. Tap Safari's Share button.
3. Choose **Add to Home Screen**. If it is not visible, scroll the Share sheet and check its available actions.
4. Keep the suggested name, **Kejetia Market**, and tap **Add**.
5. Open the new Home Screen icon.

The homepage displays a prominent orange-bordered installation panel with the iPhone steps visible immediately. Safari does not expose the same programmatic install prompt used by some other browsers, so iPhone users follow Apple's manual Home Screen flow. On supported Chromium browsers, the panel can offer the browser's native install prompt.
The homepage displays a prominent orange-bordered installation panel with the iPhone steps visible immediately and a **How to Add** shortcut to show or hide those steps. When the steps are hidden, their instruction container is removed from the page so the shortcut's expanded state and accessibility relationship remain accurate. Safari does not expose a web API that can trigger Apple's Add to Home Screen action directly, so the shortcut opens the instructions rather than falsely claiming to install the app. On supported Chromium browsers, the panel's **Add** button launches the browser's native install prompt. Once the app is installed and detected in standalone mode, the panel is hidden; accepting the native install prompt also persists dismissal.

## Push notifications

Installation prompts and push notifications are different capabilities. A website cannot use a push notification to ask a visitor to install an iPhone web app before the visitor has installed it and opted into notifications. On iOS/iPadOS, web push is available to eligible Home Screen web apps after the user grants permission.

The app provides an authenticated subscription API at `/api/push/subscribe`, stores each user's endpoint and encryption keys in MongoDB, and uses server-only VAPID credentials to encrypt and send Web Push messages for order notification events. The service worker displays incoming messages and routes taps to the order page. Push delivery is best-effort: delivery failures must not undo payment or order transitions.

Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in the server environment before enabling the feature. Generate a P-256 VAPID key pair whose public key is the uncompressed 65-byte point and whose private key is the 32-byte scalar, both base64url-encoded. Keep the private key server-only; never add it to `NEXT_PUBLIC_*`, source control, or client responses. The public key is returned only to an authenticated user by the subscription settings endpoint.
The app provides an authenticated subscription API at `/api/push/subscribe`, stores each user's endpoint and encryption keys in MongoDB, and uses server-only VAPID credentials to encrypt and send Web Push messages for order notification events. Order events enqueue push work in a durable MongoDB outbox; an authenticated scheduled POST to `/api/cron/retry-order-pushes` delivers due jobs with bounded retries, so provider latency does not block order transitions. Configure the scheduler to call the route with `Authorization: Bearer <CRON_SECRET>` (for example, every minute). Push delivery is best-effort: delivery failures must not undo payment or order transitions.

Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` in the server environment before enabling the feature. The server validates that the configured P-256 public key is derived from the private key; mismatched keys are treated as unconfigured. Generate a P-256 VAPID key pair whose public key is the uncompressed 65-byte point and whose private key is the 32-byte scalar, both base64url-encoded. Keep the private key server-only; never add it to `NEXT_PUBLIC_*`, source control, or client responses. The public key is returned only to an authenticated user by the subscription settings endpoint.

The opt-in control is shown on the homepage. Push permission is requested only after the user presses **Enable order alerts** and only supported browsers with an installed Home Screen app are eligible. If VAPID is not configured, the UI reports that notifications are not available rather than pretending they are enabled. On iOS/iPadOS, the user must first add the website to the Home Screen and open that installed app.

## Offline and security boundaries

- The service worker may cache same-origin static assets, but does not intercept navigations, API requests, cross-origin requests, or non-GET requests.
- Authenticated pages, account data, inventory, cart state, checkout, payments and orders remain server-authoritative.
- Do not report a payment as successful until the server has verified it with the payment provider.
- Offline access is intentionally limited; this implementation does not promise offline checkout or full offline shopping.
- Push subscriptions are scoped to the authenticated account; users can disable a device subscription from the same control. The install prompt alone does not enable push notifications.

## Verification checklist

Before enabling this experience in production, verify on physical devices and a staging deployment:

- iPhone Safari: install instructions, Home Screen icon, standalone launch, navigation, sign-in and sign-out.
- Android Chrome: native install prompt where supported and standalone launch.
- Desktop browser: install prompt where supported and no prompt after installation.
- Service worker: update lifecycle and static asset caching; confirm API, checkout and authenticated responses are never cached.
- Run repository tests, typecheck, lint and production build.
- Verify that all manifest icon paths return successful responses and display the correct artwork.

No production deployment is performed by this branch.
