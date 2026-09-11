import { Suspense } from "react";
import EditForm from "./EditForm";

export default function EditPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-zinc-400">Loading…</p>}>
      <EditForm />
    </Suspense>
  );
}