/**
 * Phonetic Transliteration & Natural Indian Voice Selector
 * 
 * Problem:
 * Browser SpeechSynthesisUtterance with English voices mispronounces Romanized Hinglish
 * (e.g. reading "ghar" as "gh-aaa-r", "challan" as "cha-lan", "hisaab" as "hi-sab").
 * 
 * Solution:
 * 1. Transliterate Romanized Hindi/Hinglish vocabulary into clean Devanagari phonetics.
 *    Hindi TTS engines (Google हिन्दी, Microsoft Swara, Apple Lekha) pronounce Devanagari
 *    with 100% native Indian inflection and perfect short vowels (ghar -> घर).
 * 2. Keep item shade codes (e.g. FP412, NA420) and product categories intact so they
 *    are enunciated cleanly as English alphanumeric labels.
 * 3. Select the best natural Indian Female voice (Swara / Google हिन्दी / Lekha).
 */

const HINGLISH_PHONETIC_MAP: Record<string, string> = {
  // Common locations & warehouse terms
  ghar: 'घर',
  godown: 'गोदाम',
  godam: 'गोदाम',
  dukaan: 'दुकान',
  dukan: 'दुकान',
  site: 'साइट',
  office: 'ऑफिस',

  // ERP actions & documents
  challan: 'चालान',
  chalan: 'चालान',
  bill: 'बिल',
  invoice: 'इनवॉइस',
  estimate: 'एस्टीमेट',
  quotation: 'कोटेशन',
  hisab: 'हिसाब',
  hisaab: 'हिसाब',
  khata: 'खाता',
  balance: 'बैलेंस',
  baki: 'बाकी',
  baaki: 'बाकी',
  jama: 'जमा',
  payment: 'पेमेंट',
  rupaye: 'रुपये',
  rupees: 'रुपये',
  cash: 'कैश',
  inward: 'इनवर्ड',
  outward: 'आउटवर्ड',
  dispatch: 'डिस्पैच',

  // Items & Quantities
  piece: 'पीस',
  pieces: 'पीस',
  pc: 'पीस',
  pcs: 'पीस',
  maal: 'माल',
  stock: 'स्टॉक',
  available: 'अवेलेबल',
  panel: 'पैनल',
  profile: 'प्रोफाइल',
  patti: 'पट्टी',
  sharma: 'शर्मा',
  gupta: 'गुप्ता',
  verma: 'वर्मा',
  singh: 'सिंह',
  kumar: 'कुमार',

  // Common verbs & conversational connectors
  bana: 'बना',
  banaya: 'बनाया',
  banayein: 'बनाएं',
  banega: 'बनेगा',
  diya: 'दिया',
  diye: 'दिए',
  bhej: 'भेज',
  bheja: 'भेजा',
  bhejo: 'भेजो',
  karo: 'करो',
  karein: 'करें',
  karna: 'करना',
  kijiye: 'कीजिए',
  taiyar: 'तैयार',
  taiyaar: 'तैयार',
  ho: 'हो',
  gaya: 'गया',
  gaye: 'गए',
  hai: 'है',
  hain: 'हैं',
  kripya: 'कृपया',
  niche: 'नीचे',
  upar: 'ऊपर',
  details: 'डिटेल्स',
  verify: 'वेरीफाई',
  confirm: 'कन्फर्म',
  namaste: 'नमस्ते',
  milta: 'मिलता',
  julta: 'जुलता',
  customer: 'कस्टमर',
  party: 'पार्टी',
  naya: 'नया',
  naye: 'नए',
  nayi: 'नई',
  add: 'ऐड',
  kitna: 'कितना',
  kitne: 'कितने',
  kitni: 'कितनी',
  bacha: 'बचा',
  bache: 'बचे',
  dekho: 'देखो',
  check: 'चेक',
  boliye: 'बोलिए',
  batayein: 'बताएं',
  sahi: 'सही',
  naam: 'नाम',
  gaadi: 'गाड़ी',
  number: 'नंबर',
};

/**
 * Converts Romanized Hinglish sentences into phonetically accurate Devanagari for SpeechSynthesis
 * so that Indian voices pronounce words like 'ghar', 'challan', 'hisaab' perfectly.
 */
export function toNaturalHinglishSpeech(text: string): string {
  if (!text) return '';

  // Clean markdown tokens (*, _, #, `, ~, bullet points)
  let clean = text
    .replace(/[*_#`~]/g, '')
    .replace(/[•-]\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Match words, replace if present in phonetic map (preserving alphanumeric codes like FP412, NA420)
  return clean.replace(/\b([a-zA-Z]+)\b/g, (match) => {
    const lower = match.toLowerCase();
    if (HINGLISH_PHONETIC_MAP[lower]) {
      return HINGLISH_PHONETIC_MAP[lower];
    }
    return match;
  });
}

/**
 * Finds the highest-fidelity Indian Female voice available in the client browser.
 * Prioritizes:
 * 1. Google हिन्दी (Chrome) / Microsoft Swara Online (Edge) / Apple Lekha (Safari)
 * 2. Any hi-IN voice
 * 3. Indian English Female (Heera / Neerja)
 */
export function getBestFemaleIndianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;

  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  // 1. Natural Hindi Female Voices (Google हिन्दी, Swara, Lekha, Kalpana)
  const hiFemale = voices.find((v) => {
    const lang = (v.lang || '').toLowerCase();
    const name = (v.name || '').toLowerCase();
    const isHindi = lang.includes('hi') || lang === 'hi-in' || lang === 'hi_in';
    const isFemaleOrNatural =
      name.includes('google हिन्दी') ||
      name.includes('google hindi') ||
      name.includes('swara') ||
      name.includes('lekha') ||
      name.includes('kalpana') ||
      name.includes('natural') ||
      name.includes('female');
    return isHindi && isFemaleOrNatural;
  });
  if (hiFemale) return hiFemale;

  // 2. Any Hindi (hi-IN) voice
  const anyHindi = voices.find((v) => (v.lang || '').toLowerCase().startsWith('hi'));
  if (anyHindi) return anyHindi;

  // 3. Indian English Female (Heera, Neerja)
  const enInFemale = voices.find((v) => {
    const lang = (v.lang || '').toLowerCase();
    const name = (v.name || '').toLowerCase();
    const isEnIn = lang.includes('en-in') || lang.includes('en_in');
    const isFemale = name.includes('heera') || name.includes('neerja') || name.includes('female') || name.includes('india');
    return isEnIn && isFemale;
  });
  if (enInFemale) return enInFemale;

  // 4. Any Indian voice
  const anyIndian = voices.find((v) => {
    const lang = (v.lang || '').toLowerCase();
    const name = (v.name || '').toLowerCase();
    return lang.includes('in') || name.includes('india');
  });
  if (anyIndian) return anyIndian;

  return null;
}

const DEVANAGARI_WORD_MAP: Record<string, string> = {
  // Exact Hinglish spellings for common ERP & conversational words
  'चालान': 'challan',
  'चलाना': 'chalana',
  'घर': 'ghar',
  'गोदाम': 'godam',
  'दुकान': 'dukaan',
  'ऑफिस': 'office',
  'साइट': 'site',
  'बिल': 'bill',
  'इनवॉइस': 'invoice',
  'एस्टीमेट': 'estimate',
  'कोटेशन': 'quotation',
  'हिसाब': 'hisaab',
  'खाता': 'khata',
  'बैलेंस': 'balance',
  'बाकी': 'baaki',
  'जमा': 'jama',
  'पेमेंट': 'payment',
  'रुपये': 'rupaye',
  'रुपए': 'rupaye',
  'कैश': 'cash',
  'इनवर्ड': 'inward',
  'आउटवर्ड': 'outward',
  'डिस्पैच': 'dispatch',
  'डिलीवरी': 'delivery',
  'पीस': 'piece',
  'माल': 'maal',
  'स्टॉक': 'stock',
  'अवेलेबल': 'available',
  'पैनल': 'panel',
  'प्रोफाइल': 'profile',
  'पट्टी': 'patti',
  'कस्टमर': 'customer',
  'पार्टी': 'party',
  'गाड़ी': 'gaadi',
  'नंबर': 'number',
  'नाम': 'naam',
  'टोटल': 'total',
  'बना': 'bana',
  'बनाओ': 'banao',
  'बनाना': 'banana',
  'बनाया': 'banaya',
  'बनाएं': 'banayein',
  'बनेगा': 'banega',
  'करो': 'karo',
  'करें': 'karein',
  'करना': 'karna',
  'कीजिए': 'kijiye',
  'दिया': 'diya',
  'दिए': 'diye',
  'दो': 'do',
  'देना': 'dena',
  'दीजिए': 'dijiye',
  'लो': 'lo',
  'लेना': 'lena',
  'भेज': 'bhej',
  'भेजा': 'bheja',
  'भेजो': 'bhejo',
  'भेजना': 'bhejna',
  'दिखाओ': 'dikhao',
  'देखो': 'dekho',
  'चेक': 'check',
  'बोलो': 'bolo',
  'बोलिए': 'boliye',
  'बताओ': 'batao',
  'बताइए': 'bataiye',
  'बताएं': 'batayein',
  'डालो': 'daalo',
  'ऐड': 'add',
  'हटाओ': 'hatao',
  'निकालो': 'nikalo',
  'तैयार': 'taiyaar',
  'हो': 'ho',
  'गया': 'gaya',
  'गए': 'gaye',
  'है': 'hai',
  'हैं': 'hain',
  'हूँ': 'hoon',
  'हूं': 'hoon',
  'था': 'tha',
  'थे': 'the',
  'थी': 'thi',
  'में': 'me',
  'मैं': 'main',
  'ने': 'ne',
  'को': 'ko',
  'से': 'se',
  'का': 'ka',
  'के': 'ke',
  'की': 'ki',
  'पर': 'par',
  'पे': 'pe',
  'और': 'aur',
  'या': 'ya',
  'नहीं': 'nahi',
  'नही': 'nahi',
  'हाँ': 'haan',
  'जी': 'ji',
  'क्या': 'kya',
  'कैसे': 'kaise',
  'कौन': 'kaun',
  'कहाँ': 'kahan',
  'कहां': 'kahan',
  'कब': 'kab',
  'क्यों': 'kyun',
  'कितना': 'kitna',
  'कितने': 'kitne',
  'कितनी': 'kitni',
  'बचा': 'bacha',
  'बचे': 'bache',
  'सही': 'sahi',
  'अच्छा': 'accha',
  'ठीक': 'theek',
  'नया': 'naya',
  'नए': 'naye',
  'नई': 'nayi',
  'पुराना': 'purana',
  'पुराने': 'purane',
  'आज': 'aaj',
  'कल': 'kal',
  'अभी': 'abhi',
  'मेरा': 'mera',
  'मेरे': 'mere',
  'मेरी': 'meri',
  'हमारा': 'hamara',
  'हमारे': 'hamare',
  'आपका': 'aapka',
  'आपके': 'aapke',
  'तुम्हारा': 'tumhara',
  'कृपया': 'kripya',
  'नीचे': 'niche',
  'ऊपर': 'upar',
  'डिटेल्स': 'details',
  'वेरीफाई': 'verify',
  'कन्फर्म': 'confirm',
  'नमस्ते': 'namaste',
  'रुपया': 'rupaya',
  'पैसे': 'paise',
  'पैसा': 'paisa',
  'लेजर': 'ledger',
  'लिस्ट': 'list',
  'रिपोर्ट': 'report',
  'एड्रेस': 'address',
  'मोबाइल': 'mobile',
  'फोन': 'phone',
  'डेट': 'date',
  'तारीख': 'tarikh',
  'महीना': 'mahina',
  'महीने': 'mahine',
  'साल': 'saal',
  'हफ्ता': 'hafta',
  'सुबह': 'subah',
  'शाम': 'shaam',
  'दोपहर': 'dopahar',
  'रात': 'raat',
  'परसों': 'parson',
  'बहुत': 'bahut',
  'थोड़ा': 'thoda',
  'ज्यादा': 'zyada',
  'ज़्यादा': 'zyada',
  'कम': 'kam',
  'कुछ': 'kuch',
  'सब': 'sab',
  'सिर्फ': 'sirf',
  'बस': 'bas',
  'तुरंत': 'turant',
  'जल्दी': 'jaldi',
  'लेकिन': 'lekin',
  'मगर': 'magar',
  'क्योंकि': 'kyunki',
  'ताकि': 'taaki',
  'अगर': 'agar',
  'तो': 'toh',
  'भी': 'bhi',
  'ही': 'hi',
  'तक': 'tak',
  'वाला': 'wala',
  'वाले': 'wale',
  'वाली': 'wali',
  'साथ': 'saath',
  'पास': 'paas',
  'बिना': 'bina',
  'अंदर': 'andar',
  'बाहर': 'bahar',
  'आगे': 'aage',
  'पीछे': 'peeche',
  'यहाँ': 'yahan',
  'यहां': 'yahan',
  'वहाँ': 'wahan',
  'वहां': 'wahan',
  'इस': 'is',
  'उस': 'us',
  'इन': 'in',
  'उन': 'un',
  'यह': 'ye',
  'ये': 'ye',
  'वह': 'wo',
  'वो': 'wo',
  'हम': 'hum',
  'तुम': 'tum',
  'आप': 'aap',
  'मुझे': 'mujhe',
  'हमें': 'hamein',
  'आपको': 'aapko',
  'उनको': 'unko',
  'लिया': 'liya',
  'किया': 'kiya',
  'हुआ': 'hua',
  'हुई': 'hui',
  'हुए': 'hue',
  'रहा': 'raha',
  'रही': 'rahi',
  'रहे': 'rahe',
  'जाना': 'jana',
  'आना': 'aana',
  'चाहिए': 'chahiye',
  'सकता': 'sakta',
  'सकते': 'sakte',
  'सकती': 'sakti',
  'होगा': 'hoga',
  'होगी': 'hogi',
  'होंगे': 'honge',
  'मिला': 'mila',
  'मिले': 'mile',
  'मिलेगा': 'milega',
  'प्लीज': 'please',
  'ओके': 'ok',
  'थैंक्यू': 'thank you',
  'सॉरी': 'sorry',
  'चलो': 'chalo',
};

const DEV_INDEPENDENT_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'am', 'अः': 'ah',
  'ऑ': 'o', 'ऍ': 'e',
};

const DEV_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'ळ': 'l',
  // Nukta variants
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f',
};

const DEV_MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ॉ': 'o', 'ॅ': 'e',
};

const DEV_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

function transliterateDevanagariWord(word: string): string {
  if (DEVANAGARI_WORD_MAP[word]) {
    return DEVANAGARI_WORD_MAP[word];
  }

  let out = '';
  const chars = Array.from(word);
  const len = chars.length;

  for (let i = 0; i < len; i++) {
    const ch = chars[i];
    const next = i + 1 < len ? chars[i + 1] : '';

    if (DEV_DIGITS[ch]) {
      out += DEV_DIGITS[ch];
      continue;
    }

    if (ch === '।') {
      out += '.';
      continue;
    }

    // Check 2-char nukta consonant (base + \u093C)
    if (next === '\u093C' && DEV_CONSONANTS[ch + next]) {
      const base = DEV_CONSONANTS[ch + next];
      i++; // consume nukta
      const afterNukta = i + 1 < len ? chars[i + 1] : '';
      if (afterNukta === '्') {
        out += base;
        i++;
      } else if (DEV_MATRAS[afterNukta]) {
        out += base + DEV_MATRAS[afterNukta];
        i++;
      } else {
        const isWordEnd = i === len - 1;
        out += isWordEnd ? base : base + 'a';
      }
      continue;
    }

    if (DEV_INDEPENDENT_VOWELS[ch]) {
      out += DEV_INDEPENDENT_VOWELS[ch];
      continue;
    }

    if (DEV_CONSONANTS[ch]) {
      const base = DEV_CONSONANTS[ch];
      if (next === '्') {
        // Halant suppresses inherent 'a'
        out += base;
        i++;
      } else if (DEV_MATRAS[next]) {
        out += base + DEV_MATRAS[next];
        i++;
      } else if (next === 'ं' || next === 'ँ') {
        out += base + 'n';
        i++;
      } else if (next === 'ः') {
        out += base + 'h';
        i++;
      } else {
        // Schwa deletion at word end (e.g., घर -> ghar, कल -> kal)
        const isWordEnd = i === len - 1;
        out += isWordEnd && len > 1 ? base : base + 'a';
      }
      continue;
    }

    if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
      continue;
    }
    if (ch === 'ः') {
      out += 'h';
      continue;
    }
    if (ch === '्' || ch === '\u093C') {
      continue;
    }
    if (DEV_MATRAS[ch]) {
      out += DEV_MATRAS[ch];
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Converts Devanagari Hindi speech output into phonetic Romanized Hinglish
 * without translating meaning (e.g. "चालान" -> "challan", "घर" -> "ghar").
 */
export function devanagariToHinglish(text: string): string {
  if (!text) return '';
  return text.replace(/[\u0900-\u097F]+/g, (segment) => transliterateDevanagariWord(segment));
}
