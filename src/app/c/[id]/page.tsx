"use client";
import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { EntityList } from "@/components/entity-list";

export default function CollectionListPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const collection = useLiveQuery(() => db.collections.get(id), [id]);

  React.useEffect(() => {
    // If we positively know the collection doesn't exist, redirect home.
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

  return <EntityList source={{ kind: "collection", collection }} />;
}
