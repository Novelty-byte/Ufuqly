// What a student saved: scholarships and competitions.

export type SavedKind = "scholarship" | "competition";
/** `removed`: taken off again. It is kept so that Undo works, and is never shown as saved. */
export type SavedRow = { kind: SavedKind; id: string; savedAt: string; removed: boolean };
