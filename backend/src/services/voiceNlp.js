"use strict";

// Lightweight NLP for the assistant's voice. It reads the user's own message
// (not the reply) and decides how the reply should be delivered: a worried or
// emergency message is spoken slowly and calmly, a question lifts slightly at
// the end, an excited message is quicker, and so on.
//
// This is the same idea as AI/tone_ai_voice/nlp_engine.py, but it runs in the
// Node backend so both the neural voice and every offline fallback can use it.
// No words are ever changed - only rate / pitch / volume.

const INTENT_PROSODY = {
  emergency: { rate: -8, pitch: -4, volume: 4 },
  sad: { rate: -8, pitch: -6, volume: -2 },
  question: { rate: -2, pitch: 8, volume: 0 },
  greeting: { rate: 4, pitch: 6, volume: 0 },
  gratitude: { rate: -3, pitch: 4, volume: 0 },
  excited: { rate: 8, pitch: 10, volume: 3 },
  neutral: { rate: 0, pitch: 0, volume: 0 },
};

// Strong emotional signals also change the character of the voice, not just
// its prosody, so a distressed farmer always hears the calm assistant.
const INTENT_TONE = {
  emergency: "calm",
  sad: "calm",
};

// Emergency / pain words. Matching is substring based so it works for every
// Indic script without relying on word boundaries.
const EMERGENCY_WORDS = [
  "emergency", "urgent", "immediately", "bleeding", "blood", "accident",
  "poison", "poisoned", "dying", "seizure", "convulsion", "choking",
  "can't breathe", "cannot breathe", "fracture", "severe pain", "hit by",
  "मदद", "तुरंत", "खून", "दुर्घटना", "ज़हर", "जहर", "सांस", "मर रहा", "मर रही", "दर्द",
  "সাহায্য", "তুরন্ত", "রক্ত", "দুর্ঘটনা", "বিষ", "শ্বাস", "মরে যাচ্ছে", "ব্যথা",
  "உதவி", "அவசரம்", "இரத்தம்", "விபத்து", "விஷம்", "மூச்சு", "வலி",
  "సహాయం", "అత్యవసరం", "రక్తం", "ప్రమాదం", "విషం", "శ్వాస", "నొప్పి",
  "ಮದತೆ", "ತುರ್ತು", "ರಕ್ತ", "ಅಪಘಾತ", "ವಿಷ", "ಉಸಿರಾಟ", "ನೋವು",
  "സഹായം", "അടിയന്തരം", "രക്തം", "അപകടം", "വിഷം", "ശ്വാസം", "വേദന",
  "મદદ", "તાત્કાલિક", "લોહી", "અકસ્માત", "ઝેર", "શ્વાસ", "દુખે",
  "ସାହାଯ୍ୟ", "ଆପାତକାଳ", "ରକ୍ତ", "ଦୁର୍ଘଟଣା", "ବିଷ", "ନିଶ୍ୱାସ", "ଯନ୍ତ୍ରଣା",
  "ਸਹਾਇਤਾ", "ਤੁਰੰਤ", "ਖੂਨ", "ਹਾਦਸਾ", "ਜ਼ਹਿਰ", "ਸਾਹ", "ਦਰਦ",
  "مدد", "فوری", "خون", "حادثہ", "زہر", "سانس", "درد",
];

const SAD_WORDS = [
  "died", "dead", "death", "lost", "crying", "cry", "sad", "sorry",
  "unfortunate", "grief", "मर गया", "मर गई", "मौत", "दुख", "रो रहा", "बुरा",
  "মারা", "মৃত্যু", "দুঃখ", "কান্না", "খারাপ",
  "இறந்து", "மரணம்", "வருத்தம்", "அழுகை",
  "చనిపోయింది", "మరణం", "బాధ", "ఏడుపు",
  "ಸತ್ತು", "ಸಾವು", "ದುಃಖ", "ಅಳು",
  "മരിച്ചു", "മരണം", "സങ്കടം", "കരച്ചിൽ",
  "મરી ગયું", "મૃત્યુ", "દુઃખ", "રડવું",
  "ମରିଗଲା", "ମୃତ୍ୟୁ", "ଦୁଃଖ", "କାନ୍ଦଣା",
  "ਮਰ ਗਿਆ", "ਮੌਤ", "ਦੁੱਖ", "ਰੋਣਾ",
  "مر گیا", "موت", "دکھ", "رونا",
];

const QUESTION_WORDS = [
  "what", "why", "how", "when", "where", "which", "who", "can ", "should ",
  "is it", "does", "kya", "kaise", "kyun", "kab", "kahan", "keno", "kivabe",
  "kothay", "क्या", "कैसे", "क्यों", "कब", "कहाँ", "कहां",
  "কি", "কী", "কেন", "কীভাবে", "কোথায়",
  "என்ன", "எப்படி", "ஏன்", "எப்போது", "எங்கே",
  "ఏమి", "ఎలా", "ఎందుకు", "ఎప్పుడు", "ఎక్కడ",
  "ಏನು", "ಹೇಗೆ", "ಏಕೆ", "ಯಾವಾಗ", "ಎಲ್ಲಿ",
  "എന്ത്", "എങ്ങനെ", "എന്തുകൊണ്ട്", "എപ്പോൾ", "എവിടെ",
  "શું", "કેવી રીતે", "કેમ", "ક્યારે", "ક્યાં",
  "କଣ", "କେମିତି", "କାହିଁକି", "କେବେ", "କେଉଁଠି",
  "ਕੀ", "ਕਿਵੇਂ", "ਕਿਉਂ", "ਕਦੋਂ", "ਕਿੱਥੇ",
  "کیا", "کیسے", "کیوں", "کب", "کہاں",
];

const GREETING_WORDS = [
  "hello", "hi ", "hey", "namaste", "namaskar", "nomoshkar", "namaskaram",
  "vanakkam", "sat sri akal", "assalam", "salam", "adaab", "good morning",
  "good evening", "नमस्ते", "नमस्कार", "নমস্কার", "আসসালাম", "வணக்கம்",
  "నమస్కారం", "ನಮಸ್ಕಾರ", "നമസ്കാരം", "નમસ્તે", "ନମସ୍କାର", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",
  "سلام", "السلام",
];

const GRATITUDE_WORDS = [
  "thank", "thanks", "dhanyabad", "dhonnobad", "shukriya", "shukria",
  "nandi", "धन्यवाद", "শুকরিয়া", "ধন্যবাদ", "நன்றி", "ధన్యవాదాలు",
  "ಧನ್ಯವಾದ", "നന്ദി", "આભાર", "ଧନ୍ୟବାଦ", "ਧੰਨਵਾਦ", "شکریہ", "شکر گزار",
];

function hasAny(text, words) {
  return words.some((word) => text.includes(word));
}

function detectIntent(rawText) {
  const text = String(rawText || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!text) return "neutral";

  // Priority matters: an emergency sentence usually also contains "!" and
  // question words, but it must still be spoken calmly.
  if (hasAny(text, EMERGENCY_WORDS)) return "emergency";
  if (hasAny(text, SAD_WORDS)) return "sad";
  if (text.includes("?") || text.includes("？") || hasAny(text, QUESTION_WORDS)) return "question";
  if (text.includes("!") || text.includes("！")) return "excited";
  if (hasAny(text, GREETING_WORDS)) return "greeting";
  if (hasAny(text, GRATITUDE_WORDS)) return "gratitude";
  return "neutral";
}

/**
 * Analyze the user's message.
 * @returns {{intent: string, rate: number, pitch: number, volume: number, tone: string|null}}
 */
function analyze(rawText) {
  const intent = detectIntent(rawText);
  const prosody = INTENT_PROSODY[intent] || INTENT_PROSODY.neutral;
  return {
    intent,
    rate: prosody.rate,
    pitch: prosody.pitch,
    volume: prosody.volume,
    tone: INTENT_TONE[intent] || null,
  };
}

module.exports = { analyze, detectIntent, INTENT_PROSODY, INTENT_TONE };
