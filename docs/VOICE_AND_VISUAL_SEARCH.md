# Voice and visual product search

Kejetia Market Online Shopping Mall provides voice and image-assisted product discovery from the main search bar.

## Languages

The microphone uses the language selected in the marketplace language picker:
- English: transcribes as English.
- Français: transcribes as French.
- Asante Twi: sends an Akan/Asante Twi-focused transcription prompt and preserves the spoken words rather than translating them.

Asante Twi recognition is best-effort because transcription quality depends on the configured model and its coverage of Akan dialects, accents, code-switching and marketplace vocabulary. Validate with native Asante Twi speakers before advertising it as fully accurate. Users can review the transcript and edit it before searching.

## Visual product search

A shopper can upload a product photo (up to 15 MB). The service normalizes the image, asks the configured vision model to identify the visible item and useful attributes, then searches active catalogue listings by product name, description, category, brand and SKU. Results are similar text/attribute matches; this implementation does not claim pixel-level or embedding-based exact-match ranking.

## Server configuration

Set these environment variables on the Render web service:
- `OPENAI_API_KEY`: server-side API key. Never expose it as a `NEXT_PUBLIC_*` variable.
- `OPENAI_SEARCH_MODEL` (optional; defaults to `gpt-4o-mini`).
- `OPENAI_TRANSCRIPTION_MODEL` (optional; defaults to `gpt-4o-mini-transcribe`).

The microphone and image-search buttons return a clear configuration message until `OPENAI_API_KEY` is set. Calls to the AI provider may incur usage charges. The routes limit image uploads to 15 MB and audio recordings to 20 MB and do not store uploaded search media in the marketplace database.
