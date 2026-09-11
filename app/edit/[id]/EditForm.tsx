"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { loadSubscriptions } from "@/lib/storage";
import SubscriptionForm from "@/components/SubscriptionForm";

export default function EditForm() {
  const params = useParams<{ id: string }>();
  const sub = loadSubscriptions().find((s) => s.id === params.id) ?? null;

  if (sub === null) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-16 text-center sm:px-6">
        <p className="text-lg font-semibold tracking-tight text-zinc-800">
          Subscription not found
        </p>
        <Link
          href="/"
          className="mt-2 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  return <SubscriptionForm existing={sub} />;
}