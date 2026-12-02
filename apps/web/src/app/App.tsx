import { BrowserRouter, Route, Routes } from "react-router-dom";

import { ActivityPage } from "../features/activity/ActivityPage";
import { GuardianApprove } from "../features/approve/GuardianApprove";
import { CreateBackup } from "../features/backup/CreateBackup";
import { PublishCard } from "../features/cards/PublishCard";
import { Rebuild } from "../features/recovery/Rebuild";
import { RequestRecovery } from "../features/recovery/RequestRecovery";
import { Layout } from "./Layout";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<CreateBackup />} />
          <Route path="card" element={<PublishCard />} />
          <Route path="approve" element={<GuardianApprove />} />
          <Route path="recover" element={<RequestRecovery />} />
          <Route path="recover/rebuild" element={<Rebuild />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="*" element={<p>This page doesn't exist.</p>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
