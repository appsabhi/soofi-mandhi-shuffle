import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import FoodAsset from "./FoodAsset";
import Cloche from "./Cloche";
import soofiLogo from "../assets/soofi-logo.png";
import { getFoodOwner } from "./shuffleConfig";

const PHASE_COPY = {
  intro: "25 cloches · One Mandhi",
  "opening-reveal": "Follow the Mandhi",
  fast: "Don’t blink",
  rapid: "Final shuffle",
};

export default function Scene({
  cloches,
  foodVisible,
  foodPos,
  finalRevealActive,
  phase,
  clocheNumbers,
  timerValue,
  timerProgress,
  guessTimerValue,
  guessTimerProgress,
  onStageResize,
  registerClocheRef,
}) {
  const sceneRef = useRef(null);

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return undefined;

    const report = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        onStageResize?.({ width: rect.width, height: rect.height });
      }
    };

    report();
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onStageResize]);

  const foodOwner = getFoodOwner(cloches);

  return (
    <div ref={sceneRef} className="scene">
      <div className="studio-glow" aria-hidden="true" />

      <header className="brand-header">
        <img
          className="brand-logo"
          src={soofiLogo}
          alt="Soofi Mandi — Yemeni cuisine"
          draggable="false"
        />
      </header>

      <div className="timer-zone" aria-live="polite">
        <AnimatePresence mode="wait">
          {timerValue !== null && (
            <motion.div
              key={timerValue}
              className="timer-display"
              initial={{ opacity: 0, y: 10, scale: 0.86 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 1.08 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="timer-number">{timerValue}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {timerValue !== null && (
          <div className="timer-bar-track" aria-hidden="true">
            <div
              className="timer-bar-fill"
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, timerProgress))})` }}
            />
          </div>
        )}
      </div>

      <FoodAsset
        visible={foodVisible}
        highlight={finalRevealActive}
        x={foodPos.x}
        y={foodPos.y}
        scale={foodPos.scale}
        zIndex={Math.max(10, foodPos.zIndex - 1)}
        ownerId={foodOwner?.id}
      />

      {cloches.map((cloche) => (
        <Cloche
          key={cloche.id}
          id={cloche.id}
          label={cloche.label}
          gridSlot={cloche.gridSlot}
          hasFood={cloche.hasFood}
          displayNumber={clocheNumbers?.get(cloche.id) ?? null}
          registerRef={registerClocheRef}
        />
      ))}

      <AnimatePresence mode="wait">
        {finalRevealActive ? (
          <motion.div
            key="found-headline"
            className="final-headline"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="final-rule" aria-hidden="true" />
            <span>FOUND THE MANDHI!</span>
          </motion.div>
        ) : phase === "done" ? (
          <motion.div
            key="guess-done"
            className="guess-zone"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="guess-headline">WHERE IS YOUR MANDHI?</span>
          </motion.div>
        ) : phase === "guess" && guessTimerValue !== null ? (
          <motion.div
            key="guess-prompt"
            className="guess-zone"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            aria-live="polite"
          >
            <span className="guess-headline">WHERE IS YOUR MANDHI?</span>
            <div className="guess-timer-row">
              <AnimatePresence mode="wait">
                <motion.span
                  key={guessTimerValue}
                  className="guess-timer-number"
                  initial={{ opacity: 0, scale: 0.78 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.12 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  {guessTimerValue}
                </motion.span>
              </AnimatePresence>
            </div>
            <div className="timer-bar-track guess-bar-track" aria-hidden="true">
              <div
                className="timer-bar-fill"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, guessTimerProgress))})` }}
              />
            </div>
          </motion.div>
        ) : (
          PHASE_COPY[phase] && (
            <motion.p
              key={phase}
              className="phase-caption"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.28, ease: "easeOut" }}
            >
              {PHASE_COPY[phase]}
            </motion.p>
          )
        )}
      </AnimatePresence>
    </div>
  );
}
