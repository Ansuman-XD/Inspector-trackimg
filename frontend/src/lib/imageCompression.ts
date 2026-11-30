// /**
//  * Compresses an image element or file to max 1024px on the longest edge,
//  * and JPEG quality ~0.7. Returns a binary Blob ready for multipart upload.
//  */
// export async function compressImage(
//   source: File | HTMLImageElement | HTMLVideoElement
// ): Promise<Blob> {
//   let img: HTMLImageElement;

//   if (source instanceof File) {
//     img = await new Promise((resolve, reject) => {
//       const image = new Image();
//       image.onload = () => resolve(image);
//       image.onerror = reject;
//       image.src = URL.createObjectURL(source);
//     });
//   } else if (source instanceof HTMLImageElement) {
//     img = source;
//   } else {
//     // Video capture frame
//     const canvas = document.createElement("canvas");
//     canvas.width = source.videoWidth;
//     canvas.height = source.videoHeight;
//     const ctx = canvas.getContext("2d")!;
//     ctx.drawImage(source, 0, 0);
//     return new Promise((resolve, reject) => {
//       canvas.toBlob(
//         (blob) => (blob ? resolve(blob) : reject(new Error("Canvas blob conversion failed"))),
//         "image/jpeg",
//         0.7
//       );
//     });
//   }

//   const maxDimension = 1024;
//   let { naturalWidth: width, naturalHeight: height } = img;

//   if (width > maxDimension || height > maxDimension) {
//     if (width > height) {
//       height = Math.round((height * maxDimension) / width);
//       width = maxDimension;
//     } else {
//       width = Math.round((width * maxDimension) / height);
//       height = maxDimension;
//     }
//   }

//   const canvas = document.createElement("canvas");
//   canvas.width = width;
//   canvas.height = height;
//   const ctx = canvas.getContext("2d")!;
//   ctx.drawImage(img, 0, 0, width, height);

//   return new Promise((resolve, reject) => {
//     canvas.toBlob(
//       (blob) => (blob ? resolve(blob) : reject(new Error("Failed to compress image"))),
//       "image/jpeg",
//       0.7
//     );
//   });
// }


const MAX_BYTES = 190 * 1024; // safe margin under 200 KB

const dataUrlBytes = (u: string) => Math.round((u.length - u.indexOf(",") - 1) * 0.75);

/** Adaptive JPEG compression. Returns a data URL <= MAX_BYTES (best effort). */
export function compressToDataUrl(
  src: CanvasImageSource,
  w: number,
  h: number,
  maxBytes = MAX_BYTES,
): string {
  const qualities = [0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5];
  let maxEdge = 1600;
  let best = "";

  while (maxEdge >= 800) {
    const scale = Math.min(1, maxEdge / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, c.width, c.height);

    for (const q of qualities) {
      best = c.toDataURL("image/jpeg", q);
      if (dataUrlBytes(best) <= maxBytes) return best;
    }
    maxEdge = Math.round(maxEdge * 0.85); // still too big → shrink dimensions
  }
  return best;
}

/** Same, but returns a Blob (for File / video-frame sources). */
export async function compressImage(
  source: File | HTMLImageElement | HTMLVideoElement,
): Promise<Blob> {
  let el: CanvasImageSource;
  let w: number, h: number;

  if (source instanceof File) {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = URL.createObjectURL(source);
    });
    el = img; w = img.naturalWidth; h = img.naturalHeight;
  } else if (source instanceof HTMLImageElement) {
    el = source; w = source.naturalWidth; h = source.naturalHeight;
  } else {
    el = source; w = source.videoWidth; h = source.videoHeight;
  }

  const url = compressToDataUrl(el, w, h);
  return (await fetch(url)).blob();
}