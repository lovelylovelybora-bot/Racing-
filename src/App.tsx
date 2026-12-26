import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { FormulaRushEngine } from './game/FormulaRushEngine';
import type { HudSnapshot, PlayerLiveryId } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  speedKmh: 0,
  speedRatio: 0,
  gear: 1,
  score: 0,
  bestScore: 0,
  nextBoostSec: 20,
  nextBoostProgress: 0,
  boostLeft: 0,
  boostDuration: 5,
  passedCount: 0,
  smashCount: 0,
  nearMissCount: 0,
  newRecord: false,
  braking: false,
  cameraMode: 'chase',
  muted: false,
  liveryId: 'crimson',
  contextLost: false,
  webglUnavailable: false,
  eventBanner: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FormulaRushEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new FormulaRushEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => engineRef.current?.startGame(), []);
  const handlePause = useCallback(() => engineRef.current?.pauseGame(), []);
  const handleResume = useCallback(() => engineRef.current?.resumeGame(), []);
  const handleCycleCamera = useCallback(() => engineRef.current?.cycleCamera(), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handleSelectLivery = useCallback((id: PlayerLiveryId) => engineRef.current?.setLivery(id), []);
  const handleLeftChange = useCallback((held: boolean) => engineRef.current?.setLeftHeld(held), []);
  const handleRightChange = useCallback((held: boolean) => engineRef.current?.setRightHeld(held), []);
  const handleBrakeChange = useCallback((held: boolean) => engineRef.current?.setBraking(held), []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#8ed2ff]">
      {/* Isolated WebGL canvas mount outside React HUD updates */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" aria-label="Formula Rush 3D track" />

      <GameHud
        hud={hud}
        onStart={handleStart}
        onPause={handlePause}
        onResume={handleResume}
        onCycleCamera={handleCycleCamera}
        onToggleMute={handleToggleMute}
        onSelectLivery={handleSelectLivery}
        onLeftChange={handleLeftChange}
        onRightChange={handleRightChange}
        onBrakeChange={handleBrakeChange}
      />
    </main>
  );
}
