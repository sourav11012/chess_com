import { useCallback, useEffect, useRef, useState } from "react";
import { reviewMove } from "../services/analysisService";
import { moveKey } from "../utils/chess";

export function useGameReview(moves, currentIndex, enabled) {
  const cacheRef = useRef({});
  const controllerRef = useRef(null);
  const [reviews, setReviews] = useState({});
  const [isReviewing, setIsReviewing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const move = moves[currentIndex];
  const key = move ? moveKey(move) : null;
  const currentReview = key ? reviews[key] : null;

  const storeReview = useCallback((key, result) => {
    cacheRef.current = { ...cacheRef.current, [key]: result };
    setReviews(cacheRef.current);
  }, []);

  useEffect(() => {
    setIsLoading(false);
    if (!enabled || isReviewing || !move || currentReview) return;
    const controller = new AbortController();
    setError("");
    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const result = await reviewMove(move, controller.signal);
        if (!controller.signal.aborted) storeReview(key, result);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || "Could not connect to the analysis server.");
      } finally { if (!controller.signal.aborted) setIsLoading(false); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [move, key, currentReview, enabled, isReviewing, retry, storeReview]);

  useEffect(() => () => controllerRef.current?.abort(), [moves, enabled]);

  async function reviewGame() {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsReviewing(true); setError("");
    try {
      for (const move of moves) {
        if (controller.signal.aborted) break;
        const key = moveKey(move);
        if (!cacheRef.current[key] || cacheRef.current[key].category === "unrated") {
          const result = await reviewMove(move, controller.signal);
          if (!controller.signal.aborted) storeReview(key, result);
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message || "Could not connect to the analysis server.");
    } finally {
      if (controllerRef.current === controller) { controllerRef.current = null; setIsReviewing(false); }
    }
  }

  function retryMove() {
    if (key) {
      const next = { ...cacheRef.current }; delete next[key];
      cacheRef.current = next; setReviews(next);
    }
    setRetry(value => value + 1);
  }

  return { reviews, currentReview, isReviewing, isLoading, error, reviewGame, retryMove, stopReview: () => controllerRef.current?.abort() };
}
