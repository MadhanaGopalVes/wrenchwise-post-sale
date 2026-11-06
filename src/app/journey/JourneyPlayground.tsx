"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { journeyStages, type JourneySnapshot, type JourneyStageIndex } from "@/lib/journey-playground";
import { narrationForJourney } from "@/lib/journey-narration";
import { JourneyNarration } from "./JourneyNarration";

const guided: JourneySnapshot = { ticketId: "", learnerName: "Sample learner", reference: "Training simulation", stage: 2, attention: "Follow-up needed", nextAction: "Complete the operations follow-up and then update the learner record if required." };
const JourneyScene = dynamic(() => import("./JourneyScene"), { ssr: false, loading: () => <div className="journeySceneLoading">Preparing the 3D journey world…</div> });

export function JourneyPlayground({ learners, roleLabel }: { learners: JourneySnapshot[]; roleLabel: string }) {
  const [mode, setMode] = useState<"guided" | "live">("guided");
  const [selectedId, setSelectedId] = useState(learners[0]?.ticketId ?? "");
  const [stage, setStage] = useState<JourneyStageIndex>(2);
  const [playing, setPlaying] = useState(false);
  const [narrationEnabled, setNarrationEnabled] = useState(false);
  const selected = useMemo(() => mode === "guided" ? { ...guided, stage } : learners.find((item) => item.ticketId === selectedId) ?? learners[0], [learners, mode, selectedId, stage]);
  useEffect(() => {
    if (!playing || mode !== "guided") return;
    const timer = window.setInterval(() => setStage((value) => (value === journeyStages.length - 1 ? 0 : value + 1) as JourneyStageIndex), 6500);
    return () => window.clearInterval(timer);
  }, [playing, mode]);
  const currentStage = selected ? journeyStages[selected.stage] : journeyStages[0];
  const narration = narrationForJourney(selected ?? guided, mode === "guided");
  return <main className="shell journeyWorkspace">
    <header className="journeyHeader">
      <div><h1>Journey playground</h1><p>See how a learner moves through the post-sale journey. This view is read-only and never changes learner data.</p></div>
      <span className="journeyRoleScope">{roleLabel}</span>
    </header>
    <section className="journeyControls" aria-label="Journey controls">
      <div className="journeyMode" role="group" aria-label="Journey mode"><button type="button" className={mode === "guided" ? "selected" : ""} onClick={() => { setMode("guided"); setPlaying(false); }}>Guided example</button><button type="button" className={mode === "live" ? "selected" : ""} onClick={() => { setMode("live"); setPlaying(false); }}>Live learner</button></div>
      {mode === "guided" ? <div className="journeyPlayback"><button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? "Pause" : narrationEnabled ? "Play with narration" : "Play journey"}</button><button type="button" className="secondary" onClick={() => { setPlaying(false); setStage(0); }}>Reset</button></div> : <label>Choose learner<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{learners.map((learner) => <option key={learner.ticketId} value={learner.ticketId}>{learner.learnerName} · {learner.reference}</option>)}</select></label>}
    </section>
    <section className="journeyExperience journey3dExperience" aria-label="Animated 3D customer journey visualisation">
      <div className="journeyMap journey3dMap"><JourneyScene stage={currentStageIndex(selected) as JourneyStageIndex} playing={playing} guided={mode === "guided"} narrationEnabled={narrationEnabled} />{mode === "guided" && <nav className="journeyStageButtons" aria-label="Choose a training stage">{journeyStages.map((item, index) => <button type="button" className={index === currentStageIndex(selected) ? "selected" : ""} onClick={() => setStage(index as JourneyStageIndex)} key={item.key}>{item.title}</button>)}</nav>}</div>
      <aside className="journeyInspector"><p>{mode === "guided" ? "Training simulation" : "Live learner — read-only"}</p><h2>{selected?.learnerName ?? "No learner available"}</h2><span>{selected?.reference}</span><div className="journeyCurrentStage"><small>Current stage</small><strong>{currentStage.title}</strong><p>{currentStage.detail}</p></div><div className="journeyNextAction"><small>Safe next action</small><p>{selected?.nextAction ?? "There are no visible learners in your scope."}</p></div><JourneyNarration narration={narration} onNarrationChange={setNarrationEnabled} />{mode === "live" && selected ? <Link className="button" href={`/tickets/${selected.ticketId}`}>Open learner ticket</Link> : <p className="muted">Choose a stage to hear or read its explanation.</p>}</aside>
    </section>
    <section className="journeyLegend" aria-label="Journey safeguards"><span><b>◉</b> Read-only view</span><span><b>◉</b> {roleLabel}</span><span><b>◉</b> Two-character training simulation</span><span>Drag to rotate the 3D world</span></section>
  </main>;
}

function currentStageIndex(snapshot: JourneySnapshot | undefined) { return snapshot?.stage ?? 0; }
