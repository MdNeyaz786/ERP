import { toPng, toJpeg, toBlob } from 'html-to-image';

export interface ImageExportOptions {
  quality?: number;
  pixelRatio?: number;
  backgroundColor?: string;
  shareText?: string;
}

/**
 * Downloads an HTML element as PNG or JPG image
 */
export async function downloadElementAsImage(
  element: HTMLElement | string,
  filename: string,
  format: 'png' | 'jpg' | 'jpeg' = 'png',
  options?: ImageExportOptions
): Promise<void> {
  const el = typeof element === 'string' ? document.getElementById(element) : element;
  if (!el) {
    throw new Error(`Element "${element}" not found in DOM`);
  }

  const pixelRatio = options?.pixelRatio || 2; // 2x high resolution
  const backgroundColor = options?.backgroundColor || '#ffffff';

  let dataUrl = '';
  if (format === 'png') {
    dataUrl = await toPng(el, {
      pixelRatio,
      backgroundColor,
      cacheBust: true,
    });
  } else {
    dataUrl = await toJpeg(el, {
      quality: options?.quality || 0.95,
      pixelRatio,
      backgroundColor,
      cacheBust: true,
    });
  }

  const ext = format === 'jpeg' ? 'jpeg' : format === 'jpg' ? 'jpg' : 'png';
  const cleanName = filename.toLowerCase().endsWith(`.${ext}`) ? filename : `${filename}.${ext}`;

  const link = document.createElement('a');
  link.download = cleanName;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Shares an HTML element as PNG or JPG image using Web Share API
 */
export async function shareElementAsImage(
  element: HTMLElement | string,
  filename: string,
  format: 'png' | 'jpg' = 'png',
  options?: ImageExportOptions
): Promise<void> {
  const el = typeof element === 'string' ? document.getElementById(element) : element;
  if (!el) {
    throw new Error(`Element "${element}" not found in DOM`);
  }

  const pixelRatio = options?.pixelRatio || 2;
  const backgroundColor = options?.backgroundColor || '#ffffff';

  const blob = await (format === 'png'
    ? toBlob(el, { pixelRatio, backgroundColor, cacheBust: true })
    : toBlob(el, { pixelRatio, quality: options?.quality || 0.95, backgroundColor, cacheBust: true }));

  if (!blob) {
    throw new Error('Failed to generate image blob');
  }

  const ext = format === 'jpg' ? 'jpg' : 'png';
  const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const cleanName = filename.toLowerCase().endsWith(`.${ext}`) ? filename : `${filename}.${ext}`;
  const file = new File([blob], cleanName, { type: mimeType });

  let sharedSuccessfully = false;
  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        ...(options?.shareText ? { text: options.shareText } : {}),
      });
      sharedSuccessfully = true;
    } catch (shareErr: any) {
      if (shareErr?.name === 'AbortError') {
        return; // User cancelled the native share sheet
      }
      console.warn('Native share failed or user gesture expired, falling back to clipboard/download:', shareErr);
    }
  }

  if (!sharedSuccessfully) {
    // If on desktop browser and format is png, attempt to copy to clipboard
    if (format === 'png' && typeof navigator !== 'undefined' && navigator.clipboard && (window as any).ClipboardItem) {
      try {
        await navigator.clipboard.write([
          new (window as any).ClipboardItem({ 'image/png': blob }),
        ]);
      } catch (e) {
        // ignore clipboard error
      }
    }

    // Fallback: direct download
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = cleanName;
    link.href = blobUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  }
}
