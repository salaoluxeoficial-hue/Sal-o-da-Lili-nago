import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type {
  OpeningIntroController,
  OpeningStage,
} from '../../utils/openingIntro3D';
import { getOpeningModelById } from '../../utils/openingModelsCatalog';

interface CinematicOpening3DProps {
  mode: 'intro' | 'preview';
  modelId?: number;
  onComplete?: () => void;
  className?: string;
}

export const CinematicOpening3D: React.FC<CinematicOpening3DProps> = ({
  mode,
  modelId = 1,
  onComplete,
  className = '',
}) => {
  const activeMeta = getOpeningModelById(modelId);
  const resolvedModelId = activeMeta.id;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<OpeningIntroController | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const [stage, setStage] = useState<OpeningStage>('particles');
  const [sceneReady, setSceneReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const finishIntroOnce = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current?.();
  }, []);

  useEffect(() => {
    completedRef.current = false;
    setSceneReady(false);
    setWebglFailed(false);
    setStage('particles');

    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let rafInitId = 0;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(motionQuery.matches);

    const handleMotionChange = (e: MediaQueryListEvent) => {
      if (cancelled) return;
      setReducedMotion(e.matches);
      controllerRef.current?.setReducedMotion(e.matches);
    };
    motionQuery.addEventListener('change', handleMotionChange);

    // Progressive initialization after initial paint
    rafInitId = requestAnimationFrame(() => {
      const loadScene =
        resolvedModelId === 1
          ? import('../../utils/openingIntro3D').then((m) => ({
              isOpeningWebGLSupported: m.isOpeningWebGLSupported,
              createController: (opts: Parameters<typeof m.createOpeningIntroScene>[0]) =>
                m.createOpeningIntroScene(opts),
            }))
          : Promise.all([
              import('../../utils/openingIntro3D'),
              import('../../utils/openingModelsEngine3D'),
            ]).then(([base, gallery]) => ({
              isOpeningWebGLSupported: base.isOpeningWebGLSupported,
              createController: (opts: Parameters<typeof base.createOpeningIntroScene>[0]) =>
                gallery.createGalleryOpeningScene({
                  ...opts,
                  modelId: resolvedModelId,
                }),
            }));

      loadScene
        .then(({ isOpeningWebGLSupported, createController }) => {
          if (cancelled || !mountRef.current) return;

          if (!isOpeningWebGLSupported()) {
            setWebglFailed(true);
            setStage('brand');
            return;
          }

          const controller = createController({
            container: mountRef.current,
            mode,
            reducedMotion: motionQuery.matches,
            onFirstFrame: () => {
              if (!cancelled) {
                setSceneReady(true);
              }
            },
            onStageChange: (nextStage) => {
              if (!cancelled) {
                setStage(nextStage);
              }
            },
            onComplete: () => {
              if (!cancelled && mode === 'intro') {
                finishIntroOnce();
              }
            },
            onWebGLError: () => {
              if (!cancelled) {
                setWebglFailed(true);
                setSceneReady(false);
                setStage('brand');
              }
            },
          });

          controllerRef.current = controller;
        })
        .catch(() => {
          if (!cancelled) {
            setWebglFailed(true);
            setStage('brand');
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
  }, [mode, resolvedModelId, finishIntroOnce]);

  // Safety & reduced-motion / WebGL fallback timers in fullscreen intro mode
  useEffect(() => {
    if (mode !== 'intro') return;

    if (reducedMotion || webglFailed) {
      setStage('brand');
      const exitTimer = window.setTimeout(() => {
        setStage('exit');
      }, reducedMotion ? 1600 : 2600);

      const doneTimer = window.setTimeout(() => {
        finishIntroOnce();
      }, reducedMotion ? 2150 : 3250);

      return () => {
        window.clearTimeout(exitTimer);
        window.clearTimeout(doneTimer);
      };
    }

    // Hard failsafe so the opening can never trap a user on a black screen
    const hardSafetyTimer = window.setTimeout(() => {
      setStage('exit');
      window.setTimeout(() => {
        finishIntroOnce();
      }, 450);
    }, 6400);

    return () => {
      window.clearTimeout(hardSafetyTimer);
    };
  }, [mode, reducedMotion, webglFailed, finishIntroOnce]);

  const handleSkip = () => {
    if (mode !== 'intro') return;
    if (controllerRef.current) {
      controllerRef.current.triggerExit();
      window.setTimeout(() => {
        finishIntroOnce();
      }, 680);
    } else {
      setStage('exit');
      window.setTimeout(() => {
        finishIntroOnce();
      }, 350);
    }
  };

  const showBrand = stage === 'brand' || stage === 'exit' || reducedMotion || webglFailed;
  const isExiting = mode === 'intro' && stage === 'exit';

  return (
    <div
      role={mode === 'intro' ? 'dialog' : undefined}
      aria-modal={mode === 'intro' ? true : undefined}
      aria-label={mode === 'intro' ? 'Abertura Salão da Lili' : 'Pré-visualização 3D Salão da Lili'}
      className={`${
        mode === 'intro'
          ? 'fixed inset-0 z-[80]'
          : 'relative w-full h-full rounded-2xl'
      } bg-[#030204] overflow-hidden select-none transition-opacity duration-700 ${
        isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${className}`}
    >
      {/* Subtle champagne aura behind emblem / fallback */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 62% 52% at 50% 42%, rgba(229, 196, 132, 0.14) 0%, rgba(120, 88, 36, 0.06) 44%, rgba(3, 2, 4, 0.96) 80%, #030204 100%)',
        }}
      />

      {/* WebGL Canvas Mount */}
      {!webglFailed && (
        <div
          ref={mountRef}
          aria-hidden="true"
          className={`absolute inset-0 transition-opacity duration-500 ${
            sceneReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Pure CSS Fallback Emblem if WebGL is unavailable or still initializing */}
      {(webglFailed || !sceneReady) && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center justify-center pointer-events-none ${
            mode === 'preview' ? '-translate-y-6' : '-translate-y-12'
          }`}
        >
          <div className="relative flex items-center justify-center">
            <div
              className={`${
                mode === 'preview' ? 'w-20 h-20' : 'w-32 h-32 sm:w-40 sm:h-40'
              } rounded-full border border-[#e5c484]/55 flex items-center justify-center shadow-[0_0_50px_rgba(229,196,132,0.22)]`}
            >
              <div
                className={`${
                  mode === 'preview' ? 'w-14 h-14' : 'w-24 h-24 sm:w-28 sm:h-28'
                } rounded-full border border-[#f8e5be]/35 flex items-center justify-center`}
              >
                <Sparkles
                  className={`${
                    mode === 'preview' ? 'w-6 h-6' : 'w-10 h-10 sm:w-12 sm:h-12'
                  } text-[#e5c484]`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Brand Name & Slogan Reveal (positioned below the 3D Emblem) */}
      <div
        className={`absolute inset-x-0 ${
          mode === 'preview' ? 'bottom-4 px-4' : 'bottom-[14%] sm:bottom-[15%] px-6'
        } flex flex-col items-center text-center pointer-events-none transition-all duration-700 ease-out ${
          showBrand
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-4'
        }`}
      >
        <p
          className={`${
            mode === 'preview' ? 'text-[9px] tracking-[0.28em]' : 'text-[11px] sm:text-xs tracking-[0.34em]'
          } uppercase text-[#d8b878]/85 font-medium mb-1.5`}
        >
          Alta Beleza &amp; Bem-Estar
        </p>

        <h1
          className={`font-serif font-normal tracking-wide text-transparent bg-clip-text bg-gradient-to-b from-[#fff3d6] via-[#e5c484] to-[#b68635] drop-shadow-[0_4px_24px_rgba(229,196,132,0.3)] ${
            mode === 'preview'
              ? 'text-xl sm:text-2xl'
              : 'text-4xl sm:text-5xl md:text-6xl'
          }`}
        >
          Salão da Lili
        </h1>

        <div
          className={`${
            mode === 'preview' ? 'w-16 my-1.5' : 'w-28 sm:w-36 my-3'
          } h-px bg-gradient-to-r from-transparent via-[#e5c484]/75 to-transparent`}
        />

        <p
          className={`font-light tracking-[0.14em] text-[#dfd0c3] ${
            mode === 'preview'
              ? 'text-[11px]'
              : 'text-sm sm:text-base md:text-lg'
          }`}
        >
          Beleza que valoriza você
        </p>
      </div>

      {/* Skip control (only in fullscreen intro mode; solid translucent style without backdrop-blur) */}
      {mode === 'intro' && (
        <div className="absolute bottom-5 right-5 sm:bottom-8 sm:right-8 z-10">
          <button
            type="button"
            onClick={handleSkip}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-950/90 hover:bg-zinc-900 border border-[#e5c484]/35 hover:border-[#e5c484]/70 text-[#e5c484] text-xs font-medium tracking-wider uppercase transition-colors cursor-pointer shadow-lg"
          >
            Pular abertura
          </button>
        </div>
      )}

      {/* Compact preview label */}
      {mode === 'preview' && (
        <div className="absolute top-3 left-3 right-3 z-10 pointer-events-none flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/90 border border-[#e5c484]/25 text-[10px] font-medium text-[#e5c484]">
            <Sparkles className="w-3 h-3" />
            <span>
              {webglFailed
                ? 'Prévia Estática (Fallback)'
                : reducedMotion
                ? 'Movimento Reduzido Ativo'
                : `Modelo ${activeMeta.code} · ${activeMeta.name}`}
            </span>
          </span>
          <span className="inline-flex items-center px-2 py-1 rounded-lg bg-zinc-950/90 border border-zinc-800 text-[10px] text-zinc-300">
            {activeMeta.category}
          </span>
        </div>
      )}
    </div>
  );
};
