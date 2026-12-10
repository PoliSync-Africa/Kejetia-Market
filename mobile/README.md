# Kejetia hosted mobile shells (draft)

These native shells load the hosted Kejetia Online Mall website over HTTPS while leaving Next.js rendering, API routes, database access, and authentication on the existing server. They are intentionally separate from the web app build and from PR #917. The root `capacitor.config.ts` and `@capacitor/*` dependencies are legacy scaffolding and are not used to build these shells; do not run `npx cap add` or `npx cap sync` for this architecture.

## Current scope

- Android: minimal native WebView application in `android/`.
- iOS: SwiftUI + WKWebView application in `ios/`, with an XcodeGen project specification.
- Both shells allow in-app navigation only to the exact HTTPS Kejetia apex and `www` hosts. Other HTTPS, `mailto:`, and `tel:` links are handed to the operating system; unsupported schemes are blocked.
- Android disables cleartext traffic, file:// access, mixed content, and multi-window JavaScript. Content URI access is enabled for permission-granted document-picker uploads; the picker is restricted to images/videos. TLS certificate failures are cancelled. No JavaScript bridge is exposed.
- Seller location verification requests Android foreground location permission only when the hosted site asks for geolocation and only for the allowlisted Kejetia origin. Android file upload uses the system document picker and restricts selectable media to images/videos. iOS declares the location-use purpose; test its WebKit permission behavior on physical devices before relying on seller GPS verification.
- iOS uses App Transport Security with arbitrary loads disabled and does not register a JavaScript message handler.

## Build locally

### Android

Open `mobile/android/` in Android Studio with Android SDK 35 and a compatible Gradle 8.11+ installation, then build the `app` debug variant. Signing configuration is intentionally not included; release signing must use private CI secrets or the local secure signing store.

### iOS

On macOS with Xcode 16+ and XcodeGen installed:

```sh
cd mobile/ios
xcodegen generate --spec project.yml
open KejetiaMobile.xcodeproj
```

Configure the Apple Developer team and signing identity in Xcode or a protected CI environment. Do not commit signing certificates, profiles, API keys, or provisioning credentials.

## Required before any store release

This is a reviewable implementation draft, not a store-ready release. Test on physical Android and iOS devices with the actual production domain, current auth/OTP flows, cookies, deep links, redirects, accessibility, offline behavior, and all external checkout return paths. The current shell opens external links in the system browser, so payment and verification return journeys need explicit end-to-end validation.

The vendor subscription / paid promotion billing approach must be reviewed against the current Apple App Review and Google Play payments rules before submission. Do not assume the existing Paystack web checkout is allowed inside a store-distributed app. Also review Apple minimum-functionality expectations; store acceptance cannot be guaranteed for a simple website wrapper. This change does not submit, sign, publish, or deploy an app.

## Security limitations and next gates

- The app trusts the production TLS certificate chain and cancels WebView TLS errors; it does not pin certificates.
- The exact allowed website host list is intentionally narrow. Add any future first-party authentication host only after it is verified and reviewed.
- External payment flows are not considered store-policy-cleared by this implementation.
- Device-level penetration testing, authentication/session testing, privacy disclosures, store billing review, icon/splash polish, accessibility review, and store metadata remain required.
