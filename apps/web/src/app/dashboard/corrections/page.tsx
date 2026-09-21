import { loadAuthorizationRequest } from "@/lib/auth/authorization-context";
import { listCorrectionRequests } from "@/lib/correction/service";

import { CorrectionQueue } from "./correction-queue";

export default async function CorrectionsPage() {
  const { supabase } = await loadAuthorizationRequest();
  return <CorrectionQueue requests={await listCorrectionRequests(supabase)} />;
}
