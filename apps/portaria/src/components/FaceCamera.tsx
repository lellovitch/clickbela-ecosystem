"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImageUp, Loader2, RefreshCw, SwitchCamera } from "lucide-react";
import { cropToJpeg, distance, fileToImage, loadFace, readFace, type FaceReading } from "@/lib/face-client";

export type FaceResult = { descritor: number[]; foto: string; vida: boolean };

type Props = {
  liveness: boolean;
  onResult: (r: FaceResult) => void;
  allowUpload?: boolean;
  startLabel?: string;
};

type Step = "frente" | "lado1" | "lado2";
const YAW_FRONT = 0.12;
const YAW_TURN = 0.2;
const SAME_PERSON = 0.55;

export default function FaceCamera({ liveness, onResult, allowUpload, startLabel = "Abrir câmera" }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runningRef = useRef(false);
  const stepRef = useRef<Step>("frente");
  const frontRef = useRef<{ r: FaceReading; foto: string } | null>(null);
  const turnSignRef = useRef(0);
  const turnStartRef = useRef(0);
  const steadyRef = useRef(0);
  const lastReadingRef = useRef<FaceReading | null>(null);

  const [state, setState] = useState<"idle" | "loading" | "running" | "done" | "error">("idle");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [msg, setMsg] = useState("");
  const [step, setStep] = useState<Step>("frente");
  const [preview, setPreview] = useState<string | null>(null);
  const [hasFace, setHasFace] = useState(false);

  const stop = useCallback(() => {
    runningRef.current = false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const finish = useCallback(
    (r: FaceReading, foto: string, vida: boolean) => {
      stop();
      setPreview(foto);
      setState("done");
      setMsg(vida ? "Prova de vida concluída." : "Rosto capturado.");
      onResult({ descritor: r.descritor, foto, vida });
    },
    [onResult, stop],
  );

  const setStepBoth = (s: Step) => {
    stepRef.current = s;
    setStep(s);
  };

  const loop = useCallback(async () => {
    const v = videoRef.current;
    if (!runningRef.current || !v) return;
    if (v.readyState >= 2) {
      const r = await readFace(v).catch(() => null);
      if (!runningRef.current) return;
      lastReadingRef.current = r;
      setHasFace(!!r);
      if (!r) {
        steadyRef.current = 0;
        setMsg("Posicione o rosto dentro do círculo.");
      } else if (r.faces > 1) {
        setMsg("Mais de um rosto na imagem: deixe só a pessoa a ser identificada.");
      } else if (r.box.width < v.videoWidth * 0.18) {
        setMsg("Aproxime o rosto da câmera.");
      } else if (liveness) {
        const s = stepRef.current;
        if (s === "frente") {
          if (Math.abs(r.yaw) < YAW_FRONT && r.score > 0.8) {
            steadyRef.current++;
            setMsg("Segure firme...");
            if (steadyRef.current >= 2) {
              frontRef.current = { r, foto: cropToJpeg(v, r.box) };
              turnStartRef.current = Date.now();
              setStepBoth("lado1");
              setMsg("Agora vire o rosto devagar para um lado.");
            }
          } else {
            steadyRef.current = 0;
            setMsg("Olhe de frente para a câmera.");
          }
        } else {
          const front = frontRef.current!;
          if (Date.now() - turnStartRef.current > 25_000) {
            frontRef.current = null;
            steadyRef.current = 0;
            setStepBoth("frente");
            setMsg("Tempo esgotado. Vamos recomeçar: olhe de frente.");
          } else if (distance(r.descritor, front.r.descritor) > SAME_PERSON + 0.1) {
            setMsg("O rosto mudou. Mantenha a mesma pessoa na câmera.");
          } else if (s === "lado1" && Math.abs(r.yaw) > YAW_TURN) {
            turnSignRef.current = Math.sign(r.yaw);
            setStepBoth("lado2");
            setMsg("Ótimo! Agora vire para o outro lado.");
          } else if (s === "lado2" && Math.sign(r.yaw) === -turnSignRef.current && Math.abs(r.yaw) > YAW_TURN) {
            finish(front.r, front.foto, true);
            return;
          }
        }
      } else {
        setMsg(Math.abs(r.yaw) < 0.15 ? "Rosto detectado. Toque em Capturar." : "Olhe de frente para a câmera.");
      }
    }
    setTimeout(loop, 180);
  }, [finish, liveness]);

  async function start(face: "user" | "environment" = facing) {
    stop();
    setPreview(null);
    setState("loading");
    setMsg("Carregando reconhecimento facial...");
    frontRef.current = null;
    steadyRef.current = 0;
    setStepBoth("frente");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador não libera a câmera (use HTTPS ou localhost).");
      const [stream] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false }),
        loadFace(),
      ]);
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      runningRef.current = true;
      setState("running");
      setMsg(liveness ? "Olhe de frente para a câmera." : "Posicione o rosto dentro do círculo.");
      loop();
    } catch (e) {
      setState("error");
      setMsg((e as Error).message || "Não foi possível abrir a câmera. Verifique a permissão do navegador.");
    }
  }

  function captureNow() {
    const v = videoRef.current;
    const r = lastReadingRef.current;
    if (!v || !r || r.faces > 1) return;
    finish(r, cropToJpeg(v, r.box), false);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stop();
    setState("loading");
    setMsg("Analisando a foto...");
    try {
      const img = await fileToImage(file);
      const r = await readFace(img, 0.5);
      if (!r) throw new Error("Nenhum rosto encontrado na foto. Use uma foto de frente e bem iluminada.");
      if (r.faces > 1) throw new Error("A foto tem mais de um rosto. Use uma foto só da pessoa.");
      finish(r, cropToJpeg(img, r.box), false);
    } catch (err) {
      setState("error");
      setMsg((err as Error).message);
    }
  }

  const stepIdx = { frente: 0, lado1: 1, lado2: 2 }[step];

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[4/3] w-full max-w-md overflow-hidden rounded-2xl bg-slate-900">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Rosto capturado" className="h-full w-full object-contain" />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${facing === "user" ? "-scale-x-100" : ""} ${state === "running" ? "" : "opacity-0"}`}
          />
        )}
        {state === "running" && (
          <div
            className={`pointer-events-none absolute left-1/2 top-1/2 h-[70%] aspect-[3/4] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-4 transition ${
              hasFace ? "border-emerald-400" : "border-white/60"
            }`}
          />
        )}
        {(state === "idle" || state === "error") && !preview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
            <Camera size={40} />
            <span className="text-sm">{state === "error" ? msg : "Câmera desligada"}</span>
          </div>
        )}
        {state === "loading" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200">
            <Loader2 className="animate-spin" size={32} />
            <span className="text-sm">{msg}</span>
          </div>
        )}
        {(state === "running" || state === "done") && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-center text-[15px] font-semibold text-white">
            {state === "done" && <CheckCircle2 className="mr-1 inline text-emerald-400" size={18} />}
            {msg}
          </div>
        )}
      </div>

      {liveness && state === "running" && (
        <div className="mx-auto flex max-w-md items-center justify-center gap-2 text-xs font-medium text-slate-500">
          {["De frente", "Vire para um lado", "Vire para o outro"].map((t, i) => (
            <span key={t} className={`chip ${i < stepIdx ? "bg-emerald-100 text-emerald-700" : i === stepIdx ? "bg-brand-100 text-brand-700" : "bg-slate-100"}`}>
              {i + 1}. {t}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        {state !== "running" && (
          <button type="button" className="btn-primary" onClick={() => start()}>
            {state === "done" ? <RefreshCw size={16} /> : <Camera size={16} />} {state === "done" ? "Capturar de novo" : startLabel}
          </button>
        )}
        {state === "running" && !liveness && (
          <button type="button" className="btn-primary" onClick={captureNow} disabled={!hasFace}>
            <Camera size={16} /> Capturar
          </button>
        )}
        {state === "running" && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              const f = facing === "user" ? "environment" : "user";
              setFacing(f);
              start(f);
            }}
          >
            <SwitchCamera size={16} /> Trocar câmera
          </button>
        )}
        {allowUpload && (
          <label className="btn-ghost cursor-pointer">
            <ImageUp size={16} /> Enviar foto
            <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={onFile} />
          </label>
        )}
      </div>
    </div>
  );
}
