// Shared chat-box text for the PashuSahay AI assistants.
//
// The same table drives:
//   • the React floating assistant (PashuSahayaAIAssistant.jsx)
//   • the embedded Anaya / Arjun chat boxes on the landing page
//
// When the visitor changes the site language we swap the greeting, the input
// placeholder, the "typing" line and the quick-action chips. The voice uses the
// same language code (see voiceTone.js / voiceNlp.js on the backend).

export const AI_CHAT_UI = {
  en: {
    placeholder: 'Ask anything or attach a medical file...',
    typing: '{name} is typing...',
    reportEmergency: 'Report Emergency',
    trackCase: 'Track Case ID',
    call: 'Call 1962',
    greetings: {
      Anaya: 'Hello, I am Anaya Sen AI, your specialized animal medical assistant. Tell me the species, age and symptoms.',
      Arjun: 'Hello, I am Arjun AI, your animal first-aid and rescue assistant. Tell me what happened.',
    },
  },
  bn: {
    placeholder: 'যেকোনো প্রশ্ন করুন বা মেডিকেল ফাইল সংযুক্ত করুন...',
    typing: '{name} লিখছে...',
    reportEmergency: 'জরুরি রিপোর্ট',
    trackCase: 'কেস আইডি ট্র্যাক',
    call: '১৯৬২-তে কল করুন',
    greetings: {
      Anaya: 'নমস্কার, আমি অনায়া সেন এআই — আপনার পশু চিকিৎসা সহায়ক। পশুর প্রজাতি, বয়স ও উপসর্গ জানান।',
      Arjun: 'নমস্কার, আমি অর্জুন এআই — আপনার পশুর প্রাথমিক চিকিৎসা ও উদ্ধার সহায়ক। কী ঘটেছে জানান।',
    },
  },
  hi: {
    placeholder: 'कुछ भी पूछें या मेडिकल फ़ाइल संलग्न करें...',
    typing: '{name} लिख रहा है...',
    reportEmergency: 'आपातकालीन रिपोर्ट',
    trackCase: 'केस आईडी ट्रैक',
    call: '1962 पर कॉल करें',
    greetings: {
      Anaya: 'नमस्ते, मैं अनाया सेन एआई — आपकी पशु चिकित्सा सहायक। पशु की प्रजाति, उम्र और लक्षण बताएं।',
      Arjun: 'नमस्ते, मैं अर्जुन एआई — आपका पशु प्राथमिक चिकित्सा और बचाव सहायक। क्या हुआ बताएं।',
    },
  },
  ta: {
    placeholder: 'எதையும் கேளுங்கள் அல்லது மருத்துவ கோப்பை இணைக்கவும்...',
    typing: '{name} எழுதுகிறது...',
    reportEmergency: 'அவசர அறிக்கை',
    trackCase: 'வழக்கு ஐடி கண்காணிக்க',
    call: '1962 அழைக்கவும்',
    greetings: {
      Anaya: 'வணக்கம், நான் அனாயா சென் AI — உங்கள் கால்நடை மருத்துவ உதவியாளர். விலங்கின் இனம், வயது, அறிகுறிகளைச் சொல்லுங்கள்.',
      Arjun: 'வணக்கம், நான் அர்ஜுன் AI — உங்கள் விலங்கு முதலுதவி மற்றும் மீட்பு உதவியாளர். என்ன நடந்தது என்று சொல்லுங்கள்.',
    },
  },
  te: {
    placeholder: 'ఏదైనా అడగండి లేదా వైద్య ఫైల్ జోడించండి...',
    typing: '{name} రాస్తోంది...',
    reportEmergency: 'అత్యవసర నివేదిక',
    trackCase: 'కేస్ ఐడీ ట్రాక్',
    call: '1962 కు కాల్ చేయండి',
    greetings: {
      Anaya: 'నమస్కారం, నేను అనాయా సేన్ AI — మీ పశు వైద్య సహాయకుడు. జంతువు జాతి, వయస్సు, లక్షణాలు చెప్పండి.',
      Arjun: 'నమస్కారం, నేను అర్జున్ AI — మీ జంతు ప్రథమ చికిత్స మరియు రక్షణ సహాయకుడు. ఏం జరిగిందో చెప్పండి.',
    },
  },
  mr: {
    placeholder: 'काहीही विचारा किंवा वैद्यकीय फाइल जोडा...',
    typing: '{name} लिहित आहे...',
    reportEmergency: 'आपत्कालीन अहवाल',
    trackCase: 'केस आयडी ट्रॅक',
    call: '1962 वर कॉल करा',
    greetings: {
      Anaya: 'नमस्कार, मी अनाया सेन एआय — तुमची पशु वैद्यकीय सहाय्यक. प्राण्याची जात, वय आणि लक्षणे सांगा.',
      Arjun: 'नमस्कार, मी अर्जुन एआय — तुमचा पशु प्रथमोपचार आणि बचाव सहाय्यक. काय घडले सांगा.',
    },
  },
  gu: {
    placeholder: 'કંઈપણ પૂછો અથવા મેડિકલ ફાઇલ જોડો...',
    typing: '{name} લખી રહ્યું છે...',
    reportEmergency: 'કટોકટી રિપોર્ટ',
    trackCase: 'કેસ આઈડી ટ્રેક',
    call: '1962 પર કૉલ કરો',
    greetings: {
      Anaya: 'નમસ્તે, હું અનાયા સેન AI — તમારી પશુ તબીબી સહાયક. પશુની જાતિ, ઉંમર અને લક્ષણો જણાવો.',
      Arjun: 'નમસ્તે, હું અર્જુન AI — તમારો પશુ પ્રથમ સારવાર અને બચાવ સહાયક. શું થયું જણાવો.',
    },
  },
  kn: {
    placeholder: 'ಏನನ್ನಾದರೂ ಕೇಳಿ ಅಥವಾ ವೈದ್ಯಕೀಯ ಫೈಲ್ ಲಗತ್ತಿಸಿ...',
    typing: '{name} ಬರೆಯುತ್ತಿದೆ...',
    reportEmergency: 'ತುರ್ತು ವರದಿ',
    trackCase: 'ಪ್ರಕರಣ ಐಡಿ ಟ್ರ್ಯಾಕ್',
    call: '1962 ಗೆ ಕರೆ ಮಾಡಿ',
    greetings: {
      Anaya: 'ನಮಸ್ಕಾರ, ನಾನು ಅನಾಯಾ ಸೇನ್ AI — ನಿಮ್ಮ ಪಶು ವೈದ್ಯಕೀಯ ಸಹಾಯಕಿ. ಪ್ರಾಣಿಯ ಪ್ರಭೇದ, ವಯಸ್ಸು ಮತ್ತು ಲಕ್ಷಣಗಳನ್ನು ತಿಳಿಸಿ.',
      Arjun: 'ನಮಸ್ಕಾರ, ನಾನು ಅರ್ಜುನ್ AI — ನಿಮ್ಮ ಪ್ರಾಣಿ ಪ್ರಥಮ ಚಿಕಿತ್ಸೆ ಮತ್ತು ರಕ್ಷಣಾ ಸಹಾಯಕ. ಏನಾಯಿತು ತಿಳಿಸಿ.',
    },
  },
  ml: {
    placeholder: 'എന്തും ചോദിക്കുക അല്ലെങ്കിൽ മെഡിക്കൽ ഫയൽ അറ്റാച്ച് ചെയ്യുക...',
    typing: '{name} എഴുതുന്നു...',
    reportEmergency: 'അടിയന്തര റിപ്പോർട്ട്',
    trackCase: 'കേസ് ഐഡി ട്രാക്ക്',
    call: '1962 ലേക്ക് വിളിക്കുക',
    greetings: {
      Anaya: 'നമസ്കാരം, ഞാൻ അനായ സെൻ AI — നിങ്ങളുടെ മൃഗവൈദ്യ സഹായി. മൃഗത്തിന്റെ ഇനം, പ്രായം, ലക്ഷണങ്ങൾ പറയുക.',
      Arjun: 'നമസ്കാരം, ഞാൻ അർജുൻ AI — നിങ്ങളുടെ മൃഗ പ്രഥമശുശ്രൂഷയും രക്ഷാസഹായിയും. എന്ത് സംഭവിച്ചു പറയുക.',
    },
  },
  ne: {
    placeholder: 'केही पनि सोध्नुहोस् वा मेडिकल फाइल संलग्न गर्नुहोस्...',
    typing: '{name} लेख्दै छ...',
    reportEmergency: 'आपत्कालीन रिपोर्ट',
    trackCase: 'केस आईडी ट्र्याक',
    call: '1962 मा कल गर्नुहोस्',
    greetings: {
      Anaya: 'नमस्ते, म अनाया सेन एआई — तपाईंको पशु चिकित्सा सहायक। पशुको प्रजाति, उमेर र लक्षण बताउनुहोस्।',
      Arjun: 'नमस्ते, म अर्जुन एआई — तपाईंको पशु प्राथमिक उपचार र उद्धार सहायक। के भयो बताउनुहोस्।',
    },
  },
  ur: {
    placeholder: 'کچھ بھی پوچھیں یا میڈیکل فائل منسلک کریں...',
    typing: '{name} لکھ رہا ہے...',
    reportEmergency: 'ایمرجنسی رپورٹ',
    trackCase: 'کیس آئی ڈی ٹریک',
    call: '1962 پر کال کریں',
    greetings: {
      Anaya: 'سلام، میں انایا سین AI ہوں — آپ کی جانوروں کی طبی معاون۔ جانور کی قسم، عمر اور علامات بتائیں۔',
      Arjun: 'سلام، میں ارجن AI ہوں — آپ کا جانوروں کی ابتدائی طبی امداد اور بچاؤ معاون۔ کیا ہوا بتائیں۔',
    },
  },
  pa: {
    placeholder: 'ਕੁਝ ਵੀ ਪੁੱਛੋ ਜਾਂ ਮੈਡੀਕਲ ਫਾਈਲ ਜੋੜੋ...',
    typing: '{name} ਲਿਖ ਰਿਹਾ ਹੈ...',
    reportEmergency: 'ਸੰਕਟ ਰਿਪੋਰਟ',
    trackCase: 'ਕੇਸ ਆਈਡੀ ਟ੍ਰੈਕ',
    call: '1962 \'ਤੇ ਕਾਲ ਕਰੋ',
    greetings: {
      Anaya: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਅਨਾਇਆ ਸੇਨ AI — ਤੁਹਾਡੀ ਪਸ਼ੂ ਡਾਕਟਰੀ ਸਹਾਇਕ। ਪਸ਼ੂ ਦੀ ਕਿਸਮ, ਉਮਰ ਅਤੇ ਲੱਛਣ ਦੱਸੋ।',
      Arjun: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਅਰਜੁਨ AI — ਤੁਹਾਡਾ ਪਸ਼ੂ ਪਹਿਲੀ ਸਹਾਇਤਾ ਅਤੇ ਬਚਾਅ ਸਹਾਇਕ। ਕੀ ਹੋਇਆ ਦੱਸੋ।',
    },
  },
  or: {
    placeholder: 'ଯାହା ବି ପଚାରନ୍ତୁ କିମ୍ବା ମେଡିକାଲ ଫାଇଲ ଯୋଡ଼ନ୍ତୁ...',
    typing: '{name} ଲେଖୁଛି...',
    reportEmergency: 'ଜରୁରୀ ରିପୋର୍ଟ',
    trackCase: 'କେସ୍ ଆଇଡି ଟ୍ରାକ୍',
    call: '1962 କୁ କଲ୍ କରନ୍ତୁ',
    greetings: {
      Anaya: 'ନମସ୍କାର, ମୁଁ ଅନାୟା ସେନ AI — ଆପଣଙ୍କ ପଶୁ ଚିକିତ୍ସା ସହାୟିକା। ପଶୁର ପ୍ରଜାତି, ବୟସ ଓ ଲକ୍ଷଣ କୁହନ୍ତୁ।',
      Arjun: 'ନମସ୍କାର, ମୁଁ ଅର୍ଜୁନ AI — ଆପଣଙ୍କ ପଶୁ ପ୍ରାଥମିକ ଚିକିତ୍ସା ଓ ଉଦ୍ଧାର ସହାୟକ। କଣ ହେଲା କୁହନ୍ତୁ।',
    },
  },
  as: {
    placeholder: 'যিকোনো প্ৰশ্ন সোধক বা মেডিকেল ফাইল সংলগ্ন কৰক...',
    typing: '{name} লিখি আছে...',
    reportEmergency: 'জৰুৰী প্ৰতিবেদন',
    trackCase: 'কেছ আইডি ট্ৰেক',
    call: '1962 লৈ কল কৰক',
    greetings: {
      Anaya: 'নমস্কাৰ, মই অনায়া সেন AI — আপোনাৰ পশু চিকিৎসা সহায়িকা। পশুৰ প্ৰজাতি, বয়স আৰু লক্ষণ জনাওক।',
      Arjun: 'নমস্কাৰ, মই অৰ্জুন AI — আপোনাৰ পশু প্ৰাথমিক চিকিৎসা আৰু উদ্ধাৰ সহায়ক। কি হ\'ল জনাওক।',
    },
  },
};

// Languages whose chat UI borrows a neighbour's translation (no separate
// translation shipped yet). Voice for these is resolved in the backend.
export const AI_CHAT_UI_FALLBACK = {
  brx: 'hi', doi: 'hi', kok: 'hi', mai: 'hi', sa: 'hi',
  ks: 'ur', sd: 'ur', mni: 'bn', sat: 'en',
};

export function chatUiFor(lang) {
  return AI_CHAT_UI[lang] || AI_CHAT_UI[AI_CHAT_UI_FALLBACK[lang]] || AI_CHAT_UI.en;
}

export function aiGreetingFor(personaName, lang) {
  const key = personaName === 'Arjun' ? 'Arjun' : 'Anaya';
  const ui = chatUiFor(lang);
  return ui.greetings[key] || null;
}

// Returns which persona sent a greeting, so a language switch can rebuild the
// opening bubble in the new language without touching a real conversation.
export function aiGreetingPersona(text) {
  if (!text) return null;
  for (const ui of Object.values(AI_CHAT_UI)) {
    if (ui.greetings.Anaya === text) return 'Anaya';
    if (ui.greetings.Arjun === text) return 'Arjun';
  }
  return null;
}
