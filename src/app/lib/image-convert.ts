/**
 * 100% client-side image format conversion (PNG / JPG / WEBP / single-page PDF 1.4).
 * Runs in milliseconds with zero server upload.
 */
export async function convertImageClientSide(
  file: File,
  targetFormat: 'PNG' | 'JPG' | 'WEBP' | 'PDF'
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image'));
      el.src = url;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    if (targetFormat === 'JPG' || targetFormat === 'PDF') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    if (targetFormat === 'PDF') {
      const jpegBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))),
          'image/jpeg',
          0.93
        );
      });
      const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      return buildSingleImagePdf(jpegBytes, w, h);
    }

    const mime =
      targetFormat === 'PNG'
        ? 'image/png'
        : targetFormat === 'WEBP'
        ? 'image/webp'
        : 'image/jpeg';
    const quality = targetFormat === 'PNG' ? undefined : 0.93;

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image encode failed'))),
        mime,
        quality
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Wraps a JPEG byte array inside a clean, valid PDF 1.4 document with exact image aspect ratio.
 */
function buildSingleImagePdf(jpeg: Uint8Array, imgW: number, imgH: number): Blob {
  // Fit into 595pt width (A4 width) preserving exact aspect ratio
  const pageW = 595.28;
  const pageH = Math.max(100, (imgH / imgW) * pageW);
  const enc = new TextEncoder();

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLen = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    byteLen += b.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets.push(byteLen);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(byteLen);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(byteLen);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(
      2
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject
  offsets.push(byteLen);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  pushBytes(jpeg);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream
  const content = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(byteLen);
  pushStr(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`);

  // xref
  const xrefOffset = byteLen;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${offsets[i].toString().padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}
