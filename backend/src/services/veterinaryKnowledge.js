/**
 * Compact, locally stored veterinary reference blocks.
 * Used to ground both the live GGUF prompt and the deterministic fallback so
 * Anaya answers the CURRENT question (diseases, drugs, vaccines, protocols)
 * instead of repeating an older topic from chat history.
 *
 * These are short clinical reminders, not prescriptions. The model is still
 * told to ask for species/weight/label strength and to avoid invented doses.
 */

const { EXTRA_TOPICS } = require("./veterinaryReferencePack");
const { retrieveKnowledge } = require("./knowledgeRag");

const TOPICS = [
  {
    keys: [/\bavian\s+influenza\b/i, /\bbird\s+flu\b/i, /\bh5n1\b/i, /\bh9n2\b/i, /এভিয়ান|एवিয়ন|एवियन/],
    text: "Avian influenza (bird flu) is a notifiable viral disease of birds caused by Influenza A viruses (H5N1, H9N2 and other subtypes); antibiotics do not treat it. In poultry: sudden death, precipitous drop in egg production, cyanotic/swollen comb and wattles, facial oedema, respiratory distress, diarrhoea, and haemorrhages on legs/proventriculus. Action: isolate the flock, stop movement of birds/egg trays/vehicles, use PPE, inform the district veterinary/animal-health authority immediately; infected flocks are culled under official control. Do not eat or sell sick birds; cook eggs and meat thoroughly."
  },
  {
    keys: [/\blixen\b/i, /\bcephalexin\b/i, /\bcefalexin\b/i],
    text: "Virbac Lixen is a veterinary cephalexin (cefalexin) product, a first-generation cephalosporin antibiotic supplied as oral powder, palatable tablets and bolus. It is used for susceptible bacterial infections such as skin/pyoderma, urinary tract, respiratory and some enteric infections in dogs, cats and livestock; it does not treat viral disease. Published canine doses are often around 30 mg/kg, but the exact dose, interval and duration depend on formulation strength, species and the product label — verify the insert and calculate by body weight. Complete the course, observe food-animal withdrawal intervals, and use only under veterinary direction."
  },
  {
    keys: [/\brabies\b/i, /র্যাবিস|रैबीज़|hydrophobia/],
    text: "Rabies is a fatal Lyssavirus infection of mammals, spread by saliva via bites/scratches. Wash any bite wound with soap and running water for 15 minutes, apply povidone-iodine, and do not tightly suture. Animals with neurological signs, unprovoked aggression, drooling or paralysis need strict isolation and official reporting; there is no successful treatment once signs start. Vaccination and 10-day observation of the biting animal are the correct public-health steps. Call 1962 for rescue/containment."
  },
  {
    keys: [/\bfoot\s+and\s+mouth\b/i, /\bfmd\b/i, /খুরা|खुर/],
    text: "Foot-and-mouth disease is a highly contagious picornavirus of cloven-hoofed animals (cattle, buffalo, sheep, goats, pigs). Signs: fever, drooling, lameness, vesicles/erosions on feet, mouth and teats, drop in milk yield. It is not treatable with antibiotics; secondary bacterial lesions may need veterinary care. Stop animal movement, isolate, disinfect with approved virucidal agents, and notify the veterinary authority immediately. Vaccination and movement control are the cornerstones of control."
  },
  {
    keys: [/\bbrucellosis\b/i, /ব্রুসেলোসিস|ब्रूसेलोसिस/],
    text: "Brucellosis is a zoonotic bacterial disease (Brucella spp.) causing abortion storms, retained placenta, infertility and joint infections in cattle, buffalo, sheep and goats; people can get undulant fever. Do not handle aborted material bare-handed. Confirm with serology/culture, isolate positives, and follow the official test-and-cull or vaccination programme. Any antibiotic use in food animals requires veterinary supervision and withdrawal compliance."
  },
  {
    keys: [/\bleptospirosis\b/i, /লেপ্টোস্পাইরোসিস|लेप्टोस्पाइरोसिस/],
    text: "Leptospirosis is a zoonotic spirochaetal disease; renal and hepatic involvement, fever, jaundice, red/brown urine and abortion are typical. Rodents are the main reservoir. Diagnosis: serology/MAT, PCR, kidney culture. Treatment is veterinary-supervised penicillin or oxytetracycline plus fluids; vaccinate dogs and livestock, control rodents, and use gloves when handling urine or aborted material."
  },
  {
    keys: [/\bparvo\b/i, /\bcanine\s+distemper\b/i, /পার্ভো|पार्वो|डिस्टेंपर/],
    text: "Canine parvovirus causes severe haemorrhagic gastroenteritis, often in unvaccinated puppies: vomiting, foul bloody diarrhoea, rapid dehydration and leukopenia. Canine distemper presents with fever, ocular/nasal discharge, coughing, vomiting, seizures and hard-pad thickening. Both are viral — antibiotics do not cure them. Supportive care (rehydration, antiemetics, isolation, nutrition) plus vaccination prevent most cases. Urgent veterinary care is required."
  },
  {
    keys: [/\bfeline\s+panleukopenia\b/i, /\bcat\s+flu\b/i, /\bcalicivirus\b/i, /\brhinotracheitis\b/i],
    text: "Feline panleukopenia is a highly contagious parvovirus causing vomiting, diarrhoea, fever, severe leukopenia and sudden death in kittens; treat with isolation and intensive supportive fluids under a vet. Feline upper respiratory disease (herpesvirus/calicivirus) causes sneezing, ocular/nasal discharge and mouth ulcers; most cases need nursing care, hydration and veterinary assessment, not human cold medicine."
  },
  {
    keys: [/\bmastitis\b/i, /ম্যাস্টাইটিস|मैस्टाइटिस/],
    text: "Mastitis is inflammation of the mammary gland, usually bacterial (Staph. aureus, Strep. spp., E. coli). Signs: hot, swollen, painful quarter, abnormal milk with clots, fever and reduced appetite. Take a milk sample for culture before antibiotics where possible, milk out frequently, use teat dips and dry-cow therapy, and observe milk-withdrawal periods. Severe toxic mastitis with fever and depression is an emergency."
  },
  {
    keys: [
      /\b(?:bird|poultry|chicken|duck|turkey|broiler|layer|brid)\s+vaccin/i,
      /\bvexin\b|\bbrid\s+vexin\b|\bbird\s+vexin\b/i,
      /\bvaccing\b/i,
      /পাখির?\s*টিকা|पक्षियों?\s*का\s*टीका|कुक्कुट\s*टीका/i
    ],
    text: "For bird/poultry vaccination, common vaccine groups are: Newcastle disease (live lentogenic strains or inactivated), infectious bronchitis, infectious bursal disease/Gumboro, avian influenza (where authorised), Marek's disease, fowl pox, chicken anaemia virus, reovirus/tenosynovitis, and Mycoplasma or Salmonella vaccines in some programmes. The exact types depend on species (broiler, layer, breeder), age, local disease risk and product label — there is no single universal number. 'Vexin' is not a product I can verify locally; if you meant a specific brand, share the label or photo instead of guessing. Do not use a swine Brucella vaccine in birds."
  },
  {
    generic: true,
    keys: [/\bvaccin/i, /টিকা|वैक्सीन|वैक्सिनेशन/],
    text: "Vaccination protocols must match species, age, local disease risk and label: dogs (rabies, DHPP/parvo-distemper, leptospirosis), cats (rabies, panleukopenia, calicivirus/rhinotracheitis), poultry (Newcastle, infectious bronchitis, IBD, avian influenza where authorised), cattle/buffalo (FMD, brucellosis where authorised, anthrax, HS/BQ in endemic areas). Never vaccinate a sick, febrile or heavily parasitised animal; observe cold chain and revaccination intervals."
  },
  {
    keys: [/\bdeworm/i, /ডিওয়ার্ম|डीवॉर्म|কৃমি|কীট|कृमि/],
    text: "Deworming is parasite- and species-specific: roundworms/hookworms in puppies and kittens need early repeated treatment, while tapeworms require a different active ingredient such as praziquantel. In livestock, faecal egg counts and rotational grazing guide treatment; avoid blanket overdosing and observe meat/milk withdrawal times. Identify the parasite before choosing the drug."
  },
  {
    keys: [/\bpoison/i, /\btoxic/i, /বিষ|विष/],
    text: "For suspected poisoning: remove the source, keep the animal calm and warm, do not induce vomiting without veterinary advice (corrosives, petroleum products and seizures make vomiting dangerous), and call 1962 or a vet immediately. Bring the packet/plant sample. Activated charcoal is only useful for certain oral toxins and only under veterinary direction. Never give human medicines."
  },
  {
    generic: true,
    keys: [/\bdose\b|\bdosage\b|\bmg\/kg\b|ওষুধের মাত্রা|खुराक|\bmedicine\b|\bdrug\b|antibiotic/i],
    text: "Safe dosing requires: the exact active ingredient (brand names vary), species and body weight, route (PO/IV/IM/SC), frequency, duration and the food-animal withdrawal period. Veterinary mg/kg rates are species-specific — an amount safe in a dog can kill a cat or a cow. Never give human painkillers (paracetamol, ibuprofen, diclofenac) to animals. Confirm the product label and let a registered veterinarian calculate the dose."
  },
  {
    keys: [/\bbloat\b|\bgdv\b|\btwisted\s+stomach\b|gastric\s+dilatation/i],
    text: "Gastric dilatation-volvulus (bloat/GDV) is a surgical emergency, especially in deep-chested dogs: distended abdomen, unproductive retching, drooling, restlessness and collapse. Do not wait, do not force food or water, and call 1962 or a vet immediately. Keep the dog calm and transport urgently; only a veterinarian can decompress and correct the torsion."
  },
  {
    keys: [/\bvomit/i, /\bdiarrh/i, /loose\s+motion|scour|gastroenteritis/i],
    text: "For vomiting or diarrhoea, assess hydration (gum moisture, skin turgor, sunken eyes, urine output). Blood, persistent vomiting, severe abdominal pain, fever, collapse or a young unvaccinated animal are red flags needing urgent veterinary care. Offer small frequent sips of water or veterinary oral rehydration solution; do not force food during active vomiting. Do not give human antiemetics, antibiotics or painkillers."
  },
  {
    keys: [/\bpneumonia\b|\brespiratory\b|\bcough\b|\bdyspnoea\b|\bbreathing\b|\bbronchitis\b/i],
    text: "Respiratory disease needs species-aware assessment: fever, cough, nasal/ocular discharge, abnormal lung sounds, open-mouth breathing or blue mucous membranes. Viral, bacterial, parasitic and allergic causes need different treatment; antibiotics are not automatically indicated. Severe breathlessness, cyanosis or collapse is an emergency — keep the animal calm, do not restrain tightly, and call 1962/vet. Avoid human cough medicines."
  },
  {
    keys: [/\burinary\b|\bkidney\b|\brenal\b|\bcrystal\b|\bbladder\b|\bued\b|\bkidney\s+value/i],
    text: "Urinary signs (straining, frequent small voids, blood in urine, urine spraying, vomiting, anorexia) can indicate cystitis, urolithiasis, obstruction or renal disease. Male cats with a blocked urethra are an emergency. Diagnosis needs urinalysis, dirty sediment exam, culture and blood renal values; do not give human antibiotics or diuretics. Increase water intake only where safe and seek veterinary assessment."
  },
  {
    keys: [/\bdiabet\b|\bglucose\b|\binsulin\b|\bpolyuria\b|\bpolydipsia\b/i],
    text: "Diabetes mellitus in dogs and cats needs veterinary diagnosis with blood glucose/fructosamine and urine testing, then a species-specific insulin plan, diet and monitoring. Do not start human oral hypoglycaemic drugs in animals. Sudden weakness, tremors or seizures after insulin may be hypoglycaemia — urgent veterinary advice is needed."
  },
  {
    keys: [/\bheart\b|\bcardiac\b|\barrhythmia\b|\bheartworm\b|\bheart\s+failure\b/i],
    text: "Cardiac signs such as coughing, exercise intolerance, fainting, distended abdomen, rapid/irregular heartbeat or blue gums need veterinary examination, ECG and possibly echocardiography. Heartworm disease is prevented with species-specific preventives and treated only under veterinary supervision; never give human cardiac drugs. Emergency collapse or severe respiratory distress warrants immediate help."
  },
  {
    keys: [/\bmange\b|\bringworm\b|\btick\b|\bflea\b|\bdermatitis\b|\bitching\b|\bpruritus\b|\bskin\b/i],
    text: "Skin disease is not one diagnosis: mites (mange), ringworm fungus, fleas/ticks, allergy and bacterial pyoderma look similar but need different treatment. Do not use human steroid creams or antibiotics. Veterinary skin scraping, Wood's lamp/PCR or fungal culture, cytology and parasite control guide therapy. Tick-borne disease can follow a bite, so watch for fever, lethargy, pale/yellow gums and lameness."
  },
  {
    keys: [/\bear\s+infection\b|\botitis\b|\b ear\b|\bhead\s+shake\b/i],
    text: "Ear disease in dogs and cats often involves yeast or bacteria and may be secondary to allergies or a foreign body. Redness, smell, discharge, head shaking and pain need otoscopic examination and cytology before ear drops. Do not pour human ear drops or alcohol into the canal, especially if the eardrum may be damaged."
  },
  {
    keys: [/\beye\b|\bconjunctivitis\b|\bcorneal\b|\bsquint\b|\bdischarge\b.*\beye/i],
    text: "Eye redness, squinting, tearing, cloudiness or a bulge is potentially urgent. Do not use human eye drops, especially steroid-containing products, because a corneal ulcer can worsen rapidly. Flush gently with sterile saline only if loose debris is visible, prevent rubbing with an Elizabethan collar, and get veterinary examination promptly."
  },
  {
    keys: [/\blameness\b|\bfracture\b|\bbroken\s+leg\b|\bjoint\b|\barthritis\b|\blimb\b/i],
    text: "Lameness can come from trauma, fractures, joint disease, infection or hoof problems. Restrict movement, keep the animal calm, and do not attempt to set a fracture or give human painkillers. Support the limb only if it can be done without increasing pain; call 1962 or a vet. Hoof lameness in livestock also needs foot inspection and hoof care."
  },
  {
    keys: [/\banthrax\b|\bbehaviour.*sudden\s+death\b|sudden\s+death\b.*\bcattle\b/i],
    text: "Anthrax is a notifiable zoonotic bacterial disease; sudden death in cattle/buffalo with bleeding from body openings is a major red flag. Do not open the carcass. Isolate the area, restrict scavengers and visitors, and call the veterinary authority immediately. Vaccination and proper carcass disposal are the control measures."
  },
  {
    keys: [/\bdystocia\b|\bdifficult\s+birth\b|\bkidding\b|\bcalving\b|\bpregnan/i],
    text: "Dystocia (difficult birth) is an emergency. Signs include strong contractions without delivery, foetal membranes visible for too long, foul discharge, fever or maternal exhaustion. Do not pull hard or contaminate the birth canal; call a veterinarian/1962. Retained placenta and metritis need prompt treatment to protect the dam."
  },
  {
    keys: [/\bmilk\s+fever\b|\bhypocalcaemia\b|\bhypocalcemia\b|\bketosis\b|\bpost\s+calving\b/i],
    text: "Milk fever (hypocalcaemia) in dairy animals causes weakness, tremors, recumbency and reduced appetite around calving; it needs prompt veterinary calcium treatment and monitoring. Ketosis causes anorexia, weight loss and ketone smell/positive ketone test. Do not drench an animal that cannot swallow; both conditions need veterinary assessment."
  },
  {
    keys: [/\bheat\s+stroke\b|\bheatstroke\b|\boverheat\b|\bpanting\b.*\bheat\b/i],
    text: "Heatstroke is an emergency: excessive panting, drooling, vomiting, weakness, collapse and a high body temperature. Move the animal to shade, use cool (not ice-cold) water and airflow, offer water only if conscious and swallowing, and transport to a vet immediately. Do not cover with wet towels for long or use alcohol rubs."
  },
  {
    keys: [/\bseizure\b|\bfit\b|\bconvulsion\b|\bepilep/i],
    text: "For a seizure, keep the animal safe from falls, do not put anything in its mouth, and time the episode. Repeated seizures, a first seizure, cluster seizures, poisoning or heatstroke need urgent veterinary care. Record the duration and any preceding signs; do not give human sedatives or anticonvulsants."
  },
  {
    keys: [/\bshock\b|\bcollapse\b|\bnot\s+responsive\b|\bcpr\b/i],
    text: "Collapse or shock (pale/blue gums, weak pulse, cold extremities, prolonged capillary refill, severe bleeding, poisoning) is an emergency. Keep the animal warm and quiet, control obvious bleeding with direct pressure, do not force liquids into an unconscious animal, and call 1962/vet immediately. CPR should only be attempted under veterinary guidance."
  },
  {
    keys: [/\bfluid\s+therapy\b|\bringer\b|\biv\s+fluid\b|\bdehydration\b/i],
    text: "Fluid therapy must be calculated from species, body weight, dehydration percentage, shock status and cardiac/renal health. Ringer's lactate or other crystalloids are common, but rates and routes differ greatly; subcutaneous fluids are not suitable for every patient. Over-infusion can be dangerous — let a veterinarian set the rate and monitor lungs, weight and electrolytes."
  },
  {
    keys: [/\bblood\s+test\b|\bcbc\b|\bpcr\b|\blab\s+report\b|\bbiochemistry\b|\bserology\b|\bx[- ]?ray\b|\bradiograph\b|\bultrasound\b/i],
    text: "Diagnostics should be interpreted with the species, age, clinical signs and reference interval. CBC, biochemistry, serology, PCR, culture and imaging each answer different questions; a single value rarely proves a diagnosis. Bring the original report and ask the vet to explain units, reference ranges and whether a repeat sample is needed. Never treat a lab value alone without the animal's condition."
  },
  {
    keys: [/\banesthesia\b|\bsedation\b|\bsedative\b|\bpain\s+killer\b|\banalgesia\b/i],
    text: "Sedation, anaesthesia and analgesia are species-specific and require veterinary monitoring. Dogs, cats, horses and ruminants respond differently to the same drug; NSAIDs can cause kidney/gastrointestinal injury or be fatal in some species. Never use human sedatives, opioids or NSAIDs at home. The vet chooses the drug, dose, route and monitoring plan."
  },
  {
    keys: [/\bbiosecurity\b|\bquarantine\b|\bisolation\b|\bherd\b|\boutbreak\b/i],
    text: "Biosecurity starts with isolation of sick animals, dedicated equipment, hand hygiene, PPE, controlled movement, vector/rodent control and safe disposal of waste or carcasses. New animals should be quarantined and screened before joining a herd or flock. Notifiable diseases must be reported to the veterinary authority; do not move animals during an outbreak."
  },
  {
    keys: [/\bnutrition\b|\bdiet\b|\bfeed\b|\bobesity\b|\bvitamin\b|\bsupplement\b/i],
    text: "Nutrition must match species, life stage, production status and medical condition. Sudden diet changes can cause diarrhoea or acidosis in ruminants; obesity worsens diabetes, arthritis and heart disease. Avoid feeding cow milk to young puppies/kittens, and do not give human supplements or xylitol-containing products to animals. A veterinary nutrition plan is best for chronic disease."
  },
  {
    keys: [/\bbehaviour\b|\baggressi/i, /\banxiety\b|\bseparation\b|\bbarking\b|\bscratching\b/i],
    text: "Behaviour problems can have medical causes (pain, thyroid disease, cognitive changes, neurological disease) before they are 'training' problems. Do not punish aggression; manage safety, use positive-reinforcement methods under a qualified trainer, and ask a vet to rule out pain or disease. Sudden aggression, seizures or drooling can indicate rabies — isolate and call 1962."
  },
  ...EXTRA_TOPICS
];

function knowledgeFor(query, options = {}) {
  const text = String(query || "");
  const maxBlocks = Number(options.maxBlocks) > 0 ? Number(options.maxBlocks) : 2;
  const persona = options.persona || null;
  // Shared clinical blocks and persona-scoped RAG passages both ground the
  // answer. Arjun's rescue passages lead when retrieved so a general clinical
  // block cannot push first-aid/triage guidance out of his prompt.
  const corpusHits = retrieveKnowledge(text, { topK: Math.max(1, maxBlocks), persona });
  const fromCorpus = corpusHits.map((doc) => `[${doc.title}] ${doc.text}`);
  const hasPersonaHit = corpusHits.some((doc) => doc.source.startsWith("arjun-"));
  const matching = TOPICS.filter((topic) => topic.keys.some((pattern) => pattern.test(text)));
  const specific = matching.filter((topic) => !topic.generic);
  // Generic paragraphs must not crowd out a precise RAG passage.
  const lead = hasPersonaHit ? [] : (specific.length ? specific : (fromCorpus.length ? [] : matching));
  const curated = lead.slice(0, 1).map((topic) => topic.text);

  const seen = new Set();
  const blocks = [];
  for (const block of [...curated, ...fromCorpus]) {
    // Strip the RAG [title] prefix before deduplicating so a curated block and
    // the same retrieved passage are not both shown to the model.
    const key = block.replace(/^\[[^\]]+\]\s*/, "").toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f\u0980-\u09ff]+/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 7)
      .join(" ");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    blocks.push(block);
    if (blocks.length >= maxBlocks) break;
  }
  return blocks.join("\n\n");
}

module.exports = { knowledgeFor };
