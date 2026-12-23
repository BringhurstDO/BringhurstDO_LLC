import { claimIssue, onDeviceDraft } from "./studio-planning";
import { comparable, type Channel } from "./studio-reserve";

// Public editorial material only. The fact paragraph stands alone so shorter
// layouts never cut a qualification, quote or development caveat in half.
type Brief = {
  lead: string;
  alternate: string;
  fact: string;
  exercise: string;
  question: string;
  close: "exercise" | "question" | "none";
  anchor: RegExp;
  review: string;
};
type Post = {
  title: string;
  channel: Channel;
  /** Draft id in the original synthetic pilot ZIP. */
  source?: string;
  /** Media the product Studio still has to produce. Copy is reviewed first. */
  request?: string;
  brief: Brief;
};

// Revision 2 follows founder feedback: lead with the conversation, history and
// clinician review. Lab display is a supporting feature, not month-one focus.
export const revision = 2;
export const themes = ["Be present", "Real conversations are messy", "Clinical nuance matters", "Designed around clinical practice"];

const posts: Post[] = [
  {
    title: "What gets your attention?", channel: "LinkedIn", brief: {
      lead: "The cursor is still blinking in the history field when the patient says, “Actually, there’s one more thing.”",
      alternate: "How do you hold on to a patient’s exact words without losing the next part of their story?",
      fact: "We’re building Themela Health so clinicians can stay with the conversation and review a draft afterward. The goal is simple: leave room for one more question.",
      exercise: "Think back to the last time you put the keyboard aside. What made you pause?",
      question: "Which part of a visit would you most like to keep free of typing?",
      close: "question", anchor: /Themela Health/i,
      review: "Confirm the product goal still reflects how you describe Themela.",
    },
  },
  {
    title: "From conversation to SOAP draft", channel: "Instagram",
    request: "Short fictional clip: a visit conversation that jumps between topics becomes an organized SOAP draft, then the clinician reviews it.",
    brief: {
      lead: "A visit doesn’t arrive in SOAP order.",
      alternate: "Cough, refill, back to the cough. That’s a normal visit.",
      fact: "In this fictional example, the conversation moves from a new cough to a medication refill and back again. Themela Health organizes what was said into a SOAP draft for the clinician to review and edit.",
      exercise: "Watch where each detail lands in the draft, then compare it with the order it came up.",
      question: "Which part of a visit is hardest to put in order afterward?",
      close: "exercise", anchor: /SOAP/,
      review: "Request the clip from Studio and confirm it matches this caption.",
    },
  },
  {
    title: "Who said it?", channel: "LinkedIn", brief: {
      lead: "Two people can give different answers to the same question.",
      alternate: "“I feel about the same.” “She falls asleep after school now.” Same visit, two speakers.",
      fact: "In a fictional visit, a teenager says, “I feel about the same.” Her father says, “She falls asleep after school now.” Both belong in the history, and so does who said each one. At Themela Health, we’re exploring speaker distinction to help keep those voices separate. It’s still in development.",
      exercise: "Read your last history once just for attribution. Can you tell whose observation each sentence records?",
      question: "How do you keep more than one voice straight in a short history?",
      close: "question", anchor: /father|attribution/i,
      review: "Keep speaker distinction framed as exploratory, with no accuracy claim.",
    },
  },
  {
    title: "One more thing", channel: "Instagram",
    request: "Fictional graphic: a patient adds a final symptom as the clinician reaches the door, and that detail appears in the right section of a SOAP draft.",
    brief: {
      lead: "“Oh, one more thing.”",
      alternate: "Some of the most important details arrive at the door.",
      fact: "In this fictional visit, the key detail comes up as the clinician reaches for the door. It belongs in the history where it fits, not at the end because that’s when it was said. Themela Health is built for visits that unfold this way.",
      exercise: "Think of the last time the important detail came at the door. Where did it end up in your note?",
      question: "What’s the most important thing a patient has told you on the way out?",
      close: "question", anchor: /one more thing|door/i,
      review: "Request the graphic from Studio and keep the scenario fictional.",
    },
  },
  {
    title: "A history that wanders", channel: "LinkedIn", brief: {
      lead: "Headache, then sleep, then a new job, then back to the headache.",
      alternate: "Patients don’t tell their story in template order.",
      fact: "Real histories rarely follow a template. Patients connect symptoms in their own order, and those connections often matter. A coherent history of present illness keeps the thread without losing the patient’s story.",
      exercise: "Next visit, notice how many times the history doubles back before it’s complete.",
      question: "How do you keep track of a history that keeps changing direction?",
      close: "question", anchor: /history/i,
      review: "Educational post. No product claim is implied.",
    },
  },
  {
    title: "The transcript is not the note", channel: "LinkedIn", brief: {
      lead: "A good note leaves most of the conversation out.",
      alternate: "The transcript is not the note.",
      fact: "A conversation includes greetings, tangents, corrections and repeated questions. Themela Health is built to draw a structured SOAP draft out of that conversation, so the clinician starts from an organized note to review rather than a recording.",
      exercise: "Think of something you leave out of a note on purpose. That judgment is part of documentation too.",
      question: "What do you deliberately leave out of a note?",
      close: "question", anchor: /SOAP|conversation/i,
      review: "Keep the clinician's review explicit.",
    },
  },
  {
    title: "Read the verb", channel: "Instagram", source: "context", brief: {
      lead: "One drug. Three different histories.",
      alternate: "Three sentences mention metformin. Only one describes current use.",
      fact: "Swipe through these fictional examples and listen for the verbs: “I take metformin.” “I used to take metformin.” “I was advised to start metformin.”",
      exercise: "Before you reach the final slide, pick the sentence that confirms current use.",
      question: "Which sentence tells you the person takes metformin now?",
      close: "exercise", anchor: /metformin/i,
      review: "Check the wording and order of all five slides.",
    },
  },
  {
    title: "When the story changes", channel: "LinkedIn", brief: {
      lead: "“I started taking it Monday.” A few minutes later: “Actually, Monday is when I picked it up. I haven’t started yet.”",
      alternate: "Patients correct themselves. The note should keep the correction.",
      fact: "Patients clarify and correct themselves throughout a visit. At Themela Health, we’re building a review layer that highlights statements that appear contradictory or need clarification, shown beside the SOAP draft rather than inside it. We’re still refining it, because a flag that appears too often and a missed flag both cost the clinician attention.",
      exercise: "Next visit, notice how often a detail gets corrected before the patient leaves.",
      question: "Which corrections would you most want surfaced before you sign?",
      close: "question", anchor: /Monday|contradictory/i,
      review: "The highlighting system is under refinement. Make no performance claims.",
    },
  },
  {
    title: "A date gives a verb context", channel: "LinkedIn", brief: {
      lead: "“Last month” has a short shelf life.",
      alternate: "How long does the phrase “last month” stay clear?",
      fact: "Imagine a fictional visit in April. “I stopped taking it last month” points to March. Read that sentence in a September follow-up without the original visit date and it sounds like August.",
      exercise: "Try reading a history without its date at the top. Circle any phrase that changes meaning.",
      question: "Which time references do you make explicit before carrying a history forward?",
      close: "question", anchor: /month|April/i,
      review: "Verify the example dates and keep the scenario hypothetical.",
    },
  },
  {
    title: "The note, then the review", channel: "Instagram",
    request: "Fictional screen: a completed SOAP draft, the clinician tightening one line, then taking the finished note to the chart.",
    brief: {
      lead: "You review it. You tighten it. You take it to the chart.",
      alternate: "The draft is where review starts.",
      fact: "In this fictional example, Themela Health has drafted the SOAP note from the visit. The clinician reads it, tightens a line and takes the finished note to the chart. Clinical judgment stays with the clinician.",
      exercise: "Watch the clinician’s pass through the note. Where would you start reading?",
      question: "What do you check first when you open a draft note?",
      close: "question", anchor: /chart|clinician/i,
      review: "Request the screen from Studio. Wording matches the public product page.",
    },
  },
  {
    title: "Why the flags sit beside the note", channel: "LinkedIn", brief: {
      lead: "Where should a review flag live?",
      alternate: "A note headed to the chart and a review checklist have different jobs.",
      fact: "At Themela Health, we’re keeping the highlights we’re building outside the SOAP note itself. The note stays clean for the chart, and statements that look contradictory or need clarification appear alongside it for the clinician to check. The system is still being refined.",
      exercise: "Picture your last note with every open question marked inline. Would it still be ready for the chart?",
      question: "Would you rather see review flags inside the note or beside it?",
      close: "question", anchor: /flag|highlight/i,
      review: "Confirm this matches the current build. Under refinement; no performance claims.",
    },
  },
  {
    title: "The detail you would protect", channel: "LinkedIn", brief: {
      lead: "A father’s observation. A date beside “last month.” A correction halfway through the visit.",
      alternate: "Small details carry a lot of meaning in a history.",
      fact: "At Themela Health, we’re thinking about the small details a clinician needs to find when reviewing a draft. Our aim is to leave more room for the conversation and make those details easy to check afterward.",
      exercise: "Pick one detail you’d want to be able to trace back to the conversation.",
      question: "Which detail would you protect first? Please keep examples fictional.",
      close: "question", anchor: /Themela Health/i,
      review: "Confirm the founder voice. This post can stand alone.",
    },
  },
];

export const briefs = posts.map(p => p.brief);
export const layouts = ["Recommended", "Brief", "Discussion", "Exercise"] as const;
export function compose(brief: Brief, layout: typeof layouts[number]) {
  const { lead, fact, question, exercise, close } = brief;
  switch (layout) {
    case "Brief": return fact;
    case "Discussion": return [question, fact].join("\n\n");
    case "Exercise": return [fact, exercise].join("\n\n");
    case "Recommended": return [lead, fact, close === "none" ? "" : brief[close]].filter(Boolean).join("\n\n");
  }
}

export const firstMonth = posts.map(({ title, channel, source, request, brief }) => ({
  title, channel, source, request, body: compose(brief, "Recommended"),
}));
// New keys keep revision 2 apart from revision 1 drafts already in a browser.
export const planningKey = (i: number) => `themela-month-v${revision}-${i}`;
export const workingCopyKey = `studio.themela.month.v${revision}.working`;

export function copyIssue(i: number, body: string) {
  const post = firstMonth[i];
  const claim = claimIssue(body);
  if (claim) return claim;
  if (body.length > (post.channel === "Instagram" ? 2200 : 3000)) return "Shorten this caption.";
  if ((post.source || post.request) && !/\b(?:fictional|synthetic)\b/i.test(body)) return "Identify the media as fictional.";
  return "";
}

export function monthIssues(copy: string[]) {
  const normalized = copy.map(comparable);
  return copy.map((body,i) => copyIssue(i,body) ||
    (normalized.indexOf(normalized[i]) !== normalized.lastIndexOf(normalized[i]) ? "This caption repeats another post." : ""));
}

export function readWorkingCopy(): string[] {
  const raw = localStorage.getItem(workingCopyKey);
  if (!raw) return firstMonth.map(p=>p.body);
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || data.length !== firstMonth.length ||
      data.some((body,i)=>typeof body !== "string" || copyIssue(i,body))) throw Error("Invalid working copy");
  return data;
}

const directions = {
  Recommended:"Open with one concrete moment, then explain its significance to a clinician.",
  Brief:"Compress the example to one short paragraph without omitting its qualifications.",
  Discussion:"Start with a specific question for a colleague, then give the example.",
  Exercise:"Give the reader one practical review exercise grounded in the example.",
};

// Call only after the operator confirms the exact caption as public.
export async function rewriteMonth(i: number, body: string, layout:typeof layouts[number]="Recommended") {
  if (copyIssue(i,body)) throw Error("Check the source.");
  const post = firstMonth[i];
  const result = await onDeviceDraft({
    brand:"themela-health", topic:post.title, publicSummary:body, audience:"Outpatient clinicians",
    claimRestrictions:[directions[layout],"Preserve fictional labels, attribution, timing, uncertainty and in-development caveats. No links, tags, new numbers, outcomes, accuracy or release claims."],
  },post.source || post.request ? "Workflow" : "Education",post.channel);
  const lostLabel = ["fictional","refin","development"].some(label=>body.toLowerCase().includes(label) && !result.toLowerCase().includes(label));
  const numbers = new Set(body.match(/\d+(?:\.\d+)?/g));
  if (copyIssue(i,result) || lostLabel || !briefs[i].anchor.test(result) ||
      comparable(result) === comparable(body) || (result.match(/\d+(?:\.\d+)?/g) ?? []).some(n=>!numbers.has(n)))
    throw Error("Rewrite needs review.");
  return result;
}

export function reviewSheet(copy: string[]) {
  if (copy.length !== firstMonth.length || monthIssues(copy).some(Boolean)) throw Error("Check the campaign copy.");
  const lines = [`# Themela Health · Month one · Revision ${revision}`, "",
    "Editorial review only · 8 LinkedIn and 4 Instagram proposals · No dates, destinations or approvals.", "",
    "Focus: presence, messy conversations, clinical nuance and clinician review. Three posts need media from the product Studio before publication.", ""];
  firstMonth.forEach((post,i)=>{
    const week = Math.floor(i/3);
    if (!(i%3)) lines.push(`## Week ${week+1} · ${themes[week]}`, "");
    const media = post.source ? "Five-slide carousel (pilot: context)" : post.request ? "Media needed" : "Text";
    lines.push(`### ${i+1}. ${post.title}`, "", `${post.channel} · ${media}`, "", copy[i], "");
    if (post.request) lines.push(`**Media request:** ${post.request}`, "");
    lines.push(`**Review:** ${briefs[i].review}`, "");
  });
  return lines.join("\n");
}
