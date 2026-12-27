export function publicationSearch(search: string, id: string) {
  const query = new URLSearchParams(search);
  if (query.get("publication") !== id) {
    query.delete("recipientPage");
    query.delete("grantPage");
    query.delete("eventPage");
  }
  if (id) query.set("publication", id);
  else query.delete("publication");
  return query;
}

export function requirementPublicationHref(
  projectId: number,
  documentId: number,
  version: number,
  item?: { id: number; code: string; version: number },
) {
  const query = new URLSearchParams({
    document: String(documentId),
    version: String(version),
  });
  if (item) {
    query.set("item", String(item.id));
    query.set("itemCode", item.code);
    query.set("itemVersion", String(item.version));
  }
  return `/projects/joined/${projectId}/artifact-publications?${query}`;
}
