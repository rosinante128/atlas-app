import { notFound } from "next/navigation";
import { isBuiltInType } from "@/lib/entity-config";
import { EntityDetail } from "@/components/entity-detail";

export default async function EntityDetailPage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  if (!isBuiltInType(type)) notFound();
  return <EntityDetail source={{ kind: "type", type }} id={id} />;
}
