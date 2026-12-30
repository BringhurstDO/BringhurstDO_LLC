import {pullFeedback} from "../lib/ops/studio-feedback-pull";
pullFeedback().then(n=>console.log(n,"open Studio requests")).catch(()=>{console.error("Feedback unavailable. Ignore stale snapshots.");process.exitCode=1});
