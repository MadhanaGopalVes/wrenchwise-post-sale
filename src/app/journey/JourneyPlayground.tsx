"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { journeyStages, type JourneyStageIndex } from "@/lib/journey-playground";
import { dialogueForJourneyStage, dialogueQueueForJourneyStage } from "@/lib/journey-dialogue";
import { JourneyNarration } from "./JourneyNarration";

const JourneyScene = dynamic(() => import("./JourneyScene"), { ssr: false, loading: () => <div className="journeySceneLoading">Preparing the journey world…</div> });

export function JourneyPlayground({ roleLabel }: { roleLabel: string }) {
  const [stage, setStage] = useState<JourneyStageIndex>(0);
  const [playing, setPlaying] = useState(false);
  const [travelling, setTravelling] = useState(false);
  const [dialogueLine, setDialogueLine] = useState(0);
  const [narrationEnabled, setNarrationEnabled] = useState(false);
  const dialogue = dialogueForJourneyStage(stage, dialogueLine);

  function advanceSequence() {
    const queue = dialogueQueueForJourneyStage(stage);
    if (dialogueLine < queue.length - 1) {
      setDialogueLine((line) => line + 1);
      return;
    }
    if (stage === journeyStages.length - 1) {
      setPlaying(false);
      return;
    }
    setDialogueLine(0);
    setTravelling(true);
    setStage((value) => (value + 1) as JourneyStageIndex);
  }

  function selectStage(nextStage: JourneyStageIndex) {
    setPlaying(false);
    setDialogueLine(0);
    setStage(nextStage);
    setTravelling(true);
  }

  function reset() {
    setPlaying(false);
    setDialogueLine(0);
    setStage(0);
    setTravelling(true);
  }

  return <main className="shell journeyWorkspace">
    <header className="journeyHeader">
      <div><h1>Journey playground</h1><p>Follow a fictional learner and an Operations guide through the WrenchWise post-sale journey. This is training-only and never reads or changes learner records.</p></div>
      <span className="journeyRoleScope">{roleLabel}</span>
    </header>
    <section className="journeyControls" aria-label="Guided journey controls">
      <div className="journeyToolbar">
        <div className="journeyMode"><strong>Guided example</strong><small>Fictional training simulation</small></div>
        <div className="journeyPlayback"><button type="button" onClick={() => setPlaying((value) => !value)}>{playing ? "Pause journey" : narrationEnabled ? "Play with narration" : "Play journey"}</button><button type="button" className="secondary" onClick={reset}>Reset</button></div>
      </div>
      <nav className="journeyStageRail" aria-label="Choose a training stage">{journeyStages.map((item, index) => <button type="button" className={index === stage ? "selected" : ""} aria-current={index === stage ? "step" : undefined} onClick={() => selectStage(index as JourneyStageIndex)} key={item.key}><span>{index + 1}</span>{item.title}</button>)}</nav>
    </section>
    <section className="journeyExperience journey3dExperience" aria-label="Animated guided learner journey">
      <div className="journeyMap journey3dMap"><JourneyScene stage={stage} travelling={travelling} dialogue={dialogue} onArrival={() => setTravelling(false)} /><JourneyNarration dialogue={dialogue} playing={playing && !travelling} onNarrationChange={setNarrationEnabled} onFinished={advanceSequence} /></div>
    </section>
    <section className="journeyLegend" aria-label="Journey safeguards"><span><b>◉</b> Training-only example</span><span><b>◉</b> No learner data</span><span><b>◉</b> Captions always visible</span><span><b>◉</b> Audio optional</span></section>
  </main>;
}
