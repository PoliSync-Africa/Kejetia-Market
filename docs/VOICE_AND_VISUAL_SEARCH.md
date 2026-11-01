# Voice and visual product search

Kejetia Market Online Shopping Mall provides voice and image-assisted product discovery from the main search bar using Google's Gemini API.

## Free-tier models

- Visual product identification: `gemini-2.5-flash` (override with `GEMINI_IMAGE_MODEL`).
- Speech transcription: `gemini-3.5-transcribe` (override with `GEMINI_TRANSCRIPTION_MODEL`).

Google currently lists free-tier input and output pricing for these models, subject to model availability, per-project usage quotas, rate limits and Google's terms. Free-tier use is not unlimited; traffic can be throttled or rejected once quotas are reached. Google says content submitted in the free tier may be used to improve its products. Review Google's terms and privacy obligations before handling personal or sensitive data. See https://ai.google.dev/gemini-api/docs/pricing.md.

## Get a Gemini API key

1. Open Google AI Studio: https://aistudio.google.com/apikey
2. Create an API key for the Gemini API.
3. In the Render service's Environment settings, add `GEMINI_API_KEY` with the key as its value.
4. Keep the key server-side. Never put it in a `NEXT_PUBLIC_*` variable or commit its value to Git.
5. Let Render finish the automatic deployment following the environment update.

No separate OpenAI API key is used by these voice and visual search endpoints.

## Languages

The microphone follows the language selected in the marketplace language picker:
- English: passes an English (US) language hint.
- Français: passes a French (France) language hint.
- Asante Twi: sends a Twi/Akan-focused prompt and marketplace custom vocabulary, while preserving the original speech rather than translating it.

Important: Asante Twi/Akan is not explicitly listed in Google's published supported-language table for Gemini 3.5 Transcribe as of the documentation reviewed on 1 November 2026. Twi recognition is therefore best-effort and not guaranteed; confirm quality with native Asante Twi speakers before claiming full support. Users can review and edit recognized text before searching. See https://ai.google.dev/gemini-api/docs/models/gemini-3.5-transcribe.

## Visual product search

A shopper can upload a product photo (up to 15 MB). The service normalizes the image, asks Gemini to identify the visible product and useful attributes, and searches active catalogue listings by product name, description, category, brand and SKU. Results are similar text/attribute matches; this implementation does not claim pixel-level or embedding-based exact-match ranking.

Audio is limited to 14 MB so its base64 request stays within Gemini's inline-input size ceiling. Uploaded voice audio and product search images are not stored by these routes. Free-tier quotas can cause temporary 429 responses; the UI should allow users to type a search as a fallback.
