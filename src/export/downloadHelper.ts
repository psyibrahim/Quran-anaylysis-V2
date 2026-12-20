/**
 * downloadHelper.ts
 * Isolated browser file download trigger.
 * Intentionally does NOT prepend UTF-8 BOM (BOM is strictly handled by csvExporter.ts).
 */

import type { ExportGeneratedFile } from './exportTypes';

/**
 * Triggers a browser download for a generated export file.
 * Delays ObjectURL revocation briefly to avoid aborting large downloads on Safari/Firefox.
 */
export function triggerFileDownload(file: ExportGeneratedFile): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('تنزيل الملفات متاح داخل بيئة المتصفح فقط.');
  }

  const blobPart: BlobPart =
    typeof file.content === 'string'
      ? file.content
      : new Uint8Array(file.content);
  const blob = new Blob([blobPart], { type: file.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', file.filename);
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Triggers downloads for one or more independent files sequentially with a slight spacing
 * so browsers do not drop secondary files in a multi-table CSV bundle.
 */
export async function triggerMultipleFileDownloads(
  files: ExportGeneratedFile[],
  delayMs: number = 180
): Promise<void> {
  for (let i = 0; i < files.length; i++) {
    triggerFileDownload(files[i]);
    if (i < files.length - 1 && delayMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
