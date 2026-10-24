# Multi-device delivery plan

Kejetia Market is designed to share one responsive application across phones, tablets and desktop browsers.

## Browser support and responsive design
- Fluid layouts and responsive breakpoints, including small mobile screens.
- Touch-sized controls, keyboard navigation and reduced-motion support.
- Mobile bottom navigation and desktop navigation layouts.
- PWA manifest, service-worker shell caching and install affordances.
- HTTPS required for service workers on production domains.

## Android and iOS
Capacitor configuration is included as the starting point for wrapping the shared web app in native Android/iOS containers. This is not yet a complete native release:
1. Install dependencies and build the web app for static export or configure a hosted Capacitor server appropriate to the deployment architecture.
2. Add native projects using Capacitor's CLI in a local development environment with Android Studio and/or Xcode.
3. Configure native permissions, app identifiers, splash screens, icons, links, privacy declarations and platform-specific behaviours.
4. Test on physical devices and screen sizes; verify sign-in, uploads, checkout redirects, payment callbacks and deep links.
5. Set up Apple Developer and Google Play Console credentials, signing, store metadata, privacy disclosures and release review.
6. Never embed server secrets in the mobile bundle.

## Current architecture limitation
The existing Next.js app uses server features such as API routes. A static native bundle cannot host those server endpoints. Mobile clients must use the hosted Kejetia API over HTTPS; configure Capacitor's server URL or provide a supported client build process, rather than trying to bundle server routes into the app.

## Offline strategy
Only the application shell is cached. User-specific data, inventory, checkout, payments and order states must remain server-authoritative and require a network connection. Never allow offline checkout or show unverified payment success.
