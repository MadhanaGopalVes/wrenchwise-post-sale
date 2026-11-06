"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { JourneyNarration as Narration } from "@/lib/journey-narration";

type Voice = SpeechSynthesisVoice;

export function JourneyNarration({ narration, playing, onNarrationChange, onFinished }: { narration: Narration; playing: boolean; onNarrationChange: (enabled: boolean) => void; onFinished: () => void }) {
  const [enabled, setEnabled] = useState(false);
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voiceURI, setVoiceURI] = useState("");
  const utteranceKey = useRef(0);
  const selectedVoice = useMemo(() => voices.find((voice) => voice.voiceURI === voiceURI), [voices, voiceURI]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      const available = synth.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
      setVoices(available);
      setVoiceURI((current) => current || available.find((voice) => voice.default)?.voiceURI || available[0]?.voiceURI || "");
    };
    setSupported(true); loadVoices(); synth.addEventListener("voiceschanged", loadVoices);
    return () => { synth.cancel(); synth.removeEventListener("voiceschanged", loadVoices); };
  }, []);

  useEffect(() => {
    if (!enabled || !playing || !supported) return;
    speak(true);
    // The stage change starts one complete utterance; only its own `onend` advances playback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narration.speech, playing, enabled, supported, selectedVoice]);

  function speak(advanceAfter = false) {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const key = ++utteranceKey.current;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(narration.speech);
    utterance.lang = selectedVoice?.lang || "en-IN";
    utterance.rate = .91;
    utterance.pitch = 1;
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.onstart = () => key === utteranceKey.current && setSpeaking(true);
    utterance.onend = () => { if (key === utteranceKey.current) { setSpeaking(false); if (advanceAfter) onFinished(); } };
    utterance.onerror = () => key === utteranceKey.current && setSpeaking(false);
    synth.speak(utterance);
  }

  function toggleVoice() {
    const next = !enabled;
    setEnabled(next); onNarrationChange(next);
    if (!next) { utteranceKey.current += 1; window.speechSynthesis.cancel(); setSpeaking(false); }
  }

  return <section className="journeyNarration journeyCaptionBar" aria-label="Spoken guide narration">
    <div className="journeyNarrationCopy"><span>Operations guide</span><strong>{narration.heading}</strong><p aria-live="polite">{narration.caption}</p></div>
    <div className="journeyNarrationControls">
      {supported ? <><button type="button" className={enabled ? "selected" : ""} aria-pressed={enabled} onClick={toggleVoice}>{enabled ? "Voice on" : "Enable voice"}</button><button type="button" className="secondary" onClick={() => speak(false)} disabled={!enabled}>{speaking ? "Speaking…" : "Replay"}</button>{voices.length > 1 && <label>Voice<select aria-label="Narration voice" value={voiceURI} onChange={(event) => setVoiceURI(event.target.value)}>{voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</option>)}</select></label>}</> : <p className="muted">Audio is unavailable in this browser. The caption remains visible.</p>}
    </div>
  </section>;
}
