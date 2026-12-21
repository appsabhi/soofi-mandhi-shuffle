import { useCallback, useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import Scene from "./Scene";
import {
  CIRCLE_RINGS,
  COUNTDOWN_DURATION_SECONDS,
  FOOD_OWNER_ID,
  GUESS_DURATION_SECONDS,
  INITIAL_CLOCHES,
  OPENING_REVEAL_HOLD_MS,
  REFERENCE_STEPS,
  REVEAL_HOLD_MS,
  REVEAL_Z_INDEX,
  SHOW_FINAL_REVEAL,
  TOTAL_REFERENCE_DURATION,
  applyCircleRotation,
  applyGridSwap,
  getCircleAssignment,
  getCirclePosition,
  getGridPosition,
  smoothstep,
} from "./shuffleConfig";

const cloneInitialCloches = () => INITIAL_CLOCHES.map((c) => ({ ...c }));

export default function ShuffleSequence({
  runKey = 0,
  paused = false,
  countdownDuration = COUNTDOWN_DURATION_SECONDS,
  guessDuration = GUESS_DURATION_SECONDS,
  speedMultiplier = 1,
  onPhase,
}) {
  const [cloches, setCloches] = useState(cloneInitialCloches);
  const [phase, setPhase] = useState("intro");
  const [timerValue, setTimerValue] = useState(null);
  const [timerProgress, setTimerProgress] = useState(1);
  const [guessTimerValue, setGuessTimerValue] = useState(null);
  const [guessTimerProgress, setGuessTimerProgress] = useState(1);
  const [foodVisible, setFoodVisible] = useState(false);
  const [foodPos, setFoodPos] = useState({ x: 0, y: 0, scale: 1, zIndex: 20 });
  const [finalRevealActive, setFinalRevealActive] = useState(false);
  const [clocheNumbers, setClocheNumbers] = useState(() => new Map());
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });

  const nodeRefs = useRef(new Map());
  const activeControlsRef = useRef([]);
  const pausedRef = useRef(paused);
  const pauseResolversRef = useRef([]);
  const runIdRef = useRef(0);
  const stageSizeRef = useRef(stageSize);
  const rafRef = useRef(null);

  const registerClocheRef = useCallback((id, part, node) => {
    const entry = nodeRefs.current.get(id) || {};
    if (node) {
      entry[part] = node;
      nodeRefs.current.set(id, entry);
    } else {
      delete entry[part];
      if (!entry.dome && !entry.shadow) {
        nodeRefs.current.delete(id);
      }
    }
  }, []);

  const handleStageResize = useCallback((nextSize) => {
    stageSizeRef.current = nextSize;
    setStageSize((prev) =>
      Math.abs(prev.width - nextSize.width) < 0.5 &&
      Math.abs(prev.height - nextSize.height) < 0.5
        ? prev
        : nextSize,
    );
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      activeControlsRef.current.forEach((ctrl) => ctrl.pause?.());
    } else {
      activeControlsRef.current.forEach((ctrl) => ctrl.play?.());
      const resolvers = pauseResolversRef.current.splice(0);
      resolvers.forEach((resolve) => resolve());
    }
  }, [paused]);

  const isStageReady = stageSize.width > 0 && stageSize.height > 0;

  useEffect(() => {
    if (!isStageReady) return undefined;

    const runId = ++runIdRef.current;
    let cancelled = false;

    const isStale = () => cancelled || runIdRef.current !== runId;

    const waitIfPaused = async () => {
      while (pausedRef.current && !isStale()) {
        await new Promise((resolve) => {
          pauseResolversRef.current.push(resolve);
        });
      }
      return !isStale();
    };

    const sleep = async (ms) => {
      const stepMs = 40;
      let remaining = ms;
      while (remaining > 0) {
        if (!(await waitIfPaused())) return false;
        const slice = Math.min(stepMs, remaining);
        await new Promise((resolve) => setTimeout(resolve, slice));
        if (isStale()) return false;
        if (!pausedRef.current) remaining -= slice;
      }
      return !isStale();
    };

    const setAndNotify = (nextPhase) => {
      setPhase(nextPhase);
      onPhase?.(nextPhase);
    };

    const stopAllControls = () => {
      activeControlsRef.current.forEach((ctrl) => ctrl.stop?.());
      activeControlsRef.current = [];
    };

    const stopRaf = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    const applyDomTransform = (id, pos) => {
      const entry = nodeRefs.current.get(id);
      if (!entry?.dome || !entry?.shadow) return;
      entry.dome.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0) scale(${pos.scale.toFixed(4)})`;
      entry.dome.style.zIndex = String(pos.zIndex);

      const shadowY = pos.y - (pos.liftY || 0);
      const sx = pos.scale * (pos.shadowScaleMul || 1);
      const sy = pos.scale * (1 + ((pos.shadowScaleMul || 1) - 1) * 0.65);
      entry.shadow.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${shadowY.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      entry.shadow.style.opacity = String((pos.shadowOpacity ?? 0.78).toFixed(3));
    };

    const renderAllInGrid = (list) => {
      const { width, height } = stageSizeRef.current;
      for (const c of list) {
        const pos = getGridPosition(c.gridSlot, width, height);
        applyDomTransform(c.id, pos);
      }
    };

    const animateClocheLift = async (cloche, open) => {
      const entry = nodeRefs.current.get(cloche.id);
      if (!entry?.dome || !entry?.shadow) return true;
      const { width, height } = stageSizeRef.current;
      const base = getGridPosition(cloche.gridSlot, width, height);
      const liftY = base.y - height * 0.112;

      if (open) {
        entry.dome.style.zIndex = String(REVEAL_Z_INDEX);
      }

      const controls = [
        animate(
          entry.dome,
          {
            x: base.x,
            y: open ? liftY : base.y,
            scale: open ? base.scale * 1.07 : base.scale,
          },
          {
            duration: open ? 0.75 : 0.6,
            ease: open ? [0.22, 1, 0.36, 1] : [0.32, 0, 0.18, 1],
          },
        ),
        animate(
          entry.shadow,
          {
            x: base.x,
            y: base.y,
            scaleX: open ? base.scale * 1.18 : base.scale,
            scaleY: open ? base.scale * 1.12 : base.scale,
            opacity: open ? 0.22 : 0.78,
          },
          {
            duration: open ? 0.75 : 0.6,
            ease: open ? [0.22, 1, 0.36, 1] : [0.32, 0, 0.18, 1],
          },
        ),
      ];

      activeControlsRef.current.push(...controls);
      await Promise.all(controls.map((c) => c.then(() => undefined).catch(() => undefined)));
      activeControlsRef.current = activeControlsRef.current.filter((c) => !controls.includes(c));

      if (!open && !isStale()) {
        entry.dome.style.zIndex = String(base.zIndex);
      }
      return !isStale();
    };

    /**
     * Smoothly run a single reference step inside the 60 FPS rAF loop.
     */
    const runSmoothFrame = (durationSec, onProgress, onTimerTick) =>
      new Promise((resolve) => {
        let elapsed = 0;
        let last = performance.now();

        const tick = (now) => {
          if (isStale()) {
            resolve(false);
            return;
          }
          const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
          last = now;

          if (!pausedRef.current) {
            elapsed = Math.min(durationSec, elapsed + dt);
            const t = durationSec > 0 ? elapsed / durationSec : 1;
            onProgress(t);
            onTimerTick?.(dt);

            if (elapsed >= durationSec) {
              resolve(true);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      });

    const run = async () => {
      stopAllControls();
      stopRaf();

      let currentCloches = cloneInitialCloches();
      setCloches(currentCloches);
      setFoodVisible(false);
      setFinalRevealActive(false);
      setClocheNumbers(new Map());
      setTimerValue(null);
      setTimerProgress(1);
      setGuessTimerValue(null);
      setGuessTimerProgress(1);
      setAndNotify("intro");

      renderAllInGrid(currentCloches);

      if (!(await sleep(750))) return;

      // Brief opening reveal on the center Mandhi cloche
      const initialOwner = currentCloches.find((c) => c.id === FOOD_OWNER_ID);
      if (initialOwner) {
        const { width, height } = stageSizeRef.current;
        setFoodPos(getGridPosition(initialOwner.gridSlot, width, height));
        setFoodVisible(true);
        setAndNotify("opening-reveal");

        if (!(await animateClocheLift(initialOwner, true))) return;
        if (!(await sleep(OPENING_REVEAL_HOLD_MS))) return;
        if (!(await animateClocheLift(initialOwner, false))) return;
        setFoodVisible(false);
        if (!(await sleep(260))) return;
      }

      // Compute exact scale factor so the reference choreography matches countdownDuration
      const targetShuffleSec = countdownDuration / Math.max(0.25, speedMultiplier);
      const timeScale = targetShuffleSec / TOTAL_REFERENCE_DURATION;

      let totalElapsed = 0;
      let lastDisplayed = countdownDuration;
      setTimerValue(countdownDuration);
      setTimerProgress(1);

      const updateCountdown = (dt) => {
        totalElapsed = Math.min(targetShuffleSec, totalElapsed + dt);
        const remaining = Math.max(0, targetShuffleSec - totalElapsed);
        setTimerProgress(targetShuffleSec > 0 ? remaining / targetShuffleSec : 0);

        const nextNum =
          remaining <= 0
            ? 0
            : Math.min(
                countdownDuration,
                Math.ceil((remaining / targetShuffleSec) * countdownDuration),
              );
        if (nextNum !== lastDisplayed) {
          lastDisplayed = nextNum;
          setTimerValue(nextNum > 0 ? nextNum : null);
        }
      };

      let currentPhase = "opening-reveal";

      for (const step of REFERENCE_STEPS) {
        if (!(await waitIfPaused())) return;

        if (step.phase !== currentPhase) {
          currentPhase = step.phase;
          setAndNotify(step.phase);
        }

        const { width, height } = stageSizeRef.current;

        if (step.type === "grid-swap") {
          const duration = step.duration * timeScale;

          // Map each moving cloche id to its smooth curved glide parameters
          const moveMap = new Map();
          for (const pair of step.pairs) {
            const first = currentCloches.find((c) => c.gridSlot === pair.a);
            const second = currentCloches.find((c) => c.gridSlot === pair.b);
            if (!first || !second) continue;

            moveMap.set(first.id, {
              start: getGridPosition(pair.a, width, height),
              end: getGridPosition(pair.b, width, height),
              isFront: pair.front === "a",
            });
            moveMap.set(second.id, {
              start: getGridPosition(pair.b, width, height),
              end: getGridPosition(pair.a, width, height),
              isFront: pair.front !== "a",
            });
          }

          const ok = await runSmoothFrame(
            duration,
            (t) => {
              const u = smoothstep(t);
              const arc = Math.sin(Math.PI * t);

              for (const c of currentCloches) {
                const mv = moveMap.get(c.id);
                if (!mv) {
                  applyDomTransform(c.id, getGridPosition(c.gridSlot, width, height));
                  continue;
                }

                const dx = mv.end.x - mv.start.x;
                const dy = mv.end.y - mv.start.y;
                const dist = Math.hypot(dx, dy) || 1;
                const perpX = -dy / dist;
                const perpY = dx / dist;
                const arcSign = mv.isFront ? 1 : -1;
                const curveAmp = Math.min(width * 0.042, dist * 0.2) * arcSign;
                const liftY = mv.isFront ? -height * 0.016 * arc : -height * 0.007 * arc;
                const scaleBoost = mv.isFront ? 0.06 * arc : -0.04 * arc;

                const baseX = mv.start.x + dx * u;
                const baseY = mv.start.y + dy * u;
                const baseScale = mv.start.scale + (mv.end.scale - mv.start.scale) * u;
                const baseZ = mv.start.zIndex + (mv.end.zIndex - mv.start.zIndex) * u;

                applyDomTransform(c.id, {
                  x: baseX + perpX * curveAmp * arc,
                  y: baseY + perpY * curveAmp * arc + liftY,
                  scale: baseScale + scaleBoost,
                  zIndex: Math.round(mv.isFront ? baseZ + 32 : Math.max(10, baseZ - 18)),
                  liftY,
                  shadowScaleMul: 1 + 0.06 * arc,
                  shadowOpacity: 0.78 - 0.18 * arc,
                });
              }
            },
            updateCountdown,
          );
          if (!ok) return;

          // Commit swapped grid slots cleanly (identity & hasFood never change)
          for (const pair of step.pairs) {
            currentCloches = applyGridSwap(currentCloches, pair.a, pair.b);
          }
          renderAllInGrid(currentCloches);
        } else if (step.type === "circle-morph-spin") {
          const morphInSec = step.morphInDuration * timeScale;
          const spinSec = step.spinDuration * timeScale;
          const morphOutSec = step.morphOutDuration * timeScale;

          const startGridPos = new Map();
          const circleAssign = new Map();
          for (const c of currentCloches) {
            startGridPos.set(c.id, getGridPosition(c.gridSlot, width, height));
            circleAssign.set(c.id, getCircleAssignment(c.gridSlot));
          }

          // Phase A: Smooth morph from 5x5 Grid -> 1+8+16 Concentric Circle
          const morphedIn = await runSmoothFrame(
            morphInSec,
            (t) => {
              const u = smoothstep(t);
              const liftArc = Math.sin(Math.PI * t);
              for (const c of currentCloches) {
                const start = startGridPos.get(c.id);
                const { ring, index } = circleAssign.get(c.id);
                const target = getCirclePosition(ring, index, 0, width, height);
                const liftY = -height * 0.01 * liftArc * (ring === 0 ? 0.4 : 1);
                applyDomTransform(c.id, {
                  x: start.x + (target.x - start.x) * u,
                  y: start.y + (target.y - start.y) * u + liftY,
                  scale: start.scale + (target.scale - start.scale) * u,
                  zIndex: Math.round(start.zIndex + (target.zIndex - start.zIndex) * u),
                  liftY,
                  shadowScaleMul: 1 + 0.05 * liftArc,
                  shadowOpacity: 0.78 - 0.14 * liftArc,
                });
              }
            },
            updateCountdown,
          );
          if (!morphedIn) return;

          // Phase B: Smooth eased counter-rotation in the circle formation
          const innerTotalRad = (step.innerSteps / CIRCLE_RINGS[1].count) * Math.PI * 2;
          const outerTotalRad = (step.outerSteps / CIRCLE_RINGS[2].count) * Math.PI * 2;

          const spun = await runSmoothFrame(
            spinSec,
            (t) => {
              const u = smoothstep(t);
              const innerAngle = innerTotalRad * u;
              const outerAngle = outerTotalRad * u;

              for (const c of currentCloches) {
                const { ring, index } = circleAssign.get(c.id);
                const extra = ring === 1 ? innerAngle : ring === 2 ? outerAngle : 0;
                const pos = getCirclePosition(ring, index, extra, width, height);
                applyDomTransform(c.id, pos);
              }
            },
            updateCountdown,
          );
          if (!spun) return;

          // Commit exact integer-step rotation -> zero jumping when morphing back!
          currentCloches = applyCircleRotation(currentCloches, step.innerSteps, step.outerSteps);

          // Phase C: Smooth morph from 1+8+16 Circle -> new 5x5 Grid positions
          const morphedOut = await runSmoothFrame(
            morphOutSec,
            (t) => {
              const u = smoothstep(t);
              const liftArc = Math.sin(Math.PI * t);
              for (const c of currentCloches) {
                const { ring, index } = getCircleAssignment(c.gridSlot);
                const start = getCirclePosition(ring, index, 0, width, height);
                const target = getGridPosition(c.gridSlot, width, height);
                const liftY = -height * 0.01 * liftArc * (ring === 0 ? 0.4 : 1);
                applyDomTransform(c.id, {
                  x: start.x + (target.x - start.x) * u,
                  y: start.y + (target.y - start.y) * u + liftY,
                  scale: start.scale + (target.scale - start.scale) * u,
                  zIndex: Math.round(start.zIndex + (target.zIndex - start.zIndex) * u),
                  liftY,
                  shadowScaleMul: 1 + 0.05 * liftArc,
                  shadowOpacity: 0.78 - 0.14 * liftArc,
                });
              }
            },
            updateCountdown,
          );
          if (!morphedOut) return;

          renderAllInGrid(currentCloches);
        }
      }

      stopRaf();
      setTimerValue(null);
      setTimerProgress(0);

      // Assign crisp 1..25 numbers strictly by final 5x5 grid slot (left->right, top->bottom)
      const numberMap = new Map();
      for (const c of currentCloches) {
        numberMap.set(c.id, c.gridSlot + 1);
      }
      setClocheNumbers(numberMap);

      // Commit exact final cloche state (food remains strictly hidden)
      renderAllInGrid(currentCloches);
      setCloches(currentCloches);

      if (!SHOW_FINAL_REVEAL) {
        // Exact moment the shuffle timer finishes: hide timer & show only the prompt
        setGuessTimerValue(null);
        setGuessTimerProgress(0);
        setAndNotify("done");
        return;
      }

      setAndNotify("guess");

      const totalGuessMs = guessDuration * 1000;
      setGuessTimerValue(guessDuration);
      setGuessTimerProgress(1);

      let guessElapsedMs = 0;
      let guessLastTick = performance.now();
      let guessLastDisplayed = guessDuration;

      const guessCompleted = await new Promise((resolve) => {
        const tickGuess = (now) => {
          if (isStale()) {
            resolve(false);
            return;
          }
          const delta = now - guessLastTick;
          guessLastTick = now;
          if (!pausedRef.current) {
            guessElapsedMs = Math.min(totalGuessMs, guessElapsedMs + delta);
            const remainingMs = Math.max(0, totalGuessMs - guessElapsedMs);
            setGuessTimerProgress(totalGuessMs > 0 ? remainingMs / totalGuessMs : 0);

            const nextNum =
              remainingMs <= 0
                ? 0
                : Math.min(
                    guessDuration,
                    Math.ceil((remainingMs / totalGuessMs) * guessDuration),
                  );
            if (nextNum !== guessLastDisplayed) {
              guessLastDisplayed = nextNum;
              setGuessTimerValue(nextNum > 0 ? nextNum : null);
            }
            if (remainingMs <= 0) {
              resolve(true);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tickGuess);
        };
        rafRef.current = requestAnimationFrame(tickGuess);
      });

      stopRaf();
      setGuessTimerValue(null);
      setGuessTimerProgress(0);
      if (!guessCompleted) return;

      if (!SHOW_FINAL_REVEAL) {
        // Keep all 25 cloches closed and numbered with answer hidden for now
        setAndNotify("done");
        return;
      }

      // Final Mandhi reveal: smoothly lift ONLY the true owning cloche
      const finalOwner = currentCloches.find((c) => c.hasFood);
      if (finalOwner) {
        const { width, height } = stageSizeRef.current;
        setFoodPos(getGridPosition(finalOwner.gridSlot, width, height));
        setFoodVisible(true);
        setFinalRevealActive(true);
        setAndNotify("final");

        if (!(await animateClocheLift(finalOwner, true))) return;
        await sleep(REVEAL_HOLD_MS);
      }
    };

    run();

    return () => {
      cancelled = true;
      stopRaf();
      stopAllControls();
      const resolvers = pauseResolversRef.current.splice(0);
      resolvers.forEach((resolve) => resolve());
    };
  }, [runKey, isStageReady, countdownDuration, guessDuration, speedMultiplier]);

  return (
    <Scene
      cloches={cloches}
      foodVisible={foodVisible}
      foodPos={foodPos}
      finalRevealActive={finalRevealActive}
      phase={phase}
      clocheNumbers={clocheNumbers}
      timerValue={timerValue}
      timerProgress={timerProgress}
      guessTimerValue={guessTimerValue}
      guessTimerProgress={guessTimerProgress}
      onStageResize={handleStageResize}
      registerClocheRef={registerClocheRef}
    />
  );
}
