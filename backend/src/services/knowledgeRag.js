/**
 * Local offline Retrieval-Augmented Generation (RAG) store.
 *
 * Reads JSON knowledge documents from backend/knowledge at startup, builds an
 * in-memory inverted index, and retrieves the most relevant passages for a
 * chat question. No network calls, no external packages, no cloud services.
 * Adding a new JSON file to backend/knowledge automatically extends the index.
 */

const fs = require("fs");
const path = require("path");

const KNOWLEDGE_DIR = path.join(__dirname, "..", "..", "knowledge");
const TOKEN_RE = /[a-z0-9]+|[\u0900-\u097f]+|[\u0980-\u09ff]+/g;

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does", "for", "from",
  "give", "had", "has", "have", "how", "i", "in", "is", "it", "its", "me", "my", "of",
  "on", "or", "our", "please", "tell", "that", "the", "their", "there", "this", "to",
  "was", "were", "what", "when", "where", "which", "who", "why", "with", "you", "your",
  "about", "any", "all", "much", "many", "more", "some", "should", "would", "could",
  "karo", "korun", "banao", "bola", "che", "theke", "aar", "also", "mean", "type", "types"
]);

// Cheap, explicit synonym expansion keeps the tiny local model grounded when
// users misspell names or use regional/trade abbreviations.
const SYNONYMS = {
  vetnary: ["veterinary", "vet"],
  vetinary: ["veterinary", "vet"],
  vetenary: ["veterinary", "vet"],
  veterinary: ["vet", "animal"],
  knowledge: ["information", "guide"],
  behavior: ["behaviour"],
  behaviour: ["behavior"],
  emergency: ["urgent", "1962"],
  rescue: ["rescue", "first aid"],
  firstaid: ["first aid", "rescue"],
  triage: ["urgency", "priority"],
  dispatch: ["1962", "ambulance"],
  ambulance: ["dispatch", "1962"],
  handling: ["capture", "transport"],
  wound: ["injury", "bleeding"],
  photo: ["image", "visual"],
  dicom: ["imaging", "radiograph"],
  urgency: ["triage", "emergency"],
  diagnostics: ["diagnostic", "test"],
  pharmaco: ["pharmacology", "drug"],
  reproduction: ["breeding", "pregnancy"],
  nutrition: ["diet", "feed"],
  toxicology: ["poison", "toxin"],
  vaccin: ["vaccine", "vaccination"],
  vaccine: ["vaccination", "immunization"],
  vaccines: ["vaccine", "vaccination"],
  vaccinated: ["vaccine", "vaccination"],
  vaccinate: ["vaccine", "vaccination"],
  vaccination: ["vaccine", "vaccines"],
  immunisation: ["vaccine", "immunization"],
  immunization: ["vaccine", "immunisation"],
  immunize: ["vaccine"],
  immunise: ["vaccine"],
  booster: ["vaccine", "revaccination"],
  vexin: ["vaccine", "vaccination"],
  vaccing: ["vaccine", "vaccination"],
  brid: ["bird", "poultry"],
  bird: ["poultry", "avian"],
  poultry: ["bird", "avian"],
  avian: ["bird", "poultry"],
  chicken: ["poultry", "bird"],
  duck: ["poultry", "bird"],
  turkey: ["poultry", "bird"],
  canine: ["dog"],
  dog: ["canine"],
  puppy: ["dog", "canine"],
  puppies: ["dog", "canine"],
  feline: ["cat"],
  cat: ["feline"],
  kitten: ["cat", "feline"],
  kittens: ["cat", "feline"],
  bovine: ["cattle", "cow", "buffalo"],
  cattle: ["bovine"],
  cow: ["cattle", "bovine"],
  calf: ["cattle", "bovine"],
  calves: ["cattle", "bovine"],
  buffalo: ["bovine", "cattle"],
  ovine: ["sheep"],
  sheep: ["ovine"],
  caprine: ["goat"],
  goat: ["caprine"],
  porcine: ["pig", "swine"],
  pig: ["porcine", "swine"],
  swine: ["pig", "porcine"],
  piglet: ["pig", "swine"],
  equine: ["horse"],
  horse: ["equine"],
  foal: ["horse", "equine"],
  rabbit: ["bunny"],
  bunny: ["rabbit"],
  fish: ["aquaculture"],
  aquaculture: ["fish"],
  shrimp: ["aquaculture"],
  camel: ["camelid", "llama", "alpaca"],
  camelid: ["camel", "llama", "alpaca"],
  llama: ["camelid", "camel"],
  alpaca: ["camelid", "camel"],
  ferret: ["exotic"],
  reptile: ["exotic"],
  turtle: ["reptile", "exotic"],
  tortoise: ["reptile", "exotic"],
  lizard: ["reptile", "exotic"],
  amphibian: ["exotic"],
  wildlife: ["shelter", "rescue"],
  shelter: ["rescue", "stray"],
  stray: ["shelter", "rescue"],
  human: ["people", "person"],
  people: ["human"],
  person: ["human"],
  child: ["children", "infant", "pediatric", "paediatric"],
  children: ["child", "pediatric"],
  infant: ["child", "baby"],
  baby: ["infant", "child"],
  pediatric: ["child"],
  paediatric: ["child"],
  adult: ["human"],
  pregnancy: ["pregnant", "human"],
  pregnant: ["pregnancy", "human"],
  travel: ["traveller", "traveler"],
  traveller: ["travel"],
  traveler: ["travel"],
  occupational: ["worker", "human"],
  worker: ["occupational", "human"],
  vet: ["veterinarian", "veterinary"],
  veterinarian: ["vet"],
  ranikhet: ["newcastle"],
  newcastle: ["ranikhet"],
  gumboro: ["infectious", "bursal", "ibd"],
  ibd: ["gumboro", "bursal"],
  marek: ["poultry", "vaccine"],
  ppr: ["peste", "petits", "ruminants"],
  fmd: ["foot", "mouth"],
  hs: ["hemorrhagic", "septicemia"],
  bq: ["black", "quarter", "blackleg"],
  lixen: ["cephalexin", "cefalexin", "antibiotic"],
  cephalexin: ["lixen", "antibiotic"],
  cefalexin: ["lixen", "antibiotic"],
  dhpp: ["distemper", "hepatitis", "parvovirus", "parainfluenza"],
  dhrp: ["distemper", "hepatitis", "parvovirus", "parainfluenza"],
  fvrccp: ["feline", "rhinotracheitis", "calicivirus", "panleukopenia"],
  pep: ["post", "exposure", "prophylaxis", "rabies"],
  h5n1: ["avian", "influenza", "bird", "flu"],
  h9n2: ["avian", "influenza", "bird", "flu"],
  asf: ["african", "swine", "fever"],
  csf: ["classical", "swine", "fever"],
  je: ["japanese", "encephalitis"],
  felv: ["leukemia", "feline"],
  fip: ["feline", "peritonitis"],
  rig: ["rabies", "immunoglobulin"],
  tetnus: ["tetanus", "toxoid"],
  lockjaw: ["tetanus"],
  onehealth: ["one", "health", "zoonosis"],
  zoonosis: ["zoonotic", "one", "health"],
  zoonotic: ["zoonosis", "one", "health"]
};

// Vaccine-domain queries must not be crowded out by antibiotic safety passages,
// which are highly relevant to "human antibiotics" but misleading for schedules.
const VACCINE_QUERY_RE = /\b(vaccin\w*|টিকা|वैक्सीन|वैक्सिनेशन|immuni[sz]\w*|booster|cold\s+chain|anaphylaxis|revaccin\w*)\b/i;
const ANTIBIOTIC_QUERY_RE = /\b(antibiotic\w*|cephalexin|cefalexin|lixen|doxycycline|oxytetracycline|penicillin|enrofloxacin|metronidazole|paracetamol|ibuprofen|diclofenac|medicine|drug|dose|dosage|mg\/kg|withdrawal)\b/i;

// Explicit species/topic hints keep the tiny local model grounded on the exact
// category the user asks about instead of a neighbouring species.
const CONTEXT_HINTS = [
  { re: /\b(dog|puppy|puppies|canine)\b/i, ids: ["av-canine*", "map-parvo", "map-rabies", "av-shelter-intake"], points: 7 },
  { re: /\b(cat|kitten|kittens|feline)\b/i, ids: ["av-feline*", "map-parvo", "av-shelter-intake"], points: 7 },
  { re: /\b(cattle|cow|calf|calves|buffalo|bovine)\b/i, ids: ["av-bovine*", "map-fmd", "map-brucellosis", "map-tb"], points: 8 },
  { re: /\b(sheep|goat|ovine|caprine|ppr|peste)\b/i, ids: ["av-small-ruminant", "map-ppr", "map-brucellosis"], points: 8 },
  { re: /\b(pig|piglet|swine|porcine|csf|asf)\b/i, ids: ["av-porcine", "map-asf", "map-fmd"], points: 8 },
  { re: /\b(horse|foal|equine)\b/i, ids: ["av-equine", "map-tetanus", "map-je"], points: 8 },
  { re: /\b(bird|poultry|chicken|duck|turkey|avian|brid|vexin)\b/i, ids: ["av-poultry-core", "av-bird-vexin", "av-avian-pet", "map-avian-influenza"], points: 8 },
  { re: /\b(rabbit|bunny)\b/i, ids: ["av-rabbit"], points: 8 },
  { re: /\b(fish|aquaculture|shrimp)\b/i, ids: ["av-aquaculture"], points: 8 },
  { re: /\b(camel|llama|alpaca|camelid)\b/i, ids: ["av-camelid"], points: 8 },
  { re: /\b(ferret)\b/i, ids: ["av-ferret"], points: 8 },
  { re: /\b(reptile|turtle|tortoise|lizard|amphibian)\b/i, ids: ["av-reptile"], points: 8 },
  { re: /\b(wildlife|shelter|stray|rescue)\b/i, ids: ["av-wildlife", "av-shelter-intake"], points: 7 },
  { re: /\b(animal|livestock|pet|veterinary)\b/i, ids: ["all-animal-vaccine-index", "av-platforms", "av-routes", "av-cold-chain", "av-contraindications", "av-boosters", "av-failure"], points: 4 },
  { re: /\b(human|people|person)\b/i, ids: ["all-human-vaccine-index", "one-health-vaccine-index", "hv-one-health-note", "hv-vaccine-platforms-types"], points: 5 },
  { re: /\b(child|children|infant|baby|pediatric|paediatric)\b/i, ids: ["hv-child-schedule", "hv-routine-overview", "all-human-vaccine-index"], points: 9 },
  { re: /\badult\w*\b/i, ids: ["hv-adult-schedule", "all-human-vaccine-index"], points: 9 },
  { re: /\b(pregnan\w*|gestation)\b/i, ids: ["hv-pregnancy-vaccines"], points: 9 },
  { re: /\b(travel\w*|journey|holiday)\b/i, ids: ["hv-travel-vaccines"], points: 9 },
  { re: /\b(occupational|worker|abattoir|laboratory|lab|healthcare|farmer)\b/i, ids: ["hv-occupational-vaccines", "hv-hepb-exposure"], points: 8 },
  { re: /\b(one\s+health|zoonos\w*)\b/i, ids: ["one-health-vaccine-index", "hv-one-health-note"], points: 10 },
  { re: /\b(cold\s+chain|storage|diluent|reconstitut\w*|expiry)\b/i, ids: ["av-cold-chain", "av-failure", "im-why-fail"], points: 8 },
  { re: /\b(anaphylaxis|allergic|facial\s+swelling|collapse\s+after)\b/i, ids: ["av-reactions", "av-emergency-care"], points: 8 },
  { re: /\b(bite|scratch|post[- ]exposure|pep)\b/i, ids: ["map-rabies", "hv-rabies-pep", "hv-tetanus-wound"], points: 10 },
  { re: /\b(brucell\w*)\b/i, ids: ["map-brucellosis", "av-brucella-vaccines", "hv-brucellosis-human"], points: 12 },
  { re: /\b(antibiotic\w*|cephalexin|cefalexin|lixen|doxycycline|oxytetracycline|penicillin|enrofloxacin|paracetamol|ibuprofen|diclofenac|medicine|drug|dose|dosage|mg\/kg|withdrawal)\b/i, ids: ["ab-human-drugs", "ab-classes", "ab-no-virus", "ab-cat-risk", "ab-withdrawal"], points: 12 },
  { re: /\b(veterinary|vetinary|vetnary|animal\s+health|all|knowledge|complete|general)\b/i, ids: ["all-veterinary-knowledge-index"], points: 8 },
  { re: /\b(emergency|urgent|1962|bleeding|collapse|shock|seizure|poison|bloat|heatstroke|fracture|unresponsive|drowning)\b/i, ids: ["emerg-*"], points: 8 },
  { re: /\b(lab|test|blood|cbc|biochem\w*|urine|urinalysis|faecal|fecal|x[- ]?ray|radiograph\w*|ultrasound|ecg|culture|pcr|serology|smear|ketone|postmortem)\b/i, ids: ["diag-*"], points: 8 },
  { re: /\b(dose|dosage|drug|medicine|pharmaco\w*|antiparasitic|deworm\w*|nsaid\w*|steroid\w*|sedative\w*|antiemetic\w*|withdrawal|resistance|injection\w*)\b/i, ids: ["pharm-*", "ab-*"], points: 7 },
  { re: /\b(vomit\w*|diarrhoea|diarrhea|cough|pneumonia|heart|kidney|renal|urinary|liver|diabetes|thyroid|arthritis|skin|ear|eye|dental|cancer|geriatric|lameness)\b/i, ids: ["med-*"], points: 7 },
  { re: /\b(mastitis|placenta|metritis|milk\s+fever|ketosis|dystocia|infertil\w*|colostrum|lambing|kidding|farrowing|foaling|egg\s+production|hoof|foot\s+bath|castration|disbudding)\b/i, ids: ["repro-*"], points: 8 },
  { re: /\b(scours|clostridial|pasteurella|hemorrhagic\s+septicemia|parvo\w*|distemper|kennel\s+cough|herpes|calici\w*|strangles|mycoplasma|bronchitis|orf|ringworm|mange|tick[- ]borne)\b/i, ids: ["infect-*"], points: 8 },
  { re: /\b(zoonos\w*|one\s+health|aborted|pasteuri\w*|ppe|notifiable|salmonella|q\s+fever|anthrax|tuberculosis|leptospirosis|carcass)\b/i, ids: ["public-*"], points: 8 },
  { re: /\b(behavio\w*|pain|anxiety|aggression|enrichment|transport|shelter|nutrition|diet|obesity|toxic\s+food\w*|water|housing|senior|euthanasia|working\s+animal)\b/i, ids: ["welf-*"], points: 7 },
  { re: /\b(bleeding|haemorrhage|hemorrhage|pressure\s+bandage)\b/i, ids: ["emerg-bleeding-control"], points: 10 },
  { re: /\b(snake\s*bite|snakebite)\b/i, ids: ["emerg-snakebite-first-aid"], points: 12 },
  { re: /\b(deworm\w*|wormer|praziquantel|roundworm|tapeworm)\b/i, ids: ["pharm-antiparasitic-selection", "pharm-dose-principles"], points: 11 },
  { re: /\b(kidney|renal|creatinine|\bbun\b|sdma|urine\s+output)\b/i, ids: ["med-kidney-disease", "diag-biochemistry", "diag-urinalysis"], points: 10 },
  { re: /\b(vomit\w*|diarrhoea|diarrhea|scours)\b/i, ids: ["med-vomiting-diarrhoea", "infect-scours-calf"], points: 9 },
  { re: /\b(cough|pneumonia|laboured\s+breathing|breathing\s+difficulty)\b/i, ids: ["med-respiratory-disease", "med-bovine-respiratory-disease"], points: 9 },
  { re: /\b(dystocia|difficult\s+birth|calving|kidding|farrowing|foaling)\b/i, ids: ["repro-dystocia"], points: 10 },
  // Arjun-only rescue hints. A persona filter below prevents these passages
  // from ever reaching Anaya, even when the question mentions an emergency.
  { persona: "Arjun", re: /\b(arjun|kaam|kaj|first[- ]?aid|rescue|triage|urgency|dispatch|ambulance|1962|handling|capture|transport|handoff)\b/i, ids: ["arj-rescue-index", "arj-triage-*", "arj-handoff"], points: 9 },
  { persona: "Arjun", re: /\b(photo|image|wound\s+photo|pdf|txt|csv|json|xml|dicom|report|attachment|vision|metadata|evidence)\b/i, ids: ["arj-evidence-*", "arj-attachment-limits", "arj-question-first"], points: 9 },
  { persona: "Arjun", re: /\b(bleed\w*|wound|pressure\s+bandage)\b/i, ids: ["arj-bleeding"], points: 8 },
  { persona: "Arjun", re: /\b(bite|scratch|rabies)\b/i, ids: ["arj-bite-scratch"], points: 8 },
  { persona: "Arjun", re: /\b(fractur\w*|broken\s+leg)\b/i, ids: ["arj-fracture"], points: 8 },
  { persona: "Arjun", re: /\b(poison\w*|toxin)\b/i, ids: ["arj-poison"], points: 8 },
  { persona: "Arjun", re: /\b(snake\s*bite|snakebite)\b/i, ids: ["arj-poison"], points: 18 },
  { persona: "Arjun", re: /\b(heatstroke|overheat)\b/i, ids: ["arj-heatstroke"], points: 8 },
  { persona: "Arjun", re: /\b(bloat|gdv|twisted\s+stomach)\b/i, ids: ["arj-bloat-gdv"], points: 8 },
  { persona: "Arjun", re: /\b(seizure|convulsion)\b/i, ids: ["arj-seizure"], points: 8 },
  { persona: "Arjun", re: /\b(drown\w*|choking)\b/i, ids: ["arj-drowning"], points: 8 },
  { persona: "Arjun", re: /\b(eye\s+injur\w*|squint|corneal)\b/i, ids: ["arj-eye-trauma"], points: 8 },
  { persona: "Arjun", re: /\b(urinary\s+block\w*|straining\s+to\s+urinate|male\s+cat)\b/i, ids: ["arj-urinary-block"], points: 8 },
  { persona: "Arjun", re: /\b(hypothermia|newborn\s+cold)\b/i, ids: ["arj-hypothermia"], points: 8 },
  { persona: "Arjun", re: /\b(burn|scald|chemical\s+splash)\b/i, ids: ["arj-burn"], points: 8 },
  { persona: "Arjun", re: /\b(dystocia|difficult\s+birth|calving|kidding)\b/i, ids: ["arj-dystocia"], points: 8 }
];

function idMatches(id, patterns) {
  return patterns.some((pattern) => pattern.endsWith("*")
    ? id.startsWith(pattern.slice(0, -1))
    : id === pattern);
}

function tokensOf(value) {
  return String(value || "")
    .toLowerCase()
    .match(TOKEN_RE) || [];
}

function expandedTokens(value) {
  const out = new Set();
  for (const token of tokensOf(value)) {
    if (STOPWORDS.has(token)) continue;
    out.add(token);
    const extra = SYNONYMS[token];
    if (extra) extra.forEach((word) => out.add(word));
  }
  return [...out];
}

function phraseOf(value) {
  return tokensOf(value).join(" ");
}

function loadDocuments() {
  const docs = [];
  if (!fs.existsSync(KNOWLEDGE_DIR)) return docs;
  const files = fs.readdirSync(KNOWLEDGE_DIR)
    .filter((name) => name.toLowerCase().endsWith(".json"))
    .sort();
  for (const file of files) {
    const fullPath = path.join(KNOWLEDGE_DIR, file);
    try {
      const parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      if (!Array.isArray(parsed)) continue;
      for (const item of parsed) {
        if (!item || !item.text) continue;
        docs.push({
          id: String(item.id || `${file}-${docs.length}`),
          title: String(item.title || item.id || "Reference"),
          text: String(item.text),
          tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
          // Audience is optional. Documents without it are shared by both
          // personas; ["Arjun"] or ["Anaya"] documents are persona-scoped.
          audience: Array.isArray(item.audience) ? item.audience.map(String) : [],
          boost: Number(item.boost) || 0,
          source: file
        });
      }
    } catch (error) {
      console.warn(`[knowledgeRag] skipping invalid file ${file}: ${error.message}`);
    }
  }
  return docs;
}

const DOCUMENTS = loadDocuments();

const INDEX = new Map();
const DOC_META = new Map();

DOCUMENTS.forEach((doc) => {
  const titleTokens = tokensOf(doc.title).filter((token) => !STOPWORDS.has(token));
  const tagTokens = doc.tags.flatMap((tag) => tokensOf(tag));
  const bodyTokens = tokensOf(`${doc.title} ${doc.tags.join(" ")} ${doc.text}`);
  const counts = new Map();
  bodyTokens.forEach((token) => counts.set(token, (counts.get(token) || 0) + 1));
  DOC_META.set(doc.id, {
    doc,
    counts,
    titleTokens: new Set(titleTokens),
    tagTokens: new Set(tagTokens),
    flat: phraseOf(`${doc.title} ${doc.tags.join(" ")} ${doc.text}`),
    tagPhrases: doc.tags.map(phraseOf),
    length: Math.max(1, bodyTokens.length)
  });
  counts.forEach((_, token) => {
    if (!INDEX.has(token)) INDEX.set(token, new Set());
    INDEX.get(token).add(doc.id);
  });
});

const N_DOCS = DOCUMENTS.length;

function idf(token) {
  const df = INDEX.has(token) ? INDEX.get(token).size : 0;
  return Math.log((N_DOCS + 1) / (df + 1)) + 1;
}

function retrieveKnowledge(query, options = {}) {
  const topK = Number(options.topK) > 0 ? Number(options.topK) : 2;
  const minScore = Number.isFinite(Number(options.minScore))
    ? Number(options.minScore)
    : 1.6;
  const persona = String(options.persona || "").toLowerCase();
  // Shared documents have no audience. Persona-scoped documents are only
  // returned to that persona; an empty persona is used by the diagnostic
  // inspection endpoint, which may show the whole local library.
  const allowsPersona = (doc) => {
    if (!doc.audience || !doc.audience.length) return true;
    if (!persona) return true;
    return doc.audience.some((audience) => {
      const value = String(audience).toLowerCase();
      return value === persona || value === "both";
    });
  };
  const queryTokens = expandedTokens(query);
  const rawPhrase = phraseOf(query);
  if (!queryTokens.length || !N_DOCS) return [];

  const scores = new Map();
  queryTokens.forEach((token) => {
    const posting = INDEX.get(token);
    if (!posting) return;
    const weight = idf(token);
    posting.forEach((docId) => {
      const meta = DOC_META.get(docId);
      if (!allowsPersona(meta.doc)) return;
      const tf = meta.counts.get(token) || 0;
      let add = weight * Math.min(3, tf);
      if (meta.titleTokens.has(token)) add += 1.2;
      if (meta.tagTokens.has(token)) add += 1.8;
      scores.set(docId, (scores.get(docId) || 0) + add);
    });
  });

  if (rawPhrase) {
    scores.forEach((score, docId) => {
      const meta = DOC_META.get(docId);
      if (meta.flat.includes(rawPhrase) || meta.tagPhrases.some((tag) => tag.includes(rawPhrase))) {
        scores.set(docId, score + 4);
      }
    });
  }

  const queryText = String(query || "");
  const vaccineQuery = VACCINE_QUERY_RE.test(queryText);
  const antibioticQuery = ANTIBIOTIC_QUERY_RE.test(queryText);
  const broadIntent = /\b(all|every|complete|full|list|types?|kinds?|species)\b/i.test(queryText);
  const mentionsAnimal = /\b(animal|livestock|pet|dog|cat|cattle|buffalo|sheep|goat|pig|horse|bird|poultry|rabbit|fish|wildlife)\b/i.test(queryText);
  const mentionsHuman = /\b(human|people|person|child|adult|pregnan\w*|travel\w*)\b/i.test(queryText);
  const combinedCatalogue = broadIntent && mentionsAnimal && mentionsHuman;
  const broadIndexIds = new Set([
    "all-veterinary-knowledge-index",
    "all-animal-vaccine-index",
    "all-human-vaccine-index",
    "one-health-vaccine-index"
  ]);
  const activeHints = CONTEXT_HINTS.filter((hint) => hint.re.test(queryText)
    && (!hint.persona || String(hint.persona).toLowerCase() === persona)
    && !(hint.ids.includes("all-veterinary-knowledge-index") && vaccineQuery));

  // A persona hint can target a phrase the index tokenises differently
  // ("snake bite" vs "snakebite"), so seed those targets as candidates.
  activeHints.forEach((hint) => {
    if (!hint.persona) return;
    hint.ids.forEach((pattern) => {
      DOC_META.forEach((meta, docId) => {
        if (idMatches(docId, [pattern]) && allowsPersona(meta.doc) && !scores.has(docId)) {
          scores.set(docId, 0);
        }
      });
    });
  });

  scores.forEach((score, docId) => {
    const meta = DOC_META.get(docId);
    let adjusted = score;
    if (vaccineQuery && !antibioticQuery && meta.doc.source === "antibiotic-safety.json") {
      adjusted *= 0.12;
    }
    if (antibioticQuery && !vaccineQuery && broadIndexIds.has(docId)) {
      adjusted *= 0.3;
    }
    if (!broadIntent && broadIndexIds.has(docId)) {
      adjusted *= 0.45;
    }
    let personaHintBonus = 0;
    activeHints.forEach((hint) => {
      if (!idMatches(docId, hint.ids)) return;
      adjusted += hint.points;
      // A matched persona playbook leads over a shared passage on the same
      // topic, but an unrelated persona passage gets no free bonus.
      if (hint.persona) personaHintBonus += 12;
    });
    adjusted += personaHintBonus;
    if (combinedCatalogue && docId === "one-health-vaccine-index") adjusted += 14;
    if (broadIntent && mentionsAnimal && !mentionsHuman && docId === "all-animal-vaccine-index") adjusted += 10;
    if (broadIntent && mentionsHuman && !mentionsAnimal && docId === "all-human-vaccine-index") adjusted += 10;
    scores.set(docId, adjusted);
  });

  return [...scores.entries()]
    .map(([docId, rawScore]) => {
      const meta = DOC_META.get(docId);
      return {
        id: docId,
        title: meta.doc.title,
        text: meta.doc.text,
        source: meta.doc.source,
        score: Number((rawScore / Math.pow(Math.max(1, meta.length / 45), 0.3)
          + meta.doc.boost).toFixed(2))
      };
    })
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function knowledgeStats() {
  return {
    documents: N_DOCS,
    personaDocuments: DOCUMENTS.filter((doc) => doc.audience && doc.audience.length).length,
    files: [...new Set(DOCUMENTS.map((doc) => doc.source))],
    indexedTokens: INDEX.size
  };
}

module.exports = { retrieveKnowledge, knowledgeStats };
