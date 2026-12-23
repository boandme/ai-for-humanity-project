"use client";
import type { Worker } from "tesseract.js";
import { BASE_PATH } from "./api-client";

export interface OcrWord {
  text: string;
  confidence: number;
}
export interface OcrResult {
  text: string;
  confidence: number;
  words: OcrWord[];
  ms: number;
}

let workerPromise: Promise<Worker> | null = null;

/** Tesseract's LSTM OCR running in a Web Worker; model files are served from this site, nothing is uploaded. */
async function getWorker(onProgress?: (p: number, status: string) => void): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, {
        workerPath: `${BASE_PATH}/tesseract/worker.min.js`,
        corePath: `${BASE_PATH}/tesseract/core`,
        langPath: `${BASE_PATH}/tessdata`,
        logger: (m: { progress: number; status: string }) => onProgress?.(m.progress, m.status),
      });
    })();
  }
  return workerPromise;
}

/** Upscale small photos and convert to high-contrast greyscale, which helps OCR on glossy, coloured labels. */
export async function preprocess(src: Blob | string): Promise<HTMLCanvasElement> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = typeof src === "string" ? src : URL.createObjectURL(src);
  });
  const scale = Math.min(3, Math.max(1, 1600 / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < d.data.length; i += 4) {
    // luminance, then stretch contrast around mid-grey
    const y = 0.299 * d.data[i] + 0.587 * d.data[i + 1] + 0.114 * d.data[i + 2];
    const v = Math.max(0, Math.min(255, (y - 128) * 1.35 + 128));
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}

export async function recognize(src: Blob | string, onProgress?: (p: number, status: string) => void): Promise<OcrResult> {
  const t0 = performance.now();
  const canvas = await preprocess(src);
  const worker = await getWorker(onProgress);
  const r = await worker.recognize(canvas);
  const words: OcrWord[] = [];
  const data = r.data as unknown as { words?: { text: string; confidence: number }[]; text: string; confidence: number };
  for (const w of data.words ?? []) words.push({ text: w.text.toUpperCase(), confidence: w.confidence });
  return { text: data.text, confidence: data.confidence, words, ms: Math.round(performance.now() - t0) };
}

/** Mean OCR confidence (0..1) of the words that make up a field's source text. */
export function fieldConfidence(source: string, words: OcrWord[]): number | null {
  const toks = source.toUpperCase().split(/\s+/).filter((t) => t.length > 0);
  if (!toks.length || !words.length) return null;
  const confs: number[] = [];
  for (const t of toks) {
    const w = words.find((x) => x.text.replace(/[^A-Z0-9/.]/g, "") === t.replace(/[^A-Z0-9/.]/g, ""));
    if (w) confs.push(w.confidence / 100);
  }
  return confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : null;
}
