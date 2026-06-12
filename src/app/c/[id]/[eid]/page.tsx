"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { EntityDetail } from "@/components/entity-detail";

export default function CollectionEntityPage() {
  const params = useParams<{ id: string; eid: string }>();
  const router = useRouter();
  const { id, eid } = params;

  const collection = useLiveQuery(() => db.collections.get(id), [id]);

  React.useEffect(() => {
    if (collection === null) router.replace("/");
  }, [collection, router]);

  if (!collection) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="h-10 w-2/3 shimmer rounded mb-3" />
        <div className="h-4 w-1/3 shimmer rounded" />
      </div>
    );
  }

  return <EntityDetail source={{ kind: "collection", collection }} id={eid} />;
}
