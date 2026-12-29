import {NextResponse,type NextRequest} from "next/server";

import {opsDashboardData} from "@/lib/ops/mock-data";
import {uploadOpsIgScreenshot} from "@/lib/ops/ops-media-upload";
import {createDatabaseOpsPersistenceAdapter,databasePersistenceConfigured} from "@/lib/ops/persistence-db";
import {validateOpsContentPackageRecords} from "@/lib/ops/persistence-validation";
import {mergeStudioRecords,planStudioImport,recordsForImport,studioCorsHeaders} from "@/lib/ops/studio-import";
import {decodeMedia,studioWeekPreviewOnly} from "@/lib/ops/studio-week";

export const dynamic="force-dynamic";
export const fetchCache="force-no-store";
export const runtime="nodejs";
export const maxDuration=60;

function json(request:NextRequest,body:unknown,status=200){
  return NextResponse.json(body,{status,headers:{"Cache-Control":"no-store",...studioCorsHeaders(request.headers.get("origin"))}});
}

export async function OPTIONS(request:NextRequest){
  return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store",...studioCorsHeaders(request.headers.get("origin"))}});
}

export async function POST(request:NextRequest){
  if(studioWeekPreviewOnly)return json(request,{error:"Local review only. Studio imports cannot schedule posts."},403);
  if(!databasePersistenceConfigured())return json(request,{error:"Ops database persistence is not configured."},503);
  let payload:unknown;
  try{payload=await request.json()}catch{return json(request,{error:"Expected an approved-week file."},400)}

  const adapter=createDatabaseOpsPersistenceAdapter();
  const loaded=await adapter.loadContentPackages();
  const plan=await planStudioImport(payload,loaded.contentPackages);
  if(!plan.ok)return json(request,{error:plan.error,issues:plan.issues??[]},plan.status);
  if(!plan.week.posts.length)return json(request,{scheduled:0,skipped:plan.skipped});

  try{
    const assets:Record<string,string>={};
    for(const media of plan.week.posts.flatMap(post=>post.media)){
      if(assets[media.sha256])continue;
      const uploaded=await uploadOpsIgScreenshot({
        bytes:decodeMedia(media.data),
        contentType:media.mime,
        originalName:`studio-${media.sha256.slice(0,12)}.${media.mime==="video/mp4"?"mp4":"png"}`,
        projectId:"syncsoap",
      });
      assets[media.sha256]=uploaded.assetLocation;
    }
    const added=recordsForImport(plan.week,assets,opsDashboardData.publicationTargets,new Date().toISOString());
    const merged=mergeStudioRecords(loaded.contentPackages,added);
    const validation=validateOpsContentPackageRecords(merged,"studioImport.contentPackages");
    if(!validation.ok)return json(request,{error:"Ops storage rejected the import. Nothing was scheduled.",issues:validation.issues},400);
    await adapter.saveContentPackages(validation.records);
    return json(request,{scheduled:added.length,skipped:plan.skipped});
  }catch(error){
    return json(request,{error:error instanceof Error?error.message:"Import failed. Nothing was scheduled."},400);
  }
}
