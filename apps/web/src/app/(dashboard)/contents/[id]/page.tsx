import { ContentPreviewClient } from "@/components/content/ContentPreviewClient";

export default async function ContentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="space-y-4">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">Content Preview</h2>
        <p className="mt-1 text-[var(--muted)]">ID: {id}</p>
      </header>
      <ContentPreviewClient contentId={id} />
    </div>
  );
}
