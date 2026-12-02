import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { ActivityPage } from "../features/activity/ActivityPage";
import { GuardianApprove } from "../features/approve/GuardianApprove";
import { CreateBackup } from "../features/backup/CreateBackup";
import { PublishCard } from "../features/cards/PublishCard";
import { Landing } from "../features/landing/Landing";
import { Rebuild } from "../features/recovery/Rebuild";
import { RequestRecovery } from "../features/recovery/RequestRecovery";
import { Layout } from "./Layout";
import { NotFound } from "./NotFound";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route path="backup/new" element={<CreateBackup />} />
          <Route path="backup" element={<ActivityPage />} />
          <Route path="backup/:backupId" element={<ActivityPage />} />
          <Route path="guardian" element={<PublishCard />} />
          <Route path="guardian/approve" element={<GuardianApprove />} />
          <Route path="guardian/approve/:backupId/:requestId" element={<GuardianApprove />} />
          <Route path="recover" element={<RequestRecovery />} />
          <Route path="recover/rebuild" element={<Rebuild />} />
          <Route path="recover/:backupId/:requestId" element={<Rebuild />} />
          {/* Earlier paths keep working. */}
          <Route path="card" element={<Navigate to="/guardian" replace />} />
          <Route path="approve" element={<Navigate to="/guardian/approve" replace />} />
          <Route path="activity" element={<Navigate to="/backup" replace />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
