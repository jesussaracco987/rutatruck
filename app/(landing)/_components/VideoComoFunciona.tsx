"use client";

import { useEffect, useRef } from "react";

/**
 * Video vertical sin sonido que se reproduce solo mientras está en pantalla.
 * Con preload="none" no se baja nada hasta que el usuario llega a la sección,
 * así no le resta velocidad al hero (donde está el chat). Si el sistema pide
 * menos movimiento, no arranca solo: queda el póster con los controles.
 */
export default function VideoComoFunciona({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.controls = true;
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.4 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      width={720}
      height={1280}
      aria-label="Animación: publicás lo que necesites mandar, desde un sobre hasta una carga completa, y quien viaja para tu lado te contacta"
      className="w-full h-auto rounded-3xl border"
      style={{ borderColor: "#1C3030" }}
    />
  );
}
