import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useLoader } from "../../context/LoaderContext.jsx";

export default function RouteTransitionHandler() {
  const location = useLocation();
  const { visible, variant, showLoader, hideLoader } = useLoader();
  const prevKeyRef = useRef("");
  const isFirstRef = useRef(true);

  useEffect(() => {
    const key = `${location.pathname}${location.search}${location.hash}`;

    // Skip initial mount (initial page load / refresh)
    if (isFirstRef.current) {
      isFirstRef.current = false;
      prevKeyRef.current = key;
      return;
    }

    // No-op if same location
    if (prevKeyRef.current === key) return;
    prevKeyRef.current = key;

    // Don't override an active login/signup/logout branded loader.
    if (visible && (variant === "login" || variant === "signup" || variant === "logout")) {
      return;
    }

    showLoader({
      variant: "route",
      message: "Wait a moment with Trading DNA...",
      subMessage: "Preparing your workspace...",
      minDuration: 520,
    });
    hideLoader({ minDuration: 520 });
  }, [location.pathname, location.search, location.hash, visible, variant, showLoader, hideLoader]);

  return null;
}
