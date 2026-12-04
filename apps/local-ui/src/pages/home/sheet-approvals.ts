// RED stub (replaced by the implementation).
export function holdSheetApproval(_approvalId: string): () => void {
  return () => undefined;
}

export function sheetApprovals(): ReadonlySet<string> {
  return new Set();
}
