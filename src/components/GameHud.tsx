import { useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  PLAYER_LIVERIES,
  type CameraMode,
  type HudSnapshot,
  type PlayerLiveryId,
} from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onSelectLivery: (id: PlayerLiveryId) => void;
  onLeftChange: (held: boolean) => void;
  onRightChange: (held: boolean) => void;
  onBrakeChange: (held: boolean) => void;
}

const CAMERA_LABEL: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  high: 'High',
};

export function GameHud({
  hud,
  onStart,
  onPause,
  onResume,
  onCycleCamera,
  onToggleMute,
  onSelectLivery,
  onLeftChange,
  onRightChange,
  onBrakeChange,
}: GameHudProps) {
  const bindHold = useCallback(
    (setter: (held: boolean) => void) => ({
      onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setter(true);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        setter(false);
      },
      onPointerCancel: () => setter(false),
      onLostPointerCapture: () => setter(false),
      onContextMenu: (e: ReactPointerEvent<HTMLButtonElement> | React.MouseEvent) => e.preventDefault(),
    }),
    [],
  );

  const isBoosted = hud.boostLeft > 0;
  const boostPct = Math.max(0, Math.min(100, (hud.boostLeft / hud.boostDuration) * 100));

  if (hud.webglUnavailable) {
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#081320] p-6 text-center text-white">
        <div className="max-w-sm rounded-2xl border border-white/15 bg-[#0e1f33] p-8 shadow-2xl">
          <h1 className="font-display text-3xl font-extrabold italic tracking-wide text-[#ff344d]">
            Formula Rush 3D
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            WebGL is unavailable in this browser. Enable hardware acceleration or open in a WebGL-capable browser to race.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden text-white">
      {/* Top HUD Bar */}
      <header className="flex items-start justify-between gap-2 p-3 sm:p-4">
        {hud.phase === 'playing' || hud.phase === 'paused' ? (
          <>
            {/* Speed & Gear Cluster */}
            <div className="min-w-[116px] rounded-xl border border-white/15 bg-[#081320]/82 px-3 py-2 shadow-lg sm:min-w-[144px] sm:px-4">
              <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium tracking-wider text-slate-300">
                <span>Speed</span>
                <span className="font-display text-xs font-bold text-[#ffd21c]">G{hud.gear}</span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-display tabular-nums text-2xl font-extrabold leading-none text-white sm:text-3xl">
                  {hud.speedKmh}
                </span>
                <span className="text-[11px] font-semibold text-slate-300">km/h</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(hud.speedRatio * 100)}%`,
                    backgroundColor: isBoosted ? '#ffd21c' : hud.braking ? '#f87171' : '#ef4444',
                  }}
                />
              </div>
            </div>

            {/* Score & Next Boost Center-Right Readout */}
            <div className="flex items-start gap-2">
              <div className="min-w-[96px] rounded-xl border border-white/15 bg-[#081320]/82 px-3 py-2 text-center shadow-lg sm:min-w-[126px] sm:px-4">
                <div className="text-[11px] font-medium tracking-wider text-slate-300">Score</div>
                <div className="font-display tabular-nums mt-0.5 text-2xl font-extrabold leading-none text-white sm:text-3xl">
                  {hud.score.toLocaleString()}
                </div>
                <div className="mt-1 text-[11px] text-slate-300">
                  Best <span className="font-display tabular-nums font-semibold text-white">{hud.bestScore.toLocaleString()}</span>
                </div>
              </div>

              <div
                className="min-w-[84px] rounded-xl border px-3 py-2 text-center shadow-lg sm:min-w-[104px]"
                style={{
                  backgroundColor: isBoosted ? 'rgba(66, 41, 4, 0.9)' : 'rgba(8, 19, 32, 0.82)',
                  borderColor: isBoosted ? 'rgba(255, 210, 28, 0.65)' : 'rgba(255, 255, 255, 0.15)',
                }}
              >
                <div className="text-[11px] font-medium tracking-wider text-slate-200">
                  {isBoosted ? 'Active' : 'Boost'}
                </div>
                <div
                  className="font-display tabular-nums mt-0.5 text-2xl font-extrabold leading-none sm:text-3xl"
                  style={{ color: isBoosted ? '#ffd21c' : '#f8fafc' }}
                >
                  {isBoosted ? `${hud.boostLeft.toFixed(1)}s` : `${hud.nextBoostSec}s`}
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full transition-[width] duration-75"
                    style={{
                      width: `${Math.round(isBoosted ? boostPct : hud.nextBoostProgress * 100)}%`,
                      backgroundColor: '#ffd21c',
                    }}
                  />
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="font-display text-sm font-bold tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
            Formula Rush 3D
          </div>
        )}

        {/* Right Utility Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {(hud.phase === 'playing' || hud.phase === 'paused') && (
            <>
              <button
                type="button"
                onClick={onCycleCamera}
                title="Switch camera (C)"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#081320]/82 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#132942] focus-visible:outline-2 focus-visible:outline-[#ffd21c]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span className="hidden whitespace-nowrap sm:inline">{CAMERA_LABEL[hud.cameraMode]}</span>
              </button>
              <button
                type="button"
                onClick={hud.phase === 'paused' ? onResume : onPause}
                title={hud.phase === 'paused' ? 'Resume (P)' : 'Pause (P)'}
                aria-label={hud.phase === 'paused' ? 'Resume race' : 'Pause race'}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#081320]/82 text-white transition-colors hover:bg-[#132942] focus-visible:outline-2 focus-visible:outline-[#ffd21c]"
              >
                {hud.phase === 'paused' ? (
                  <Play className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#081320]/82 text-white transition-colors hover:bg-[#132942] focus-visible:outline-2 focus-visible:outline-[#ffd21c]"
          >
            {hud.muted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Active Unstoppable Banner & Event Flash */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none flex flex-col items-center gap-2 px-4 pt-1">
          {isBoosted && (
            <div className="flex items-center gap-2 rounded-lg border border-[#ffd21c]/70 bg-[#2b1a02]/90 px-4 py-1.5 shadow-lg">
              <Zap className="h-4 w-4 text-[#ffd21c]" aria-hidden="true" />
              <span className="font-display text-sm font-extrabold tracking-widest text-[#ffd21c]">
                UNSTOPPABLE
              </span>
              <span className="font-display tabular-nums text-sm font-bold text-white">
                {hud.boostLeft.toFixed(1)}s
              </span>
            </div>
          )}

          {hud.eventBanner && (
            <div
              key={hud.eventBanner.id}
              className="rounded-lg border px-3.5 py-1 text-center shadow-lg"
              style={{
                backgroundColor: 'rgba(8, 19, 32, 0.88)',
                borderColor:
                  hud.eventBanner.tone === 'gold'
                    ? 'rgba(255, 210, 28, 0.7)'
                    : hud.eventBanner.tone === 'cyan'
                      ? 'rgba(56, 189, 248, 0.7)'
                      : 'rgba(239, 68, 68, 0.7)',
              }}
            >
              <span className="font-display text-sm font-extrabold tracking-wider text-white">
                {hud.eventBanner.label}
              </span>
              <span
                className="font-display tabular-nums ml-2 text-sm font-extrabold"
                style={{
                  color:
                    hud.eventBanner.tone === 'gold'
                      ? '#ffd21c'
                      : hud.eventBanner.tone === 'cyan'
                        ? '#38bdf8'
                        : '#f87171',
                }}
              >
                {hud.eventBanner.points}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Spacer keeping center viewport unobstructed during play */}
      <div className="flex-1" />

      {/* Bottom Touch & Pointer Controls during active race */}
      {hud.phase === 'playing' && (
        <footer className="flex items-end justify-between p-4 sm:p-6">
          <div className="pointer-events-auto flex items-center gap-3">
            <button
              type="button"
              aria-label="Steer left"
              className="touch-control-btn flex h-[70px] w-[78px] items-center justify-center rounded-2xl border border-white/30 bg-[#081320]/78 text-white shadow-xl transition-colors active:border-[#ff4757] active:bg-[#e31835] sm:h-[78px] sm:w-[88px]"
              {...bindHold(onLeftChange)}
            >
              <ChevronLeft className="h-8 w-8" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Steer right"
              className="touch-control-btn flex h-[70px] w-[78px] items-center justify-center rounded-2xl border border-white/30 bg-[#081320]/78 text-white shadow-xl transition-colors active:border-[#ff4757] active:bg-[#e31835] sm:h-[78px] sm:w-[88px]"
              {...bindHold(onRightChange)}
            >
              <ChevronRight className="h-8 w-8" aria-hidden="true" />
            </button>
          </div>

          <div className="pointer-events-auto hidden text-xs font-medium text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] md:block">
            A / D or Arrows to steer · S / Down to brake · C camera · P pause
          </div>

          <button
            type="button"
            aria-label="Brake"
            className="touch-control-btn pointer-events-auto flex h-[62px] w-[96px] items-center justify-center rounded-2xl border border-white/30 bg-[#9b1b2c]/88 font-display text-sm font-extrabold tracking-wider text-white shadow-xl transition-colors active:bg-[#e31835] sm:h-[68px] sm:w-[112px]"
            {...bindHold(onBrakeChange)}
          >
            BRAKE
          </button>
        </footer>
      )}

      {/* Start Overlay (keeps live sunlit 3D Formula car visible above!) */}
      {hud.phase === 'menu' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col items-center justify-between bg-gradient-to-b from-[#061322]/45 via-transparent to-[#061322]/85 p-6 text-center sm:p-10">
          <div className="mt-4 sm:mt-8">
            <h1 className="font-display text-balance text-5xl font-extrabold italic tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)] sm:text-7xl">
              FORMULA <span className="text-[#ff2e48]">RUSH</span> 3D
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm font-medium text-slate-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] sm:text-base">
              Weave through oncoming grand prix traffic. Grab the golden boost every 20 seconds to smash through cars for 5 seconds.
            </p>
          </div>

          <div className="mb-2 flex w-full max-w-md flex-col items-center gap-4 sm:mb-6">
            {/* Livery Selector */}
            <div className="flex items-center gap-2.5 rounded-xl border border-white/20 bg-[#081320]/84 px-4 py-2.5 shadow-xl">
              <span className="text-xs font-semibold text-slate-300">Car Color</span>
              <div className="flex items-center gap-2">
                {PLAYER_LIVERIES.map((liv) => {
                  const active = hud.liveryId === liv.id;
                  return (
                    <button
                      key={liv.id}
                      type="button"
                      onClick={() => onSelectLivery(liv.id)}
                      aria-label={liv.label}
                      title={liv.label}
                      className="h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-white"
                      style={{
                        backgroundColor: liv.swatchHex,
                        borderColor: active ? '#ffffff' : 'rgba(255,255,255,0.28)',
                        transform: active ? 'scale(1.12)' : undefined,
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={onStart}
              className="font-display flex items-center justify-center gap-2 rounded-xl bg-[#e31835] px-10 py-4 text-lg font-extrabold tracking-wider text-white shadow-[0_12px_30px_rgba(227,24,53,0.45)] transition-transform hover:scale-[1.03] hover:bg-[#ff2644] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Start Race</span>
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-slate-200">
              <span>Hold Left / Right or A / D</span>
              <span aria-hidden="true">·</span>
              <span>Brake S / Down</span>
              {hud.bestScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Best <strong className="font-display tabular-nums text-[#ffd21c]">{hud.bestScore.toLocaleString()}</strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Paused Overlay */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#06111d]/70 p-6 text-center">
          <div className="w-full max-w-xs rounded-2xl border border-white/20 bg-[#0b1929]/95 p-7 shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold italic text-white">Paused</h2>
            {hud.contextLost && (
              <p className="mt-2 text-xs text-amber-300">
                Graphics context interrupted. Restoring display...
              </p>
            )}
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={onResume}
                className="font-display flex items-center justify-center gap-2 rounded-xl bg-[#e31835] px-6 py-3 text-base font-extrabold tracking-wide text-white transition-colors hover:bg-[#ff2644]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onStart}
                className="font-display flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/20"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Restart Race</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Race Over Overlay */}
      {hud.phase === 'gameover' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#06111d]/72 p-6 text-center">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-[#0b1929]/95 p-7 shadow-2xl">
            <h2 className="font-display text-4xl font-extrabold italic text-[#ff2e48]">
              Race Over
            </h2>
            {hud.newRecord && (
              <p className="font-display mt-1 text-xs font-bold tracking-widest text-[#ffd21c]">
                New High Score
              </p>
            )}

            <div className="mt-5">
              <div className="text-xs font-medium text-slate-300">Final Score</div>
              <div className="font-display tabular-nums mt-0.5 text-5xl font-extrabold text-white">
                {hud.score.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-300">
                Best{' '}
                <span className="font-display tabular-nums font-bold text-[#ffd21c]">
                  {hud.bestScore.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 pt-4 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Passed</div>
                <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-white">
                  {hud.passedCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Smashes</div>
                <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#ffd21c]">
                  {hud.smashCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Near Miss</div>
                <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#38bdf8]">
                  {hud.nearMissCount}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onStart}
              className="font-display mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#e31835] px-8 py-3.5 text-base font-extrabold tracking-wider text-white shadow-[0_10px_24px_rgba(227,24,53,0.4)] transition-transform hover:scale-[1.02] hover:bg-[#ff2644] active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Race Again</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
