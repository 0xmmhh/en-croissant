import { Button } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import classes from "./ResignHoldButton.module.css";

const HOLD_DURATION_MS = 800;
const HINT_TIMEOUT_MS = 2000;

export default function ResignHoldButton({
  label,
  holdHint,
  onConfirm,
}: {
  label: string;
  holdHint: string;
  onConfirm: () => void;
}) {
  const [labelMode, setLabelMode] = useState<"idle" | "hint">("idle");
  const [stickyStyle, setStickyStyle] = useState(false);

  const barRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef<number | null>(null);
  const barResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdingRef = useRef(false);
  const doneRef = useRef(false);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const stickyRef = useRef(false);
  const startTimeRef = useRef(0);

  const isPointerOrFocusHere = () => hoveredRef.current || focusedRef.current;

  const clearHintTimer = () => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  };

  const cancelBarReset = () => {
    if (barResetTimerRef.current !== null) {
      clearTimeout(barResetTimerRef.current);
      barResetTimerRef.current = null;
    }
  };

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const resetBarImmediate = () => {
    const bar = barRef.current;
    if (!bar) return;
    bar.style.transition = "none";
    bar.style.transform = "scaleX(0)";
  };

  const scheduleStickyHint = (ms: number) => {
    clearHintTimer();
    stickyRef.current = true;
    setStickyStyle(true);
    setLabelMode("hint");
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      stickyRef.current = false;
      setStickyStyle(false);
      if (!isPointerOrFocusHere()) {
        setLabelMode("idle");
      }
    }, ms);
  };

  const startHold = () => {
    if (holdingRef.current || doneRef.current) return;
    holdingRef.current = true;
    startTimeRef.current = performance.now();
    clearHintTimer();
    stickyRef.current = false;
    setStickyStyle(false);
    setLabelMode("hint");
    cancelBarReset();
    stopLoop();
    resetBarImmediate();

    const tick = (now: number) => {
      if (!holdingRef.current) return;
      const p = Math.min(1, (now - startTimeRef.current) / HOLD_DURATION_MS);
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${p})`;
      }
      if (p >= 1) {
        holdingRef.current = false;
        rafRef.current = null;
        doneRef.current = true;
        resetBarImmediate();
        onConfirm();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const endHold = () => {
    if (!holdingRef.current || doneRef.current) return;
    holdingRef.current = false;
    stopLoop();
    const bar = barRef.current;
    if (bar) {
      bar.style.transition = "transform 150ms ease";
      bar.style.transform = "scaleX(0)";
    }
    cancelBarReset();
    barResetTimerRef.current = setTimeout(() => {
      resetBarImmediate();
      barResetTimerRef.current = null;
    }, 160);

    if (isPointerOrFocusHere()) {
      setLabelMode("hint");
    } else {
      scheduleStickyHint(HINT_TIMEOUT_MS);
    }
  };

  useEffect(() => {
    return () => {
      holdingRef.current = false;
      stopLoop();
      cancelBarReset();
      clearHintTimer();
    };
  }, []);

  return (
    <Button
      data-testid="resign-hold-button"
      variant="default"
      className={`${classes.resign}${stickyStyle ? ` ${classes.suggest}` : ""}`}
      aria-label={holdHint}
      onPointerEnter={() => {
        hoveredRef.current = true;
        if (!holdingRef.current && !doneRef.current) {
          clearHintTimer();
          stickyRef.current = false;
          setStickyStyle(false);
          setLabelMode("hint");
        }
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
        if (holdingRef.current) {
          endHold();
        } else if (!stickyRef.current && !focusedRef.current) {
          setLabelMode("idle");
        }
      }}
      onFocus={() => {
        focusedRef.current = true;
        if (!holdingRef.current && !doneRef.current) {
          setLabelMode("hint");
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        if (holdingRef.current) {
          endHold();
        } else if (!stickyRef.current && !hoveredRef.current) {
          setLabelMode("idle");
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        startHold();
      }}
      onPointerUp={endHold}
      onPointerCancel={endHold}
      onKeyDown={(e) => {
        if ((e.code === "Space" || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.code === "Space" || e.key === "Enter") {
          e.preventDefault();
          endHold();
        }
      }}
      onClick={(e) => e.preventDefault()}
      leftSection={<IconX />}
    >
      <span className={classes.lblGrid}>
        <span
          data-testid="resign-label-idle"
          className={`${classes.lblItem}${labelMode === "idle" ? "" : ` ${classes.lblHidden}`}`}
        >
          {label}
        </span>
        <span
          data-testid="resign-label-hint"
          className={`${classes.lblItem}${labelMode === "hint" ? "" : ` ${classes.lblHidden}`}`}
        >
          {holdHint}
        </span>
      </span>
      <span
        ref={barRef}
        className={classes.holdBar}
        data-testid="resign-hold-bar"
        aria-hidden="true"
      />
    </Button>
  );
}
