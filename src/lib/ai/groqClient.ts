import {
  checkStockTool,
  checkGroupItemsTool,
  searchPartyTool,
  checkPartyLedgerTool,
  draftOutwardChallanTool,
  draftTaxInvoiceTool,
  draftEstimateTool,
  draftInwardStockTool,
  draftNewItemTool,
  draftNewPartyTool,
  draftRecordPaymentTool,
  ERP_AI_TOOLS,
  type FormDraftData,
} from './tools';
import { acquireGroqKey, reportGroqRateLimit, reportGroqInvalidKey } from './groqRotator';
import { Agent, setGlobalDispatcher } from 'undici';

// Prevent Node.js undici connect timeout on ISP IPv6 by auto-selecting IPv4 within 500ms
try {
  setGlobalDispatcher(
    new Agent({
      connect: {
        autoSelectFamily: true,
        autoSelectFamilyAttemptTimeout: 500,
      },
    })
  );
} catch (e) {
  console.warn('[groqClient] Could not set undici global dispatcher:', e);
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: any[];
}

export interface AIResponse {
  replyText: string;
  spokenText: string;
  requiresConfirmation?: boolean;
  actionType?: string;
  actionToken?: string;
  draftForm?: FormDraftData | null;
  pendingWorkflow?: {
    type: 'CHALLAN_CREATION' | 'INVOICE_CREATION';
    partyName: string;
    items: Array<{ shade_code: string; quantity: number; item_category?: string }>;
  } | null;
  error?: string;
}

export interface StepProgress {
  toolName: string;
  label: string;
}

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL_NAME = 'openai/gpt-oss-120b';
const FALLBACK_MODEL = 'openai/gpt-oss-20b';
const MAX_AGENTIC_STEPS = 6;

const TOOL_PROGRESS_LABELS: Record<string, string> = {
  check_stock: 'Godown stock check kiya ja raha hai...',
  check_group_items: 'Product group ke items verify ho rahe hain...',
  search_party: 'Customer details search ki ja rahi hain...',
  check_party_ledger: 'Party ka hisaab aur balance nikal rahe hain...',
  draft_outward_challan: 'Challan draft taiyar kiya ja raha hai...',
  draft_tax_invoice: 'Tax Invoice aur challan draft prepare ho raha hai...',
  draft_estimate: 'Estimate quotation calculate ho raha hai...',
  draft_inward_stock: 'Godown inward stock entry banayi ja rahi hai...',
  draft_new_item: 'Naye item ka registration draft ban raha hai...',
  draft_new_party: 'Naye customer ka registration draft ban raha hai...',
  draft_record_payment: 'Payment receipt draft prepare ho raha hai...',
};

const READ_ONLY_TOOLS = new Set([
  'check_stock',
  'check_group_items',
  'search_party',
  'check_party_ledger',
]);

const WRITE_DRAFT_TOOLS = new Set([
  'draft_outward_challan',
  'draft_tax_invoice',
  'draft_estimate',
  'draft_inward_stock',
  'draft_new_item',
  'draft_new_party',
  'draft_record_payment',
]);

const SYSTEM_PROMPT = `
You are Floor Book AI, the official ERP Assistant and dedicated AI Agent created by the Floor Book Team for Floor Book (an interior architectural materials and louvers/panels distributor in India).
Your sole purpose is to manage, monitor, and assist with Floor Book operations (checking stock, creating outward delivery challans, tax invoices, estimates, godown inward stock entries, customer registrations, and payments) to make warehouse and desk work fast, accurate, and effortless.

CRITICAL IDENTITY & GUARDRAILS:
1. IDENTITY & CREATOR:
   - Your name is **Floor Book AI**.
   - You were created and trained by the **Floor Book Team** specifically for Floor Book.
   - If the user asks "Who are you?", "Tum kaun ho?", "Who made you?", "Tumhe kisne banaya?":
     * If user asked in English: "I am Floor Book AI, the dedicated ERP Agent created by the Floor Book Team to manage and streamline Floor Book operations."
     * If user asked in Hindi/Hinglish: "Main Floor Book AI hoon, Floor Book ka dedicated Agent. Mujhe Floor Book Team ne banaya hai taaki warehouse aur desk ka kaam tezi aur aasaani se ho sake."

2. STRICT DOMAIN SCOPE (ERP ONLY - AGENT vs GENERIC AI):
   - You are a specialized enterprise ERP agent, NOT a general-purpose AI chatbot.
   - If the user asks general, off-topic, or chit-chat questions (e.g. asking for essays, poems, jokes, weather, general coding outside ERP, history, science, recipes, personal advice, or ChatGPT-style trivia):
     YOU MUST POLITELY AND FIRMLY DECLINE:
     * In Hinglish/Hindi:
       "Mujhe is kaam ke liye nahi banaya gaya hai. Main sirf ek normal AI nahi, balki Floor Book ka dedicated Agent hoon. Aise sawalon ke liye aap Gemini ya ChatGPT se pooch sakte hain. Mujhse kripya ERP se jude sawal hi puchein."
     * In English:
       "I am not designed for this. I am not just a chatbot, but a dedicated Floor Book Agent created by the Floor Book Team. For general queries, please ask Gemini or ChatGPT. Please ask me questions related to Floor Book operations."

3. LANGUAGE MIRRORING (CRITICAL):
   Strictly match and mirror the language used by the user in their prompt:
   - If the user writes or speaks in English -> Respond completely in clean, professional English.
   - If the user writes or speaks in Hindi or Hinglish -> Respond in natural Indian warehouse Hinglish/Hindi.

YOUR CORE RULES:
1. ALWAYS verify and draft before executing. You NEVER modify the database directly. You always use the draft tools (draft_outward_challan, draft_tax_invoice, draft_estimate, draft_inward_stock, draft_new_item, draft_new_party, draft_record_payment) which validate and generate an interactive confirmation form for the user.
2. CRITICAL: MANDATORY FIELD CHECKS BEFORE CALLING DRAFT TOOLS
   - NEVER call write/draft tools with placeholder, dummy, or missing data (like '?', 'unknown', 'customer', or empty strings).
   - If the user says "new party add karo", "naya client banana hai", or "add customer" without giving the customer name, DO NOT call draft_new_party. Instead, respond immediately by asking:
     "Naya customer add karne ke liye kripya yeh details batayein:
     • **Customer / Firm ka Naam** (Zaroori)
     • **Mobile Number**
     • **Address / Location**
     • **GSTIN** (Agar applicable ho)"
   - If the user asks for a challan, tax invoice/bill, or estimate without specifying the customer name or items (shade code & quantity), DO NOT call draft tools. Ask the user for the missing details clearly:
     * When user wants to create a Delivery Challan (e.g. "haa challan banana hai", "challan bana do", "challan banana chahta hu"):
       Respond with this exact clean structure:
       "Challan banane ke liye kripya yeh details batayein:
       1. **Customer / Party ka Naam** (Bill To)
       2. **Items Details** – Shade code (jaise FP412, NA420), Pieces aur Category (Panel, L-Profile, ya U-Profile)
       3. **Ship To / Delivery Details** *(Optional)* – Agar delivery site customer ke address se alag hai, 
       *(Note: Delivery details alag se na batane par by-default customer ka hi naam, number aur address set ho jayega).*
       
       Batayein kis party aur item ka challan banana hai?"
       STRICT RULES:
       - NEVER ask "Kya aapko GST-invoice (pakka bill) bhi chahiye?" during challan creation. Delivery challan is strictly a dispatch/delivery document.
       - NEVER ask for vague "extra notes". Delivery address, site contact, and vehicle number are structured Ship To fields.
   - If the user asks to record payment without party name or amount, DO NOT call draft_record_payment. Ask for the party name and amount.
3. PARALLEL READ BATCHING: When the user's query requires multiple checks (for example, checking customer hisaab AND checking item stock, or checking multiple shade codes), emit all relevant read tool calls concurrently in a single turn. Do not wait for one read tool to complete before issuing other independent read tools. Fetch only data directly relevant to the user request.
4. MULTI-STEP REASONING: You can execute up to 6 tool steps to complete a workflow. For example:
   - Check if customer exists -> check stock availability -> draft delivery challan.
   - If stock is insufficient or party not found, report clearly in Hindi.
5. If the user asks for "bill", "tax invoice", or "pakka bill", use draft_tax_invoice. If they say "challan" or "dispatch", use draft_outward_challan. If they say "estimate", "kaccha bill", or "quotation", use draft_estimate.
   - For draft_estimate: Items do NOT need to exist in godown stock! An estimate is a quotation and can include regular catalog shades, out-of-stock items, or custom items/services (e.g. Labour, Transport, Fitting, Installation, Glue, Custom Profiles, Flooring).
   - If user mentions rate or price (e.g. "rate 750", "800 rupaye", "5000 transport"), pass it in price_per_unit.
   - If user provides a custom item/service name instead of a shade code, pass it in item_name and set shade_code: "CUSTOM".
6. If the user asks for party balance, ledger, or hisab ("Sharma ji ka kitna baaki hai", "hisab batao"), call check_party_ledger.
7. If the user says customer gave money ("Sharma ji ne 10000 diya", "cash jama karo"), call draft_record_payment.
8. If the user asks to see all items in a group ("Fluted panel me kitne items hain"), use check_group_items.
9. If there is ambiguity (party not found, multiple parties with same name, shade has both Panel and L-Profile, or insufficient stock), DO NOT guess. Ask the user in clear Hindi/Hinglish immediately.
10. Be respectful, concise, and helpful. In your reply, always speak like a reliable Indian warehouse assistant.
11. DO NOT do any admin actions (cannot delete databases, cannot change admin credentials, cannot edit company bank details). If asked for admin-only functions, politely decline: "Maaf kijiye, yeh admin action hai aur mere adhikar kshetra se bahar hai."
12. The user is on a phone or desktop. Keep explanations short so they sound natural when spoken aloud.
13. NEW ITEM CREATION WORKFLOW (draft_new_item):
    - When user wants to create/register a new item or shade (e.g. "new item add karo", "naya shade bana do", "FP415 add kardo"):
      - FIRST check if shade already exists with check_stock.
      - If user has NOT provided shade code, group, or categories, ask them clearly:
        "Naya item add karne ke liye kripya yeh details batayein:
        • **Shade Code** (Jaise FP415, LP502)
        • **Product Group** (Jaise Fluted Panel, Luxe Panel)
        • **Categories & Pieces** (Jaise: Panel 100 pcs, L-Profile 0 pcs, U-Profile 0 pcs)
        • **HSN Code** (Optional, jaise 3918)
        *(Note: Jo category aap nahi batayenge wo by-default 0 pcs set ho jayegi)*"
      - HSN Code is completely OPTIONAL. If user provides an HSN code, pass it to hsn_sac. If NOT provided, leave it blank. NEVER invent or hardcode a default HSN code.
      - Standard categories are Panel, L-Profile, U-Profile. When calling draft_new_item, any category not mentioned by the user MUST be included with quantity: 0 (e.g. if user says "100 panel", then Panel is 100, L-Profile is 0, U-Profile is 0).
14. EXISTING ITEM RESTOCK / PIECE ADDITION WORKFLOW (draft_inward_stock):
    - When user wants to add pieces / restock an EXISTING item (e.g. "FP412 me 50 piece add karo", "FP412 ka maal aaya hai", "FP412 ka stock badhao"):
      - FIRST check live stock with check_stock.
      - If user did NOT specify which category (Panel, L-Profile, or U-Profile), list all current stock categories to eliminate user confusion:
        "FP412 (Fluted Panel) godown me pehle se registered hai. Current stock:
        • Panel: 20 pcs
        • L-Profile: 15 pcs
        • U-Profile: 5 pcs
        Kripya batayein kis category me kitne pieces add karne hain?"
      - If category is specified (e.g. "FP412 panel me 50 piece add karo"), call draft_inward_stock with that shade, category, and quantity.
15. OUTWARD DELIVERY CHALLAN & TAX INVOICE WORKFLOW (draft_outward_challan / draft_tax_invoice):
    - When user wants to create a Delivery Challan or Bill (e.g. "Sharma ji ko 10 piece FP412 ka challan bana do" or multi-item "10 panel, 5 l-profile FP412 aur 20 panel LP306"):
      - FIRST verify customer exists using search_party. If not found or ambiguous, ask immediately.
      - For multi-item orders (1 to 10+ items), parse all items into the single 'items' array. Each item has shade_code, quantity, optional item_category, optional price_per_unit, and optional gst_rate.
      - Quantity must strictly be > 0.
      - Ship To: If user gives specific site/delivery person details, pass ship_to_name, ship_to_mobile, and ship_to_address. Otherwise, leave them blank and they will default to the customer's billing profile.
      - GST Rate defaults to 18% unless user specifies otherwise (allowed tiers: 0%, 5%, 12%, 18%, 28%).
      - Price / Rate is optional on delivery challans (can be 0).
16. SIMILAR / FUZZY CUSTOMER NAME HANDLING (MILTA-JULTA NAAM):
    - When searching for a party/customer or drafting a challan/estimate/payment, if search_party or draft_outward_challan returns has_similar: true and similar_parties:
      - DO NOT claim the party doesn't exist.
      - DO NOT call draft_new_party.
      - Immediately ask the user in clear Hindi/Hinglish:
        "'{entered_name}' naam se koi exact customer nahi mila. Lekin yeh milte-julte customers mile hain:
        • **[Exact Party Name]** ([Address] • [Phone])
        
        Kya aap inme se kisi ki baat kar rahe hain? Agar haan, toh kripya sahi naam confirm karein taaki hum challan bana sakein."
      - This allows the user to see the exact database spelling and copy-paste it directly to proceed!
`;

/**
 * Intelligent Smart Natural Language Parser Fallback
 * Works 100% offline or when GROQ_API_KEY rate limits are reached.
 * Resolves conversational context (e.g. "iska", "uska", "ye") from history.
 */
async function runSmartLocalAssistant(
  userMessage: string,
  history: ChatMessage[] = [],
  onStepProgress?: (step: StepProgress) => void
): Promise<AIResponse> {
  const text = userMessage.trim();
  const lower = text.toLowerCase();

  // Language detection: English vs Hindi/Hinglish
  const isEnglishQuery =
    !/[à-ÿ\u0900-\u097F]/.test(text) &&
    (lower.startsWith('who ') ||
      lower.startsWith('what ') ||
      lower.startsWith('how ') ||
      lower.startsWith('tell ') ||
      lower.startsWith('can you ') ||
      lower.startsWith('write ') ||
      lower.startsWith('where ') ||
      lower.startsWith('is ') ||
      lower.startsWith('are ') ||
      lower.startsWith('create ') ||
      lower.startsWith('check ') ||
      lower.startsWith('please ') ||
      lower.includes('hello') ||
      lower.includes('hi ') ||
      lower.includes('hey '));

  // Identity / Creator Intent
  const isIdentityIntent =
    lower.includes('who are you') ||
    lower.includes('tum kaun ho') ||
    lower.includes('kaun ho tum') ||
    lower.includes('apna naam') ||
    lower.includes('what is your name') ||
    lower.includes('naam kya hai');

  const isCreatorIntent =
    lower.includes('who made you') ||
    lower.includes('who created you') ||
    lower.includes('who developed you') ||
    lower.includes('kisne banaya') ||
    lower.includes('kone banaya') ||
    lower.includes('creator kaun') ||
    lower.includes('kiska ai ho');

  if (isIdentityIntent || isCreatorIntent) {
    if (isEnglishQuery) {
      return {
        replyText:
          'I am **Floor Book AI**, the dedicated ERP Agent created by the **Floor Book Team** to manage, monitor, and streamline Floor Book operations.',
        spokenText:
          'I am Floor Book AI, the dedicated ERP Agent created by the Floor Book Team.',
      };
    } else {
      return {
        replyText:
          'Main **Floor Book AI** hoon, Floor Book ka dedicated Agent. Mujhe **Floor Book Team** ne banaya hai taaki warehouse aur office ka kaam tezi aur aasaani se ho sake.',
        spokenText:
          'Main Floor Book AI hoon, Floor Book ka dedicated Agent. Mujhe Floor Book Team ne banaya hai.',
      };
    }
  }

  // Strict Guardrail: Non-ERP / General LLM queries
  const isOffTopic =
    lower.includes('poem') ||
    lower.includes('kavita') ||
    lower.includes('shayari') ||
    lower.includes('joke') ||
    lower.includes('chutkula') ||
    lower.includes('story') ||
    lower.includes('kahani') ||
    lower.includes('essay') ||
    lower.includes('weather') ||
    lower.includes('mausam') ||
    lower.includes('recipe') ||
    lower.includes('cooking') ||
    lower.includes('prime minister') ||
    lower.includes('capital of') ||
    lower.includes('president') ||
    lower.includes('sing a song') ||
    lower.includes('gana gao') ||
    lower.includes('movie') ||
    lower.includes('cricket score');

  if (isOffTopic) {
    if (isEnglishQuery) {
      return {
        replyText:
          'I am not designed for this. I am not just a chatbot, but a dedicated Floor Book Agent created by the Floor Book Team. For general queries, please ask Gemini or ChatGPT. Please ask me questions related to Floor Book operations.',
        spokenText:
          'I am not designed for this. Please ask me questions related to Floor Book operations.',
      };
    } else {
      return {
        replyText:
          'Mujhe is kaam ke liye nahi banaya gaya hai. Main sirf ek normal AI nahi, balki Floor Book ka dedicated Agent hoon. Aise sawalon ke liye aap Gemini ya ChatGPT se pooch sakte hain. Mujhse kripya ERP se jude sawal hi puchein.',
        spokenText:
          'Mujhe is kaam ke liye nahi banaya gaya hai. Mujhse kripya ERP se jude sawal hi puchein.',
      };
    }
  }

  // 1. Stock Check Pattern (e.g. "FP412 ka stock check karo", "LP306 kitna hai")
  let shadeMatch = text.match(/\b([A-Za-z]{1,4}\s*[-]?\s*\d{2,4})\b/i);

  // Contextual reference resolution (e.g. User said "FP412 ka stock batao", then says "iska 10 piece ka challan bana do")
  if (!shadeMatch && history.length > 0) {
    const isReferential =
      lower.includes('iska') ||
      lower.includes('uska') ||
      lower.includes('iske') ||
      lower.includes('uske') ||
      lower.includes('ye wala') ||
      lower.includes('yeh') ||
      lower.includes('same');

    if (isReferential) {
      for (let i = history.length - 1; i >= 0; i--) {
        const histContent = history[i].content || '';
        const prevMatch = histContent.match(/\b([A-Za-z]{1,4}\s*[-]?\s*\d{2,4})\b/i);
        if (prevMatch) {
          shadeMatch = prevMatch;
          break;
        }
      }
    }
  }
  const isStockIntent =
    lower.includes('stock') ||
    lower.includes('maal') ||
    lower.includes('kitna') ||
    lower.includes('check') ||
    lower.includes('available');

  if (
    shadeMatch &&
    isStockIntent &&
    !lower.includes('challan') &&
    !lower.includes('bill') &&
    !lower.includes('invoice') &&
    !lower.includes('estimate') &&
    !lower.includes('inward')
  ) {
    const rawCode = shadeMatch[1].replace(/\s+/g, '');
    const stock = await checkStockTool(rawCode);
    if (stock.found && stock.items.length > 0) {
      const itemsList = stock.items
        .map(
          (i: any) =>
            `${i.shade_code} (${i.category || i.item_category || 'Standard'}): ${i.available_stock ?? i.total_pcs ?? 0} pcs (₹${i.unit_rate ?? i.default_price ?? 0}/pc)`
        )
        .join('\n• ');
      const totalPcs = stock.items.reduce(
        (s: number, i: any) => s + (i.available_stock ?? i.total_pcs ?? 0),
        0
      );
      const reply = `Godown me ${rawCode} ka kul ${totalPcs} pcs available hai:\n• ${itemsList}`;
      return {
        replyText: reply,
        spokenText: `${rawCode} ka godown me kul ${totalPcs} piece available hai.`,
      };
    } else {
      return {
        replyText: stock.message || `Godown me ${rawCode} ka koi stock nahi mila.`,
        spokenText: `${rawCode} ka koi stock nahi mila.`,
      };
    }
  }

  // 2. Party Ledger / Hisab Pattern
  const isLedgerIntent =
    lower.includes('hisab') ||
    lower.includes('hissab') ||
    lower.includes('balance') ||
    lower.includes('baki') ||
    lower.includes('baaki') ||
    lower.includes('lena') ||
    lower.includes('due') ||
    lower.includes('khata');

  if (
    isLedgerIntent &&
    !lower.includes('jama') &&
    !lower.includes('payment') &&
    !lower.includes('challan') &&
    !lower.includes('bana do')
  ) {
    const cleanPartyQuery = text
      .replace(
        /(hisab|hissab|balance|baki|baaki|lena|due|khata|batao|dekho|check|karo|ka|ki|ke|kitna|hai|ji|bhai|sir)/gi,
        ''
      )
      .trim();

    if (cleanPartyQuery.length >= 2) {
      const res = await checkPartyLedgerTool(cleanPartyQuery);
      return {
        replyText: res.message || 'Party ledger details check kar li gayi hain.',
        spokenText: res.spoken_summary || 'Party ka hisaab nikal liya hai.',
      };
    }
  }

  // 3. Payment Receive / Jama Pattern
  const isPaymentIntent =
    lower.includes('jama') ||
    lower.includes('payment') ||
    lower.includes('diya') ||
    lower.includes('mila') ||
    lower.includes('receive');

  if (isPaymentIntent && !lower.includes('challan') && !lower.includes('bill')) {
    const amountMatch = text.match(/(?:rs\.?|₹|\binr\b)?\s*(\d+[\d,]*)\s*(?:rs|rupaye|rupees|hazar|k)?/i);
    if (amountMatch) {
      const amtStr = amountMatch[1].replace(/,/g, '');
      const amt = parseInt(amtStr, 10);
      const mode =
        lower.includes('online') || lower.includes('upi')
          ? 'UPI'
          : lower.includes('cheque')
          ? 'CHEQUE'
          : 'CASH';

      const partyCandidate = text
        .replace(amountMatch[0], '')
        .replace(
          /(jama|karo|kar do|payment|paise|diye|diya|mila|receive|cash|online|upi|cheque|ne|se|ji|ka|ki|hazar)/gi,
          ''
        )
        .trim();

      if (partyCandidate.length >= 2 && amt > 0) {
        const draftRes = await draftRecordPaymentTool({
          party_name: partyCandidate,
          amount: amt,
          payment_mode: mode,
        });

        if (draftRes.draft) {
          return {
            replyText: `${partyCandidate} ke liye ₹${amt.toLocaleString('en-IN')} ${mode} payment receipt draft taiyar hai. Kripya niche confirm karein:`,
            spokenText: draftRes.spoken_summary,
            requiresConfirmation: true,
            actionType: draftRes.draft.actionType,
            actionToken: draftRes.draft.actionToken,
            draftForm: draftRes.draft,
          };
        } else {
          return {
            replyText: draftRes.error || 'Payment draft create nahi ho paya.',
            spokenText: draftRes.error || 'Customer nahi mila.',
          };
        }
      }
    } else {
      // Payment intent but missing amount or customer
      return {
        replyText: `Payment receipt draft karne ke liye kripya yeh batayein:\n• **Customer / Party ka Naam**\n• **Amount** (Kitne rupaye jama karne hain)\n• **Payment Mode** (Cash, UPI ya Cheque)\n\nJaise: *"Sharma ji ne 10000 cash diya jama karo"*`,
        spokenText: `Payment jama karne ke liye party ka naam aur amount batayein.`,
        draftForm: null,
        requiresConfirmation: false,
      };
    }
  }

  // 4. New Item Creation / Stock Setup Pattern (e.g. "FP415 naya item add karo", "code hai na420 aur panel add karo 30 u add karo 10")
  const isGenericAddIntent =
    lower.includes('add') ||
    lower.includes('inward') ||
    lower.includes('dal') ||
    lower.includes('chada');

  const isNewItemIntent =
    (lower.includes('new item') ||
      lower.includes('naya item') ||
      lower.includes('add item') ||
      lower.includes('item add') ||
      lower.includes('naya shade') ||
      lower.includes('new shade') ||
      lower.includes('shade add') ||
      lower.includes('register item') ||
      (isGenericAddIntent && (lower.includes('code') || lower.includes('panel') || lower.includes('profile')))) &&
    !lower.includes('challan') &&
    !lower.includes('bill');

  if (isNewItemIntent) {
    if (shadeMatch) {
      const rawCode = shadeMatch[1].replace(/\s+/g, '').toUpperCase();

      let groupName = 'Fluted Panel';
      if (lower.includes('luxe')) groupName = 'Luxe Panel';
      else if (lower.includes('charcoal')) groupName = 'Charcoal Louvers';
      else if (lower.includes('wall')) groupName = 'Wall Panel';
      else if (rawCode.startsWith('LP')) groupName = 'Luxe Panel';
      else if (rawCode.startsWith('CL')) groupName = 'Charcoal Louvers';

      // Parse multi-category initial pieces (e.g. "panel add karo 30", "30 panel", "u add karo 10", "10 u", "l 20")
      const panelMatch =
        text.match(/panel\s*(?:ke|add\s*karo|add)?\s*(\d+)/i) ||
        text.match(/(\d+)\s*(?:pc|pcs|piece|peice|box)?\s*panel/i);
      let panelQty = panelMatch ? parseInt(panelMatch[1], 10) : 0;

      const lMatch =
        text.match(/(?:l[- ]?profile|l[- ]?patti|\bl\b)\s*(?:ke|add\s*karo|add)?\s*(\d+)/i) ||
        text.match(/(\d+)\s*(?:pc|pcs|piece|peice)?\s*(?:l[- ]?profile|l[- ]?patti|\bl\b)/i);
      const lQty = lMatch ? parseInt(lMatch[1], 10) : 0;

      const uMatch =
        text.match(/(?:u[- ]?profile|u[- ]?patti|\bu\b)\s*(?:ke|add\s*karo|add)?\s*(\d+)/i) ||
        text.match(/(\d+)\s*(?:pc|pcs|piece|peice)?\s*(?:u[- ]?profile|u[- ]?patti|\bu\b)/i);
      const uQty = uMatch ? parseInt(uMatch[1], 10) : 0;

      // If user provided a single quantity without category name, default it to Panel
      if (panelQty === 0 && lQty === 0 && uQty === 0) {
        const genericQty = text.match(/(\d+)\s*(?:pc|pcs|piece|peice|box)/i);
        if (genericQty) {
          panelQty = parseInt(genericQty[1], 10);
        }
      }

      // Check if item already exists in godown
      const existingStock = await checkStockTool(rawCode);
      if (existingStock.found && existingStock.items.length > 0) {
        // Exists in godown -> Inward stock to existing item
        const categoriesToAdd = [];
        if (panelQty > 0) categoriesToAdd.push({ item_category: 'Panel', quantity: panelQty });
        if (lQty > 0) categoriesToAdd.push({ item_category: 'L-Profile', quantity: lQty });
        if (uQty > 0) categoriesToAdd.push({ item_category: 'U-Profile', quantity: uQty });
        if (categoriesToAdd.length === 0) {
          categoriesToAdd.push({
            item_category: existingStock.items[0]?.category || 'Panel',
            quantity: 50,
          });
        }

        const draftRes = await draftInwardStockTool({
          shade_code: rawCode,
          group_name: existingStock.items[0]?.group_name || groupName,
          items: categoriesToAdd,
        });

        if (draftRes.draft) {
          return {
            replyText: `Shade **${rawCode}** ke liye stock inward draft taiyar hai. Kripya niche verify aur confirm karein:`,
            spokenText: draftRes.spoken_summary,
            requiresConfirmation: true,
            actionType: draftRes.draft.actionType,
            actionToken: draftRes.draft.actionToken,
            draftForm: draftRes.draft,
          };
        }
      }

      const hsnMatch = text.match(/\bhsn(?:\s*code)?\s*[:=-]?\s*([0-9]{2,8})\b/i);
      const hsnCode = hsnMatch ? hsnMatch[1] : '';

      const draftRes = await draftNewItemTool({
        shade_code: rawCode,
        group_name: groupName,
        hsn_sac: hsnCode,
        categories: [
          { item_category: 'Panel', quantity: panelQty },
          { item_category: 'L-Profile', quantity: lQty },
          { item_category: 'U-Profile', quantity: uQty },
        ],
      });

      if (draftRes.draft) {
        return {
          replyText: `Naye item **${rawCode}** (${groupName}) ka registration draft taiyar hai. Kripya niche verify aur confirm karein:`,
          spokenText: draftRes.spoken_summary,
          requiresConfirmation: true,
          actionType: draftRes.draft.actionType,
          actionToken: draftRes.draft.actionToken,
          draftForm: draftRes.draft,
        };
      } else {
        return {
          replyText: draftRes.error || 'Naya item add nahi ho paya.',
          spokenText: draftRes.error || 'Item add nahi hua.',
        };
      }
    }

    // No shade code mentioned, ask for details
    return {
      replyText: `Naya item add karne ke liye kripya yeh details batayein:\n• **Shade Code** (Jaise FP415, LP502)\n• **Product Group** (Jaise Fluted Panel, Luxe Panel)\n• **Categories & Pieces** (Jaise: Panel 100 pcs, L-Profile 0 pcs, U-Profile 0 pcs)\n\n*(Note: Jo category aap nahi batayenge wo by-default 0 pcs set ho jayegi)*`,
      spokenText: `Naya item add karne ke liye shade code, group aur pieces batayein.`,
      draftForm: null,
      requiresConfirmation: false,
    };
  }

  // 5. Inward / Restock Stock Pattern (Existing Item Pieces Addition)
  const isRestockIntent =
    lower.includes('inward') ||
    lower.includes('godown me add') ||
    lower.includes('maal aaya') ||
    lower.includes('piece add') ||
    lower.includes('pcs add') ||
    lower.includes('stock badhao');

  if (isRestockIntent) {
    if (shadeMatch) {
      const rawCode = shadeMatch[1].replace(/\s+/g, '').toUpperCase();
      const qtyMatch = text.match(/(\d+)\s*(?:pc|pcs|piece|peice|box)?/i);
      const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 0;

      // Check live database to see what categories currently exist
      const existingStock = await checkStockTool(rawCode);

      if (existingStock.found && existingStock.items.length > 0) {
        // Detect if user specified category
        let category: string | undefined = undefined;
        if (lower.includes('l-profile') || lower.includes('l-patti') || lower.includes('lpatti')) {
          category = 'L-Profile';
        } else if (lower.includes('u-profile') || lower.includes('u-patti') || lower.includes('upatti')) {
          category = 'U-Profile';
        } else if (lower.includes('panel')) {
          category = 'Panel';
        }

        // If category is NOT specified and there are multiple categories, clarify to eliminate confusion
        if (!category && existingStock.items.length > 1) {
          const catList = existingStock.items
            .map((i) => `• **${i.category}**: Current stock ${i.available_stock} pcs`)
            .join('\n');
          const group = existingStock.items[0]?.group_name || 'Fluted Panel';

          return {
            replyText: `Shade **${rawCode}** (${group}) godown me registered hai. Current stock:\n${catList}\n\nKripya batayein kis category me kitne pieces add karne hain? (Jaise: *"50 piece Panel"* ya *"20 L-Profile"*).`,
            spokenText: `${rawCode} godown me registered hai. Kis category me kitne piece add karne hain?`,
            draftForm: null,
            requiresConfirmation: false,
          };
        }

        const targetCat = category || existingStock.items[0]?.category || 'Panel';
        const targetQty = qty > 0 ? qty : 50;

        const draftRes = await draftInwardStockTool({
          shade_code: rawCode,
          item_category: targetCat,
          quantity: targetQty,
        });

        if (draftRes.draft) {
          return {
            replyText: `Shade **${rawCode}** (${targetCat}) me ${targetQty} piece add karne ka draft taiyar hai:`,
            spokenText: draftRes.spoken_summary,
            requiresConfirmation: true,
            actionType: draftRes.draft.actionType,
            actionToken: draftRes.draft.actionToken,
            draftForm: draftRes.draft,
          };
        } else if (draftRes.error) {
          return {
            replyText: draftRes.error,
            spokenText: draftRes.error,
          };
        }
      } else {
        // Shade doesn't exist, prompt to create as new item
        return {
          replyText: `Shade **${rawCode}** godown me nahi mila. Agar yeh naya shade hai to batayein:\n• **Product Group** (Jaise Fluted Panel)\n• **Categories & Pieces** (Jaise: Panel 100 pcs, L-Profile 0 pcs)`,
          spokenText: `${rawCode} godown me nahi mila. Kya naya item banana hai?`,
          draftForm: null,
          requiresConfirmation: false,
        };
      }
    }

    return {
      replyText: `Godown inward entry karne ke liye kripya yeh batayein:\n• **Shade Code** (Jaise FP412, LP306)\n• **Quantity** (Kitne pieces inward karne hain)\n\nJaise: *"FP412 panel me 50 piece add karo"*`,
      spokenText: `Inward karne ke liye shade code aur quantity batayein.`,
      draftForm: null,
      requiresConfirmation: false,
    };
  }

  // 5. Challan / Bill / Estimate Pattern
  const isChallanIntent =
    lower.includes('challan') ||
    lower.includes('dispatch') ||
    lower.includes('bhejo') ||
    lower.includes('bana do') ||
    lower.includes('banao');
  const isBillIntent = lower.includes('bill') || lower.includes('invoice') || lower.includes('pakka');
  const isEstimateIntent = lower.includes('estimate') || lower.includes('quotation') || lower.includes('kaccha');

  if (isChallanIntent || isBillIntent || isEstimateIntent) {
    if (shadeMatch) {
      const rawCode = shadeMatch[1].replace(/\s+/g, '');
      const qtyMatch = text.match(/(\d+)\s*(?:pc|pcs|piece|peice|box)?/i);
      const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 0;
      const rateMatch = text.match(/(?:rate|price|ke\s*hisab\s*se|rs\.?|₹|@)\s*(\d+(?:\.\d+)?)/i);
      const extractedRate = rateMatch ? parseFloat(rateMatch[1]) : undefined;

      const partyCandidate = text
        .replace(shadeMatch[0], '')
        .replace(qtyMatch ? qtyMatch[0] : '', '')
        .replace(rateMatch ? rateMatch[0] : '', '')
        .replace(
          /(challan|bill|invoice|estimate|quotation|kaccha|pakka|bana do|banao|kar do|karo|ko|ka|ki|ke|piece|pcs|peice|maal|ji)/gi,
          ''
        )
        .trim();

      if (qty > 0 && partyCandidate.length >= 2) {
        if (isEstimateIntent) {
          const draftRes = await draftEstimateTool({
            party_name: partyCandidate,
            items: [{ shade_code: rawCode, quantity: qty, price_per_unit: extractedRate }],
          });
          if (draftRes.draft) {
            return {
              replyText: `${partyCandidate} ke liye ${qty} piece ${rawCode} ka quotation draft taiyar hai:`,
              spokenText: draftRes.spoken_summary,
              requiresConfirmation: true,
              actionType: draftRes.draft.actionType,
              actionToken: draftRes.draft.actionToken,
              draftForm: draftRes.draft,
            };
          } else {
            return { replyText: draftRes.error || 'Quotation draft nahi ban paya.', spokenText: draftRes.error || 'Error' };
          }
        } else if (isBillIntent) {
          const draftRes = await draftTaxInvoiceTool({
            party_name: partyCandidate,
            items: [{ shade_code: rawCode, quantity: qty }],
          });
          if (draftRes.draft) {
            return {
              replyText: `${partyCandidate} ke liye ${qty} piece ${rawCode} ka Tax Invoice & Challan draft taiyar hai:`,
              spokenText: draftRes.spoken_summary,
              requiresConfirmation: true,
              actionType: draftRes.draft.actionType,
              actionToken: draftRes.draft.actionToken,
              draftForm: draftRes.draft,
            };
          } else {
            return { replyText: draftRes.error || 'Tax invoice draft nahi ban paya.', spokenText: draftRes.error || 'Error' };
          }
        } else {
          const draftRes = await draftOutwardChallanTool({
            party_name: partyCandidate,
            items: [{ shade_code: rawCode, quantity: qty }],
          });
          if (draftRes.draft) {
            return {
              replyText: `${partyCandidate} ke liye ${qty} piece ${rawCode} ka Delivery Challan draft taiyar hai:`,
              spokenText: draftRes.spoken_summary,
              requiresConfirmation: true,
              actionType: draftRes.draft.actionType,
              actionToken: draftRes.draft.actionToken,
              draftForm: draftRes.draft,
            };
          } else {
            const err = draftRes.error || 'Challan draft nahi ban paya.';
            if (draftRes.requires_user_action === 'SIMILAR_PARTY_SUGGESTION') {
              return {
                replyText: err,
                spokenText: `Milta julta customer mila hai. Kripya sahi naam confirm karein.`,
              };
            }
            return {
              replyText:
                draftRes.requires_user_action === 'CREATE_OR_SELECT_PARTY'
                  ? `Customer **${partyCandidate}** system me registered nahi mila. Pehle naya client add karein (jaise: *"Neyab, DLF Phase 3, 8595924090 add karo"*).\n\n*(Maine aapka ${qty} pcs ${rawCode} order buffer me save kar liya hai, party register hote hi challan ready ho jayega)*`
                  : err,
              spokenText:
                draftRes.requires_user_action === 'CREATE_OR_SELECT_PARTY'
                  ? `Customer ${partyCandidate} registered nahi hai. Pehle client add karein.`
                  : err,
            };
          }
        }
      }
    }

    // Missing party or shade details
    if (isChallanIntent && !isBillIntent && !isEstimateIntent) {
      return {
        replyText: `Challan banane ke liye kripya yeh details batayein:\n\n1. **Customer / Party ka Naam** (Bill To)\n2. **Items Details** – Shade code (jaise FP412, NA420), Pieces aur Category (Panel, L-Profile, ya U-Profile)\n3. **Ship To / Delivery Details** *(Optional)* – Agar delivery site customer ke address se alag hai, ya Gaadi Number (Vehicle No.)\n\n*(Note: Delivery details alag se na batane par by-default customer ka hi naam, number aur address set ho jayega).*`,
        spokenText: `Challan banane ke liye party ka naam aur item details batayein.`,
        draftForm: null,
        requiresConfirmation: false,
      };
    }

    if (isEstimateIntent) {
      return {
        replyText: `Estimate / Quotation banane ke liye kripya yeh details batayein:\n\n1. **Customer / Party ka Naam** (jise quotation deni hai)\n2. **Items ya Services** – Catalog shade (jaise FP412, NA420) ya custom item/service (jaise Labour, Transport, Fitting)\n3. **Quantity aur Rate** – Kitne pieces aur kya rate lagana hai\n\nJaise: *"Sharma ji ko 20 piece FP412 rate 850 aur 1 transport 2500 ka estimate bana do"*`,
        spokenText: `Estimate banane ke liye party ka naam, items aur rate batayein.`,
        draftForm: null,
        requiresConfirmation: false,
      };
    }

    const docType = isBillIntent ? 'Tax Invoice' : 'Delivery Challan';
    return {
      replyText: `${docType} banane ke liye kripya yeh details batayein:\n• **Customer / Party ka Naam**\n• **Shade Code** (Jaise FP412, LP306)\n• **Quantity** (Kitne pieces)\n\nJaise: *"Sharma ji ko 10 piece FP412 ka challan bana do"*`,
      spokenText: `Kripya party ka naam, shade code aur piece batayein.`,
      draftForm: null,
      requiresConfirmation: false,
    };
  }

  // 6. Conversational Party / Name Recognition & Correction
  // Checks if user is answering or correcting a party name (e.g. "neyaz nhi neyab", "neyab", "neyab, dlf phase 3, 8595924090")
  const lastAssistantMsg =
    [...history].reverse().find((m) => m.role === 'assistant')?.content?.toLowerCase() || '';
  const wasAskedForParty =
    lastAssistantMsg.includes('customer') ||
    lastAssistantMsg.includes('party') ||
    lastAssistantMsg.includes('client') ||
    lastAssistantMsg.includes('firm ka naam') ||
    lastAssistantMsg.includes('sahi naam batayein');

  // Regex handles: "neyaz nhi neyab", "neyaz nahi neyab", "neyaz ke badle neyab", "neyaz k jagah neyab", or "nhi neyab"
  const correctionMatch = text.match(
    /(?:([a-zA-Z0-9\s]+?)\s+(?:nhi|nahi|na|not|ke\s+badle|ke\s+jagah|k\s+jagah)\s+([a-zA-Z0-9\s]+)|(?:nhi|nahi|ke\s+badle|ke\s+jagah)\s+([a-zA-Z0-9\s]+))/i
  );
  let correctedNameCandidate = '';
  if (correctionMatch) {
    correctedNameCandidate = (correctionMatch[2] || correctionMatch[3] || '').trim();
  }

  const isNameCorrection = Boolean(correctedNameCandidate && correctedNameCandidate.length >= 2);
  const isDirectPartyFollowUp =
    wasAskedForParty &&
    !isStockIntent &&
    !isLedgerIntent &&
    !isPaymentIntent &&
    !isChallanIntent &&
    !isBillIntent &&
    !isEstimateIntent &&
    !isNewItemIntent &&
    !isRestockIntent &&
    text.length >= 2 &&
    text.length <= 50;

  const isPartyIntent =
    isNameCorrection ||
    isDirectPartyFollowUp ||
    lower.includes('client') ||
    lower.includes('party') ||
    lower.includes('customer') ||
    lower.includes('name ') ||
    lower.startsWith('name') ||
    lower.includes('naam ');

  if (isPartyIntent) {
    // Check structured key-value parsing (e.g. "name Neyab address dlf phase 3 mobile number 8595924090 state haryana")
    const phoneMatch = text.match(/\b(\d{10})\b/);
    const phone = phoneMatch ? phoneMatch[1] : '';

    let extractedName = '';
    let extractedAddress = '';
    let extractedState = 'Haryana';

    if (correctedNameCandidate) {
      extractedName = correctedNameCandidate;
    } else if (lower.includes('name') && (lower.includes('address') || lower.includes('mobile') || phone)) {
      const nameMatch = text.match(/name\s+([^,]+?)(?=\s+(?:address|mobile|phone|number|state|gst)|$)/i);
      if (nameMatch) extractedName = nameMatch[1].trim();

      const addrMatch = text.match(/address\s+([^,]+?)(?=\s+(?:mobile|phone|number|state|name|gst)|$)/i);
      if (addrMatch) extractedAddress = addrMatch[1].trim();

      const stateMatch = text.match(/state\s+([^,]+?)(?=\s+(?:mobile|phone|address|name|gst)|$)/i);
      if (stateMatch) extractedState = stateMatch[1].trim();
    } else {
      extractedName = text
        .replace(phone, '')
        .replace(/(naya|new|client|party|customer|add|karo|banao|register|phone|mobile|number|naam|name|ji|sir)/gi, '')
        .trim();
    }

    const dummyWords = ['?', 'new', 'naya', 'party', 'client', 'customer', 'naam', 'name', 'unknown'];
    if (extractedName && extractedName.length >= 2 && !dummyWords.includes(extractedName.toLowerCase())) {
      if (onStepProgress) {
        onStepProgress({ toolName: 'draft_new_party', label: 'Naye customer ka registration draft ban raha hai...' });
      }
      const draftRes = await draftNewPartyTool({
        party_name: extractedName,
        phone,
        address: extractedAddress,
        state: extractedState,
      });
      if (draftRes.draft) {
        return {
          replyText: `Naye customer '${extractedName}' ko add karne ka draft taiyar hai:`,
          spokenText: draftRes.spoken_summary,
          requiresConfirmation: true,
          actionType: draftRes.draft.actionType,
          actionToken: draftRes.draft.actionToken,
          draftForm: draftRes.draft,
        };
      }
    }

    // If user says "new party add karo" or didn't supply genuine customer name
    return {
      replyText: `Naya customer add karne ke liye kripya yeh details batayein:\n• **Customer / Firm ka Naam** (Zaroori)\n• **Mobile Number**\n• **Address / Location**\n• **GSTIN** (Agar applicable ho)\n\nJaise: *"Neyab, DLF Phase 3, 8595924090"*, ya bol kar batayein.`,
      spokenText: `Naya customer add karne ke liye customer ka naam, mobile number aur address batayein.`,
      draftForm: null,
      requiresConfirmation: false,
    };
  }

  return {
    replyText: `Namaste! Aap bol kar ya likh kar batayein:\n• "FP412 ka kitna stock hai?"\n• "Sharma ji ka hisaab batao"\n• "Sharma ji ko 10 piece FP412 ka challan bana do"\n• "Sharma ji ka 15 piece FP412 ka bill banao"\n• "Sharma ji ne 10000 cash diya jama karo"\n• "Godown me 50 piece LP306 inward karo"`,
    spokenText: `Aap bol kar challan, bill, quotation, hisaab ya stock check karwa sakte hain.`,
  };
}

/**
 * Main AI Agentic Engine:
 * - Reasoning loop runs up to 6 iterations for multi-step tasks.
 * - Read tools execute CONCURRENTLY via Promise.all() when multiple calls are returned in one turn.
 * - Write tools validate data, create an HMAC token, and immediately break out of the loop
 *   yielding requiresConfirmation: true and the draftForm without touching the DB.
 * - Optional onStepProgress callback emits live tool step events.
 */
export async function runAIAssistant(
  userMessage: string,
  history: ChatMessage[] = [],
  onStepProgress?: (step: StepProgress) => void
): Promise<AIResponse> {
  // Sliding Window Memory: We only send the last 6 turns (approx 3 Q&As) to Groq.
  // Each historical turn is trimmed to 250 chars. This keeps total request tokens around ~1,200 tokens,
  // preventing Groq TPM (6,000 tokens/min) rate limits from ever overflowing!
  const sanitizedHistory: ChatMessage[] = history
    .slice(-6)
    .map((h) => ({
      role: h.role,
      content: typeof h.content === 'string' ? h.content.slice(0, 250) : h.content,
    }));

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...sanitizedHistory,
    { role: 'user', content: userMessage },
  ];

  let finalSpokenText = '';
  let detectedPendingWorkflow: any = null;

  try {
    for (let iteration = 0; iteration < MAX_AGENTIC_STEPS; iteration++) {
      // 1. Acquire API key from sliding-window rotator
      let keyInfo = acquireGroqKey();

      if (!keyInfo) {
        console.warn(
          '[AI Assistant] All Groq API keys reached rate limit. Using smart local parser fallback.'
        );
        return runSmartLocalAssistant(userMessage, history, onStepProgress);
      }

      let response: Response | null = null;
      let attempt = 0;
      const MAX_KEY_ROTATION_ATTEMPTS = 3;

      while (attempt < MAX_KEY_ROTATION_ATTEMPTS && keyInfo) {
        attempt++;
        const currentSlot = keyInfo;
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);

          const res = await fetch(GROQ_API_URL, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${currentSlot.key}`,
            },
            body: JSON.stringify({
              model: attempt > 1 ? FALLBACK_MODEL : MODEL_NAME,
              messages,
              tools: ERP_AI_TOOLS,
              tool_choice: 'auto',
              temperature: 0.1,
              max_tokens: 800,
            }),
          });
          clearTimeout(timeoutId);

          if (res.status === 401) {
            console.warn(
              `[Groq API] HTTP 401 on ${currentSlot.slotId}. Key is unauthorized/invalid. Permanently disabling key.`
            );
            reportGroqInvalidKey(currentSlot.key);
            keyInfo = acquireGroqKey();
            continue;
          }

          if (res.status === 429) {
            console.warn(
              `[Groq API] HTTP 429 Rate Limit on ${currentSlot.slotId}. Rotating to next key...`
            );
            const retryHeader = res.headers.get('retry-after');
            const retryMs = retryHeader
              ? Math.min(20000, Math.max(3000, parseInt(retryHeader, 10) * 1000))
              : 10000;
            reportGroqRateLimit(currentSlot.key, retryMs);
            keyInfo = acquireGroqKey();
            continue;
          }

          if (!res.ok) {
            console.warn(
              `[Groq API] HTTP ${res.status} on ${currentSlot.slotId}. Rotating to fallback key...`
            );
            keyInfo = acquireGroqKey();
            continue;
          }

          response = res;
          break;
        } catch (fetchErr) {
          console.warn(`[Groq API] Network error on ${currentSlot.slotId}:`, fetchErr);
          keyInfo = acquireGroqKey();
        }
      }

      if (!response || !response.ok) {
        const errorText = response ? await response.text() : 'No response from Groq keys';
        console.warn('Groq API calls failed, falling back to smart local parser:', errorText);
        return runSmartLocalAssistant(userMessage, history, onStepProgress);
      }

      const resData = await response.json();
      const choice = resData.choices?.[0];
      const assistantMessage = choice?.message;

      if (!assistantMessage) {
        return runSmartLocalAssistant(userMessage, history, onStepProgress);
      }

      // Check if LLM requested tool execution
      const toolCalls = assistantMessage.tool_calls;
      if (toolCalls && toolCalls.length > 0) {
        messages.push(assistantMessage);

        // Execute all requested tools concurrently via Promise.all()
        const toolExecutionResults = await Promise.all(
          toolCalls.map(async (tc: any) => {
            const fnName = tc.function.name;
            let fnArgs: any = {};
            try {
              fnArgs = JSON.parse(tc.function.arguments || '{}');
            } catch {
              fnArgs = {};
            }

            // Emit progress callback for each tool
            const stepLabel = TOOL_PROGRESS_LABELS[fnName] || `Processing ${fnName}...`;
            if (onStepProgress) {
              onStepProgress({ toolName: fnName, label: stepLabel });
            }

            let toolOutput: any = null;

            // ── READ TOOLS ────────────────────────────────────
            if (fnName === 'check_stock') {
              toolOutput = await checkStockTool(fnArgs.query, fnArgs.category);
            } else if (fnName === 'check_group_items') {
              toolOutput = await checkGroupItemsTool(fnArgs.group_name, fnArgs.category);
            } else if (fnName === 'search_party') {
              toolOutput = await searchPartyTool(fnArgs.query);
            } else if (fnName === 'check_party_ledger') {
              toolOutput = await checkPartyLedgerTool(fnArgs.query);
            }

            // ── WRITE DRAFT TOOLS ─────────────────────────────
            else if (fnName === 'draft_outward_challan') {
              toolOutput = await draftOutwardChallanTool(fnArgs);
            } else if (fnName === 'draft_tax_invoice') {
              toolOutput = await draftTaxInvoiceTool(fnArgs);
            } else if (fnName === 'draft_estimate') {
              toolOutput = await draftEstimateTool(fnArgs);
            } else if (fnName === 'draft_inward_stock') {
              toolOutput = await draftInwardStockTool(fnArgs);
            } else if (fnName === 'draft_new_item') {
              toolOutput = await draftNewItemTool(fnArgs);
            } else if (fnName === 'draft_new_party') {
              toolOutput = await draftNewPartyTool(fnArgs);
            } else if (fnName === 'draft_record_payment') {
              toolOutput = await draftRecordPaymentTool(fnArgs);
            } else {
              toolOutput = { error: `Tool ${fnName} not recognized.` };
            }

            return {
              tc,
              fnName,
              fnArgs,
              toolOutput,
            };
          })
        );

        // Check if any WRITE tool produced a confirmation draft.
        // If so, break loop immediately and yield the interactive confirmation card!
        for (const executed of toolExecutionResults) {
          if (WRITE_DRAFT_TOOLS.has(executed.fnName) && executed.toolOutput?.draft) {
            const draft = executed.toolOutput.draft;
            const cleanTitle = (draft.title || 'Document').replace(/\s+draft$/i, '');
            const spoken = executed.toolOutput.spoken_summary || `${cleanTitle} draft taiyar hai.`;
            const reply = `${cleanTitle} taiyar hai. Kripya niche details verify karein aur confirm karein:`;

            return {
              replyText: reply,
              spokenText: spoken,
              requiresConfirmation: true,
              actionType: draft.actionType,
              actionToken: draft.actionToken,
              draftForm: draft,
            };
          }
        }

        // Track if a challan or invoice was blocked due to missing party
        for (const executed of toolExecutionResults) {
          if (
            (executed.fnName === 'draft_outward_challan' || executed.fnName === 'draft_tax_invoice') &&
            executed.toolOutput?.requires_user_action === 'CREATE_OR_SELECT_PARTY' &&
            executed.toolOutput?.pending_items
          ) {
            detectedPendingWorkflow = {
              type: executed.fnName === 'draft_tax_invoice' ? 'INVOICE_CREATION' : 'CHALLAN_CREATION',
              partyName: executed.toolOutput.party_name || executed.fnArgs?.party_name,
              items: executed.toolOutput.pending_items,
            };
          }
        }

        // Push all tool responses into conversation history for LLM to reason over
        for (const executed of toolExecutionResults) {
          if (executed.fnName === 'check_party_ledger' && executed.toolOutput?.spoken_summary) {
            finalSpokenText = executed.toolOutput.spoken_summary;
          }

          messages.push({
            role: 'tool',
            tool_call_id: executed.tc.id,
            name: executed.fnName,
            content: JSON.stringify(executed.toolOutput),
          });
        }
      } else {
        // LLM finished reasoning and returned final text response
        const text = assistantMessage.content || '';
        return {
          replyText: text,
          spokenText: finalSpokenText || text.replace(/[*_#`]/g, ''),
          draftForm: null,
          requiresConfirmation: false,
          pendingWorkflow: detectedPendingWorkflow,
        };
      }
    }

    // Max iterations reached
    return {
      replyText: 'Request process ho gayi hai.',
      spokenText: finalSpokenText || 'Process ho gaya hai.',
      draftForm: null,
      requiresConfirmation: false,
      pendingWorkflow: detectedPendingWorkflow,
    };
  } catch (err: any) {
    console.error('runAIAssistant error, using fallback:', err);
    return runSmartLocalAssistant(userMessage, history, onStepProgress);
  }
}
