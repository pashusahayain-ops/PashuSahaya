import React, { useState, useEffect, useRef } from 'react';
import { INDIAN_LANGUAGES, getStoredLang } from '../locales/indianLanguages';
import { chatUiFor, aiGreetingFor, aiGreetingPersona } from '../locales/aiChatUi';

// Mirrors the view detection used by every dashboard so the floating help
// buttons land above the mobile bottom nav (and inside the 430px app column).
function detectMobileView() {
  if (typeof window === 'undefined') return false;
  try {
    const hashQuery = (window.location.hash || '').split('?')[1] || '';
    const view = new URLSearchParams(window.location.search).get('view') ||
      new URLSearchParams(hashQuery).get('view');
    if (view === 'desktop') return false;
    if (view === 'mobile') return true;
  } catch (e) { /* ignore */ }

  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  if (width <= 900) return true;

  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile|Windows Phone|webOS|BlackBerry/i.test(ua);
  const touchPoints = (typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0;
  const iPadOnMac = /Macintosh/i.test(ua) && touchPoints > 1;
  let coarse = false;
  try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
  return (uaMobile || iPadOnMac || coarse) && width <= 1280;
}

function useMobileView() {
  const [isMobile, setIsMobile] = useState(detectMobileView);
  useEffect(() => {
    const update = () => setIsMobile(detectMobileView());
    window.addEventListener('resize', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('hashchange', update);
    };
  }, []);
  return isMobile;
}

const AI_PERSONAS = [
  { 
    img: '/images/Icon/female_ai_help_desk.jpg', 
    name: 'Anaya', 
    displayName: 'Anaya Sen AI',
    model: 'anaya.gguf',
    role: 'Animal Medical Specialist — Clinical Veterinary AI',
    shortLabel: 'Anaya Sen AI',
    msg: 'Hello, I am Anaya Sen AI, your specialized animal medical assistant. I read attached lab reports, PDFs, TXT/CSV and DICOM metadata locally; photos are analysed only when a local vision model is available. I then help with diagnosis, species-specific doses, wound care, vaccination and zoonoses prevention. Share the animal species, age and symptoms.' 
  },
  { 
    img: '/images/Icon/male_ai_help_desk.png', 
    name: 'Arjun',
    displayName: 'Arjun AI',
    model: 'arjun.gguf',
    role: 'Animal First Aid & Rescue AI — Photo Symptom Triage',
    shortLabel: 'Arjun AI',
    msg: 'Hello, I am Arjun AI, your animal emergency first-aid and rescue assistant. I read attached PDFs, TXT reports and DICOM metadata locally; wound photos are analysed only when a local vision model is available. I then assess rescue urgency and guide safe handling, first aid and 1962 dispatch based only on the analysed evidence. Tell me what happened and attach a file if possible.' 
  }
];

const AI_SPAM = [
  { img: '/images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: Animal Medical Specialist. Need advice?' },
  { img: '/images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: Animal First Aid & Rescue. Need help?' },
  { img: '/images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: পশু চিকিৎসা বিশেষজ্ঞ এআই। পরামর্শ চান?' },
  { img: '/images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: পশু প্রাথমিক চিকিৎসা ও উদ্ধার এআই। সাহায্য লাগবে?' },
  { img: '/images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: पशु चिकित्सा विशेषज्ञ एআই। मदद चाहिए?' },
  { img: '/images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: पशु प्राथमिक चिकित्सा एवं उद्धार एआई। मदद चाहिए?' }
];

// Chat-box text (greeting, placeholder, typing line) follows the language
// chosen in the site selector. Shared with the landing-page chat boxes.
function greetingPersonaFor(text) {
  const known = aiGreetingPersona(text);
  if (known) return known;
  if (text === AI_PERSONAS[0].msg) return 'Anaya';
  if (text === AI_PERSONAS[1].msg) return 'Arjun';
  return null;
}

function greetingFor(personaName, lang) {
  const localized = aiGreetingFor(personaName, lang);
  if (localized) return localized;
  const key = personaName === 'Arjun' ? 'Arjun' : 'Anaya';
  return AI_PERSONAS.find((persona) => persona.name === key)?.msg || AI_PERSONAS[0].msg;
}

const OWNER_KEY = 'psl_ai_owner';
const SESSION_MAP_KEY = 'psl_ai_sessions';
const SPEECH_SPEED_KEY = 'psl_ai_speech_speed';
const SPEECH_TONE_KEY = 'psl_ai_speech_tone';
const SPEECH_SPEEDS = [0.75, 1, 1.25, 1.5];

// Fallback list keeps the selector usable offline and before /api/speech/tone
// answers. The backend returns the same ids plus their localized labels.
const SPEECH_TONES = [
  { id: 'friendly', label: 'বন্ধুত্বপূর্ণ / Friendly', gender: 'female' },
  { id: 'female', label: 'মেয়ে / Female', gender: 'female' },
  { id: 'male', label: 'পুরুষ / Male', gender: 'male' },
  { id: 'professional', label: 'পেশাদার / Professional', gender: 'female' },
  { id: 'calm', label: 'শান্ত / Calm', gender: 'female' },
  { id: 'elder', label: 'সম্মানজনক / Elder', gender: 'male' },
  { id: 'child', label: 'শিশু-বান্ধব / Child', gender: 'female' },
  { id: 'energetic', label: 'উৎসাহী / Energetic', gender: 'male' },
];

// Short audition line for the "Test" button next to the voice selector. The
// language follows the visitor's current site language (or the last chat
// message), so every tone can be checked in any supported Indian language.
const TONE_PREVIEW_SAMPLES = {
  en: 'Hello! I am your animal care assistant. This is how I sound.',
  as: 'নমস্কাৰ! মই আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠ।',
  bn: 'নমস্কাৰ! আমি আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠস্বৰ।',
  brx: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  doi: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  gu: 'નમસ્તે! હું તમારા પશુની સંભાળમાં સહાયક છું. આ મારો અવાજ છે.',
  hi: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಪ್ರಾಣಿಯ ಆರೈಕೆಯಲ್ಲಿ ಸಹಾಯಕ. ಇದು ನನ್ನ ಧ್ವನಿ.',
  kok: 'नमस्कार! हांव तुमच्या जनावराच्या काळजीत आदार करतलों. ही म्हजी आवाज.',
  ks: 'سلام! میں آپ کے جانور کی دیکھ بھال میں مددگار ہوں۔ یہ میری آواز ہے۔',
  mai: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  ml: 'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ മൃഗത്തിന്റെ പരിചരണത്തിൽ സഹായകനാണ്. ഇത് എന്റെ ശബ്ദമാണ്.',
  mni: 'নমস্কাৰ! মই আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠ।',
  mr: 'नमस्कार! मी तुमच्या प्राण्याच्या काळजीत मदत करतो. हा माझा आवाज आहे.',
  ne: 'नमस्ते! म तपाईंको पशुको हेरचाहमा सहयोगी हुँ। यो मेरो आवाज हो।',
  or: 'ନମସ୍କାର! ମୁଁ ଆପଣଙ୍କ ପଶୁର ଯତ୍ନରେ ସହାୟକ। ଏହା ମୋର ସ୍ୱର।',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡੇ ਪਸ਼ੂ ਦੀ ਦੇਖਭਾਲ ਵਿੱਚ ਸਹਾਇਕ ਹਾਂ। ਇਹ ਮੇਰੀ ਆਵਾਜ਼ ਹੈ।',
  sa: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  sat: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
  sd: 'سلام! مان توهان جي جانور جي سنڀال ۾ مددگار آهيان. هي منهنجي آواز آهي.',
  ta: 'வணக்கம்! நான் உங்கள் விலங்கின் பராமரிப்பில் உதவுபவன். இது என் குரல்.',
  te: 'నమస్కారం! నేను మీ జంతువు సంరక్షణలో సహాయకుడిని. ఇది నా స్వరం.',
  ur: 'سلام! میں آپ کے جانور کی دیکھ بھال میں مددگار ہوں۔ یہ میری آواز ہے۔',
};

function readSpeechSpeed() {
  try {
    const value = Number(localStorage.getItem(SPEECH_SPEED_KEY));
    if (SPEECH_SPEEDS.includes(value)) return value;
  } catch (e) { /* private mode */ }
  return 1;
}

function readSpeechTone() {
  try {
    const value = String(localStorage.getItem(SPEECH_TONE_KEY) || '').trim();
    // The old "auto" choice no longer exists: the input-aware NLP layer now
    // adapts the delivery by itself, and "friendly" is the neutral default
    // that keeps Anaya female and Arjun male.
    if (value && value !== 'auto' && /^[a-z0-9_-]{1,32}$/i.test(value)) return value;
  } catch (e) { /* private mode */ }
  return 'friendly';
}

const REPLY_DOWNLOAD_FORMATS = [
  {
    id: 'pdf',
    label: 'PDF document',
    hint: 'Print or share',
    ext: '.pdf',
    color: '#B42318',
    tint: '#FEF3F2',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
      </svg>
    ),
  },
  {
    id: 'csv',
    label: 'CSV spreadsheet',
    hint: 'Rows and columns',
    ext: '.csv',
    color: '#067647',
    tint: '#ECFDF3',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 10v10" />
      </svg>
    ),
  },
  {
    id: 'doc',
    label: 'Word document',
    hint: 'Editable report',
    ext: '.doc',
    color: '#175CD3',
    tint: '#EFF8FF',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
        <path d="M9 13h6M9 17h4" />
      </svg>
    ),
  },
  {
    id: 'txt',
    label: 'Plain text',
    hint: 'Read anywhere',
    ext: '.txt',
    color: '#475467',
    tint: '#F2F4F7',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    ),
  },
  {
    id: 'json',
    label: 'Medical JSON',
    hint: 'Structured record',
    ext: '.json',
    color: '#B54708',
    tint: '#FFFAEB',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 5 4 12l5 7M15 5l5 7-5 7" />
      </svg>
    ),
  },
  {
    id: 'hl7',
    label: 'HL7 clinical',
    hint: 'Clinic hand-off',
    ext: '.hl7',
    color: '#6941C6',
    tint: '#F4F3FF',
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12h3.5L9 5l3.5 14L15 12h6" />
      </svg>
    ),
  },
];

const REPLY_PERSONA_ROLES = {
  'Anaya Sen AI': 'Clinical Veterinary AI',
  'Arjun AI': 'Animal First Aid & Rescue AI',
};
const REPLY_FORMATS_LABEL = 'PDF, CSV, DOC, TXT, JSON, HL7';
const REPLY_DISCLAIMER =
  'AI-assisted guidance generated locally on this device. Not a substitute for a licensed veterinarian. In an emergency, call the PashuSahay helpline 1962.';
const REPLY_MARK_SVG =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14" /><path d="M5 12h14" /></svg>';

function replyDownloadStamp() {
  const d = new Date();
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function replyDownloadBase(persona) {
  const slug = String(persona || 'assistant')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'assistant';
  return `pashusahay-${slug}-reply-${replyDownloadStamp()}`;
}

function escapeReplyHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replyReportMeta(persona) {
  const d = new Date();
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) code += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  return {
    persona: String(persona || 'PashuSahay AI'),
    role: REPLY_PERSONA_ROLES[persona] || 'Local Animal Medical AI',
    id: `PS-${stamp}-${code}`,
    pretty: d.toLocaleString(),
    iso: d.toISOString(),
    hl7: `${stamp}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`,
    disclaimer: REPLY_DISCLAIMER,
  };
}

function replyDownloadBlocks(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let activeList = null;
  lines.forEach((raw) => {
    const line = raw.trim();
    if (!line) {
      activeList = null;
      return;
    }
    if (line.startsWith('### ')) { activeList = null; blocks.push({ type: 'h3', text: line.slice(4).trim() }); return; }
    if (line.startsWith('## ')) { activeList = null; blocks.push({ type: 'h2', text: line.slice(3).trim() }); return; }
    if (line.startsWith('# ')) { activeList = null; blocks.push({ type: 'h1', text: line.slice(2).trim() }); return; }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!activeList || activeList.type !== 'ul') {
        activeList = { type: 'ul', items: [] };
        blocks.push(activeList);
      }
      activeList.items.push(line.slice(2).trim());
      return;
    }
    const numbered = /^(\d{1,2})[.)]\s+(.*)$/.exec(line);
    if (numbered) {
      if (!activeList || activeList.type !== 'ol') {
        activeList = { type: 'ol', items: [] };
        blocks.push(activeList);
      }
      activeList.items.push(numbered[2].trim());
      return;
    }
    activeList = null;
    blocks.push({ type: 'p', text: line });
  });
  return blocks;
}

function replyPlainInline(value) {
  return String(value || '').replace(/\*\*(.+?)\*\*/g, '$1');
}

function replyHtmlInline(value) {
  return escapeReplyHtml(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function replyBlocksHtml(blocks) {
  return blocks.map((block) => {
    if (block.type === 'ul' || block.type === 'ol') {
      return `<${block.type}>` + block.items.map((item) => `<li>${replyHtmlInline(item)}</li>`).join('') + `</${block.type}>`;
    }
    if (block.type === 'p') return `<p>${replyHtmlInline(block.text)}</p>`;
    return `<${block.type}>${replyHtmlInline(block.text)}</${block.type}>`;
  }).join('');
}

function replyWrapLines(value, width) {
  const words = String(value || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const out = [];
  let current = '';
  words.forEach((word) => {
    if (!current) current = word;
    else if (current.length + 1 + word.length <= width) current += ` ${word}`;
    else { out.push(current); current = word; }
  });
  out.push(current);
  return out;
}

function replyMetaCells(meta) {
  return [
    ['Assistant', meta.persona],
    ['Role', meta.role],
    ['Report ID', meta.id],
    ['Source', 'Local AI · on this device'],
  ];
}

function replyPdfDocument(meta, blocks) {
  const cells = replyMetaCells(meta)
    .map(([label, value]) => `<div><span>${escapeReplyHtml(label)}</span><b>${escapeReplyHtml(value)}</b></div>`)
    .join('');
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + escapeReplyHtml(meta.persona) + ' - PashuSahay clinical reply</title><style>'
    + '*,*::before,*::after{box-sizing:border-box}'
    + '@page{size:A4;margin:14mm}'
    + 'body{margin:0;background:#fff;color:#16211d;font-family:"Segoe UI",Inter,Arial,sans-serif;font-size:12px;line-height:1.62;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    + '.sheet{max-width:780px;margin:0 auto;padding:26px 30px 34px}'
    + '.top{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:14px;border-bottom:3px solid #0f4a3c}'
    + '.brand{display:flex;align-items:center;gap:12px}'
    + '.mark{width:44px;height:44px;border-radius:13px;background:linear-gradient(135deg,#0f4a3c,#1d6b52);display:flex;align-items:center;justify-content:center;color:#fff;flex:0 0 44px}'
    + '.brand h1{margin:0;font-size:19px;letter-spacing:-.3px;color:#0b352a}'
    + '.brand p{margin:2px 0 0;font-size:8.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#6b7f78}'
    + '.right{text-align:right;flex:0 0 auto}'
    + '.chip{display:inline-block;background:#e6f3ec;color:#0f4a3c;font-size:8.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:5px 11px;border-radius:999px}'
    + '.right time{display:block;margin-top:6px;font-size:10px;font-weight:600;color:#6b7f78}'
    + '.meta{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;margin:16px 0 4px}'
    + '.meta div{min-width:0;background:#f4faf6;border:1px solid #e2efe8;border-radius:10px;padding:8px 10px}'
    + '.meta span{display:block;font-size:7.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#7c8f88}'
    + '.meta b{display:block;margin-top:2px;font-size:10.5px;color:#0b352a;word-break:break-word}'
    + '.section{display:flex;align-items:center;gap:8px;margin:20px 0 8px;font-size:8.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#0f4a3c}'
    + '.section::after{content:"";flex:1 1 auto;height:1px;background:#e2efe8}'
    + '.body p{margin:0 0 9px}'
    + '.body h1,.body h2,.body h3{margin:14px 0 6px;color:#0b352a;line-height:1.3}'
    + '.body h1{font-size:15px}.body h2{font-size:13.5px}.body h3{font-size:12.5px}'
    + '.body ul,.body ol{margin:4px 0 10px 18px;padding:0}'
    + '.body li{margin:3px 0}'
    + '.body strong{color:#0b352a}'
    + '.note{margin-top:18px;padding:10px 12px;border-left:4px solid #d97706;background:#fffaeb;border-radius:8px;font-size:10px;line-height:1.55;color:#7a4a08}'
    + '.note b{display:block;margin-bottom:2px;font-size:8px;letter-spacing:.1em;text-transform:uppercase;color:#b54708}'
    + '.foot{display:flex;justify-content:space-between;gap:12px;margin-top:22px;padding-top:9px;border-top:1px solid #e2efe8;font-size:8px;color:#8a9a94}'
    + '@media print{.sheet{max-width:none;padding:0}body{font-size:11px}}'
    + '</style></head><body><div class="sheet">'
    + '<div class="top"><div class="brand"><div class="mark">' + REPLY_MARK_SVG + '</div>'
    + '<div><h1>PashuSahay</h1><p>Digital Animal Welfare &amp; Emergency Response</p></div></div>'
    + '<div class="right"><span class="chip">Clinical reply</span><time>' + escapeReplyHtml(meta.pretty) + '</time></div></div>'
    + '<div class="meta">' + cells + '</div>'
    + '<div class="section">Reply · ' + escapeReplyHtml(meta.persona) + '</div>'
    + '<div class="body">' + replyBlocksHtml(blocks) + '</div>'
    + '<div class="note"><b>Medical disclaimer</b>' + escapeReplyHtml(meta.disclaimer) + '</div>'
    + '<div class="foot"><span>PashuSahay · ' + escapeReplyHtml(meta.id) + '</span><span>Generated on this device · not uploaded</span></div>'
    + '</div></body></html>';
}

function replyWordDocument(meta, blocks) {
  const cells = replyMetaCells(meta)
    .map(([label, value]) => '<td><div class="lbl">' + escapeReplyHtml(label) + '</div><div class="val">' + escapeReplyHtml(value) + '</div></td>')
    .join('');
  return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">'
    + '<head><meta charset="utf-8"><title>' + escapeReplyHtml(meta.persona) + ' - PashuSahay clinical reply</title><style>'
    + '@page{size:A4;margin:1.9cm}'
    + 'body{font-family:"Segoe UI",Arial,sans-serif;font-size:10.5pt;line-height:1.6;color:#16211d}'
    + 'p{margin:0 0 8pt}'
    + '.header{width:100%;border-collapse:collapse}'
    + '.header td{padding:0 0 10pt;vertical-align:middle}'
    + '.brand{font-size:20pt;font-weight:bold;color:#0b352a;margin:0}'
    + '.tag{font-size:7.5pt;font-weight:bold;letter-spacing:1.6pt;text-transform:uppercase;color:#6b7f78;margin:2pt 0 0}'
    + '.chip{background:#e6f3ec;color:#0f4a3c;font-size:8pt;font-weight:bold;letter-spacing:1pt;padding:4pt 10pt;border-radius:10pt}'
    + '.date{font-size:8.5pt;color:#6b7f78;margin:4pt 0 0}'
    + '.rule{border:none;border-top:2.5pt solid #0f4a3c;margin:0 0 12pt}'
    + 'table.meta{width:100%;border-collapse:separate;border-spacing:5pt 0;margin:0 0 12pt}'
    + 'table.meta td{width:25%;background:#f4faf6;border:1pt solid #e2efe8;border-radius:6pt;padding:6pt 8pt;vertical-align:top}'
    + '.lbl{font-size:6.5pt;font-weight:bold;letter-spacing:1pt;text-transform:uppercase;color:#7c8f88}'
    + '.val{font-size:9.5pt;font-weight:bold;color:#0b352a;margin-top:2pt}'
    + '.section{font-size:8pt;font-weight:bold;letter-spacing:2pt;text-transform:uppercase;color:#0f4a3c;border-bottom:1pt solid #e2efe8;padding-bottom:3pt;margin:14pt 0 8pt}'
    + '.body h1{font-size:14pt;color:#0b352a;margin:10pt 0 4pt}'
    + '.body h2{font-size:12.5pt;color:#0b352a;margin:8pt 0 4pt}'
    + '.body h3{font-size:11.5pt;color:#0b352a;margin:8pt 0 3pt}'
    + '.body ul,.body ol{margin:2pt 0 8pt 16pt;padding:0}'
    + '.body li{margin:2pt 0}'
    + '.body strong{color:#0b352a}'
    + '.note{background:#fffaeb;border-left:3pt solid #d97706;padding:8pt 10pt;font-size:8.5pt;line-height:1.5;color:#7a4a08;margin-top:14pt}'
    + '.note b{display:block;font-size:7pt;letter-spacing:1pt;text-transform:uppercase;color:#b54708;margin-bottom:2pt}'
    + '.foot{border-top:1pt solid #e2efe8;padding-top:6pt;margin-top:16pt;font-size:7.5pt;color:#8a9a94}'
    + '</style></head><body>'
    + '<table class="header"><tr><td><p class="brand">PashuSahay</p><p class="tag">Digital Animal Welfare &amp; Emergency Response</p></td>'
    + '<td align="right"><span class="chip">CLINICAL REPLY</span><p class="date">' + escapeReplyHtml(meta.pretty) + '</p></td></tr></table>'
    + '<hr class="rule">'
    + '<table class="meta"><tr>' + cells + '</tr></table>'
    + '<div class="section">Reply · ' + escapeReplyHtml(meta.persona) + '</div>'
    + '<div class="body">' + replyBlocksHtml(blocks) + '</div>'
    + '<div class="note"><b>Medical disclaimer</b>' + escapeReplyHtml(meta.disclaimer) + '</div>'
    + '<p class="foot">PashuSahay · ' + escapeReplyHtml(meta.id) + ' · Generated on this device · nothing uploaded</p>'
    + '</body></html>';
}

function replyTextDocument(meta, blocks) {
  const wide = '='.repeat(86);
  const thin = '-'.repeat(86);
  const out = [
    wide,
    '  PASHUSAHAY  |  CLINICAL REPLY',
    '  Digital Animal Welfare & Emergency Response Platform',
    wide,
    '  Report ID  : ' + meta.id,
    '  Assistant  : ' + meta.persona,
    '  Role       : ' + meta.role,
    '  Generated  : ' + meta.pretty,
    '  Source     : Local AI (on this device)',
    thin,
    '',
  ];
  blocks.forEach((block) => {
    if (block.type === 'h1' || block.type === 'h2' || block.type === 'h3') {
      const title = replyPlainInline(block.text);
      out.push('', '  ' + title.toUpperCase(), '  ' + '-'.repeat(Math.min(82, title.length + 4)));
      return;
    }
    if (block.type === 'ul') {
      block.items.forEach((item) => {
        replyWrapLines(replyPlainInline(item), 80).forEach((line, idx) => {
          out.push('  ' + (idx === 0 ? '- ' : '  ') + line);
        });
      });
      out.push('');
      return;
    }
    if (block.type === 'ol') {
      block.items.forEach((item, index) => {
        const prefix = (index + 1) + '. ';
        replyWrapLines(replyPlainInline(item), 80 - prefix.length).forEach((line, idx) => {
          out.push('  ' + (idx === 0 ? prefix : ' '.repeat(prefix.length)) + line);
        });
      });
      out.push('');
      return;
    }
    replyWrapLines(replyPlainInline(block.text), 82).forEach((line) => out.push('  ' + line));
    out.push('');
  });
  out.push(thin, '  MEDICAL DISCLAIMER');
  replyWrapLines(meta.disclaimer, 80).forEach((line) => out.push('  ' + line));
  out.push(wide, '');
  return out.join('\r\n');
}

function replyCsvDocument(meta, reply) {
  const cell = (value) => `"${String(value == null ? '' : value).replace(/"/g, '""')}"`;
  const rows = [
    ['Field', 'Value'],
    ['Report ID', meta.id],
    ['Assistant', meta.persona],
    ['Role', meta.role],
    ['Generated At', meta.pretty],
    ['Source', 'Local AI (on this device)'],
    ['Formats Available', REPLY_FORMATS_LABEL],
    ['Reply', reply],
    ['Medical Disclaimer', meta.disclaimer],
  ];
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function replyJsonDocument(meta, reply, blocks) {
  const record = {
    schema: 'pashusahay.reply/1.0',
    application: 'PashuSahay',
    report_id: meta.id,
    assistant: {
      name: meta.persona,
      role: meta.role,
      engine: 'local-ai',
      location: 'on-device',
    },
    generated_at: meta.iso,
    formats_available: REPLY_FORMATS_LABEL.split(', '),
    content: {
      text: reply,
      blocks: blocks.map((block) => {
        if (block.type === 'ul' || block.type === 'ol') return { type: block.type, items: block.items };
        return { type: block.type, text: block.text };
      }),
    },
    disclaimer: meta.disclaimer,
  };
  return JSON.stringify(record, null, 2) + '\n';
}

function replyHl7Document(meta, reply) {
  const bs = String.fromCharCode(92);
  const esc = (value) => String(value == null ? '' : value)
    .split(bs).join(bs + 'E' + bs)
    .split('|').join(bs + 'F' + bs)
    .split('^').join(bs + 'S' + bs)
    .split('&').join(bs + 'T' + bs)
    .split('~').join(bs + 'R' + bs);
  const msgId = meta.id.replace(/-/g, '');
  const segments = [
    'MSH|^~' + bs + '&|PASHUSAHAY|LOCAL|CLINIC|LOCAL|' + meta.hl7 + '||ORU^R01|' + msgId + '|P|2.5',
    'PID|1||ANIMAL',
    'OBR|1||' + msgId + '|AIREPLY^AI CLINICAL REPLY|||' + meta.hl7,
    'NTE|1||' + esc(meta.persona + ' - ' + meta.role),
  ];
  let obx = 1;
  String(reply || '').replace(/\r\n?/g, '\n').split('\n').forEach((raw) => {
    const line = raw.trim();
    if (!line) return;
    replyWrapLines(line, 78).forEach((wrapped) => {
      segments.push('OBX|' + obx + '|TX|AIREPLY^REPLY||' + esc(wrapped) + '||||||F');
      obx += 1;
    });
  });
  segments.push('NTE|2||' + esc(meta.disclaimer));
  return segments.join('\r\n') + '\r\n';
}

function saveReplyBlob(filename, mime, content) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    link.remove();
  }, 1500);
}

function downloadReplyFile(format, text, persona) {
  const reply = String(text || '');
  const base = replyDownloadBase(persona);
  const meta = replyReportMeta(persona);
  const blocks = replyDownloadBlocks(reply);

  if (format === 'pdf') {
    const win = window.open('', '_blank', 'width=880,height=960');
    if (!win) {
      window.alert('Allow pop-ups to save this reply as a PDF.');
      return;
    }
    win.document.write(replyPdfDocument(meta, blocks));
    win.document.close();
    win.focus();
    setTimeout(() => { try { win.print(); } catch (e) { /* ignore */ } }, 400);
    return;
  }

  if (format === 'csv') {
    saveReplyBlob(base + '.csv', 'text/csv', replyCsvDocument(meta, reply));
    return;
  }

  if (format === 'doc') {
    saveReplyBlob(base + '.doc', 'application/msword', replyWordDocument(meta, blocks));
    return;
  }

  if (format === 'json') {
    saveReplyBlob(base + '.json', 'application/json', replyJsonDocument(meta, reply, blocks));
    return;
  }

  if (format === 'hl7') {
    saveReplyBlob(base + '.hl7', 'text/plain', replyHl7Document(meta, reply));
    return;
  }

  saveReplyBlob(base + '.txt', 'text/plain', replyTextDocument(meta, blocks));
}

function getOwnerKey() {
  if (typeof window === 'undefined') return 'local';
  let owner = '';
  try { owner = localStorage.getItem(OWNER_KEY) || ''; } catch (e) { owner = ''; }
  if (!owner) {
    owner = `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    try { localStorage.setItem(OWNER_KEY, owner); } catch (e) { /* private mode */ }
  }
  return owner.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'local';
}

function readSessionMap() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_MAP_KEY) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch (e) {
    return {};
  }
}

function saveSessionMap(map) {
  try { localStorage.setItem(SESSION_MAP_KEY, JSON.stringify(map || {})); } catch (e) { /* private mode */ }
}

function makeSessionId(owner, persona) {
  const slug = persona === 'Anaya' ? 'anaya' : 'arjun';
  return `web-${owner}-${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatSessionTime(value) {
  if (!value) return '';
  const raw = String(value);
  const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return raw.slice(5, 16);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function AnikethAIAssistant({ onReportClick, onTrackClick }) {
  const isMobile = useMobileView();
  const [isOpen, setIsOpen] = useState(false);
  const [personaIdx, setPersonaIdx] = useState(0); // 0 = Female (Anaya), 1 = Male (Arjun)
  const [spamIdx, setSpamIdx] = useState(0);
  const [messages, setMessages] = useState([
    { sender: 'bot', text: AI_PERSONAS[0].msg }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [detectedLangInfo, setDetectedLangInfo] = useState(null);
  // Site language (choose any of the 22 Indian languages + English). The chat
  // greeting, placeholder, reply language and voice all follow this value.
  const [appLang, setAppLang] = useState(() => {
    try { return getStoredLang() || 'en'; } catch (e) { return 'en'; }
  });
  const appLangRef = useRef(appLang);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const [attachments, setAttachments] = useState([]);
  const [fileNotice, setFileNotice] = useState('');
  const ownerRef = useRef('');
  const lastAttemptRef = useRef(null);
  const [sessionId, setSessionId] = useState('');
  const [sessionList, setSessionList] = useState([]);
  const [showSessions, setShowSessions] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');
  const [voiceOn] = useState(true);
  const [speakingText, setSpeakingText] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceInputNotice, setVoiceInputNotice] = useState('');
  const [downloadMenu, setDownloadMenu] = useState(null);
  const [speechSpeed, setSpeechSpeed] = useState(readSpeechSpeed);
  const [speechTone, setSpeechTone] = useState(readSpeechTone);
  const [speechTones, setSpeechTones] = useState(SPEECH_TONES);
  const voiceOnRef = useRef(voiceOn);
  const speechRunRef = useRef(0);
  const audioRef = useRef(null);
  const audioUrlRef = useRef('');
  const browserVoicesRef = useRef(null);
  const toneProfilesRef = useRef({});
  const toneProfilePromisesRef = useRef({});
  const speechSpeedRef = useRef(speechSpeed);
  const speechToneRef = useRef(speechTone);
  const listenAbortRef = useRef(null);

  // Read every supported medical file locally in the browser and keep the
  // base64 payload ready for the backend file engine (no cloud upload).
  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const accepted = [];
    const skipped = [];
    files.forEach((file) => {
      if (attachments.length + accepted.length >= 6) {
        skipped.push(`${file.name} (max 6 files)`);
        return;
      }
      if (file.size > 12 * 1024 * 1024) {
        skipped.push(`${file.name} (over 12 MB)`);
        return;
      }
      accepted.push(file);
    });
    setFileNotice(
      skipped.length
        ? `Skipped: ${skipped.join(', ')}. Maximum 6 files, 12 MB each.`
        : ''
    );
    accepted.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachments((prev) => [
          ...prev.slice(0, 5),
          {
            name: file.name,
            type: file.type || '',
            size: file.size,
            dataUrl: String(reader.result || ''),
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (idx) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  // Auto-scroll chat to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadSessions = async () => {
    const owner = ownerRef.current || getOwnerKey();
    setLoadingSessions(true);
    try {
      const res = await fetch(`/api/ai/sessions?owner=${encodeURIComponent(owner)}&limit=30`);
      if (!res.ok) throw new Error('Chat list unavailable');
      const data = await res.json();
      setSessionList(Array.isArray(data.sessions) ? data.sessions : []);
    } catch (e) {
      setSessionList([]);
    } finally {
      setLoadingSessions(false);
    }
  };

  const loadHistory = async (id, personaIndex) => {
    // A newly generated local session has no server history yet; avoid a 404.
    if (!sessionList.some((s) => s.session_id === id)) {
      return [{ sender: 'bot', text: greetingFor(AI_PERSONAS[personaIndex].name, appLangRef.current) }];
    }
    const owner = ownerRef.current || getOwnerKey();
    const res = await fetch(`/api/ai/history/${encodeURIComponent(id)}?owner=${encodeURIComponent(owner)}`);
    if (!res.ok) throw new Error('History unavailable');
    const data = await res.json();
    const saved = (data.messages || [])
      .filter((m) => m && (m.sender === 'user' || m.sender === 'assistant'))
      .map((m) => ({ sender: m.sender === 'user' ? 'user' : 'bot', text: m.message }));
    return saved.length ? saved : [{ sender: 'bot', text: greetingFor(AI_PERSONAS[personaIndex].name, appLangRef.current) }];
  };

  const startNewChat = async () => {
    stopSpeech();
    cancelVoiceInput();
    const persona = AI_PERSONAS[personaIdx];
    const owner = ownerRef.current || getOwnerKey();
    const id = makeSessionId(owner, persona.name);
    const map = readSessionMap();
    map[persona.name] = id;
    saveSessionMap(map);
    setSessionId(id);
    setMessages([{ sender: 'bot', text: greetingFor(persona.name, appLangRef.current) }]);
    const info = INDIAN_LANGUAGES.find((item) => item.code === appLangRef.current);
    setDetectedLangInfo(info
      ? { code: info.code, name: info.name, native: info.native, isRomanized: false }
      : null);
    setSessionNotice('');
    setShowSessions(false);
    setIsTyping(false);
    await loadSessions();
  };

  const selectSession = async (item) => {
    stopSpeech();
    cancelVoiceInput();
    const idx = item.persona === 'Anaya' ? 0 : 1;
    const map = readSessionMap();
    map[AI_PERSONAS[idx].name] = item.session_id;
    saveSessionMap(map);
    setPersonaIdx(idx);
    setSessionId(item.session_id);
    setShowSessions(false);
    setDetectedLangInfo(null);
    setIsTyping(false);
    warmupPersona(idx);
    try {
      setMessages(await loadHistory(item.session_id, idx));
    } catch (e) {
      setMessages([{ sender: 'bot', text: greetingFor(AI_PERSONAS[idx].name, appLangRef.current) }]);
    }
  };

  const deleteSession = async (item, event) => {
    event.stopPropagation();
    if (typeof window !== 'undefined' && !window.confirm('Delete this saved chat?')) return;
    const owner = ownerRef.current || getOwnerKey();
    try {
      const res = await fetch(`/api/ai/sessions/${encodeURIComponent(item.session_id)}?owner=${encodeURIComponent(owner)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Delete failed');
      if (item.session_id === sessionId) {
        await startNewChat();
      } else {
        await loadSessions();
      }
      setSessionNotice('Saved chat deleted');
    } catch (e) {
      setSessionNotice('Could not delete this saved chat');
    }
  };

  const archiveSessionNow = async (item, event) => {
    event.stopPropagation();
    const owner = ownerRef.current || getOwnerKey();
    try {
      const res = await fetch(`/api/ai/sessions/${encodeURIComponent(item.session_id)}/archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ai-owner': owner },
        body: JSON.stringify({ owner }),
      });
      if (!res.ok) throw new Error('Archive failed');
      setSessionNotice('Saved to ai/chats on this device');
    } catch (e) {
      setSessionNotice('Could not save this chat to the ai folder');
    }
  };

  useEffect(() => {
    const owner = getOwnerKey();
    ownerRef.current = owner;
    const map = readSessionMap();
    let changed = false;
    for (const persona of AI_PERSONAS) {
      if (!map[persona.name]) {
        map[persona.name] = makeSessionId(owner, persona.name);
        changed = true;
      }
    }
    if (changed) saveSessionMap(map);
    setSessionId(map[AI_PERSONAS[0].name]);
    loadSessions();
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isTyping]);

  // On mobile the chat behaves like a modal: lock the page behind it while it
  // is open. The chat's own message list keeps scrolling normally.
  useEffect(() => {
    if (!isMobile || !isOpen) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, [isMobile, isOpen]);

  // Rotate avatar & speech bubble on the pill when chat is closed
  useEffect(() => {
    if (isOpen) return;
    const timer = setInterval(() => {
      setSpamIdx((prev) => (prev + 1) % AI_SPAM.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [isOpen]);

  const currentSpam = AI_SPAM[spamIdx];
  const currentPersona = AI_PERSONAS[personaIdx];
  const chatUi = chatUiFor(appLang);

  const warmupPersona = (idx) => {
    const persona = AI_PERSONAS[idx];
    if (!persona) return;
    fetch('/api/ai/warmup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ persona: persona.name })
    }).catch(() => {});
  };

  const handleToggle = () => {
    if (!isOpen) {
      setPersonaIdx(currentSpam.p);
      warmupPersona(currentSpam.p);
    } else {
      stopSpeech();
      cancelVoiceInput();
    }
    setIsOpen(!isOpen);
  };

  const handleSwitchPersona = async (idx) => {
    if (idx === personaIdx) return;
    stopSpeech();
    cancelVoiceInput();
    const persona = AI_PERSONAS[idx];
    const owner = ownerRef.current || getOwnerKey();
    const map = readSessionMap();
    let nextSession = map[persona.name];
    if (!nextSession) {
      nextSession = makeSessionId(owner, persona.name);
      map[persona.name] = nextSession;
      saveSessionMap(map);
    }
    setPersonaIdx(idx);
    setSessionId(nextSession);
    warmupPersona(idx);
    setDetectedLangInfo(null);
    setIsTyping(false);
    try {
      setMessages(await loadHistory(nextSession, idx));
    } catch (e) {
      setMessages([{ sender: 'bot', text: greetingFor(persona.name, appLangRef.current) }]);
    }
    await loadSessions();
  };

  // Automatic Indic & Global Language Detector (All 22 Official Indian Languages + English)
  const detectLanguage = (text) => {
    if (!text) return 'en';
    // 1. Santali (Ol Chiki)
    if (/[\u1C50-\u1C7F]/.test(text)) return 'sat';
    // 2. Manipuri (Meetei Mayek)
    if (/[\uABC0-\uABFF\uAAE0-\uAAFF]/.test(text)) return 'mni';
    // 3. Gurmukhi (Punjabi)
    if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
    // 4. Gujarati
    if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
    // 5. Odia
    if (/[\u0B00-\u0B7F]/.test(text)) return 'or';
    // 6. Tamil
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
    // 7. Telugu
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
    // 8. Kannada
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
    // 9. Malayalam
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
    // 10. Perso-Arabic (Urdu, Kashmiri, Sindhi)
    if (/[\u0600-\u06FF\u0750-\u077F]/.test(text)) {
      if (/کٲشُر|چھُ|چھِ|ہُنٛد|کرُن|دَوا|زَخٕم/.test(text)) return 'ks';
      if (/[\u067B\u0680\u0684\u0683\u068D\u068E\u068F\u06B1\u06B3\u06BB\u06AA]|سنڌي|ڇا|ڪجي|ڪتو/.test(text)) return 'sd';
      return 'ur';
    }
    // 11. Bengali-Assamese
    if (/[\u0980-\u09FF]/.test(text)) {
      if (/[\u09F0\u09F1]|কৰিব|কৰিম|কুকুৰ|ভৰিত|হোৱা|তেজ|আঘাত/.test(text)) return 'as';
      if (/ꯍꯨꯏ|য়ুয়ি|হৌদবা|চৎপা/.test(text)) return 'mni';
      return 'bn';
    }
    // 12. Devanagari (Sanskrit, Bodo, Dogri, Konkani, Nepali, Maithili, Marathi, Sindhi, Hindi)
    if (/[\u0900-\u097F]/.test(text)) {
      if (/अस्ति|नास्ति|किम्|कर्तव्यम्|श्वानस्य|श्वानः|मार्जारः|चिकित्सा|व्रणम्|औषधम्/.test(text)) return 'sa';
      if (/सैमानि|आथिंआव|खालामगोन|मा खालाम|गाहाइ जखम|बर'/.test(text)) return 'brx';
      if (/कुत्ते गी|सट्ट लगी|न्हिकलदा|केह करदे|नेईं|डोगरी/.test(text)) return 'doi';
      if (/सुण्याक|पांयार|घाव जाला|कितें करचें|वखत|आसा/.test(text)) return 'kok';
      if (/कुकुरको|खुट्टामा|चोट लागेको|बगिरहेको|के गर्ने|बिरालो|घाउ/.test(text)) return 'ne';
      if (/कुकुरक\b|गोड़मे|भেল अछि|बहय रहल|की करब|बिलाइ\b/.test(text)) return 'mai';
      if (/कुत्र्याच्या|पायाला जखम|झाली आहे|रक्त येत आहे|काय करावे|मांजर/.test(text)) return 'mr';
      if (/सिन्धी|कुतो|असां|नाहि/.test(text)) return 'sd';
      return 'hi';
    }

    const lower = text.toLowerCase();
    if (/\b(korim|kenekoi|asila|hoise|aaghat|bhorit)\b/.test(lower)) return 'as';
    if (/\b(koro|korbo|korte|kemon|amar|achhe|ache|bhalo|laglo|hobe|rokt|chot|bolo)\b/.test(lower)) return 'bn';
    if (/\b(saima|seima|bodo|gaiya|jadong|kalam)\b/.test(lower)) return 'brx';
    if (/\b(karde|dogri|aaye|keha|tusaan|satt)\b/.test(lower)) return 'doi';
    if (/\b(su|karvu|kutro|biladi|dukhavo|lohi|nathi|che)\b/.test(lower)) return 'gu';
    if (/\b(kariye|dasso|saada|satt|kiven)\b/.test(lower)) return 'pa';
    if (/\b(zakhmi|zakham|urdu|tashkhees|karein)\b/.test(lower)) return 'ur';
    if (/\b(kya|kaise|kutta|kutte|billi|ilaj|madad|batao|dawa|dard|khoon)\b/.test(lower)) return 'hi';
    if (/\b(enu|madodu|naayi|bekku|chikitse|gaaya|novvu|sahaya)\b/.test(lower)) return 'kn';
    if (/\b(kyah|karun|hoon|huvur|davaa|koshur|pyaran)\b/.test(lower)) return 'ks';
    if (/\b(kite|kitem|karche|suno|majar|aasa|konkani|payar)\b/.test(lower)) return 'kok';
    if (/\b(kee|karab|bilai|hamar|achi|maithili)\b/.test(lower)) return 'mai';
    if (/\b(enthu|cheyyanam|patti|poocha|murivu|vedhana|enganeyanu)\b/.test(lower)) return 'ml';
    if (/\b(kari|touba|hui|meitei|eikhoi|kanba)\b/.test(lower)) return 'mni';
    if (/\b(kay|karaycha|kasa|kutra|manjar|aushadh|dukhapat|aahe)\b/.test(lower)) return 'mr';
    if (/\b(garne|biralo|ghau|ragat|sahayog|nepali|khutta)\b/.test(lower)) return 'ne';
    if (/\b(kana|karibi|kukuara|bilei|khyata|godare|sahajya)\b/.test(lower)) return 'or';
    if (/\b(kartavyam|shwan|shwana|marjara|vranam|sanskrit)\b/.test(lower)) return 'sa';
    if (/\b(chet|chikayea|seta|santali|janga)\b/.test(lower)) return 'sat';
    if (/\b(chha|kaje|kutto|sindhi|tokhe)\b/.test(lower)) return 'sd';
    if (/\b(enna|seiyya|eppadi|naai|poonai|kaayam|valikuthu|udhavi)\b/.test(lower)) return 'ta';
    if (/\b(ela|cheyali|kukka|pilli|gaayam|noppi|aindi)\b/.test(lower)) return 'te';

    return 'en';
  };

  // ---- Local voice playback (Anaya: female, Arjun: male) ----
  // Prefer an installed on-device browser voice; otherwise use the local
  // Windows speech engine through the backend. No cloud text-to-speech.
  const loadBrowserVoices = async () => {
    if (browserVoicesRef.current) return browserVoicesRef.current;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const synth = window.speechSynthesis;
    let voices = synth.getVoices() || [];
    if (!voices.length) {
      voices = await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          try { synth.removeEventListener('voiceschanged', onChange); } catch (e) { /* ignore */ }
          clearTimeout(timer);
          resolve(synth.getVoices() || []);
        };
        const onChange = () => setTimeout(finish, 40);
        try { synth.addEventListener('voiceschanged', onChange); } catch (e) { /* ignore */ }
        const timer = setTimeout(finish, 500);
      });
    }
    if (voices.length) browserVoicesRef.current = voices;
    return voices;
  };

  // Tone profiles come from AI/tone_ai_voice/tone.json plus the bundled demo
  // samples through the local backend. The fallback mirrors those pitch values
  // so speech keeps the same character if the endpoint is briefly unavailable.
  const FALLBACK_TONE_PROFILES = {
    Anaya: { pitch: 1.25, rate: 0.96, volume: 0.96, gender: 'female' },
    Arjun: { pitch: 1.41, rate: 0.98, volume: 1.00, gender: 'male' },
    female: { pitch: 1.25, rate: 0.96, volume: 0.96, gender: 'female' },
    male: { pitch: 1.41, rate: 0.98, volume: 1.00, gender: 'male' },
    professional: { pitch: 1.25, rate: 0.99, volume: 1.00, gender: 'female' },
    friendly: { pitch: 1.28, rate: 0.98, volume: 0.98, gender: 'female' },
    calm: { pitch: 1.22, rate: 0.85, volume: 0.92, gender: 'female' },
    elder: { pitch: 1.15, rate: 0.84, volume: 1.00, gender: 'male' },
    child: { pitch: 1.48, rate: 0.92, volume: 1.00, gender: 'female' },
    energetic: { pitch: 1.45, rate: 1.06, volume: 1.00, gender: 'male' },
  };

  const fallbackToneBase = (toneId, personaKey) => {
    if (toneId && FALLBACK_TONE_PROFILES[toneId]) return FALLBACK_TONE_PROFILES[toneId];
    return FALLBACK_TONE_PROFILES[personaKey];
  };

  const fallbackProfilesForSpeed = (speed, toneId) => {
    const factor = SPEECH_SPEEDS.includes(Number(speed)) ? Number(speed) : 1;
    const base = fallbackToneBase(toneId, 'Anaya');
    // Only the explicit Male/Female tones change the voice gender; every style
    // tone keeps the persona's own gender.
    const genderFor = (key) => (toneId === 'male' || toneId === 'female'
      ? toneId
      : (key === 'Arjun' ? 'male' : 'female'));
    return {
      Anaya: { ...base, gender: genderFor('Anaya'), rate: base.rate * factor },
      Arjun: { ...base, gender: genderFor('Arjun'), rate: base.rate * factor },
    };
  };

  const loadToneProfiles = async (lang = 'en', speed = 1, toneId = 'friendly') => {
    const key = `${lang || 'en'}|${speed || 1}|${toneId || 'friendly'}`;
    const cache = toneProfilesRef.current;
    if (cache[key]) return cache[key];
    if (!toneProfilePromisesRef.current[key]) {
      toneProfilePromisesRef.current[key] = (async () => {
        let profiles = null;
        try {
          const query = `?lang=${encodeURIComponent(lang || 'en')}&speed=${encodeURIComponent(speed || 1)}&tone=${encodeURIComponent(toneId || 'friendly')}`;
          const res = await fetch(`/api/speech/tone${query}`);
          if (res.ok) {
            const data = await res.json();
            if (data && data.profiles) profiles = data.profiles;
            // Keep the selector in sync with tone.json (new tones appear
            // automatically, no frontend rebuild needed).
            if (Array.isArray(data?.tones) && data.tones.length) {
              setSpeechTones(data.tones);
            }
          }
        } catch (e) { /* keep fallback */ }
        const resolved = profiles || fallbackProfilesForSpeed(speed, toneId);
        cache[key] = resolved;
        delete toneProfilePromisesRef.current[key];
        return resolved;
      })();
    }
    return toneProfilePromisesRef.current[key];
  };

  const toneForPersona = (profiles, personaName, toneId) => {
    const key = personaName === 'Arjun' ? 'Arjun' : 'Anaya';
    const fallback = fallbackToneBase(toneId, key);
    const p = profiles && profiles[key] ? profiles[key] : fallback;
    const gender = (toneId === 'male' || toneId === 'female')
      ? toneId
      : (key === 'Arjun' ? 'male' : 'female');
    return {
      pitch: Number.isFinite(Number(p.pitch)) ? Number(p.pitch) : fallback.pitch,
      rate: Number.isFinite(Number(p.rate)) ? Number(p.rate) : fallback.rate,
      volume: Number.isFinite(Number(p.volume)) ? Number(p.volume) : fallback.volume,
      gender,
    };
  };

  const pickBrowserVoice = (voices, personaName, gender) => {
    if (!voices.length) return null;
    const female = /female|zira|aria|jenny|samantha|susan|victoria|karen|moira|tessa|veena|heera|kalpana|swara|neerja|priya|raveena/i;
    const male = /male|david|guy|mark|daniel|alex|fred|george|ravi|hemant|madhur|prabhat/i;
    const wantsFemale = (gender || (personaName === 'Arjun' ? 'male' : 'female')) !== 'male';
    const preferred = voices.filter((v) => (wantsFemale ? female : male).test(v.name || ''));
    return preferred[0] || voices[0];
  };

  const stopSpeech = () => {
    speechRunRef.current += 1;
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
    if (typeof window !== 'undefined' && window.__pslActiveAudio && window.__pslActiveAudio !== audioRef.current) {
      try { window.__pslActiveAudio.pause(); } catch (e) { /* ignore */ }
      window.__pslActiveAudio = null;
    }
    if (audioRef.current) {
      try { audioRef.current.pause(); } catch (e) { /* ignore */ }
      if (typeof window !== 'undefined' && window.__pslActiveAudio === audioRef.current) {
        window.__pslActiveAudio = null;
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      try { URL.revokeObjectURL(audioUrlRef.current); } catch (e) { /* ignore */ }
      audioUrlRef.current = '';
    }
    setSpeakingText('');
  };

  // Stay in sync with the LanguageSelector. Changing the site language stops
  // any playing voice, updates the language chip, rebuilds a lone greeting in
  // the new language, and makes the next reply + voice use that language.
  useEffect(() => {
    appLangRef.current = appLang;
  }, [appLang]);

  useEffect(() => {
    const applyLanguage = (next, force) => {
      const value = next || 'en';
      if (!force && value === appLangRef.current) return;
      appLangRef.current = value;
      setAppLang(value);
      stopSpeech();
      const info = INDIAN_LANGUAGES.find((item) => item.code === value);
      setDetectedLangInfo(info
        ? { code: value, name: info.name, native: info.native, isRomanized: false }
        : null);
      setMessages((previous) => {
        if (!Array.isArray(previous) || previous.length !== 1) return previous;
        const only = previous[0];
        if (!only || only.sender !== 'bot' || only.isError || only.fileScan) return previous;
        const personaName = greetingPersonaFor(only.text);
        if (!personaName) return previous;
        return [{ ...only, text: greetingFor(personaName, value) }];
      });
    };

    const sync = () => {
      let next = 'en';
      try { next = getStoredLang() || 'en'; } catch (e) { next = 'en'; }
      applyLanguage(next, false);
    };

    // Localise the opening greeting immediately if a language is already saved.
    let initial = 'en';
    try { initial = getStoredLang() || 'en'; } catch (e) { initial = 'en'; }
    applyLanguage(initial, true);

    window.addEventListener('psl-language-change', sync);
    window.addEventListener('languagechange', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('psl-language-change', sync);
      window.removeEventListener('languagechange', sync);
      window.removeEventListener('storage', sync);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playLocalBackendVoice = async (text, personaName, run, lang, speed, toneId, userText) => {
    const res = await fetch('/api/speech/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        persona: personaName,
        lang: lang || 'en',
        speed: speed || 1,
        tone: toneId || 'friendly',
        user_text: userText || '',
      }),
    });
    if (!res.ok) {
      let reason = '';
      try { reason = (await res.json())?.error || ''; } catch (e) { /* ignore */ }
      throw new Error(reason || 'Local voice is unavailable.');
    }
    const blob = await res.blob();
    if (run !== speechRunRef.current) return;
    const url = URL.createObjectURL(blob);
    audioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    if (typeof window !== 'undefined') window.__pslActiveAudio = audio;
    try {
      await new Promise((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Local audio could not play.'));
        audio.play().catch(reject);
      });
    } finally {
      if (typeof window !== 'undefined' && window.__pslActiveAudio === audio) window.__pslActiveAudio = null;
      if (audioRef.current === audio) audioRef.current = null;
      if (audioUrlRef.current === url) {
        audioUrlRef.current = '';
        try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
      }
    }
  };

  const cleanSpeechText = (rawText) => String(rawText || '')
    .replace(/^\s*(?:Anaya(?:\s+Sen)?|Arjun)(?:\s+AI)?\s*[:\-–—]\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2500);

  const prepareVoiceForReply = async (rawText, personaName) => {
    const text = cleanSpeechText(rawText);
    if (!text) return null;
    stopSpeech();
    const run = speechRunRef.current;
    try {
      const lang = detectLanguage(text);
      const speed = speechSpeedRef.current;
      const toneId = speechToneRef.current;
      const [voices, toneProfiles] = await Promise.all([
        loadBrowserVoices(),
        loadToneProfiles(lang, speed, toneId),
      ]);
      if (run !== speechRunRef.current) return null;
      const tone = toneForPersona(toneProfiles, personaName, toneId);

      let voice = null;
      if (toneId === 'auto' && voices.length) {
        const base = lang === 'en' ? 'en' : lang;
        const matching = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(base));
        const pool = matching.length
          ? matching
          : (lang === 'en' ? voices.filter((v) => String(v.lang || '').toLowerCase().startsWith('en')) : []);
        voice = pickBrowserVoice(pool, personaName, tone.gender);
      }

      if (voice && typeof SpeechSynthesisUtterance === 'function') {
        return {
          play: () => {
            if (run !== speechRunRef.current) return;
            setVoiceNotice('');
            setSpeakingText(text);
            try {
              const utter = new SpeechSynthesisUtterance(text);
              utter.voice = voice;
              utter.lang = voice.lang || (lang === 'en' ? 'en-US' : lang);
              utter.rate = tone.rate;
              utter.pitch = tone.pitch;
              utter.volume = tone.volume;
              utter.onend = () => { if (run === speechRunRef.current) setSpeakingText(''); };
              utter.onerror = () => { if (run === speechRunRef.current) setSpeakingText(''); };
              window.speechSynthesis.speak(utter);
            } catch (e) {
              if (run === speechRunRef.current) setSpeakingText('');
            }
          },
        };
      }

      const res = await fetch('/api/speech/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          persona: personaName,
          lang: lang || 'en',
          speed: speed || 1,
          tone: toneId || 'auto',
        }),
      });
      if (!res.ok || run !== speechRunRef.current) return null;
      const blob = await res.blob();
      if (run !== speechRunRef.current) return null;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      return {
        play: () => {
          if (run !== speechRunRef.current) {
            try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
            return;
          }
          setVoiceNotice('');
          setSpeakingText(text);
          audioUrlRef.current = url;
          audioRef.current = audio;
          if (typeof window !== 'undefined') window.__pslActiveAudio = audio;
          const cleanup = () => {
            if (typeof window !== 'undefined' && window.__pslActiveAudio === audio) window.__pslActiveAudio = null;
            if (audioRef.current === audio) audioRef.current = null;
            if (audioUrlRef.current === url) {
              audioUrlRef.current = '';
              try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
            }
            if (run === speechRunRef.current) setSpeakingText('');
          };
          audio.onended = cleanup;
          audio.onerror = cleanup;
          audio.play().catch(cleanup);
        },
      };
    } catch (e) {
      return null;
    }
  };

  const speakReply = async (rawText, personaName, sourceText, nlpSource) => {
    const text = cleanSpeechText(rawText);
    if (!text) return;
    stopSpeech();
    const run = speechRunRef.current;
    setVoiceNotice('');
    setSpeakingText(sourceText || text);
    try {
      // Script detection wins when the reply is clearly in an Indian script;
      // otherwise (English/Romanised text) use the language chosen in the site
      // selector, so changing language changes the voice immediately.
      const detected = detectLanguage(text);
      const appLang = appLangRef.current || 'en';
      const lang = detected !== 'en' ? detected : appLang;
      const speed = speechSpeedRef.current;
      const toneId = speechToneRef.current;

      // The message that prompted this reply. NLP reads the user's words (not
      // the assistant's answer) so delivery follows what the user actually
      // said: worry becomes slow/calm, a question lifts, excitement speeds up.
      let userText = '';
      if (typeof nlpSource === 'string') {
        userText = nlpSource;
      } else {
        const list = Array.isArray(messages) ? messages : [];
        const at = sourceText ? list.map((m) => m && m.text).lastIndexOf(sourceText) : -1;
        for (let i = at >= 0 ? at - 1 : list.length - 1; i >= 0; i -= 1) {
          if (list[i] && list[i].sender === 'user') { userText = list[i].text || ''; break; }
        }
      }

      const [voices, toneProfiles] = await Promise.all([
        loadBrowserVoices(),
        loadToneProfiles(lang, speed, toneId),
      ]);
      if (run !== speechRunRef.current) return;

      // The local backend is the voice of record: one neural voice per
      // language, the selected tone, and the NLP delivery adjustment.
      try {
        await playLocalBackendVoice(text, personaName, run, lang, speed, toneId, userText);
        if (run === speechRunRef.current) setSpeakingText('');
        return;
      } catch (e) {
        if (run !== speechRunRef.current) return;
      }

      // Backend unavailable: keep speech alive with the browser's own voice.
      const tone = toneForPersona(toneProfiles, personaName, toneId);
      const voice = pickBrowserVoice(voices, personaName, tone.gender);
      if (voice) {
        try {
          await new Promise((resolve, reject) => {
            const utter = new SpeechSynthesisUtterance(text);
            utter.voice = voice;
            utter.lang = voice.lang || (lang === 'en' ? 'en-US' : lang);
            utter.rate = tone.rate;
            utter.pitch = tone.pitch;
            utter.volume = tone.volume;
            utter.onend = () => resolve();
            utter.onerror = (event) => reject(new Error((event && event.error) || 'Browser voice failed.'));
            window.speechSynthesis.speak(utter);
          });
          if (run === speechRunRef.current) setSpeakingText('');
          return;
        } catch (e) {
          if (run !== speechRunRef.current) return;
        }
      }

      setSpeakingText('');
      setVoiceNotice('Voice could not play here. Tap the speaker icon to retry.');
    } catch (e) {
      if (run !== speechRunRef.current) return;
      setSpeakingText('');
      setVoiceNotice('Voice could not play here. Tap the speaker icon to retry.');
    }
  };

  // Audition the current voice without sending a message. The sample uses the
  // language chosen in the site selector, so switching language immediately
  // switches the preview voice too.
  const previewVoiceTone = () => {
    const lastText = [...messages].reverse().find((m) => m && !m.isError && m.text)?.text || '';
    const lang = appLangRef.current || (lastText ? detectLanguage(lastText) : 'hi');
    const sample = TONE_PREVIEW_SAMPLES[lang] || TONE_PREVIEW_SAMPLES.hi;
    // The preview auditions the chosen tone itself, so it deliberately passes
    // no user text and skips the NLP adjustment.
    speakReply(sample, currentPersona.name, sample, '');
  };

  const cancelVoiceInput = () => {
    if (listenAbortRef.current) {
      try { listenAbortRef.current.abort(); } catch (e) { /* ignore */ }
      listenAbortRef.current = null;
    }
  };

  // Voice input stays local: the backend asks the installed Windows speech
  // recognizer for one dictated phrase and returns only text.
  const startVoiceInput = async () => {
    if (listening || isTyping) return;
    stopSpeech();
    setVoiceInputNotice('Listening locally... speak now.');
    setListening(true);
    const controller = new AbortController();
    listenAbortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch('/api/speech/listen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seconds: 6 }),
        signal: controller.signal,
      });
      let data = {};
      try { data = await res.json(); } catch (e) { /* ignore */ }
      if (!res.ok) throw new Error(data.error || 'Local microphone recognition failed.');
      const heard = String(data.text || '').replace(/\s+/g, ' ').trim();
      if (!heard) throw new Error('No speech detected. Tap the mic and try again.');
      setInput((prev) => {
        const base = String(prev || '').trim();
        return base ? `${base} ${heard}` : heard;
      });
      setVoiceInputNotice('Voice input added. Check the text, then press Send.');
    } catch (e) {
      if (e && e.name === 'AbortError') {
        setVoiceInputNotice('Voice input stopped. Tap the mic to try again.');
      } else {
        setVoiceInputNotice(e.message || 'Voice input failed. Check the microphone and try again.');
      }
    } finally {
      clearTimeout(timer);
      if (listenAbortRef.current === controller) listenAbortRef.current = null;
      setListening(false);
    }
  };

  useEffect(() => {
    voiceOnRef.current = voiceOn;
  }, [voiceOn]);

  // Keep a lone welcome line tied to the active persona. Opening the chat can
  // switch persona to match the rotating help bubble; without this the header
  // could say Arjun while the greeting still introduced Anaya (and the speaker
  // would then read that line in the other voice).
  useEffect(() => {
    setMessages((previous) => {
      if (previous.length !== 1) return previous;
      const only = previous[0];
      if (!only || only.sender !== 'bot') return previous;
      if (!greetingPersonaFor(only.text)) return previous;
      const nextText = greetingFor(AI_PERSONAS[personaIdx]?.name, appLangRef.current);
      return nextText === only.text ? previous : [{ ...only, sender: 'bot', text: nextText }];
    });
  }, [personaIdx]);

  useEffect(() => {
    speechSpeedRef.current = speechSpeed;
    try { localStorage.setItem(SPEECH_SPEED_KEY, String(speechSpeed)); } catch (e) { /* private mode */ }
  }, [speechSpeed]);

  useEffect(() => {
    speechToneRef.current = speechTone;
    try { localStorage.setItem(SPEECH_TONE_KEY, speechTone); } catch (e) { /* private mode */ }
  }, [speechTone]);

  // If a saved tone was removed from tone.json, fall back to the neutral
  // friendly default instead of leaving the selector blank.
  useEffect(() => {
    if (!speechTones.length) return;
    if (!speechTones.some((tone) => tone.id === speechTone)) setSpeechTone('friendly');
  }, [speechTones, speechTone]);

  // Load the tone list declared in AI/tone_ai_voice/tone.json so new tones
  // show up in the selector without a frontend rebuild.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/speech/tone')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.tones) || !data.tones.length) return;
        setSpeechTones(data.tones);
      })
      .catch(() => { /* fallback list stays active */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => {
    speechRunRef.current += 1;
    if (listenAbortRef.current) {
      try { listenAbortRef.current.abort(); } catch (e) { /* ignore */ }
      listenAbortRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
    if (audioRef.current) {
      try { audioRef.current.pause(); } catch (e) { /* ignore */ }
    }
    if (audioUrlRef.current) {
      try { URL.revokeObjectURL(audioUrlRef.current); } catch (e) { /* ignore */ }
    }
  }, []);

  // Ask the local GGUF model through the backend (llama.cpp).
  // Returns null on failure; callers show an explicit retry, never a canned answer.
  const askLocalModel = async (history, files = [], activeSession = sessionId) => {
    const last = history[history.length - 1]?.text || '';
    const owner = ownerRef.current || getOwnerKey();
    const controller = new AbortController();
    // Photos run through the local vision model and need longer than text.
    const timer = setTimeout(() => controller.abort(), files.length ? 180000 : 90000);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ai-owner': owner },
        body: JSON.stringify({
          persona: currentPersona.name,
          // Follow the language chosen in the site language selector. If the
          // user explicitly types in another Indic script, answer that script.
          language: detectLanguage(last) !== 'en' ? detectLanguage(last) : (appLangRef.current || 'en'),
          messages: history.slice(-12).filter((m) => !m.personaNotice).map((m) => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text,
          })),
          attachments: files,
          platform: isMobile ? 'mobile' : 'desktop',
          session_id: activeSession,
          owner,
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.detected_language) {
        setDetectedLangInfo({
          code: data.detected_language,
          name: data.language_name,
          native: data.native_script,
          isRomanized: data.is_romanized,
        });
      }
      const reply = (data.reply || '').trim() || null;
      return reply ? { reply, fileAnalysis: data.file_analysis || null } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Never answer from rule-based text when the local model was asked: a
  // failed/aborted request must be visible and retryable, especially for files.
  const finishAsk = async (history, files, activeSession) => {
    setIsTyping(true);
    const result = await askLocalModel(history, files, activeSession);
    if (!result) {
      setMessages([...history, {
        sender: 'bot',
        text: files.length
          ? 'Attachment not analysed. Local AI is unavailable or timed out. No file result was produced - please retry.'
          : 'Local AI is unavailable or timed out. Please retry.',
        isError: true,
      }]);
      setIsTyping(false);
      await loadSessions();
      return;
    }
    const preparedVoice = voiceOnRef.current
      ? await prepareVoiceForReply(result.reply, currentPersona.name)
      : null;
    setMessages([...history,
      ...(result.fileAnalysis?.summary
        ? [{ sender: 'bot', text: `📂 ${result.fileAnalysis.summary}`, fileScan: true }]
        : []),
      ...(result.fileAnalysis?.skipped_files?.length
        ? [{ sender: 'bot', text: `⚠ Skipped, not analysed: ${result.fileAnalysis.skipped_files.join('; ')}`, fileScan: true }]
        : []),
      { sender: 'bot', text: result.reply },
    ]);
    setIsTyping(false);
    if (preparedVoice) preparedVoice.play();
    void loadSessions();
  };

  const handleRetry = () => {
    const attempt = lastAttemptRef.current;
    if (!attempt || isTyping) return;
    const history = messages.filter((m) => !m.isError);
    setMessages(history);
    finishAsk(history, attempt.files, attempt.activeSession);
  };

  const openReplyDownloadMenu = (event, text) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 256;
    const menuHeight = 356;
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const left = Math.max(8, Math.min(rect.right - menuWidth, viewportWidth - menuWidth - 8));
    const openUp = rect.bottom + menuHeight + 8 > viewportHeight;
    const top = openUp ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6;
    setDownloadMenu({
      text: String(text || ''),
      persona: currentPersona.displayName,
      x: left,
      y: top,
    });
  };

  useEffect(() => {
    if (!downloadMenu) return undefined;
    const close = () => setDownloadMenu(null);
    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [downloadMenu]);

  const handleSend = async () => {
    if (isTyping || listening) return;
    const typed = input.trim();
    const files = attachments.slice();
    if (!typed && !files.length) return;

    const owner = ownerRef.current || getOwnerKey();
    let activeSession = sessionId;
    if (!activeSession) {
      activeSession = makeSessionId(owner, currentPersona.name);
      const map = readSessionMap();
      map[currentPersona.name] = activeSession;
      saveSessionMap(map);
      setSessionId(activeSession);
    }

    const question = typed || `Please read the attached animal medical file${files.length > 1 ? 's' : ''} and advise.`;
    const attachmentNote = files.length
      ? `\n\n[Attached for local reading: ${files.map((f) => f.name).join(', ')}]`
      : '';
    const shownText = `${question}${attachmentNote}`;

    const history = [...messages.filter((m) => !m.isError), { sender: 'user', text: shownText }];
    // Keep the client-side skip notice visible in the transcript after sending;
    // it must not disappear just because the attachment chips were cleared.
    const withNotice = fileNotice
      ? [...history, { sender: 'bot', text: `⚠ ${fileNotice}`, fileScan: true }]
      : history;
    lastAttemptRef.current = { files, activeSession };
    setMessages(withNotice);
    setInput('');
    setVoiceInputNotice('');
    setAttachments([]);
    setFileNotice('');
    await finishAsk(withNotice, files, activeSession);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };

  const handleChipClick = (action) => {
    if (action === 'report') {
      if (onReportClick) {
        onReportClick();
      } else {
        const el = document.getElementById('report-section') || document.querySelector('form');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
      stopSpeech();
      setIsOpen(false);
    } else if (action === 'track') {
      if (onTrackClick) {
        onTrackClick();
      } else {
        const el = document.getElementById('cases-tracker');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
      stopSpeech();
      setIsOpen(false);
    }
  };

  return (
    <>
      {/* 2. CHAT WINDOW (ANIKETH'S DUAL-PERSONA AI HELP DESK) */}
      {isOpen && (
        <div className={isMobile
          ? 'fixed bottom-[164px] left-1/2 z-[80] flex max-h-[calc(100vh-11.5rem)] w-[calc(100vw-2rem)] max-w-[398px] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-[#CFE6DC] bg-white shadow-[0_16px_40px_rgba(15,74,60,0.2)]'
          : 'fixed bottom-24 right-4 sm:right-8 z-[80] flex max-h-[calc(100vh-7rem)] w-[calc(100vw-2rem)] max-w-[380px] flex-col overflow-hidden rounded-2xl border border-[#CFE6DC] bg-white shadow-[0_16px_40px_rgba(15,74,60,0.2)]'}>
          {/* Header: identity row first, persona switcher on its own row so the
              long role text cannot squeeze the controls or overflow the card. */}
          <div className="shrink-0 border-b-2 border-[#2F6B57] bg-[#0F4A3C] px-4 py-3 text-white">
            <div className="flex items-start gap-3">
              <div className="relative shrink-0">
                <img
                  src={currentPersona.img}
                  alt={currentPersona.displayName}
                  className="h-10 w-10 rounded-full bg-[#E6F3EC] object-cover ring-2 ring-white/50"
                />
              </div>

              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[15px] font-bold leading-tight">{currentPersona.displayName}</span>
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-white/80" title={currentPersona.role}>
                  {currentPersona.role}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10px]">
                  {detectedLangInfo && detectedLangInfo.code !== 'en' && (
                    <span className="rounded border border-[#8FE3A5]/30 bg-emerald-400/20 px-1.5 py-0.5 font-medium text-[#8FE3A5]">
                      🌐 {detectedLangInfo.name} ({detectedLangInfo.native})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSessions((value) => !value)}
                    className="rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-semibold text-white/90 hover:bg-white/20"
                    aria-expanded={showSessions}
                  >
                    {showSessions ? 'Hide chats' : 'Saved chats'}
                  </button>
                  <button
                    type="button"
                    onClick={startNewChat}
                    className="rounded border border-white/25 bg-white/10 px-1.5 py-0.5 font-semibold text-white/90 hover:bg-white/20"
                  >
                    + New chat
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => { stopSpeech(); setIsOpen(false); }}
                className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Close chat"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-white/15 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => handleSwitchPersona(0)}
                className={`truncate rounded-full px-2 py-1 transition-all ${
                  personaIdx === 0
                    ? 'bg-white text-[#0F4A3C] shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
                aria-pressed={personaIdx === 0}
              >{AI_PERSONAS[0].shortLabel}</button>
              <button
                type="button"
                onClick={() => handleSwitchPersona(1)}
                className={`truncate rounded-full px-2 py-1 transition-all ${
                  personaIdx === 1
                    ? 'bg-white text-[#0F4A3C] shadow-xs'
                    : 'text-white/80 hover:text-white'
                }`}
                aria-pressed={personaIdx === 1}
              >{AI_PERSONAS[1].shortLabel}</button>
            </div>
            {/* One voice per language, one locked tone across every language.
                NLP reads the user's message and adjusts the delivery (worry →
                calm, question → lifted, excitement → quicker). */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-white/85">
              <div className="inline-flex items-center gap-0.5 rounded-full bg-white/10 p-0.5">
                {[
                  { id: 'female', label: 'Female' },
                  { id: 'male', label: 'Male' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { stopSpeech(); setSpeechTone(item.id); }}
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                      speechTone === item.id
                        ? 'bg-white text-[#0F4A3C]'
                        : 'text-white/85 hover:bg-white/10'
                    }`}
                    aria-pressed={speechTone === item.id}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={stopSpeech}
                className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-semibold text-white/85 hover:bg-white/20"
                title="Stop the voice"
              >
                Stop
              </button>
              <span
                className="rounded border border-[#8FE3A5]/30 bg-[#8FE3A5]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#8FE3A5]"
                title="NLP reads your message: worry → calm, question → lifted, excitement → quicker."
              >
                NLP
              </span>
            </div>
          </div>

          {showSessions && (
            <div className="shrink-0 max-h-48 overflow-y-auto border-b border-[#CFE6DC] bg-white px-3 py-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0F4A3C]">Saved AI chats</span>
                <span className="text-[10px] text-stone-400">Stored on this device</span>
              </div>
              {sessionNotice && (
                <div className="mb-1.5 rounded bg-[#EEF6F2] px-2 py-1 text-[10px] text-[#0F4A3C]">{sessionNotice}</div>
              )}
              {loadingSessions ? (
                <div className="py-2 text-[11px] text-stone-500">Loading chats…</div>
              ) : sessionList.length === 0 ? (
                <div className="py-2 text-[11px] text-stone-500">No saved chats yet. Send a message to create one.</div>
              ) : (
                <div className="space-y-1.5">
                  {sessionList.map((item) => (
                    <div
                      key={item.session_id}
                      className={`flex items-center gap-1 rounded-lg border p-1.5 ${
                        item.session_id === sessionId ? 'border-[#2F6B57] bg-[#F4FAF6]' : 'border-stone-200 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectSession(item)}
                        className="min-w-0 flex-1 text-left"
                        title={item.last_message || 'Open saved chat'}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-[11px] font-bold text-[#0F4A3C]">
                            {item.persona === 'Anaya' ? 'Anaya Sen AI' : 'Arjun AI'}
                          </span>
                          <span className="shrink-0 text-[9px] text-stone-400">{formatSessionTime(item.updated_at || item.created_at)}</span>
                        </div>
                        <div className="truncate text-[10.5px] text-stone-500">{item.last_message || 'No messages yet'}</div>
                        <div className="text-[9px] text-stone-400">{item.message_count || 0} messages · saved locally</div>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => archiveSessionNow(item, e)}
                        className="shrink-0 rounded border border-[#CFE6DC] px-1.5 py-1 text-[9px] font-bold text-[#0F4A3C] hover:bg-[#E6F3EC]"
                        title={`Save ${item.persona === 'Anaya' ? 'Anaya Sen AI' : 'Arjun AI'} chat to the ai folder`}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={(e) => deleteSession(item, e)}
                        className="shrink-0 rounded px-1.5 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50"
                        aria-label="Delete saved chat"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages Area */}
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-[#F4FAF6] p-3.5 text-[13px]">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 leading-relaxed text-[13px] ${
                    m.sender === 'user'
                      ? 'bg-[#0F4A3C] text-white rounded-br-xs shadow-xs whitespace-pre-wrap'
                      : m.isError
                        ? 'bg-[#FFF5F4] text-[#8A2B27] border border-[#E5B4B1] rounded-bl-xs whitespace-pre-wrap'
                        : m.fileScan
                          ? 'bg-[#EEF6F2] text-[#0F4A3C] border border-[#BFDCCF] rounded-bl-xs whitespace-pre-wrap'
                          : 'bg-white text-[#16211D] border border-[#CFE6DC] rounded-bl-xs shadow-xs whitespace-pre-wrap'
                  }`}
                >
                  {m.text}
                  {m.sender === 'bot' && !m.isError && !m.fileScan && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle">
                      <button
                        type="button"
                        onClick={() => {
                          if (speakingText === m.text) stopSpeech();
                          else speakReply(m.text, currentPersona.name, m.text);
                        }}
                        className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-full transition-colors ${
                          speakingText === m.text
                            ? 'bg-[#000000] text-white'
                            : 'text-[#000000] hover:bg-[#E6F3EC]'
                        }`}
                        aria-label={speakingText === m.text ? 'Stop reading this reply' : 'Read this reply aloud'}
                        title={speakingText === m.text ? 'Stop reading' : 'Read aloud on this device'}
                      >
                        {speakingText === m.text ? (
                          <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
                            <rect x="5" y="5" width="14" height="14" rx="2" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M11 5L6 9H3v6h3l5 4V5z" />
                            <path d="M15.5 8.5a5 5 0 010 7" />
                            <path d="M18 6a8 8 0 010 12" />
                          </svg>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={(event) => openReplyDownloadMenu(event, m.text)}
                        className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full text-[#000000] transition-colors hover:bg-[#E6F3EC]"
                        aria-label="Download this reply"
                        title="Download reply (PDF, CSV, DOC, TXT, JSON, HL7)"
                      >
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 3v11" />
                          <path d="M7 10l5 5 5-5" />
                          <path d="M4 19h16" />
                        </svg>
                      </button>
                    </span>
                  )}
                  {m.isError && (
                    <button
                      type="button"
                      onClick={handleRetry}
                      disabled={isTyping}
                      className="mt-2 block rounded-full border border-[#0F4A3C] bg-[#EEF6F2] px-3 py-1 text-[11px] font-bold text-[#0F4A3C] disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-white border border-[#CFE6DC] text-stone-500 rounded-xl rounded-bl-xs px-3.5 py-2 text-xs flex items-center gap-1.5 shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F4A3C] animate-ping"></span>
                  <span>{chatUi.typing.replace('{name}', currentPersona.displayName)}</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Action Chips */}
          <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-slate-100 bg-white px-3 pb-1.5 pt-2">
            <button
              type="button"
              onClick={() => handleChipClick('report')}
              className="px-2.5 py-1 rounded-full bg-[#2F6B57] text-white text-[11px] font-bold hover:bg-[#215C49] transition-colors"
            >
              Report Emergency
            </button>
            <button
              type="button"
              onClick={() => handleChipClick('track')}
              className="px-2.5 py-1 rounded-full bg-[#E6F3EC] text-[#0F4A3C] text-[11px] font-bold hover:bg-[#CFE6DC] transition-colors"
            >
              Track Case ID
            </button>
            <a
              href="tel:1962"
              className="px-2.5 py-1 rounded-full bg-[#E6F3EC] text-[#0F4A3C] text-[11px] font-bold hover:bg-[#CFE6DC] transition-colors flex items-center gap-1"
            >
              <span>Call 1962</span>
            </a>
          </div>

          {/* Input Area */}
          <div className="shrink-0 border-t border-slate-100 bg-white">
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-3 pt-2">
                {attachments.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#CFE6DC] bg-[#EEF6F2] px-2 py-0.5 text-[10.5px] text-[#0F4A3C]"
                  >
                    <span className="max-w-[130px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(idx)}
                      className="font-bold text-[#8A3F1D]"
                      aria-label={`Remove ${file.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            {fileNotice && (
              <div className="px-3 pt-2 text-[10.5px] leading-snug text-[#8A3F1D]">
                {fileNotice}
              </div>
            )}
            {(listening || voiceInputNotice || voiceNotice) && (
              <div className="px-3 pt-2">
                <span
                  className={`block min-w-0 truncate text-[10px] font-medium ${listening ? 'text-[#8A3F1D]' : 'text-stone-500'}`}
                  title="Anaya is read in a female voice and Arjun in a male voice. Audio and dictation stay on this device."
                >
                  {listening ? 'Listening locally... speak now.' : (voiceInputNotice || voiceNotice)}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2 p-3">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,application/pdf,.txt,.md,.csv,.tsv,.json,.xml,.html,.log,.dcm,.dicom,.docx,.xlsx,.xlsm,.pptx,.ppsx,*/*"
                className="hidden"
                onChange={handleFilesSelected}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-9 h-9 rounded-xl bg-[#E6F3EC] hover:bg-[#CFE6DC] text-[#0F4A3C] flex items-center justify-center shrink-0 transition-colors"
                aria-label="Attach animal medical file (image, PDF, TXT, DICOM)"
                title="Attach image, PDF, TXT, CSV, XML, DICOM or medical report"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                </svg>
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={chatUi.placeholder}
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-[#CFE6DC] text-[13px] text-[#16211D] bg-[#FAF8F4] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4A3C]"
              />
              <button
                type="button"
                onClick={startVoiceInput}
                disabled={listening || isTyping}
                aria-pressed={listening}
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors disabled:opacity-60 ${
                  listening
                    ? 'bg-[#B8481F] text-white animate-pulse'
                    : 'bg-[#E6F3EC] hover:bg-[#CFE6DC] text-[#0F4A3C]'
                }`}
                aria-label={listening ? 'Listening for your voice message' : 'Speak your message into the microphone'}
                title={listening ? 'Listening locally...' : 'Voice input (local Windows speech recognition)'}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z" />
                  <path d="M19 11a7 7 0 0 1-14 0" />
                  <path d="M12 18v3" />
                  <path d="M8 21h8" />
                </svg>
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={listening}
                className="w-9 h-9 rounded-xl bg-[#0F4A3C] hover:bg-[#0B352A] text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 disabled:opacity-50"
                aria-label="Send message"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.993.993 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. AUTHENTIC ANIKETH AI FLOATING PILL (AVATAR + ROTATING SPEECH BUBBLE) */}
      <div className={isMobile
        ? 'fixed bottom-[80px] left-1/2 z-[70] flex w-full max-w-[430px] -translate-x-1/2 items-center justify-end gap-2.5 px-4'
        : 'fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-[70] flex items-center gap-2.5 max-w-xs sm:max-w-sm'}>
        {/* Animated Speech Bubble */}
        {!isOpen && (
          <div 
            onClick={handleToggle}
            className="block min-w-0 max-w-[240px] line-clamp-2 cursor-pointer bg-white/95 backdrop-blur-md px-3 py-2 rounded-2xl rounded-br-xs shadow-[0_4px_16px_rgba(15,74,60,0.18)] border border-[#CFE6DC] text-right text-[11.5px] leading-tight font-bold text-[#0F4A3C] hover:bg-white transition-all hover:scale-105 active:scale-95 sm:max-w-[260px] sm:text-[12.5px] sm:leading-normal"
          >
            <span>{currentSpam.msg}</span>
          </div>
        )}

        {/* Floating Avatar Trigger Button */}
        <button
          type="button"
          onClick={handleToggle}
          className="relative shrink-0 cursor-pointer rounded-full p-0.5 bg-gradient-to-tr from-[#0F4A3C] to-[#2F6B57] shadow-[0_8px_24px_rgba(15,74,60,0.35)] hover:scale-110 active:scale-95 transition-all duration-300"
          aria-label={`Open ${currentPersona.displayName}`}
          title={`${currentPersona.displayName} - AI Helpdesk`}
        >
          <img
            src={isOpen ? currentPersona.img : currentSpam.img}
            alt={currentPersona.displayName}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-white bg-[#E6F3EC]"
          />
          <span className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-[#8FE3A5] border-2 border-[#0F4A3C] animate-pulse"></span>
        </button>
      </div>

      {/* Reply download menu (PDF / CSV / DOC / TXT / JSON / HL7) */}
      {downloadMenu && (
        <>
          <div
            className="fixed inset-0 z-[95]"
            onClick={() => setDownloadMenu(null)}
            aria-hidden="true"
          />
          <div
            className="fixed z-[96] w-[256px] overflow-hidden rounded-2xl border border-[#CFE6DC] bg-white p-1.5 shadow-[0_20px_48px_-14px_rgba(15,74,60,0.38)]"
            style={{ left: downloadMenu.x, top: downloadMenu.y }}
            role="menu"
            aria-label="Download this reply"
          >
            <div className="flex items-center gap-2.5 px-2 pb-2 pt-1.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#0F4A3C] to-[#1D6B52] text-white shadow-[0_6px_14px_-6px_rgba(15,74,60,0.8)]">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3v11" />
                  <path d="M7 10l5 5 5-5" />
                  <path d="M4 19h16" />
                </svg>
              </span>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-[11.5px] font-extrabold tracking-[-0.01em] text-[#0B352A]">Save this reply</span>
                <span className="truncate text-[9px] font-semibold text-[#7C8F88]">{downloadMenu.persona} · 6 formats</span>
              </span>
              <span className="shrink-0 rounded-full bg-[#E6F3EC] px-1.5 py-0.5 text-[7.5px] font-extrabold uppercase tracking-[0.08em] text-[#0F4A3C]">Local</span>
            </div>
            <div className="mx-2 mb-1 h-px bg-[#EDF3EF]" />
            <div className="flex flex-col gap-0.5">
              {REPLY_DOWNLOAD_FORMATS.map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    downloadReplyFile(fmt.id, downloadMenu.text, downloadMenu.persona);
                    setDownloadMenu(null);
                  }}
                  className="group flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[#F1F8F4]"
                >
                  <span
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] ring-1 ring-inset ring-black/[0.04] transition-transform group-hover:scale-105"
                    style={{ backgroundColor: fmt.tint, color: fmt.color }}
                  >
                    {fmt.icon}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-[11.5px] font-bold text-[#16211D]">{fmt.label}</span>
                    <span className="truncate text-[8.5px] font-semibold text-[#8A9A94]">{fmt.hint}</span>
                  </span>
                  <span
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.04em]"
                    style={{ backgroundColor: fmt.tint, color: fmt.color }}
                  >
                    {fmt.ext}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-1 flex items-center gap-1.5 rounded-lg bg-[#FAFCFB] px-2 py-1.5">
              <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#7C8F88]" aria-hidden="true">
                <rect x="4" y="10" width="16" height="10" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
              <span className="text-[8px] font-bold tracking-[0.01em] text-[#7C8F88]">Saved on this device · nothing uploaded</span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
