# Kejetia Market mobile app

This directory contains the separate React Native + Expo client for Android and iOS. It does not replace the existing Next.js website or host backend routes.

## Development

- Node.js 22.13+ is required by the selected Expo SDK 58 toolchain.
- From this directory, run `npm install`, then `npm run start`.
- Run `npm run typecheck` and `npm run doctor` before treating the scaffold as validated.
- Android and iOS native builds require the corresponding local tooling or an approved EAS build setup.

## Current scope

The initial screen is only a branded foundation. Native sign-in, API client, product discovery, cart, checkout and orders are intentionally not implemented until the backend mobile authentication and origin-verification design is agreed and tested.

## Security rules

- Never include MongoDB credentials, payment secret keys, or the Cloudflare origin-verification secret in this app.
- The hosted server remains authoritative for authentication, account status, roles, seller approval, prices, inventory, payment verification and order state.
- Do not trust client-side role checks to authorize protected operations.
- Do not show payment success based only on a client callback; confirm transaction status with the server.
- Store native credentials only in platform-protected storage after a server-side revocable mobile-session flow has been implemented.
