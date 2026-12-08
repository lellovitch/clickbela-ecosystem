"use client";
// Reconhecimento facial no próprio navegador: a imagem não sai do aparelho,
// só o "descritor" (128 números) é enviado ao servidor para comparar com a base local.
import type * as FaceApi from "@vladmandic/face-api";

let api: typeof FaceApi | null = null;
let loading: Promise<typeof FaceApi> | null = null;

export function loadFace(): Promise<typeof FaceApi> {
  if (api) return Promise.resolve(api);
  loading ??= (async () => {
    const faceapi = await import("@vladmandic/face-api");
    // os tipos publicados do tfjs embutido são incompletos; a API existe em tempo de execução
    const tf = faceapi.tf as unknown as { setBackend(b: string): Promise<boolean>; ready(): Promise<void> };
    const ok = await tf.setBackend("webgl").catch(() => false);
    if (!ok) await tf.setBackend("cpu");
    await tf.ready();
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    api = faceapi;
    return faceapi;
  })();
  return loading;
}

export type FaceReading = {
  descritor: number[];
  score: number;
  yaw: number; // negativo/positivo = rosto virado para um lado/outro
  box: { x: number; y: number; width: number; height: number };
  faces: number;
};

type Input = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

export async function readFace(input: Input, minScore = 0.6): Promise<FaceReading | null> {
  const faceapi = await loadFace();
  const opts = new faceapi.SsdMobilenetv1Options({ minConfidence: minScore, maxResults: 3 });
  const all = await faceapi.detectAllFaces(input, opts).withFaceLandmarks().withFaceDescriptors();
  if (!all.length) return null;
  // usa o maior rosto (o mais perto da câmera)
  const best = all.sort((a, b) => b.detection.box.area - a.detection.box.area)[0];
  const pts = best.landmarks.positions;
  const nose = pts[30];
  const le = pts[36];
  const re = pts[45];
  const eyeDist = Math.hypot(re.x - le.x, re.y - le.y) || 1;
  const yaw = (nose.x - (le.x + re.x) / 2) / eyeDist;
  const b = best.detection.box;
  return {
    descritor: Array.from(best.descriptor).map((n) => Math.round(n * 1e6) / 1e6),
    score: best.detection.score,
    yaw,
    box: { x: b.x, y: b.y, width: b.width, height: b.height },
    faces: all.length,
  };
}

export function distance(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

/** Recorta o rosto (com margem) e devolve um JPEG pequeno em base64. */
export function cropToJpeg(src: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement, box: FaceReading["box"], size = 360): string {
  const w = "videoWidth" in src ? src.videoWidth : (src as HTMLImageElement).naturalWidth || src.width;
  const h = "videoHeight" in src ? src.videoHeight : (src as HTMLImageElement).naturalHeight || src.height;
  const side = Math.min(Math.max(box.width, box.height) * 1.8, w, h);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2.2;
  const sx = Math.max(0, Math.min(w - side, cx - side / 2));
  const sy = Math.max(0, Math.min(h - side, cy - side / 2));
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  c.getContext("2d")!.drawImage(src, sx, sy, side, side, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.82);
}

export function fileToImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível abrir a imagem."));
    img.src = url;
  });
}
