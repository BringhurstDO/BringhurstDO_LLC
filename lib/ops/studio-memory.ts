import {claimIssue,rankHistory} from "./studio-planning";
import {comparable,overlap,type Candidate} from "./studio-reserve";
import {writingOptions} from "./studio-rehearsal";

// Public paragraphs stay intact. Founder suggestions are editorial observations, never attributed quotes.
const topics=[
  {name:"Medication history",pattern:/\b(medications?|metformin|prescri\w*|dosage|dose)\b/i,
    founder:"A prescription tells me what was ordered. I still need to know what the patient took."},
  {name:"Laboratory results",pattern:/\b(labs?|laboratory|chemistry|fishbone|sodium|potassium)\b/i,
    founder:"When I copy a lab result into a note, I want the name and units to travel with it."},
  {name:"Patient history",pattern:/\b(history|timeline|caregiver|parent|speaker)\b/i,
    founder:"A good note leaves room for two voices."},
  {name:"Note review",pattern:/\b(notes?|documentation|clinical|clinician|encounter|soap|drafts?)\b/i,
    founder:"The line I read twice is the one that sounds more certain than the conversation."}
];

export function subject(body:string){return topics.find(t=>t.pattern.test(body))?.name}

export function editorialOptions(source:string){
  const body=source.trim();
  const topic=topics.find(t=>t.pattern.test(body));
  if(!topic||claimIssue(body))return [];
  const options=writingOptions(body).filter(o=>o.label!=="Discussion")
    .map(o=>({...o,label:"Themela · "+o.label}));
  if(!body.includes("?")&&!/\b(?:I|my|me)\b/i.test(body))options.push({label:"Founder · Perspective",body:topic.founder+"\n\n"+body});
  return options.filter(o=>!claimIssue(o.body)&&o.body.length<=5000&&
    !body.includes(o.body.split("\n")[0])&&o.body.endsWith(body));
}

export function memoryPlan(history:Candidate[],reserved:string[],used:string[],focus:string,now=Date.now()){
  const ranked=rankHistory(history,"themela-health",focus,reserved,now);
  const recent=ranked.filter(r=>r.days!==null&&r.days<30);
  const proposed=new Set<string>();
  return ranked.map(row=>{
    const {body,channel}=row.post;
    const key=comparable(body);
    const topic=topics.find(t=>t.pattern.test(body))?.name;
    const reason=row.reason||claimIssue(body)||
      (used.includes(key)?"Already planned":
      channel==="Instagram"?"Review original media in the reserve":
      /\b(?:today|yesterday|tomorrow|last (?:month|week|year)|this (?:month|week|year)|newly|launch\w*|released?|coming soon|now|pilot|demo|available|building|testing|exploring|in development|watch|swipe|pictured|attached|video|carousel|screenshot|link in bio)\b/i.test(body)?"Recheck availability, timing or media":
      /(?:\bI\b|\bmy\b|\bmine\b)/i.test(body)?"Check personal attribution":
      !topic?"Outside current clinical themes":
      recent.some(r=>overlap(body,r.post.body)>=0.55)?"Similar to a recent post":
      proposed.has(topic)?"Another idea covers this topic":"");
    const options=reason?[]:editorialOptions(body).filter(o=>o.body.length<=3000&&
      !reserved.some(text=>overlap(text,o.body)>=0.75));
    if(options.length&&topic)proposed.add(topic);
    return {...row,key,topic:topic??"Other",options,reason:reason||(options.length?"":"Review wording manually")};
  });
}
