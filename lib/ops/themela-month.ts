import type { Channel } from "./studio-reserve";

export const pilotDigest="5b82734145d4bbab7a2ec429f45de38bf504c24bd77fa3284434519a16bd4a97";
export const themes=["The conversation","Reading a chemistry panel","Medication timelines","Review before signing"];
export type MonthPost={title:string;channel:Channel;source?:string;body:string};
export const month:MonthPost[]=[
  {title:"What gets your attention?",channel:"LinkedIn",body:
    "A patient has just said something important. You want to remember the exact words. You also want to hear what comes next.\n\nThat moment is why we’re building Themela Health. Our goal is to help clinicians stay present during the visit and give them a draft they can review afterward.\n\nWhere does documentation most often interrupt your conversation?"},
  {title:"One panel, two views",channel:"Instagram",source:"demo",body:
    "Watch the sodium value as the display changes.\n\nIn this Themela Health walkthrough, one fictional chemistry panel moves from a labeled table to a fishbone, then to plain text. The layout changes. The result stays the same.\n\nWhich view did you learn first?"},
  {title:"Who said it?",channel:"LinkedIn",body:
    "“I haven’t noticed a change.”\n\n“Her father says she’s been more tired after school.”\n\nBoth observations can belong in the same history. Combine them into one sentence without naming the speaker and the reader loses something important.\n\nOne question for a draft review: Can I still tell who said what?"},
  {title:"Find the label",channel:"Instagram",source:"labels",body:
    "Find the potassium result. Now find the creatinine.\n\nThis fictional panel shows the table view in our Themela Health demo. Each value sits beside its label, so you can check a single result without remembering a diagram.\n\nWhich result did your eye go to first?"},
  {title:"Where your eye lands",channel:"LinkedIn",source:"pattern",body:
    "For someone who learned chemistry panels as fishbones, the position of a number can be as familiar as its label. A colleague trained on tables may look for the test name first.\n\nThat difference shaped a design choice in the Themela Health demo. The same fictional results can be read either way.\n\nWhat did your training teach you to look for first?"},
  {title:"A small design test",channel:"LinkedIn",body:
    "A design test for clinical software: Hand the same example to two people and ask each to find one detail. Watch where they look before explaining the interface.\n\nIf they start in different places, that’s a useful question for the design team. What are we asking them to remember?"},
  {title:"Read the verb",channel:"Instagram",source:"context",body:
    "The medication name stays the same across these slides. The story changes with the verb.\n\nSwipe through three fictional examples of current use, past use and a recommendation. Which sentence actually says the person is taking metformin now?"},
  {title:"When advice becomes history",channel:"LinkedIn",body:
    "“I was advised to start it.”\n\nOne question remains unanswered. Did the person start?\n\nA draft that says “started” has quietly answered that question on the speaker’s behalf. This is one reason to compare a polished sentence with the words behind it."},
  {title:"A date gives a verb context",channel:"LinkedIn",body:
    "“I stopped taking it last month.”\n\nNow imagine reading that sentence at a follow-up visit six months later. Which month does “last month” refer to?\n\nA timeline that was clear in conversation can become harder to follow when the sentence travels. What time references do you look for when reviewing a draft?"},
  {title:"The paste test",channel:"Instagram",source:"portable",body:
    "A fishbone uses position to tell you which number is which. What happens when the spacing disappears?\n\nIn this fictional Themela Health example, the copied text pairs each result with its label. Try reading the last line without looking back at the diagram."},
  {title:"Three questions for a draft",channel:"LinkedIn",body:
    "Three questions worth asking before signing a draft:\n\n1. Who supplied the history?\n2. What happened, and when?\n3. Which actions were discussed but never confirmed?\n\nEach question catches a different way a sentence can sound clear while leaving its meaning uncertain. What would you add?"},
  {title:"The detail you would protect",channel:"LinkedIn",body:
    "Over the past few posts we’ve looked at how small details carry meaning. A speaker. A verb. A label beside a number.\n\nOur aim with Themela Health is to keep those details easy for a clinician to review while making more room for the conversation.\n\nWhich detail would you most want a documentation tool to preserve? Please keep examples fictional."},
];

// Editorial alternatives are written in advance so they remain available offline.
export const alternateOpenings=[
  "How do you hold on to a patient’s exact words without losing the next part of their story?",
  "Can you follow one lab result through three different formats?",
  "Two people can describe the same week differently.",
  "Give yourself one task: find creatinine in the table below.",
  "What does the upper-left corner of a fishbone mean to you?",
  "An interface can look obvious to the person who built it. The first place a new reader looks is often more revealing.",
  "Three sentences mention metformin. Only one describes current use.",
  "Does “advised to start” tell us whether someone took the first dose?",
  "How long does the phrase “last month” stay clear?",
  "Can you still identify a result once it leaves the diagram?",
  "Before you sign, try reading a draft for three things: attribution, timing and certainty.",
  "A useful design question for clinical software is what a reader can still verify after the conversation ends.",
];
