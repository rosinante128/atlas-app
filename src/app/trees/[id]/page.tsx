import { FamilyTreeEditorPage } from "@/components/family-tree-editor-page";

export default async function TreePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FamilyTreeEditorPage id={id} />;
}
