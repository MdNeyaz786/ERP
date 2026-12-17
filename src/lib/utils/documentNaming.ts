/**
 * Utility for formatting document filenames and titles consistently across the ERP.
 * Standard format:
 * - Estimate: "Floor Book - EST-2610-2994"
 * - Challan: "Floor Book - Challan-1042"
 * - Invoice: "Floor Book - Invoice-1042"
 */

export function formatDocumentFileName(
  docType: 'estimate' | 'challan' | 'invoice' | 'credit-note',
  docNumber: string | number,
  extension?: string
): string {
  const numStr = String(docNumber || '').trim();
  let baseName = '';

  if (docType === 'estimate') {
    let cleanNo = numStr
      .replace(/\.(png|jpe?g|pdf)$/i, '')
      .replace(/^Floor\s*Book\s*-\s*/i, '')
      .replace(/^FloorBook-?/i, '')
      .replace(/^Goals\s*Floors\s*-\s*/i, '')
      .replace(/^GoalsFloors-?/i, '')
      .replace(/^(Estimate|Quotation)[_-\s]*/i, '')
      .trim();

    // Repeatedly strip any leading EST prefixes like "EST-", "EST_", "EST ", "EST"
    while (/^EST[\s_-]*/i.test(cleanNo)) {
      cleanNo = cleanNo.replace(/^EST[\s_-]*/i, '').trim();
    }

    baseName = `Floor Book - EST-${cleanNo || 'Quotation'}`;
  } else if (docType === 'challan') {
    let cleanNo = numStr
      .replace(/\.(png|jpe?g|pdf)$/i, '')
      .replace(/^Floor\s*Book\s*-\s*/i, '')
      .replace(/^FloorBook-?/i, '')
      .replace(/^Goals\s*Floors\s*-\s*/i, '')
      .replace(/^GoalsFloors-?/i, '')
      .replace(/^(Delivery[_\s-]*)?Challan[_\s-]*/i, '')
      .trim();

    while (/^(DC|CHALLAN)[\s_-]*/i.test(cleanNo)) {
      cleanNo = cleanNo.replace(/^(DC|CHALLAN)[\s_-]*/i, '').trim();
    }

    baseName = `Floor Book - Challan-${cleanNo || 'DC'}`;
  } else if (docType === 'invoice') {
    let cleanNo = numStr
      .replace(/\.(png|jpe?g|pdf)$/i, '')
      .replace(/^Floor\s*Book\s*-\s*/i, '')
      .replace(/^FloorBook-?/i, '')
      .replace(/^Goals\s*Floors\s*-\s*/i, '')
      .replace(/^GoalsFloors-?/i, '')
      .replace(/^(Tax[_\s-]*)?Invoice[_\s-]*/i, '')
      .trim();

    while (/^INV[\s_-]*/i.test(cleanNo)) {
      cleanNo = cleanNo.replace(/^INV[\s_-]*/i, '').trim();
    }

    baseName = `Floor Book - Invoice-${cleanNo || 'INV'}`;
  } else {
    baseName = `Floor Book - ${numStr || 'Doc'}`;
  }

  if (extension) {
    const cleanExt = extension.replace(/^\./, '').toLowerCase();
    return `${baseName}.${cleanExt}`;
  }
  return baseName;
}
