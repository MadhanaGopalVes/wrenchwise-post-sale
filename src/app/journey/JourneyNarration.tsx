"use client";

import { useEffect, useRef, useState } from "react";
import { journeyCharacterManifest } from "@/lib/journey-characters";
import type { JourneyDialogue } from "@/lib/journey-dialogue";
import { requestNarrationAudio } from "@/lib/journey-audio";
import { narrationDwellMs } from "@/lib/journey-narration";

type Props = {
  dialogue: JourneyDialogue;
  playing: boolean;
  onNarrationChange: (enabled: boolean) => void;
  onSpeechStateChange: (speaking: boolean) => void;
  onFinished: () => void;
};

/** The cloud-style stage narrator. Cloud audio remains backend-only; browser speech is the safe default. */
export function JourneyNarration({ dialogue, playing, onNarrationChange, onSpeechStateChange, onFinished }: Props) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captionsVisible, setCaptionsVisible] = useState(true);
  const [speed, setSpeed] = useState(dialogue.speed);
  const [message, setMessage] = useState("Captions remain available even when device narration is off.");
  const utteranceKey = useRef(0);
  const completionTimer = useRef<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSupported("speechSynthesis" in window);
    return () => stopNarration();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSpeed(dialogue.speed);
    setPaused(false);
    if (playing && !muted) void playNarration(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialogue.speech, playing]);

  function clearCompletionTimer() {
    if (completionTimer.current !== null) {
      window.clearTimeout(completionTimer.current);
      completionTimer.current = null;
    }
  }

  function stopNarration() {
    utteranceKey.current += 1;
    clearCompletionTimer();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    audio.current?.pause();
    audio.current = null;
    setSpeaking(false);
    onSpeechStateChange(false);
  }

  function finish(key: number, advanceAfter: boolean, fallback = false) {
    if (key !== utteranceKey.current) return;
    clearCompletionTimer();
    setSpeaking(false);
    setPaused(false);
    onSpeechStateChange(false);
    if (fallback) setMessage("Device narration ended early. The full caption remains visible and the guide can continue.");
    if (advanceAfter) onFinished();
  }

  function preferredVoice() {
    return window.speechSynthesis.getVoices().find((voice) => voice.default && voice.lang.toLowerCase().startsWith("en"))
      ?? window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith("en"));
  }

  function scheduleFallback(key: number, advanceAfter: boolean) {
    completionTimer.current = window.setTimeout(() => {
      if (key !== utteranceKey.current) return;
      window.speechSynthesis.cancel();
      finish(key, advanceAfter, true);
    }, narrationDwellMs(dialogue.speech) / Math.max(speed, .65));
  }

  function playBrowserSpeech(key: number, advanceAfter: boolean) {
    if (!supported) {
      setMessage("Audio is unavailable in this browser. The full guide caption remains visible.");
      return;
    }
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(dialogue.speech);
    const voice = preferredVoice();
    utterance.lang = voice?.lang || dialogue.language;
    utterance.rate = speed;
    if (voice) utterance.voice = voice;
    utterance.onstart = () => {
      if (key !== utteranceKey.current) return;
      setMessage("Using this device’s voice. A configured cloud narrator will take over when enabled.");
      setSpeaking(true);
      onSpeechStateChange(true);
    };
    utterance.onend = () => finish(key, advanceAfter);
    utterance.onerror = () => finish(key, advanceAfter, true);
    scheduleFallback(key, advanceAfter);
    synth.speak(utterance);
  }

  async function playNarration(advanceAfter = false) {
    if (muted) {
      setMessage("Narration is muted. Captions remain available.");
      return;
    }
    onNarrationChange(true);
    const key = ++utteranceKey.current;
    clearCompletionTimer();
    audio.current?.pause();
    if (supported) window.speechSynthesis.cancel();
    const result = await requestNarrationAudio({ text: dialogue.speech, language: dialogue.language, speed });
    if (key !== utteranceKey.current) return;
    if (result.mode === "cloud") {
      const cloudAudio = new Audio(result.audioUrl);
      audio.current = cloudAudio;
      cloudAudio.playbackRate = speed;
      cloudAudio.onplay = () => { setSpeaking(true); onSpeechStateChange(true); setMessage("Playing the configured cloud narrator."); };
      cloudAudio.onended = () => finish(key, advanceAfter);
      cloudAudio.onerror = () => playBrowserSpeech(key, advanceAfter);
      try { await cloudAudio.play(); } catch { playBrowserSpeech(key, advanceAfter); }
      return;
    }
    setMessage(result.reason);
    playBrowserSpeech(key, advanceAfter);
  }

  function pauseNarration() {
    if (!speaking) return;
    if (audio.current) audio.current.pause();
    if (supported) window.speechSynthesis.pause();
    clearCompletionTimer();
    setPaused(true);
    setSpeaking(false);
    onSpeechStateChange(false);
    setMessage("Narration paused. Select Play narration to hear this stage again.");
  }

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    onNarrationChange(!next);
    if (next) {
      stopNarration();
      setMessage("Narration is muted. Captions remain available.");
    }
  }

  return <section className="journeyNarration journeyCaptionBar journeyCloudNarration" aria-label="Wise narration and subtitles">
    <i className="journeyCloudLobe journeyCloudLobe-one" aria-hidden="true" />
    <i className="journeyCloudLobe journeyCloudLobe-two" aria-hidden="true" />
    <i className="journeyCloudLobe journeyCloudLobe-three" aria-hidden="true" />
    <div className="journeyCloudBody">
      <div className="journeyNarratorIdentity">
        <img src={journeyCharacterManifest.wise.portraitPath} alt="Wise, the WrenchWise narrator bot" />
        <span><b>Wise</b><small>Narrator bot</small></span>
      </div>
      <div className="journeyNarrationCopy">
        <strong>{dialogue.heading}</strong>
        {captionsVisible && <p aria-live="polite">{dialogue.caption}</p>}
        <small className="journeyNarrationStatus" role="status">{message}</small>
      </div>
      <div className="journeyNarrationControls" aria-label="Narration controls">
        <button type="button" title={paused ? "Resume narration" : speaking ? "Narrating" : "Play narration"} aria-label={paused ? "Resume narration" : speaking ? "Narrating" : "Play narration"} onClick={() => void playNarration(false)} disabled={muted}>{paused ? "▶" : speaking ? "●" : "▶"}</button>
        <button type="button" title="Pause narration" aria-label="Pause narration" onClick={pauseNarration} disabled={!speaking}>Ⅱ</button>
        <button type="button" title="Replay narration" aria-label="Replay narration" onClick={() => void playNarration(false)} disabled={muted}>↻</button>
        <button type="button" className={muted ? "selected" : "secondary"} title={muted ? "Unmute narration" : "Mute narration"} aria-label={muted ? "Unmute narration" : "Mute narration"} aria-pressed={muted} onClick={toggleMute}>{muted ? "🔇" : "🔊"}</button>
        <button type="button" className={captionsVisible ? "selected" : "secondary"} title={captionsVisible ? "Hide captions" : "Show captions"} aria-label={captionsVisible ? "Hide captions" : "Show captions"} aria-pressed={captionsVisible} onClick={() => setCaptionsVisible((value) => !value)}>CC</button>
        <label title="Narration speed"><span className="srOnly">Narration speed</span><select aria-label="Narration speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value={.8}>0.8×</option><option value={.9}>0.9×</option><option value={1}>1×</option><option value={1.1}>1.1×</option></select></label>
      </div>
    </div>
  </section>;
}
