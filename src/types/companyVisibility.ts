// ============================================================
// COMPANY VISIBILITY TYPES & HELPER UTILITIES
// For Delivery Challan & Estimate / Quotation Display Settings
// ============================================================

export interface CompanyVisibilityConfig {
  showLogo: boolean;
  showCompanyName: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showEmail: boolean;
  showGstin: boolean;
  showBankDetails: boolean;
  showSignatory: boolean;
}

export const DEFAULT_COMPANY_VISIBILITY: CompanyVisibilityConfig = {
  showLogo: true,
  showCompanyName: true,
  showAddress: true,
  showPhone: true,
  showEmail: true,
  showGstin: true,
  showBankDetails: true,
  showSignatory: true,
};

/**
 * Direct Client Delivery Preset:
 * Hides all direct contact information (Phone, Email, Address, Bank details)
 * so end clients don't contact the company directly instead of the intermediary/dealer.
 */
export const DIRECT_DELIVERY_PRESET: CompanyVisibilityConfig = {
  showLogo: false,
  showCompanyName: true,
  showAddress: false,
  showPhone: false,
  showEmail: false,
  showGstin: false,
  showBankDetails: false,
  showSignatory: false,
};

export const MINIMAL_PRESET: CompanyVisibilityConfig = {
  showLogo: false,
  showCompanyName: true,
  showAddress: false,
  showPhone: false,
  showEmail: false,
  showGstin: false,
  showBankDetails: false,
  showSignatory: true,
};

export type DocumentTypeForVisibility = 'estimate' | 'challan';

export function getStorageKey(docType: DocumentTypeForVisibility): string {
  return `${docType}_company_display_settings`;
}

export function loadCompanyVisibility(docType: DocumentTypeForVisibility): CompanyVisibilityConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_COMPANY_VISIBILITY };
  try {
    const raw = localStorage.getItem(getStorageKey(docType));
    if (!raw) return { ...DEFAULT_COMPANY_VISIBILITY };
    const parsed = JSON.parse(raw);
    return {
      showLogo: parsed.showLogo ?? true,
      showCompanyName: parsed.showCompanyName ?? true,
      showAddress: parsed.showAddress ?? true,
      showPhone: parsed.showPhone ?? true,
      showEmail: parsed.showEmail ?? true,
      showGstin: parsed.showGstin ?? true,
      showBankDetails: parsed.showBankDetails ?? true,
      showSignatory: parsed.showSignatory ?? true,
    };
  } catch (e) {
    console.warn(`Failed to parse ${docType} visibility settings from localStorage:`, e);
    return { ...DEFAULT_COMPANY_VISIBILITY };
  }
}

export function saveCompanyVisibility(docType: DocumentTypeForVisibility, config: CompanyVisibilityConfig): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getStorageKey(docType), JSON.stringify(config));
  } catch (e) {
    console.error(`Failed to save ${docType} visibility settings to localStorage:`, e);
  }
}

export function buildVisibilityQueryString(config: CompanyVisibilityConfig, companyId?: number): string {
  const params = new URLSearchParams();
  if (companyId) params.set('companyId', companyId.toString());
  if (!config.showLogo) params.set('showLogo', '0');
  if (!config.showCompanyName) params.set('showName', '0');
  if (!config.showAddress) params.set('showAddress', '0');
  if (!config.showPhone) params.set('showPhone', '0');
  if (!config.showEmail) params.set('showEmail', '0');
  if (!config.showGstin) params.set('showGstin', '0');
  if (!config.showBankDetails) params.set('showBank', '0');
  if (!config.showSignatory) params.set('showSignatory', '0');
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function parseVisibilityFromSearchParams(searchParams: URLSearchParams): {
  visibility: CompanyVisibilityConfig;
  companyId?: number;
} {
  const compIdStr = searchParams.get('companyId');
  const companyId = compIdStr && !isNaN(Number(compIdStr)) ? Number(compIdStr) : undefined;

  return {
    companyId,
    visibility: {
      showLogo: searchParams.get('showLogo') !== '0',
      showCompanyName: searchParams.get('showName') !== '0',
      showAddress: searchParams.get('showAddress') !== '0',
      showPhone: searchParams.get('showPhone') !== '0',
      showEmail: searchParams.get('showEmail') !== '0',
      showGstin: searchParams.get('showGstin') !== '0',
      showBankDetails: searchParams.get('showBank') !== '0',
      showSignatory: searchParams.get('showSignatory') !== '0',
    },
  };
}
