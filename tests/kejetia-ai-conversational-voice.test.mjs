import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const assistant = read("../src/app/api/search/assistant/route.ts");
const voice = read("../src/app/api/search/voice/route.ts");
const speak = read("../src/app/api/search/speak/route.ts");

test("Kejetia AI speaks new answers by default and falls back to browser speech", () => {
  assert.match(homepage, /const \[assistantAutoSpeak, setAssistantAutoSpeak\] = useState\(true\)/);
  assert.match(homepage, /function speakWithBrowserVoice\(text: string, selectedLanguage: Language\)/);
  assert.match(homepage, /window\.speechSynthesis\.speak\(utterance\)/);
  assert.match(homepage, /if \(!speakWithBrowserVoice\(cleanText, selectedLanguage\)\)/);
});

test("Kejetia AI offers a dedicated voice conversation path", () => {
  assert.match(homepage, /async function startOrStopVoiceSearch\(assistantConversation = false\)/);
  assert.match(homepage, /assistantConversation \|\| shouldAskAssistant\(transcript, language\)/);
  assert.match(homepage, /Talk to Kejetia AI/);
  assert.match(homepage, /Parler à Kejetia AI/);
});

test("Kejetia AI prompt encourages warm, natural, context-aware conversation", () => {
  assert.match(assistant, /warm, attentive conversational shopping companion/i);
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
  assert.match(voice, /selected language is Asante Twi \(Akan\) as spoken in Ashanti, Ghana/i);
  assert.match(voice, /Do not translate the speech into English/i);
  assert.match(voice, /asante-twi-contextual-verbatim-best-effort/);
  assert.match(voice, /"medaase"/);
});

test("spoken replies request conversational Asante Twi pronunciation", () => {
  assert.match(speak, /Speak the supplied Asante Twi .* naturally and conversationally/i);
  assert.match(speak, /Respect the Twi spelling and letters ɛ and ɔ/i);
});


test("Asante Twi voice uses moderate Ghanaian female delivery and a warm default voice", () => {
  assert.match(speak, /friendly, warm adult female Ghanaian voice/i);
  assert.match(speak, /moderate, unhurried/i);
  assert.match(speak, /avoid imposing an English or foreign accent/i);
  assert.match(speak, /GEMINI_TTS_VOICE \|\| "Aoede"/);
});

test("Asante Twi prompts attend to pronunciation contrasts and user corrections", () => {
  assert.match(assistant, /distinct Asante Twi vowels ɛ and ɔ/i);
  assert.match(assistant, /apply it consistently for the rest of this conversation/i);
  assert.match(voice, /word boundaries, common particles/i);
  assert.match(voice, /"kasa brɛoo"/);
});
