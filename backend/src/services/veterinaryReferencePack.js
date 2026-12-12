/**
 * Additional locally stored veterinary clinical reminders.
 *
 * Curated while reviewing openly available veterinary reference collections on
 * GitHub (public clinical-note repositories and poultry vaccine managers) and
 * rewritten as short, original, safety-first summaries. Nothing is fetched at
 * runtime: these strings are bundled with the backend so both personas work
 * fully offline. They are reminders for triage and wording, not prescriptions.
 */

const EXTRA_TOPICS = [
  {
    keys: [/\bppr\b/i, /peste\s+des\s+petits/i, /goat\s+plague|sheep\s+plague/i, /পিপিআর|पीपीआर/],
    text: "Peste des petits ruminants (PPR) is a notifiable viral disease of sheep and goats: sudden fever and dullness, watery then mucopurulent nasal/ocular discharge, mouth erosions, diarrhoea, pneumonia and abortions; mortality is high in naive flocks. Antibiotics do not cure it. Isolate sick animals, stop movement, inform the veterinary authority, give supportive fluids/nutrition and vaccinate under the official programme. Differentiate from goat pox, FMD and pasteurellosis."
  },
  {
    keys: [/\b(?:sheep|goat|ovine|caprine)\s+pox\b/i, /\b(?:goatpox|sheeppox)\b/i],
    text: "Sheep pox and goat pox are notifiable poxvirus diseases: fever, papules and scabs on the muzzle, eyelids, ears, udder and inner thighs, with respiratory distress when mouth/nose lesions are present. Isolate affected animals, control biting insects, disinfect equipment and notify the authority. Vaccination is used where authorised; do not confuse pox with PPR or FMD."
  },
  {
    keys: [/\bblack\s+quarter\b|\bblackleg\b|\bbig\s+head\b/i, /ব্ল্যাক\s*কোয়ার্টার|ब्लैक\s*क्वार्टर/],
    text: "Black quarter (blackleg) is a peracute clostridial disease of cattle and buffalo, often following a wound or sudden change to rich grazing: sudden lameness, hot swollen hindquarter with crepitus, high fever and rapid death. The carcass bloats quickly — do not incise it. This is an emergency; vaccination and wound care are the preventions, and treatment is often too late."
  },
  {
    keys: [/hemorrhagic\s+septicemia|haemorrhagic\s+septicaemia/i, /হেমোরেজিক\s*সেপ্টিসেমিয়া|हेमोरहेजिक\s*सेप्टिसेमिया/],
    text: "Hemorrhagic septicemia (Pasteurella multocida) is a major bacterial disease of cattle and buffalo, especially in monsoon weather: high fever, drooling, painful swelling of the neck/throat, difficult breathing and sudden death. Isolate sick animals, reduce stress and call a vet immediately — veterinary antibiotics and HS vaccination are essential. Report outbreaks."
  },
  {
    keys: [/classical\s+swine\s+fever|\bcsf\b|hog\s+cholera|african\s+swine\s+fever|\basf\b/i],
    text: "Classical swine fever and African swine fever are severe notifiable pig diseases: high fever, haemorrhages on skin/organs, blue discolouration, abortions and high mortality. ASF has no vaccine; CSF vaccine is used only under official programmes. Stop all pig movement, isolate, use PPE and call the veterinary authority immediately — never sell or slaughter sick pigs."
  },
  {
    keys: [/\bnewcastle\b|\branikhet\b/i],
    text: "Newcastle disease (Ranikhet disease) is a notifiable paramyxovirus infection of poultry: coughing and gasping, greenish diarrhoea, drop in egg production, nervous signs and high mortality with virulent strains. There is no cure. Isolate the flock, stop movement of birds/trays/vehicles, report to the authority, dispose of carcasses safely and follow the local Newcastle vaccination programme."
  },
  {
    keys: [/\bgumboro\b|infectious\s+bursal/i],
    text: "Infectious bursal disease (Gumboro) is an immunosuppressive viral disease of young chickens, classically around 3–6 weeks: diarrhoea, ruffled feathers, vent picking and swelling then atrophy of the bursa. It worsens other infections and weakens vaccine responses. There is no treatment — use vaccination, clean dry litter and good biosecurity."
  },
  {
    keys: [/\bmarek(?:'s|s)?\b/i],
    text: "Marek's disease is a contagious herpesvirus of chickens causing lymphoid tumours, progressive paralysis, wasting and sometimes eye lesions. It cannot be treated; control is by vaccinating day-old chicks and strict biosecurity (the virus spreads via feather dander). Consult a poultry vet for the right vaccine strain for your region."
  },
  {
    keys: [/fowl\s+pox|avian\s+pox|bird\s+pox/i],
    text: "Fowl pox causes wart-like scabs on the comb, beak, eyelids and legs, and sometimes diphtheritic plaques in the mouth; it spreads by mosquitoes and contaminated equipment. Most cases are self-limiting but secondary infection and poor growth are common. Keep birds dry, control vectors, isolate affected birds and vaccinate where the local programme recommends it."
  },
  {
    keys: [/\bcoccidios?is\b|\bcoccidia\b/i],
    text: "Coccidiosis is a protozoal intestinal disease of poultry, calves, kids and puppies: bloody or watery diarrhoea, straining, weight loss and sudden death in heavy infections. Confirm with a faecal oocyst test. Treatment uses veterinary coccidiostats (not ordinary antibiotics), with dry litter, reduced stocking density and a rotation plan to avoid resistance."
  },
  {
    keys: [/\b(?:liver\s+)?fluke\b|fasciola|fasciolosis/i],
    text: "Fasciolosis (liver fluke) in cattle, buffalo, sheep and goats causes chronic weight loss, bottle-jaw oedema, anaemia, diarrhoea and liver damage. Diagnosis uses faecal egg counts, serology or ultrasound. The flukicide must match adult versus immature flukes and observe meat/milk withdrawal times; control snails and avoid wet snail-infested grazing."
  },
  {
    keys: [/\behrlichia|\bbabesia|\banaplasma\b|tick[\s-]borne/i],
    text: "Tick-borne diseases (Ehrlichia, Babesia, Anaplasma) cause fever, lethargy, pale or yellow gums, pinpoint haemorrhages, lameness and sometimes red/brown urine. Confirm with blood smear, PCR or serology. Treatment is drug- and species-specific (for example doxycycline for ehrlichiosis, babesiacides for babesiosis) under a vet; combine with tick control, not indiscriminate antibiotics."
  },
  {
    keys: [/heartworm|dirofilaria/i],
    text: "Heartworm disease (Dirofilaria immitis) is spread by mosquitoes and affects dogs and cats. Signs include coughing, exercise intolerance and weight loss; cats may show sudden respiratory distress. Prevent with species-appropriate preventives after testing. Adulticide treatment is strictly vet-supervised with exercise restriction — never attempt it at home."
  },
  {
    keys: [/\bfip\b|feline\s+infectious\s+peritonitis/i],
    text: "Feline infectious peritonitis is a coronavirus-associated immune-mediated disease of cats. Wet form causes abdominal/chest effusion and breathing difficulty; dry form causes granulomas, weight loss, fever and neurological or eye signs. Diagnosis needs labs, effusion analysis/PCR and history — there is no simple home test or guaranteed cure. Isolate in multi-cat homes and seek veterinary antiviral/supportive care."
  },
  {
    keys: [/\bfelv\b|feline\s+leukemia/i],
    text: "Feline leukaemia virus (FeLV) is a retrovirus causing immunosuppression, anaemia and tumours; it spreads through close contact, saliva and bites. Test new cats before introduction, isolate positives, vaccinate at-risk cats and give supportive veterinary care. There is no cure, so prevention and testing matter most."
  },
  {
    keys: [/pyometra|pus\s+in\s+(?:the\s+)?uterus|uterine\s+infection/i],
    text: "Pyometra is a life-threatening uterine infection in intact female dogs and cats: vomiting, lethargy, fever, abdominal distension, increased thirst and vaginal discharge (which may be absent if the cervix is closed). It is an emergency — stabilisation and ovariohysterectomy, or carefully selected medical therapy in breeding animals, must be decided by a vet. Do not wait for discharge to appear."
  },
  {
    keys: [/retained\s+placenta|metritis|afterbirth/i],
    text: "Retained placenta and metritis after calving or kidding present with foul vaginal discharge, fever, dullness and reduced milk yield. Do not pull the membranes, insert chemicals or repeatedly put hands into the uterus. Call a vet: uterine therapy, antibiotics and fluids may be needed, and the animal must be monitored for septicaemia."
  },
  {
    keys: [/colostrum|newborn|neonat|first\s+milk/i],
    text: "Newborn calves, kids, puppies and kittens need clean colostrum within the first few hours to gain passive immunity; failure causes poor growth and septicaemia. Provide warmth, a dry clean bed and navel care, and check that each newborn suckles. A weak or hypothermic newborn needs urgent veterinary help. Never feed cow milk to puppies or kittens."
  },
  {
    keys: [/snake\s*bite|snakebite/i, /সাপের\s*কামড়|साँप\s*के\s*काटने/],
    text: "Snakebite is an emergency. Keep the animal calm and limit movement, keep the bitten limb still, and do not cut, suck, ice or tightly tourniquet the site. Do not give human antivenom or painkillers. Transport to a vet immediately; bring a photo of the snake only if it can be done safely. Antivenom and supportive care are veterinary decisions."
  },
  {
    keys: [/organophosphat|pesticide\s+poison|insecticide\s+poison|carbamate/i],
    text: "Organophosphate/carbamate poisoning causes profuse salivation, tearing, vomiting, diarrhoea, pinpoint pupils, tremors and seizures. Wear gloves, remove contaminated clothing/coat, wash the skin with soap and keep the animal calm. Urgent veterinary care is needed — atropine/pralidoxime and supportive treatment are vet-administered. Do not induce vomiting or give human medicines."
  },
  {
    keys: [/rodenticide|rat\s+poison|warfarin|bromadiolone/i],
    text: "Anticoagulant rodenticide poisoning may appear one to five days after ingestion: pale gums, bruising, nosebleeds, blood in urine/stool and weakness. Keep the animal quiet and seek veterinary care immediately; clotting tests and vitamin K1 treatment are vet-managed for a defined duration. Never self-dose human vitamin K."
  },
  {
    keys: [/xylitol|chocolate|theobromine|onion|garlic|\blil(?:y|ies)\b|grapes?|raisins?|ethylene\s+glycol|antifreeze/i],
    text: "Common animal toxins: xylitol (rapid hypoglycaemia and liver injury in dogs), chocolate/theobromine, onion or garlic (haemolytic anaemia), grapes/raisins (kidney failure in dogs), lilies (kidney failure in cats) and ethylene glycol/antifreeze. Remove the source and get urgent veterinary help; do not induce vomiting unless a vet instructs you to."
  },
  {
    keys: [/wound\s+care|bandag|dress(?:ing)?\b|sutur|laceration|debridement/i],
    text: "Wound basics: control bleeding with direct pressure, clip hair widely, irrigate with sterile normal saline, apply dilute povidone-iodine or chlorhexidine, cover with a non-stick dressing and stop licking. Do not pack deep wounds, repeatedly use hydrogen peroxide, or close contaminated wounds at home. Bites, deep punctures and tetanus-prone wounds need veterinary assessment."
  },
  {
    keys: [/foot\s+rot|interdigital|hoof\s+rot|digital\s+dermatitis/i],
    text: "Foot rot in sheep, goats and cattle causes lameness, foul-smelling interdigital lesions and overgrown or separated hoof horn. Isolate affected animals, have the hoof trimmed to allow drainage, clean and treat with veterinary topical/antibiotic therapy, and improve dry footing or foot bathing. Severe or notifiable outbreaks require official reporting."
  },
  {
    keys: [/\bcolic\b/i],
    text: "Equine colic is a potentially fatal emergency: pawing, rolling, sweating, a distended abdomen, absent gut sounds and a rising heart rate. Do not feed, do not give human painkillers, and call a vet immediately. Only walk the horse if your vet advises it; severe or recurring colic may need hospital care and surgery."
  },
  {
    keys: [/rabbit|bunny|gi\s+stasis/i],
    text: "Rabbits need continuous good hay and water. Gastrointestinal stasis — not eating, fewer or smaller droppings, hunched posture and lethargy — is an emergency needing veterinary fluids, pain relief and motility treatment. Rabbits metabolise drugs differently from dogs and cats; never give human cold medicines or antibiotics."
  },
  {
    keys: [/cold\s+chain|vaccine\s+storage|vaccine\s+route|revaccin|booster/i],
    text: "Vaccines need an unbroken cold chain (usually 2–8°C unless the label says otherwise), the correct diluent, route, dose and clean needles; reconstituted live vaccines often must be used within hours. Do not vaccinate sick, febrile, stressed or very young animals. Keep written records, observe for allergic reactions and follow local booster intervals."
  },
  {
    keys: [/puppy\s+vaccin|dog\s+vaccin|canine\s+vaccin|dhpp|dhrp/i],
    text: "A typical dog schedule (confirm with your local vet and product label): core puppy vaccines start around 6–8 weeks and repeat every 2–4 weeks until at least 16 weeks — DHPP (distemper, hepatitis/adenovirus, parvovirus, parainfluenza), with leptospirosis where risk exists. Rabies is given at the legally permitted age (often 12–16 weeks). Adult dogs need periodic boosters and risk-based vaccines."
  },
  {
    keys: [/kitten\s+vaccin|cat\s+vaccin|feline\s+vaccin|fvrccp/i],
    text: "A typical cat schedule (confirm locally): FVRCP (feline viral rhinotracheitis, calicivirus, panleukopenia) from about 8 weeks, repeated every 3–4 weeks until 16–20 weeks; rabies at the legally permitted age; FeLV vaccine for at-risk cats. Do not vaccinate sick, febrile or heavily parasitised kittens, and keep boosters on record."
  },
  {
    keys: [/cattle\s+vaccin|bovine\s+vaccin|calf\s+vaccin|fmd\s+vaccin|hs\s+vaccin|bq\s+vaccin/i],
    text: "Common cattle/buffalo programmes include FMD, hemorrhagic septicemia and black quarter, plus brucellosis, anthrax or rabies where recommended. Timing depends on maternal antibody, local disease risk, pregnancy status and the product label. Maintain cold chain and records, and do not vaccinate sick animals or pregnant animals unless the label permits it."
  },
  {
    keys: [/\bpcv\b|\btlc\b|\balt\b|\bast\b|\bbun\b|lab\s+value|reference\s+range/i],
    text: "Interpret laboratory values against the species-specific reference range and the animal's signs: PCV/Hb reflect anaemia or dehydration, total leucocyte count and differential suggest infection or stress, ALT/AST reflect liver or muscle injury, BUN/creatinine reflect kidney function and hydration. One abnormal number alone is not a diagnosis; your vet may repeat the test or add imaging."
  },
  {
    keys: [/withdrawal\s+period|milk\s+withdrawal|meat\s+withdrawal|drug\s+residue|antibiotic\s+resistance/i],
    text: "Food-producing animals need veterinary-prescribed antibiotics at the correct species dose and duration, with recorded treatment and strict meat/milk/egg withdrawal periods. Never use human antibiotics or unauthorised extra-label drugs. Underdosing and stopping early drive resistance and leave residues."
  },
  {
    keys: [/\btetanus\b|lockjaw/i],
    text: "Tetanus follows contaminated deep or puncture wounds: stiff gait, lockjaw, muscle spasms triggered by light or noise, and respiratory failure. It is a veterinary emergency requiring wound debridement, antitoxin, antibiotics, sedation and supportive care. Vaccination protects at-risk livestock; clean wounds promptly."
  },
  {
    keys: [/listeria|listeriosis|circling\s+disease/i],
    text: "Listeriosis in cattle, sheep and goats may cause circling, head tilt, fever, abortions or septicaemia and is often linked to spoiled silage. It is zoonotic — wear gloves and do not handle aborted material bare-handed. Remove the spoiled feed, isolate sick animals and call a vet for antibiotics and supportive care."
  },
  {
    keys: [/pregnancy\s+tox(a|oe)mia|twin\s+lamb\s+disease/i],
    text: "Pregnancy toxaemia in late-pregnant ewes and does, especially with twins and poor body condition, causes anorexia, weakness, tremors, recumbency and a positive ketone test. It needs urgent veterinary glucose/fluid therapy and often controlled delivery. Prevent it with good late-gestation nutrition and avoiding sudden feed changes."
  },
  {
    keys: [/ruminant\s+bloat|rumen\s+tympany|bloat\s+in\s+cattle|left\s+flank\s+distend/i],
    text: "Ruminant bloat causes a tight distended left flank, restlessness and breathing difficulty; frothy bloat follows lush legumes or grain while free-gas bloat can follow an oesophageal obstruction. Do not drench an animal that is struggling to breathe. Call a vet urgently — passing a stomach tube or trocar is veterinary-only."
  }
];

module.exports = { EXTRA_TOPICS };
