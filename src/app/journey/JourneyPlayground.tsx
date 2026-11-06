"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { journeyStages, type JourneySnapshot, type JourneyStageIndex } from "@/lib/journey-playground";

const guided: JourneySnapshot = { ticketId: "", learnerName: "Sample learner", reference: "Training simulation", stage: 2, attention: "Follow-up needed", nextAction: "Complete the operations follow-up and then update the learner record if required." };

export function JourneyPlayground({ learners, roleLabel }: { learners: JourneySnapshot[]; roleLabel: string }) {
  const [mode, setMode] = useState<"guided" | "live">("guided");
  const [selectedId, setSelectedId] = useState(learners[0]?.ticketId ?? "");
  const [stage, setStage] = useState<JourneyStageIndex>(2);
  const [playing, setPlaying] = useState(false);
  const selected = useMemo(() => mode === "guided" ? { ...guided, stage } : learners.find((item) => item.ticketId === selectedId) ?? learners[0], [learners, mode, selectedId, stage]);
  useEffect(() => {
    if (!playing || mode !== "guided") return;
    const timer = window.setInterval(() => setStage((value) => (value === journeyStages.length - 1 ? 0 : value + 1) as JourneyStageIndex), 1300);
    return () => window.clearInterval(timer);
  }, [playing, mode]);
  const currentStage = selected ? journeyStages[selected.stage] : journeyStages[0];
  return <main className="shell journeyWorkspace">
    <header className="journeyHeader">
      <div><h1>Journey playground</h1><p>See how a learner moves through the post-sale journey. This view is read-only and never changes learner data.</p></div>
      <span className="journeyRoleScope">{roleLabel}</span>
    </header>
    <section className="journeyControls" aria-label="Journey controls">
      <div className="journeyMode" role="group" aria-label="Journey mode"><button type="button" className={mode === "guided" ? "selected" : ""} onClick={() => { setMode("guided"); setPlaying(false); }}>Guided example</button><button type="button" className={mode === "live" ? "selected" : ""} onClick={() => { setMode("live"); setPlaying(false); }}>Live learner</button></div>
      {mode === "guided" ? <div className="journeyPlayback"><button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? "Pause" : "Play journey"}</button><button type="button" className="secondary" onClick={() => { setPlaying(false); setStage(0); }}>Reset</button></div> : <label>Choose learner<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{learners.map((learner) => <option key={learner.ticketId} value={learner.ticketId}>{learner.learnerName} · {learner.reference}</option>)}</select></label>}
    </section>
    <section className="journeyExperience" aria-label="Customer journey visualisation">
      <div className="journeyMap">
        <div className="journeySky"><span className="journeySun" /></div>
        <ol className="journeyTrack" style={{ "--journey-progress": `${(currentStageIndex(selected) / (journeyStages.length - 1)) * 100}%` } as React.CSSProperties}>{journeyStages.map((item, index) => <li className={index < currentStageIndex(selected) ? "done" : index === currentStageIndex(selected) ? "current" : "future"} key={item.key}><button type="button" onClick={() => mode === "guided" && setStage(index as JourneyStageIndex)} disabled={mode === "live"} aria-current={index === currentStageIndex(selected) ? "step" : undefined}><span className="journeyStationIcon" aria-hidden="true">{index === 0 ? "↗" : index === 1 ? "⌂" : index === 2 ? "☎" : index === 3 ? "▣" : index === 4 ? "▱" : index === 5 ? "₹" : "✓"}</span><strong>{item.title}</strong><small>{item.detail}</small></button></li>)}</ol>
        {selected?.attention && <div className="journeySignal" style={{ "--signal-position": `${(currentStageIndex(selected) / (journeyStages.length - 1)) * 100}%` } as React.CSSProperties}>{selected.attention}</div>}
      </div>
      <aside className="journeyInspector"><p>{mode === "guided" ? "Training simulation" : "Live learner — read-only"}</p><h2>{selected?.learnerName ?? "No learner available"}</h2><span>{selected?.reference}</span><div className="journeyCurrentStage"><small>Current stage</small><strong>{currentStage.title}</strong><p>{currentStage.detail}</p></div><div className="journeyNextAction"><small>Safe next action</small><p>{selected?.nextAction ?? "There are no visible learners in your scope."}</p></div>{mode === "live" && selected ? <Link className="button" href={`/tickets/${selected.ticketId}`}>Open learner ticket</Link> : <p className="muted">Choose each stage to explain the journey.</p>}</aside>
    </section>
    <section className="journeyLegend" aria-label="Journey safeguards"><span><b>◉</b> Read-only view</span><span><b>◉</b> {roleLabel}</span><span><b>◉</b> Training simulation available</span></section>
  </main>;
}

function currentStageIndex(snapshot: JourneySnapshot | undefined) { return snapshot?.stage ?? 0; }
