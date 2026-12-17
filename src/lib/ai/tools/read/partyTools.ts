import { getFinanceClient } from '@/lib/supabase/server';
import { getPartyLedger } from '@/app/actions/ledger';

function levenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 4) return 999;

  const dp: number[][] = [];
  for (let i = 0; i <= la; i++) dp[i] = [i];
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[la][lb];
}

/**
 * Generates an Indian phonetic skeleton so similar-sounding names match even when
 * speech-to-text spells vowels differently (e.g. "Niyab" vs "Neyab" -> "nyb",
 * "Shekhar" vs "Sekhar" -> "skr", "Goyal" vs "Goel" -> "gyl").
 */
function phoneticKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/gh/g, 'g')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/jh/g, 'j')
    .replace(/sh/g, 's')
    .replace(/chh?/g, 'c')
    .replace(/[vw]/g, 'v')
    .replace(/[zq]/g, (m) => (m === 'z' ? 'j' : 'k'))
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[aeiou]/g, '');
}

/**
 * Calculates string similarity score between 0.0 and 1.0.
 * Handles:
 * - Substring matches (e.g. "Neyab" in "Neyab Interiors")
 * - Word token overlap (e.g. "Sharma Ji" vs "Sharma Traders")
 * - Indian phonetic skeleton match (e.g. "Niyab" vs "Neyab", "Goyal" vs "Goel")
 * - Levenshtein typo distance on full name and individual tokens (e.g. "Neyaz" vs "Neyab")
 */
export function computePartySimilarity(query: string, targetName: string): number {
  const q = query.toLowerCase().trim();
  const t = targetName.toLowerCase().trim();

  if (!q || !t) return 0;
  if (q === t) return 1.0;

  // 1. Exact substring match
  if (t.includes(q) || q.includes(t)) {
    const minLen = Math.min(q.length, t.length);
    const maxLen = Math.max(q.length, t.length);
    return Math.max(0.75, minLen / maxLen);
  }

  // 1b. Phonetic skeleton match (e.g. "Niyab" -> "nyb" === "Neyab" -> "nyb")
  const pkQ = phoneticKey(q);
  const pkT = phoneticKey(t);
  let bestScore = 0;
  if (pkQ.length >= 2 && pkT.length >= 2) {
    if (pkQ === pkT) {
      return 0.94;
    }
    const pkDist = levenshtein(pkQ, pkT);
    if (pkDist === 1 && Math.max(pkQ.length, pkT.length) >= 3) {
      bestScore = Math.max(bestScore, 0.82);
    }
  }

  // 2. Token / word overlap & per-word phonetic match
  const wordsQ = q.split(/[\s,.-]+/).filter((w) => w.length > 1);
  const wordsT = t.split(/[\s,.-]+/).filter((w) => w.length > 1);
  let matchedTokens = 0;
  for (const wq of wordsQ) {
    const pkWq = phoneticKey(wq);
    if (
      wordsT.some((wt) => {
        if (wt === wq || wt.includes(wq) || wq.includes(wt)) return true;
        return pkWq.length >= 2 && phoneticKey(wt) === pkWq;
      })
    ) {
      matchedTokens++;
    }
  }
  if (matchedTokens > 0 && wordsQ.length > 0) {
    const tokenScore = (2 * matchedTokens) / (wordsQ.length + wordsT.length);
    if (tokenScore >= 0.5) return Math.max(0.85, tokenScore);
  }

  // 3. Typo distance on full string
  const fullDist = levenshtein(q, t);
  if (fullDist <= 3) {
    bestScore = Math.max(bestScore, 1 - fullDist / Math.max(q.length, t.length));
  }

  // 4. Typo distance against individual words of target (e.g. "goyal" vs "goel" in "Goel Flooring")
  for (const wt of wordsT) {
    if (wt.length >= 3) {
      const dist = levenshtein(q, wt);
      if (dist <= 2) {
        const wordScore = 1 - dist / Math.max(q.length, wt.length);
        bestScore = Math.max(bestScore, wordScore * 0.95);
      }
    }
  }

  return bestScore;
}

/**
 * Tool: Search Existing Business Party / Customer by Name, Mobile, GSTIN, or Address.
 * Includes fuzzy matching for slight typos or similar customer names (e.g. Neyaz -> Neyab).
 */
export async function searchPartyTool(query: string) {
  const cleanQ = query.trim();
  const db = getFinanceClient();

  // 1. Direct ILIKE search (fast index lookup for exact/substring matches)
  const { data, error } = await db
    .from('business_parties')
    .select('id, party_name, phone, address, gstin, state')
    .or(`party_name.ilike.%${cleanQ}%,phone.ilike.%${cleanQ}%,gstin.ilike.%${cleanQ}%,address.ilike.%${cleanQ}%`)
    .limit(8);

  if (!error && data && data.length > 0) {
    return {
      found: true,
      has_similar: false,
      count: data.length,
      parties: data,
    };
  }

  // 2. Fuzzy / Typo / Milta-Julta Name Matching Fallback
  // If exact substring search found nothing, search all parties for closest spelling / phonetic match
  try {
    const { data: allParties } = await db
      .from('business_parties')
      .select('id, party_name, phone, address, gstin, state')
      .limit(300);

    if (allParties && allParties.length > 0) {
      const scored = allParties
        .map((p) => ({
          party: p,
          score: computePartySimilarity(cleanQ, p.party_name),
        }))
        .filter((item) => item.score >= 0.55)
        .sort((a, b) => b.score - a.score);

      if (scored.length > 0) {
        // Auto-select if there is a single clear phonetic match (e.g. "Niyab" -> "Neyab")
        const top = scored[0];
        const second = scored[1];
        if (top.score >= 0.9 && (!second || top.score - second.score >= 0.12)) {
          return {
            found: true,
            has_similar: false,
            count: 1,
            parties: [top.party],
            fuzzy_matched_from: query,
          };
        }

        const topMatches = scored.slice(0, 3).map((item) => item.party);
        const listText = topMatches
          .map((p) => {
            const details = [p.address, p.phone].filter(Boolean).join(' • ');
            return `• **${p.party_name}**${details ? ` (${details})` : ''}`;
          })
          .join('\n');

        return {
          found: false,
          has_similar: true,
          count: 0,
          parties: [],
          similar_parties: topMatches,
          message: `'${query}' naam se koi exact customer nahi mila. Lekin yeh milte-julte customers mile hain:\n${listText}\n\nKya aap inme se kisi ki baat kar rahe hain? Agar haan, toh kripya exact naam batayein ya confirm karein.`,
        };
      }
    }
  } catch (fuzzyErr) {
    console.warn('[searchPartyTool] Fuzzy matching error:', fuzzyErr);
  }

  return {
    found: false,
    has_similar: false,
    count: 0,
    parties: [],
    message: `'${query}' naam ka koi registered customer ya party nahi mili. Pehle naya client add karein ya sahi naam batayein.`,
  };
}

/**
 * Tool: Check Party Ledger & Outstanding Due (Hisaab & Statement Summary)
 */
export async function checkPartyLedgerTool(query: string) {
  const partyRes = await searchPartyTool(query);
  if (!partyRes.found || partyRes.parties.length === 0) {
    if (partyRes.has_similar && partyRes.similar_parties && partyRes.similar_parties.length > 0) {
      return {
        found: false,
        has_similar: true,
        similar_parties: partyRes.similar_parties,
        message: partyRes.message,
      };
    }
    return {
      found: false,
      message: `'${query}' naam ka koi registered customer ya party nahi mili.`,
    };
  }

  if (partyRes.parties.length > 1) {
    return {
      found: true,
      ambiguous: true,
      parties: partyRes.parties,
      message: `'${query}' naam se multiple parties mili hain: ${partyRes.parties.map((p) => p.party_name).join(', ')}. Kripya exact party batayein.`,
    };
  }

  const party = partyRes.parties[0];
  const ledgerData = await getPartyLedger(party.id);
  const unbilledCount = Math.max(
    0,
    (ledgerData.total_challans_count || 0) - (ledgerData.total_invoices_count || 0)
  );

  return {
    found: true,
    party_id: party.id,
    party_name: party.party_name,
    phone: party.phone || '',
    total_billed: ledgerData.total_billed,
    total_received: ledgerData.total_paid,
    total_cash_received: ledgerData.total_cash_paid || 0,
    total_online_received: ledgerData.total_online_paid || 0,
    outstanding_due: ledgerData.total_pending,
    unbilled_challans_count: unbilledCount,
    message: `${party.party_name} ka Hisaab: Total Billed ₹${ledgerData.total_billed.toLocaleString('en-IN')}, Total Received ₹${ledgerData.total_paid.toLocaleString('en-IN')}, aur Outstanding Due ₹${ledgerData.total_pending.toLocaleString('en-IN')} hai. (${unbilledCount} unbilled challans).`,
    spoken_summary: `${party.party_name} ka outstanding balance ₹${ledgerData.total_pending.toLocaleString('en-IN')} bacha hai, aur ${unbilledCount} unbilled challan hain.`,
  };
}
