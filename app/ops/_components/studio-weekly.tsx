"use client";

import { useState } from "react";
import { addCalendarDays, resolveOpsWeekBounds } from "@/lib/ops/social-performance";
import { decision, reviewKey, type Decision } from "@/lib/ops/studio-library";
import type { StudioPackage } from "@/lib/ops/studio-package";
import { brands, currentPackages } from "@/lib/ops/studio-reserve";
import { Media } from "./studio-media";
import styles from "./studio.module.css";

const choices = ["Keep", "Revise", "Skip", "Draft"] as const;

function buildRows(packages: StudioPackage[], today: string) {
  return currentPackages(packages).flatMap(pkg => {
    // Older local imports predate the reviewWeek field. Pin their first board week.
    const key = "studio.week." + pkg.digest;
    const initial = pkg.reviewWeek ?? localStorage.getItem(key) ?? today;
    if (!pkg.reviewWeek) localStorage.setItem(key, initial);
    return pkg.drafts.map(draft => ({
      pkg, draft, key: reviewKey(pkg, draft.id),
      review: {week: initial, ...decision(pkg, draft)},
    }));
  });
}

type Row = ReturnType<typeof buildRows>[number];

function Card({row, selected, toggle, save}: {
  row: Row;
  selected: boolean;
  toggle: () => void;
  save: (change: Partial<Decision>) => void;
}) {
  const [slide, setSlide] = useState(0);
  const {pkg, draft, review} = row;
  const media = draft.media;
  const type = media.length > 1 ? "Carousel" : !media.length ? "Text" :
    pkg.blobs.get(media[0])?.type === "video/mp4" ? "Video" : "Graphic";
  return <article className={styles.card} data-selected={selected}>
    <div className={styles.bar}>
      <label><input type="checkbox" checked={selected} onChange={toggle}
        aria-label={"Select " + draft.id}/> {draft.id}</label>
      <small>{type} · {review.choice}</small>
    </div>
    <div className={styles.source}>{brands[pkg.brand].label} · {pkg.campaign?.title??pkg.packageId} · r{pkg.revision}</div>
    {media.length ? <Media key={media[slide]} pkg={pkg} id={media[slide]}/> :
      <blockquote>{review.body}</blockquote>}
    {media.length > 1 && <nav aria-label="Carousel slides">
      {media.map((id, i) => <button key={id} aria-pressed={slide === i}
        onClick={()=>setSlide(i)}> {i+1} </button>)}
    </nav>}
    <label>Caption
      <textarea rows={6} value={review.body} maxLength={5000}
        onChange={e=>save({body:e.target.value, choice:"Draft"})}/>
    </label>
    <label>Private revision note
      <input type="text" value={review.note} maxLength={1500} placeholder="Describe the change"
        onChange={e=>save({note:e.target.value, choice:"Revise"})}/>
    </label>
    <nav>{choices.map(choice=><button key={choice}
      disabled={choice==="Keep" && !review.body.trim()}
      aria-pressed={review.choice===choice} onClick={()=>save({choice})}>{choice}</button>)}</nav>
  </article>;
}

function label(day: string) {
  return new Date(day+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
}

export function WeeklyReview({packages}: {packages: StudioPackage[]}) {
  const today = resolveOpsWeekBounds().weekStart;
  const [rows,setRows] = useState(()=>buildRows(packages,today));
  const [week,setWeek] = useState(today);
  const [picked,setPicked] = useState<string[]>([]);
  const [filter,setFilter] = useState("All");
  const [message,setMessage] = useState("");
  const [editing,setEditing] = useState("");
  const weekly = rows.filter(r=>r.review.week===week);
  const visible = weekly.filter(r=>filter==="All" || r.review.choice===filter || r.key===editing);
  const selected = visible.filter(r=>picked.includes(r.key));
  const reviewed = weekly.filter(r=>r.review.choice!=="Draft").length;
  const kept = weekly.filter(r=>r.review.choice==="Keep").length;
  const end = addCalendarDays(week,6);

  function navigate(next:string) {
    setEditing("");
    setWeek(next);
    setPicked([]);
    setFilter("All");
    setMessage("");
  }
  function update(targets:Row[], change:Partial<Decision>) {
    setEditing(change.body!==undefined || change.note!==undefined ? targets[0].key : "");
    const done = new Set<string>();
    change={...change,editId:crypto.randomUUID()};
    try {
      for(const row of targets) {
        const saved = decision(row.pkg,row.draft);
        if (saved.body!==row.review.body || saved.choice!==row.review.choice ||
          saved.note!==row.review.note || (saved.week && saved.week!==row.review.week)) throw Error();
        localStorage.setItem(row.key,JSON.stringify({...row.review,...change}));
        done.add(row.key);
      }
      setMessage(done.size===1 ? "Saved locally" : done.size+" drafts updated locally");
    } catch {
      setMessage("Saved "+done.size+" of "+targets.length+". Check storage or reload for changes in another tab.");
    }
    setRows(rows.map(r=>done.has(r.key)?{...r,review:{...r.review,...change}}:r));
    setPicked(picked.filter(k=>!done.has(k)));
  }

  return <>
    <div className={styles.bar}>
      <nav aria-label="Review week">
        <button aria-label="Previous week" onClick={()=>navigate(addCalendarDays(week,-7))}>←</button>
        <strong>{label(week)} – {label(end)}, {end.slice(0,4)}</strong>
        <button aria-label="Next week" onClick={()=>navigate(addCalendarDays(week,7))}>→</button>
        {week!==today && <button onClick={()=>navigate(today)}>This week</button>}
      </nav>
      <strong>{reviewed} of {weekly.length} reviewed · {kept} kept</strong>
    </div>
    <progress aria-label="Review progress" value={reviewed} max={weekly.length||1}/>
    <div className={styles.tools}>
      <select aria-label="Filter review decisions" value={filter}
        onChange={e=>{setFilter(e.target.value);setPicked([]);setEditing("")}}>
        <option value="All">All drafts</option>
        {choices.map(c=><option key={c}>{c}</option>)}
      </select>
      <label><input type="checkbox" aria-label="Select visible drafts" disabled={!visible.length}
        checked={!!visible.length && selected.length===visible.length}
        onChange={e=>setPicked(e.target.checked?visible.map(r=>r.key):[])}/> {selected.length} selected</label>
      {choices.map(choice=><button key={choice} disabled={!selected.length ||
        (choice==="Keep" && selected.some(r=>!r.review.body.trim()))}
        onClick={()=>update(selected,{choice})}>{choice==="Draft"?"Reset":choice} selected</button>)}
      <button disabled={!selected.length} onClick={()=>update(selected,{week:addCalendarDays(week,-7)})}>Move to prior week</button>
      <button disabled={!selected.length} onClick={()=>update(selected,{week:addCalendarDays(week,7)})}>Move to next week</button>
    </div>
    <p role="status">{message || "Keep retains the caption and media for editorial review. Moving a draft only changes its review week."}</p>
    {!visible.length && <p>{weekly.length?"No drafts match this filter.":"No drafts for this review week."}</p>}
    <div className={styles.cards}>
      {visible.map(r=><Card row={r} key={r.key} selected={picked.includes(r.key)}
        toggle={()=>setPicked(picked.includes(r.key)?picked.filter(k=>k!==r.key):[...picked,r.key])}
        save={change=>update([r],change)}/>)}
    </div>
  </>;
}
