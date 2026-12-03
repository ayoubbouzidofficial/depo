import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import Cropper, { type Area } from "react-easy-crop";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "../../components/ui/Button";

interface Props {
  /** Object URL of the picked photo (created and freed by the parent). */
  src: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (area: Area) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

/** Full-screen photo cropper: drag to move, pinch / wheel / slider to zoom, round preview. */
export function AvatarCropper({ src, busy, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();

  // Escape closes on a computer; also stop the page behind from scrolling
  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [busy, onCancel]);

  // Keyboard focus: move into the dialog when it opens, give it back to the photo button when it closes
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  // Rendered into <body> (portal) so no parent's overflow/transform can squash or clip it.
  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={t("crop.title")}
      className="fixed inset-0 z-50 flex h-dvh flex-col bg-black text-white outline-none"
    >
      <header className="shrink-0 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 text-center">
        <h2 className="text-lg font-semibold">{t("crop.title")}</h2>
        <p className="mt-0.5 text-sm text-white/60">{t("crop.hint")}</p>
      </header>

      {/* The cropper fills an absolutely positioned box, so this box needs a real height:
          flex-1 + min-h-0 takes the free space, min-h-[50vh] is a safety net. */}
      <div className="avatar-cropper relative min-h-[50vh] flex-1" dir="ltr">
        {src && (
          <Cropper
            image={src}
            crop={crop}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            aspect={1}
            cropShape="round"
            showGrid={false}
            objectFit="contain"
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
            style={{
              cropAreaStyle: { border: "2px solid rgba(255,255,255,0.9)" },
            }}
          />
        )}
      </div>

      <footer className="mx-auto shrink-0 w-full max-w-lg px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 0.25))}
            aria-label={t("crop.zoomOut")}
            className="flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
          >
            <ZoomOut size={20} />
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label={t("crop.zoom")}
            className="h-1 flex-1 cursor-pointer accent-accent"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 0.25))}
            aria-label={t("crop.zoomIn")}
            className="flex size-9 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
          >
            <ZoomIn size={20} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={busy}
            className="border-white/20! bg-white/10! text-white! hover:bg-white/15!"
          >
            {t("crop.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => area && onConfirm(area)}
            disabled={!area}
            loading={busy}
          >
            {t("crop.use")}
          </Button>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
