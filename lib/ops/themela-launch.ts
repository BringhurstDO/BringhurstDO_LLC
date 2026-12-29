import {claimIssue,renameAnnouncementKey} from "./studio-planning";
import {mediaFormat} from "./studio-opportunities";
import type {StudioPackage} from "./studio-package";

export const chapters=["Meet the scribe","After the last patient","From conversation to SOAP","The clinician has the last word"];
type Post={title:string;channel:"LinkedIn"|"Instagram";body:string;format:"video"|"carousel"|"graphic"|"text";shot?:string};
const posts:Post[]=[
  {title:"Meet Themela Health",channel:"LinkedIn",format:"video",
    body:"The patient says, “Actually, one more thing.”\n\nThat’s the moment we had in mind when we named Themela Health. Our AI scribe turns the visit conversation into a SOAP draft for you to review.\n\nMore present with patients. More grounded in medicine.",
    shot:"Use the approved rebrand film once the new quiet soundtrack is ready. Follow the name reveal with a short, readable view of the actual encounter dashboard and generated draft. No mid-song splice."},
  {title:"One encounter, three views",channel:"Instagram",format:"carousel",
    body:"Meet the Themela Health AI scribe in three screens.\n\nOpen an encounter. Follow the conversation. Review the SOAP draft.\n\nSwipe to see the same visit from start to finish.",
    shot:"Three portrait captures of the same fictional encounter. Start on the actual dashboard, show the active scribe, then the generated note. Hold the relevant text at readable phone size."},
  {title:"Introducing Themela Health",channel:"LinkedIn",format:"text",
    body:"We are building Themela Health so clinicians can stay with the conversation and review a structured SOAP draft afterward. Clinical judgment stays with the clinician."},
  {title:"After the last patient",channel:"LinkedIn",format:"text",
    body:"The last patient left at five. You’re still in the room, writing down a conversation you just had.\n\nThat’s the part of the day we’re building Themela Health for. Our AI scribe turns the visit into a SOAP draft. Start your review while the conversation is still fresh."},
  {title:"Back to the right visit",channel:"Instagram",format:"graphic",
    body:"Between visits, the first thing you need is the right encounter.\n\nHere’s the Themela Health dashboard. Open a visit to pick up your documentation where you left off.",
    shot:"Show the real encounter list with fictional labels only. Emphasize one row and its actual control. Use one short headline and generous margins. Verify the return workflow."},
  {title:"What’s waiting after the visit",channel:"LinkedIn",format:"video",
    body:"When the conversation ends, what’s on the screen?\n\nWatch a clinician open a visit in Themela Health and read the history in the generated SOAP draft. Follow one detail from the conversation to the note.",
    shot:"15 seconds. Open a fictional visit from the dashboard, then move to the real Subjective section. Match the wording against the fictional encounter. Show one detail at a time."},
  {title:"A visit rarely follows a template",channel:"LinkedIn",format:"text",
    body:"A cough, a refill request, then back to the cough. A visit rarely follows a template.\n\nThemela Health organizes the conversation into a SOAP draft. The clinician can read the history together, check the plan and edit the note before it goes into the chart."},
  {title:"Where the timeline belongs",channel:"Instagram",format:"video",
    body:"“Two weeks ago” and “worse last night” both matter.\n\nFollow those words from the visit into the history section of a Themela Health draft. Watch the clinician check the timeline before finishing the note.",
    shot:"25 seconds. Real dashboard → start fictional cough visit → capture cough, refill and correction → generated SOAP draft → clinician review. Show real output, including any human edits. No lab substitute."},
  {title:"What a SOAP draft looks like",channel:"LinkedIn",format:"carousel",
    body:"Here’s what we mean by a structured draft.\n\nStart with the patient’s account, then look at how the documented findings, assessment and plan appear in Themela Health. The last slide shows the clinician’s review.",
    shot:"Use one synthetic encounter. Show the generated draft overview followed by readable crops of the four SOAP sections and a clinician edit. No fabricated findings or populated blanks."},
  {title:"The sentence you change",channel:"LinkedIn",format:"graphic",
    body:"Sometimes the most important edit is a single word.\n\n“Discussed” and “started” describe different decisions. When reviewing a Themela Health draft, read the plan against what was actually agreed in the room.",
    shot:"Capture a real editable Plan section during review. Show an authentic human clarification with fictional information. Never stage an AI correction or imply automatic detection."},
  {title:"Before the note goes to the chart",channel:"Instagram",format:"video",
    body:"Read the history. Check the plan. Edit the wording.\n\nWatch the final pass through a Themela Health SOAP draft, from opening the encounter to copying the reviewed text.",
    shot:"18 seconds. Show dashboard, actual draft, cursor editing one detail and the real copy action. No external chart or implied EHR integration."},
  {title:"See a whole encounter",channel:"LinkedIn",format:"text",
    body:"An AI scribe is easiest to evaluate with a visit you know well.\n\nBring a fictional case with a change in the history, a second concern and a plan. See how Themela Health drafts the note, then decide what you’d change.\n\nInterested in a walkthrough? Send us a message."},
];

export const launch=posts.map((p,i)=>({...p,week:Math.floor(i/3)+1,position:i%3,key:i===2?renameAnnouncementKey:"themela-launch-v1-"+(i+1)}));
export const captureRule="Use verified current Themela UI and synthetic information only. Place a small fictional encounter watermark on the visual and include it in alt text. No extra disclaimer in clinical text. Check phone legibility and release availability.";
export function launchReturn(pkg:StudioPackage){
  const post=launch.find(p=>p.key===pkg.packageId);
  if(!post)return;
  const [draft]=pkg.drafts;
  if(!post.shot||!pkg.synthetic||pkg.brand!=="themela-health"||pkg.drafts.length!==1||draft.id!==post.channel.toLowerCase()||
     mediaFormat(pkg,draft.media)!==post.format||claimIssue(draft.body))throw Error("Campaign return does not match the requested draft, format or platform.");
  return post;
}
