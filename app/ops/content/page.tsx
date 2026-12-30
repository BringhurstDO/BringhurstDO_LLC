import {OpsPageHeader,opsShellClass} from "../_components/ops-ui";
import {ContentLibrary} from "../_components/content-library";
import {selectedProduct} from "../product";
import {loadOpsContentRecords} from "@/lib/ops/load-content-records";
import {databasePersistenceConfigured} from "@/lib/ops/persistence-db";
import {libraryCards,productView} from "@/lib/ops/product-view";

export const dynamic="force-dynamic";

export default async function OpsContentPage(){
  const product=await selectedProduct();
  const {records,source}=await loadOpsContentRecords();
  return <main>
    <OpsPageHeader eyebrow="Publishing" title="Content library"
      description="Review saved packages or start a new draft. Use public marketing content only. Approval is required before posting."/>
    <div className={opsShellClass}>
      <ContentLibrary product={product} cards={libraryCards(productView(records,product))}
        mode={source==="database"?"database":databasePersistenceConfigured()?"unavailable":"browser"}/>
    </div>
  </main>;
}
