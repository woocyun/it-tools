/**
 * Resolves when `task` settles or after `ms`, whichever comes first, and never rejects.
 * For work that launch waits on but must never hold up for long.
 */
export function settleWithin(task: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    task.then(done, done);
  });
}
