/** The model asked for something that cannot be done: it is told why, so that it can correct it (B-04). */
export class ToolRejection extends Error {}

/** The question ends here: without searching, the model would make the answer up (B-07). */
export class SearchUnavailable extends Error {}

/** The article changed after the approval was shown: what was approved is no longer what is there (B-20). */
export class WithdrawalConflict extends Error {
  /** The call it answers: the conversation keeps that it changed (B-20). */
  readonly toolCallId: string;
  constructor(message: string, toolCallId: string) {
    super(message);
    this.toolCallId = toolCallId;
  }
}
