import { notFound } from "next/navigation";
import { StudioInbox } from "../_components/studio-inbox";
import { scanHandoffs } from "@/lib/ops/studio-intake";

export const dynamic="force-dynamic";

export default async function StudioPage(){
  if(process.env.NODE_ENV !== "development") notFound();
  return <StudioInbox intake={await scanHandoffs()}/>;
}
