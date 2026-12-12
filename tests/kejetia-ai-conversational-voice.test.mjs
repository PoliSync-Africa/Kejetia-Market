import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const assistant = read("../src/app/api/search/assistant/route.ts");
const voice = read("../src/app/api/search/voice/route.ts");
const speak = read("../src/app/api/search/speak/route.ts");

test("Kejetia AI speaks new answers by default and avoids silently switching to poor-quality browser speech", () => {
  assert.match(homepage, /const \[assistantAutoSpeak, setAssistantAutoSpeak\] = useState\(true\)/);
  assert.match(homepage, /Kejetia AI voice is temporarily unavailable/i);
  assert.doesNotMatch(homepage, /speakWithBrowserVoice/);
});

test("Kejetia AI offers a dedicated voice conversation path", () => {
  assert.match(homepage, /async function startOrStopVoiceSearch\(assistantConversation = false\)/);
  assert.match(homepage, /assistantConversation \|\| shouldAskAssistant\(transcript, language\)/);
  assert.match(homepage, /onClick=\{\(\) => void startOrStopVoiceSearch\(\)\}/);
  assert.doesNotMatch(homepage, /onClick=\{startOrStopVoiceSearch\}/);
  assert.match(homepage, /Talk to Kejetia AI/);
  assert.match(homepage, /Parler à Kejetia AI/);
});

test("Kejetia AI prompt encourages warm, natural, context-aware conversation", () => {
  assert.match(assistant, /Your name is Bernice, the AI Bot from Kejetia Online Mall/i);
  assert.match(assistant, /polite, respectful, patient and warm support assistant/i);
  assert.match(assistant, /Never retaliate, shame, argue with, or lecture the user/i);
  assert.match(assistant, /Answer greetings and small talk naturally/i);
  assert.match(assistant, /remember the recent conversation history/i);
});

test("Asante Twi conversation mode explicitly supports natural Twi and code-switching", () => {
  assert.match(assistant, /natural, everyday Asante Twi/i);
  assert.match(assistant, /mixed Asante Twi–Ghanaian English code-switching/i);
  assert.match(assistant, /handle conversational turns rather than treating every message as a product-search query/i);
  assert.match(assistant, /ask the shopper to repeat or explain/i);
});

test("voice transcription preserves Asante Twi rather than translating it into English", () => {
  assert.match(voice, /Asante Twi \(Ashanti-region Akan\)/i);
  assert.match(voice, /Do not translate, paraphrase/i);
  assert.match(voice, /asante-twi-contextual-verbatim-best-effort/);
  assert.match(voice, /"medaase"/);
});

test("spoken replies request conversational Asante Twi pronunciation", () => {
  assert.match(speak, /For Asante Twi .* locally natural pronunciation and syllable rhythm/i);
  assert.match(speak, /distinguish ɛ from e and ɔ from o/i);
});


test("Kejetia AI voice prioritizes clear, unhurried Ghanaian delivery and a clearer default voice", () => {
  assert.match(speak, /adult Ghanaian woman/i);
  assert.match(speak, /Prioritize intelligibility over dramatic expression/i);
  assert.match(speak, /unhurried cadence/i);
  assert.match(speak, /avoid imposing an English or foreign accent/i);
  assert.match(speak, /GEMINI_TTS_VOICE.*"Kore"/);
  assert.match(homepage, /player\.playbackRate = 0\.78/);
});

test("Asante Twi prompts attend to pronunciation contrasts and user corrections", () => {
  assert.match(assistant, /distinct Asante Twi vowels ɛ and ɔ/i);
  assert.match(assistant, /apply it consistently for the rest of this conversation/i);
  assert.match(voice, /word boundaries, common particles/i);
  assert.match(voice, /"kasa brɛoo"/);
});


test("spoken replies extract audio from raw Gemini Interactions REST response steps", () => {
  assert.match(speak, /payload\?\.steps/);
  assert.match(speak, /step\?\.type === "model_output"/);
  assert.match(speak, /item\?\.type === "audio"/);
  assert.match(speak, /payload\?\.output_audio\?\.data/);
  assert.match(speak, /"Content-Type": audioMimeType/);
});

test("spoken replies log safe TTS failure diagnostics without logging response content or credentials", () => {
  assert.match(speak, /Rate-limit check failed/);
  assert.match(speak, /Provider request failed/);
  assert.match(speak, /Provider response contained no audio block/);
  assert.match(speak, /error instanceof Error \? error\.name/);
});
