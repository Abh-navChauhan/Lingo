"use client";

import { useEffect, useRef } from "react";

interface FloatingCardMotion {
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRx: number;
  baseRy: number;
  baseRz: number;
  floatSpeed: number;
  floatAmpY: number;
  depthSpeed: number;
  depthAmpZ: number;
  rxSpeed: number;
  rxAmp: number;
  rySpeed: number;
  ryAmp: number;
  rzSpeed: number;
  rzAmp: number;
  phase: number;
  parallaxX: number;
  parallaxY: number;
  parallaxTilt: number;
  hoverLiftZ: number;
  hoverStraighten: number;
}

/**
 * Two sculpted, overlapping 3D rectangular physical cards:
 * - Card 0 ("Hola / Hello"): Foreground, slightly above & to the left, almost vertical with subtle 3D tilt.
 * - Card 1 ("Amigo / Friend"): Background, slightly lower & to the right, rotated diagonally behind Card 0.
 */
const CARD_MOTIONS: readonly [FloatingCardMotion, FloatingCardMotion] = [
  {
    // Front card: Hola / Hello (upper-left, nearly vertical, subtle 3D angle)
    baseX: -86,
    baseY: -28,
    baseZ: 44,
    baseRx: 7,
    baseRy: -14,
    baseRz: -4.5,
    floatSpeed: 0.78,
    floatAmpY: 7,
    depthSpeed: 0.52,
    depthAmpZ: 4.5,
    rxSpeed: 0.48,
    rxAmp: 2.0,
    rySpeed: 0.39,
    ryAmp: 2.4,
    rzSpeed: 0.31,
    rzAmp: 0.85,
    phase: 0.3,
    parallaxX: 13,
    parallaxY: 9,
    parallaxTilt: 3.4,
    hoverLiftZ: 18,
    hoverStraighten: 0.45,
  },
  {
    // Back card: Amigo / Friend (further right & slightly lower, behind Hola, rotated diagonally)
    baseX: 86,
    baseY: 38,
    baseZ: -24,
    baseRx: 12,
    baseRy: -16,
    baseRz: 16,
    floatSpeed: 0.62,
    floatAmpY: 8,
    depthSpeed: 0.44,
    depthAmpZ: 4,
    rxSpeed: 0.41,
    rxAmp: 2.1,
    rySpeed: 0.34,
    ryAmp: 2.5,
    rzSpeed: 0.27,
    rzAmp: 1.0,
    phase: 2.15,
    parallaxX: 6,
    parallaxY: 4.5,
    parallaxTilt: 2.2,
    hoverLiftZ: 14,
    hoverStraighten: 0.28,
  },
];

const SLAB_DEPTH_OFFSETS = [-1.5, -3, -4.5, -6, -7.5] as const;

export const HeroFlashcards = () => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([null, null]);
  const shadowRefs = useRef<Array<HTMLDivElement | null>>([null, null]);
  const hoveredRef = useRef<[boolean, boolean]>([false, false]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const getResponsiveScale = () => {
      if (typeof window === "undefined") return 1;
      if (window.innerWidth < 460) return 0.76;
      if (window.innerWidth < 640) return 0.85;
      if (window.innerWidth < 1024) return 0.94;
      if (window.innerWidth < 1200) return 0.9;
      return 1;
    };

    const applyStaticPose = () => {
      const s = getResponsiveScale();
      CARD_MOTIONS.forEach((m, idx) => {
        const el = cardRefs.current[idx];
        const sh = shadowRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${(m.baseX * s).toFixed(1)}px, ${(
            m.baseY * s
          ).toFixed(1)}px, ${m.baseZ}px) rotateX(${m.baseRx}deg) rotateY(${
            m.baseRy
          }deg) rotateZ(${m.baseRz}deg)`;
        }
        if (sh) {
          sh.style.transform = `translate3d(${(m.baseX * s * 0.9).toFixed(
            1
          )}px, 0px, 0px) scale(1)`;
          sh.style.opacity = idx === 0 ? "0.26" : "0.18";
        }
      });
    };

    if (prefersReducedMotion) {
      applyStaticPose();
      window.addEventListener("resize", applyStaticPose, { passive: true });
      return () => window.removeEventListener("resize", applyStaticPose);
    }

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const hoverBlend = [0, 0];

    const onPointerMove = (e: PointerEvent) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = (e.clientX - cx) / Math.max(rect.width * 1.15, 320);
      const ny = (e.clientY - cy) / Math.max(rect.height * 1.15, 280);

      pointerTarget.x = Math.max(-1, Math.min(1, nx));
      pointerTarget.y = Math.max(-1, Math.min(1, ny));
    };

    const onPointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;
      const s = getResponsiveScale();

      const pointerEase = 1 - Math.exp(-3.8 * dt);
      pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * pointerEase;
      pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * pointerEase;

      const hoverEase = 1 - Math.exp(-5.0 * dt);

      CARD_MOTIONS.forEach((m, idx) => {
        const targetHover = hoveredRef.current[idx] ? 1 : 0;
        hoverBlend[idx] += (targetHover - hoverBlend[idx]) * hoverEase;
        const h = hoverBlend[idx];
        const t = elapsed + m.phase;

        // Calm, independent floating and depth breathing
        const floatY = Math.sin(t * m.floatSpeed) * m.floatAmpY;
        const floatX = Math.cos(t * m.floatSpeed * 0.6) * 2.4;
        const depthZ = Math.sin(t * m.depthSpeed) * m.depthAmpZ;

        const rxWave = Math.sin(t * m.rxSpeed) * m.rxAmp;
        const ryWave = Math.cos(t * m.rySpeed) * m.ryAmp;
        const rzWave = Math.sin(t * m.rzSpeed) * m.rzAmp;

        // Stereoscopic mouse parallax (front card moves further than rear card)
        const px = pointerCurrent.x * m.parallaxX;
        const py = pointerCurrent.y * m.parallaxY;
        const pRx = -pointerCurrent.y * m.parallaxTilt;
        const pRy = pointerCurrent.x * m.parallaxTilt;

        // Subtle hover straightening while keeping the layered overlapping geometry intact
        const keepTilt = 1 - h * m.hoverStraighten;

        const tx = m.baseX * s + floatX + px;
        const ty = m.baseY * s + floatY + py - h * 5;
        const tz = m.baseZ + depthZ + h * m.hoverLiftZ;

        const rx = (m.baseRx + rxWave) * keepTilt + pRx;
        const ry = (m.baseRy + ryWave) * keepTilt + pRy;
        const rz =
          m.baseRz * (1 - h * (idx === 0 ? 0.45 : 0.18)) + rzWave * keepTilt;

        const el = cardRefs.current[idx];
        if (el) {
          el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
            2
          )}px, ${tz.toFixed(2)}px) rotateX(${rx.toFixed(
            2
          )}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        }

        // Ground shadow breathes gently in sync with card elevation
        const sh = shadowRefs.current[idx];
        if (sh) {
          const elevation = (-floatY / m.floatAmpY) * 0.5 + h * 0.45;
          const shScale = 1 - elevation * 0.08;
          const shOpacity = (idx === 0 ? 0.25 : 0.17) - elevation * 0.035;
          sh.style.transform = `translate3d(${(tx * 0.85).toFixed(
            2
          )}px, 0px, 0px) scale(${shScale.toFixed(3)})`;
          sh.style.opacity = Math.max(0.08, shOpacity).toFixed(3);
        }
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      aria-hidden="true"
      className="lingo-card-stage relative w-full h-[320px] sm:h-[360px] lg:h-[395px] overflow-visible flex items-center justify-center select-none"
    >
      {/* Shared monochrome cotton-paper grain filter */}
      <svg className="sr-only" aria-hidden="true" focusable="false">
        <defs>
          <filter id="lingo-paper-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.78"
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
      </svg>

      {/* Soft grounded studio shadows cast underneath the suspended pair */}
      <div className="pointer-events-none absolute bottom-3 sm:bottom-4 inset-x-0 flex items-center justify-center">
        <div
          ref={(el) => {
            shadowRefs.current[1] = el;
          }}
          className="lingo-slab-ground-shadow absolute w-[170px] sm:w-[205px] h-[28px]"
        />
        <div
          ref={(el) => {
            shadowRefs.current[0] = el;
          }}
          className="lingo-slab-ground-shadow absolute w-[180px] sm:w-[215px] h-[30px]"
        />
      </div>

      {/* 3D Perspective Viewport */}
      <div className="lingo-card-scene relative flex items-center justify-center">
        {/* ============================================================
            CARD 2 (BEHIND, LOWER-RIGHT, ROTATED DIAGONALLY): AMIGO
           ============================================================ */}
        <div
          ref={(el) => {
            cardRefs.current[1] = el;
          }}
          style={{
            transform:
              "translate3d(86px, 38px, -24px) rotateX(12deg) rotateY(-16deg) rotateZ(16deg)",
          }}
          onMouseEnter={() => {
            hoveredRef.current[1] = true;
          }}
          onMouseLeave={() => {
            hoveredRef.current[1] = false;
          }}
          className="lingo-slab-body lingo-slab-back absolute w-[154px] h-[200px] sm:w-[176px] sm:h-[228px] lg:w-[192px] lg:h-[248px] cursor-default"
        >
          {/* Extruded physical thickness slices (pure warm beige + green ambient shade) */}
          {SLAB_DEPTH_OFFSETS.map((z, i) => (
            <div
              key={z}
              className="lingo-slab-slice absolute inset-0 rounded-[20px] bg-[#E6D5B8] border border-[#163829]/25"
              style={{
                transform: `translate3d(${(i + 1) * 0.55}px, ${(i + 1) * 0.75}px, ${z}px)`,
              }}
            >
              <div
                className="h-full w-full rounded-[20px] bg-[#163829]"
                style={{ opacity: 0.1 + i * 0.04 }}
              />
            </div>
          ))}

          {/* Front sculptural paper surface */}
          <div className="lingo-slab-face lingo-slab-face-back absolute inset-0 rounded-[20px] bg-[#E6D5B8] border border-[#163829]/25 overflow-hidden flex flex-col items-center justify-center pl-5 pr-4 py-6 text-center">
            {/* Subtle paper fiber */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06] mix-blend-multiply"
              aria-hidden="true"
            >
              <rect
                width="100%"
                height="100%"
                fill="#E6D5B8"
                filter="url(#lingo-paper-grain)"
              />
            </svg>

            {/* Studio directional lighting & soft bevel */}
            <div className="lingo-slab-light-back pointer-events-none absolute inset-0 rounded-[20px]" />

            {/* Subtle shadow cast from foreground card onto upper-left paper */}
            <div className="lingo-slab-overlap-shade pointer-events-none absolute inset-0 rounded-[20px]" />

            {/* Minimal Spanish + English typography fully clear of the Hola overlap */}
            <div className="relative z-10 flex flex-col items-center">
              <span className="font-serif text-[32px] sm:text-[38px] lg:text-[42px] font-normal text-[#163829] tracking-[-0.015em] leading-none">
                Amigo
              </span>
              <span className="mt-3 mb-2 block h-px w-7 bg-[#163829]/20" />
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] uppercase text-[#163829]/65 leading-none">
                Friend
              </span>
            </div>
          </div>
        </div>

        {/* ============================================================
            CARD 1 (FOREGROUND, UPPER-LEFT, ALMOST VERTICAL): HOLA
           ============================================================ */}
        <div
          ref={(el) => {
            cardRefs.current[0] = el;
          }}
          style={{
            transform:
              "translate3d(-86px, -28px, 44px) rotateX(7deg) rotateY(-14deg) rotateZ(-4.5deg)",
          }}
          onMouseEnter={() => {
            hoveredRef.current[0] = true;
          }}
          onMouseLeave={() => {
            hoveredRef.current[0] = false;
          }}
          className="lingo-slab-body lingo-slab-front absolute w-[156px] h-[204px] sm:w-[178px] sm:h-[232px] lg:w-[194px] lg:h-[252px] cursor-default"
        >
          {/* Extruded physical thickness slices (pure warm beige + green ambient shade) */}
          {SLAB_DEPTH_OFFSETS.map((z, i) => (
            <div
              key={z}
              className="lingo-slab-slice absolute inset-0 rounded-[20px] bg-[#E6D5B8] border border-[#163829]/25"
              style={{
                transform: `translate3d(${(i + 1) * 0.5}px, ${(i + 1) * 0.7}px, ${z}px)`,
              }}
            >
              <div
                className="h-full w-full rounded-[20px] bg-[#163829]"
                style={{ opacity: 0.09 + i * 0.04 }}
              />
            </div>
          ))}

          {/* Front sculptural paper surface */}
          <div className="lingo-slab-face lingo-slab-face-front absolute inset-0 rounded-[20px] bg-[#E6D5B8] border border-[#163829]/25 overflow-hidden flex flex-col items-center justify-center p-6 sm:p-7 text-center">
            {/* Subtle paper fiber */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.055] mix-blend-multiply"
              aria-hidden="true"
            >
              <rect
                width="100%"
                height="100%"
                fill="#E6D5B8"
                filter="url(#lingo-paper-grain)"
              />
            </svg>

            {/* Studio directional lighting & soft bevel */}
            <div className="lingo-slab-light-front pointer-events-none absolute inset-0 rounded-[20px]" />

            {/* Minimal Spanish + English typography with generous whitespace */}
            <div className="relative z-10 flex flex-col items-center">
              <span className="font-serif text-[40px] sm:text-[46px] lg:text-[52px] font-normal text-[#163829] tracking-[-0.015em] leading-none">
                Hola
              </span>
              <span className="mt-3.5 mb-2.5 block h-px w-8 bg-[#163829]/20" />
              <span className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] uppercase text-[#163829]/65 leading-none">
                Hello
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
