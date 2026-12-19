import { useEffect, useRef, useState } from "react";

const soundNames = ["move", "capture", "check", "end"];

export function useChessSounds({ fen, currentMoveIndex, originalGame, lastMove, status }) {
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem("chesslab.sound") !== "off"; } catch { return true; }
  });
  const previousRef = useRef({ fen, currentMoveIndex, originalGame });
  const contextRef = useRef(null);
  const samplesRef = useRef(null);
  const sourceRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem("chesslab.sound", enabled ? "on" : "off"); } catch { /* Storage is optional. */ }
    if (!enabled) sourceRef.current?.stop();
    function unlock() {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!enabled || !AudioContext) return;
      try {
        if (!contextRef.current) contextRef.current = new AudioContext();
        const context = contextRef.current;
        context.resume().catch(() => {});
        if (!samplesRef.current) {
          samplesRef.current = Promise.all(soundNames.map(async name => {
            const response = await fetch(`/sounds/${name}.wav`);
            if (!response.ok) throw new Error("Sound unavailable");
            return [name, await context.decodeAudioData(await response.arrayBuffer())];
          })).then(Object.fromEntries).catch(() => { samplesRef.current = null; return null; });
        }
      } catch { /* Audio is optional when a browser or device cannot play it. */ }
    }
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, [enabled]);

  useEffect(() => () => {
    sourceRef.current?.stop();
    contextRef.current?.close().catch(() => {});
    contextRef.current = null;
    samplesRef.current = null;
    sourceRef.current = null;
  }, []);

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { fen, currentMoveIndex, originalGame };
    if (!enabled || previous.fen === fen || previous.originalGame !== originalGame || !samplesRef.current) return;
    const forward = currentMoveIndex > previous.currentMoveIndex;
    const name = !forward ? "move" : status === "Checkmate" || status === "Draw" ? "end" : status === "Check" ? "check" : lastMove?.captured ? "capture" : "move";
    let cancelled = false;
    samplesRef.current.then(samples => {
      if (cancelled || !samples || contextRef.current?.state !== "running") return;
      const context = contextRef.current;
      sourceRef.current?.stop();
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = 0.35;
      source.buffer = samples[name];
      source.connect(gain); gain.connect(context.destination);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.start(); sourceRef.current = source;
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [fen, currentMoveIndex, originalGame, lastMove, status, enabled]);

  return { enabled, toggle: () => setEnabled(value => !value) };
}
