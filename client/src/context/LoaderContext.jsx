import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const LoaderContext = createContext(null);

const DEFAULTS = {
  login: {
    message: "Wait a moment with Trading DNA...",
    subMessage: "Verifying your credentials & syncing live market feeds...",
    minDuration: 1200,
  },
  signup: {
    message: "Building your Trading DNA profile...",
    subMessage: "Setting up your Trading Journal & Habit Engine...",
    minDuration: 1400,
  },
  route: {
    message: "Wait a moment with Trading DNA...",
    subMessage: "Preparing your workspace...",
    minDuration: 500,
  },
  logout: {
    message: "Securing your Trading DNA session...",
    subMessage: "Logging you out safely...",
    minDuration: 700,
  },
};

export function LoaderProvider({ children }) {
  const [state, setState] = useState({
    visible: false,
    phase: "hidden", // hidden | enter | exit
    message: DEFAULTS.route.message,
    subMessage: DEFAULTS.route.subMessage,
    variant: "route",
  });
  const hideTimerRef = useRef(null);
  const shownAtRef = useRef(0);
  const minDurationRef = useRef(0);

  const clearHideTimer = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const showLoader = useCallback(({ message, subMessage, variant = "route", minDuration } = {}) => {
    clearHideTimer();
    const def = DEFAULTS[variant] || DEFAULTS.route;
    shownAtRef.current = Date.now();
    minDurationRef.current = typeof minDuration === "number" ? minDuration : def.minDuration;
    setState({
      visible: true,
      phase: "enter",
      message: message || def.message,
      subMessage: subMessage || def.subMessage,
      variant,
    });
  }, []);

  const hideLoader = useCallback((opts = {}) => {
    clearHideTimer();
    const minDuration = typeof opts.minDuration === "number" ? opts.minDuration : minDurationRef.current;
    const elapsed = Date.now() - (shownAtRef.current || 0);
    const remaining = Math.max(0, minDuration - elapsed);

    hideTimerRef.current = setTimeout(() => {
      setState((s) => (s.visible ? { ...s, phase: "exit" } : s));
      // allow fade-out to finish before unmounting
      hideTimerRef.current = setTimeout(() => {
        setState((s) => ({ ...s, visible: false, phase: "hidden" }));
        hideTimerRef.current = null;
      }, 260);
    }, remaining);
  }, []);

  const triggerTransition = useCallback(async (callback, options = {}) => {
    const variant = options.variant || "route";
    const def = DEFAULTS[variant] || DEFAULTS.route;
    const minDuration = typeof options.minDuration === "number" ? options.minDuration : def.minDuration;
    showLoader({ ...options, variant, minDuration });
    try {
      const result = typeof callback === "function" ? await callback() : undefined;
      hideLoader({ minDuration });
      return result;
    } catch (err) {
      hideLoader({ minDuration: 0 });
      throw err;
    }
  }, [showLoader, hideLoader]);

  useEffect(() => () => clearHideTimer(), []);

  const value = useMemo(() => ({
    ...state,
    showLoader,
    hideLoader,
    triggerTransition,
  }), [state, showLoader, hideLoader, triggerTransition]);

  return <LoaderContext.Provider value={value}>{children}</LoaderContext.Provider>;
}

export function useLoader() {
  const ctx = useContext(LoaderContext);
  if (!ctx) throw new Error("useLoader must be used within LoaderProvider");
  return ctx;
}

export const LOADER_DEFAULTS = DEFAULTS;
