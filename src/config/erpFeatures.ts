/**
 * ============================================================================
 * FLOOR BOOK ERP — MAIN PRODUCT MODULE FLAGS (Panels vs Flooring)
 * ============================================================================
 * Yahan se aap poore ERP me Panels aur Flooring modules ko ON / OFF kar sakte hain:
 *
 * - Sirf Flooring ERP ke liye: ENABLE_PANELS = false, ENABLE_FLOORING = true
 * - Sirf Panels ERP ke liye:   ENABLE_PANELS = true,  ENABLE_FLOORING = false
 * - Dono saath chalane ke liye: dono ko true rakhein
 */
export const ENABLE_PANELS = true;
export const ENABLE_FLOORING = true;

export type ProductType = 'PANEL' | 'FLOORING';

export function getDefaultProductType(): ProductType {
  if (!ENABLE_PANELS && ENABLE_FLOORING) return 'FLOORING';
  return 'PANEL';
}

export function isItemEnabledByFeatureFlags(item: {
  product_type?: string | null;
  item_category?: string | null;
  group_category?: string | null;
}): boolean {
  if (ENABLE_PANELS && ENABLE_FLOORING) return true;

  const pType = (item.product_type || '').toUpperCase();
  const cat = (item.item_category || '').toLowerCase();
  const grpCat = (item.group_category || '').toLowerCase();

  const isFlooring =
    pType === 'FLOORING' ||
    cat === 'flooring' ||
    grpCat.includes('flooring');

  if (isFlooring) return ENABLE_FLOORING;
  return ENABLE_PANELS;
}
