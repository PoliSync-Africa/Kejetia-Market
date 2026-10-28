# Kejetia Market email branding (BIMI)

## Repository assets
- Full wordmark: `/assets/kejetia-market-logo.svg`
- Footer wordmark: `/assets/kejetia-market-logo-footer.svg`
- BIMI logo: `/bimi.svg`
- App/PWA icon: `/icon.svg`
- Favicon: `/favicon.svg`

## Public URLs after deployment
- BIMI logo: https://kejetiaonlinemall.com/bimi.svg
- Favicon: https://kejetiaonlinemall.com/favicon.svg
- App icon: https://kejetiaonlinemall.com/icon.svg

These URLs only work after the latest repository revision is deployed and the files return HTTP 200 over HTTPS. The BIMI asset is an SVG Tiny PS-style square mark; validate it with a BIMI validator before publishing the DNS record.

## VMC certificate limitation
Do not create or upload a self-signed or placeholder VMC. A Verified Mark Certificate must be issued by an eligible certificate authority after its trademark and brand-ownership checks. Obtain the certificate from an approved issuer, host the issued PEM file at a stable public HTTPS URL, and then add that exact URL to the BIMI DNS record.

## DMARC prerequisite
The current suggested DMARC value `p=none` is monitoring-only and is not sufficient for BIMI enforcement. Before changing to `p=quarantine` or `p=reject`, verify SPF and DKIM, review DMARC reports, and confirm all legitimate sending services authenticate correctly. Roll out enforcement carefully to avoid disrupting legitimate mail.
