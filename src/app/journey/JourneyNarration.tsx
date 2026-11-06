"use client";

import { useEffect, useMemo, useState } from "react";
import type { JourneyNarration } from "@/lib/journey-narration";

type Voice = SpeechSynthesisVoice;

export function JourneyNarration({ narration, onNarrationChange }: { narration: JourneyNarration; onNarrationChange?: (enabled: boolean) => void }) {
  const [enabled, setEnabled] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const selectedVoice = useMemo(() => voices.find((voice) => voice.voiceURI === voiceURI), [voices, voiceURI]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const updateVoices = () => {
      const available = synth.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
      setVoices(available);
      setVoiceURI((current) => current || available.find((voice) => voice.default)?.voiceURI || available[0]?.voiceURI || "");
    };
    setSupported(true);
    updateVoices();
    synth.addEventListener("voiceschanged", updateVoices);
    return () => { synth.cancel(); synth.removeEventListener("voiceschanged", updateVoices); };
  }, []);

  useEffect(() => {
    if (!enabled || !supported) return;
    speak();
    // A stage change deliberately replaces the previous short explanation,
    // whether it came from guided playback or an explicit stage selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narration.speech, enabled, selectedVoice, supported]);

  function speak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(narration.speech);
    utterance.lang = selectedVoice?.lang || "en-IN";
    utterance.rate = .98;
    utterance.pitch = 1;
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synth.speak(utterance);
  }

  function toggleNarration() {
    const next = !enabled;
    setEnabled(next);
    onNarrationChange?.(next);
    if (next) window.setTimeout(speak, 0);
    else window.speechSynthesis?.cancel();
  }

  return <section className="journeyNarration" aria-label="Spoken guide narration">
    <div className="journeyNarrationCopy"><span>Operations guide</span><strong>{narration.heading}</strong><p aria-live="polite">{narration.caption}</p></div>
    <div className="journeyNarrationControls">
      {supported ? <>
        <button type="button" className={enabled ? "selected" : ""} aria-pressed={enabled} onClick={toggleNarration}>{enabled ? "Narration on" : "Enable narration"}</button>
        <button type="button" className="secondary" onClick={speak} disabled={!enabled}>{speaking ? "Speaking…" : "Replay"}</button>
        {voices.length > 1 && <label>Voice<select aria-label="Narration voice" value={voiceURI} onChange={(event) => setVoiceURI(event.target.value)}>{voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</option>)}</select></label>}
      </> : <p className="muted">Narration is unavailable in this browser. Captions remain available.</p>}
    </div>
  </section>;
}
