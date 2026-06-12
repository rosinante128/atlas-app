import { notFound } from "next/navigation";
import { ENTITY_CONFIG, isBuiltInType } from "@/lib/entity-config";
import { EntityList } from "@/components/entity-list";

export default async function EntityListPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  if (!isBuiltInType(type)) notFound();
  return <EntityList source={{ kind: "type", type }} />;
}

export async function generateStaticParams() {
  return Object.keys(ENTITY_CONFIG).map((type) => ({ type }));
}
