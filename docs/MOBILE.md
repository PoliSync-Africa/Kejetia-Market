# Kejetia Market mobile delivery

Kejetia Market is designed as a responsive web application first, with PWA support and a Capacitor-native delivery path for Android and iOS. Capacitor supports native Android, iOS and web targets from a shared web application.

## Supported form factors

- iPhone and Android phones
- iPad and Android tablets
- Desktop and laptop browsers
- PWA install on supported browsers
- Capacitor Android and iOS application packaging

## Native build prerequisites

Capacitor 8 currently requires Node.js 22+; Android builds require Android Studio and an Android SDK, while iOS builds require macOS/Xcode and the Apple development toolchain. The generated native projects are maintained with Android Studio and Xcode rather than GitHub's web editor.

## Build the native projects

After cloning the repository:

```bash
npm install
npm run build
npx cap add android
npx cap add ios
npx cap sync
npx cap open android
npx cap open ios
```

Android can then be tested with:

```bash
npx cap run android
```

iOS can then be tested with:

```bash
npx cap run ios
```

## Production rule

The marketplace backend is server-side. Native applications must never carry MongoDB credentials or payment secret keys. The mobile app talks to the same HTTPS API used by the web experience. Paystack's current mobile guidance also requires server-side initialization and recommends returning an authorization/access code to the mobile application rather than exposing a secret key in the app.

## App-store readiness

Before publishing:
- configure Android application ID/signing and Play Console metadata
- configure iOS bundle ID/signing, privacy declarations and App Store metadata
- test authentication, wishlist/saved items, product details, seller phone/WhatsApp contact links, deep links and back navigation on physical devices
- verify historical order access and any legacy payment-return handling remains available only for existing transactions
- test all tablet orientations and safe-area insets
- verify camera/location/push permissions only when the matching feature is actually enabled
- run accessibility and crash testing on supported OS versions
