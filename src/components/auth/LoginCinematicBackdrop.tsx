import React, { useEffect, useRef, useState } from 'react';
import type { LoginSceneController } from '../../utils/loginScene3D';

export const LoginCinematicBackdrop: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<LoginSceneController | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let rafInitId = 0;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (e: MediaQueryListEvent) => {
      controllerRef.current?.setReducedMotion(e.matches);
    };
    motionQuery.addEventListener('change', handleMotionChange);

    // Progressive initialization after first paint so the login form is immediately interactive
    rafInitId = requestAnimationFrame(() => {
      import('../../utils/loginScene3D')
        .then(({ createLoginCinematicScene, isWebGLAvailable }) => {
          if (cancelled || !mountRef.current) return;

          if (!isWebGLAvailable()) {
            setWebglFailed(true);
            return;
          }

          const controller = createLoginCinematicScene({
            container: mountRef.current,
            reducedMotion: motionQuery.matches,
            onFirstFrame: () => {
              if (!cancelled) {
                setSceneReady(true);
              }
            },
            onWebGLError: () => {
              if (!cancelled) {
                setWebglFailed(true);
                setSceneReady(false);
              }
            },
          });

          controllerRef.current = controller;
        })
        .catch(() => {
          if (!cancelled) {
            setWebglFailed(true);
          }
        });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafInitId);
      motionQuery.removeEventListener('change', handleMotionChange);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-10 w-full h-full pointer-events-none overflow-hidden bg-[#050406]"
    >
      {/* Static luxury dark-mirror & champagne-gold fallback / progressive base */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 75% 65% at 50% 44%, rgba(229, 196, 132, 0.28) 0%, rgba(168, 124, 52, 0.14) 38%, rgba(10, 8, 12, 0.92) 76%, #050406 100%)',
        }}
      />

      {/* Luminous champagne circular halos & static arched mirror fallback when 3D is loading or WebGL is unavailable */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          sceneReady && !webglFailed ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Outer & inner champagne halo rings */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,520px)] h-[min(92vw,520px)] rounded-full border border-[#e5c484]/25 shadow-[0_0_90px_rgba(229,196,132,0.18)]" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(72vw,390px)] h-[min(72vw,390px)] rounded-full border border-[#f6d899]/20" />

        {/* Arched luxury mirror silhouette */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(86vw,440px)] h-[min(74vh,590px)] rounded-t-full rounded-b-3xl border border-[#e5c484]/35"
          style={{
            backgroundImage:
              'linear-gradient(155deg, rgba(246, 216, 153, 0.16) 0%, rgba(22, 17, 24, 0.42) 48%, rgba(5, 4, 6, 0.78) 100%)',
            boxShadow:
              '0 0 70px rgba(229, 196, 132, 0.16), inset 0 0 60px rgba(229, 196, 132, 0.14)',
          }}
        />
      </div>

      {/* Isolated 3D WebGL Canvas Mount */}
      {!webglFailed && (
        <div
          ref={mountRef}
          className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${
            sceneReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Feather-light edge vignette only at extreme corners so center 3D light, circles & particles shine clearly */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 48%, rgba(5, 4, 6, 0) 0%, rgba(5, 4, 6, 0.04) 58%, rgba(5, 4, 6, 0.34) 100%)',
        }}
      />
    </div>
  );
};
