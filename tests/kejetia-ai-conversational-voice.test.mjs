import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const assistant = read("../src/app/api/search/assistant/route.ts");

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
