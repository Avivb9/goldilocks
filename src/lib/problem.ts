// Messages from our own server and database are written for people. Everything else (a lost connection,
// a mistake in the code, a database fault) is not, so the person gets a sentence that says what to do.
const TECHNICAL =
  /failed to fetch|networkerror|load failed|request failed|schema cache|\bjwt\b|\bjson\b|\bundefined\b|\bnull\b|^forbidden$|not a function|syntax|violates|duplicate key|permission denied|statement timeout|^\w*error:|[{}<>]/i;

/** The message of an error if it was written for people, or `otherwise`. */
export function problemText(e: unknown, otherwise: string): string {
  if (!(e instanceof Error) || e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError || e instanceof RangeError) return otherwise;
  const text = e.message.trim();
  return text && text.length < 300 && !TECHNICAL.test(text) ? text : otherwise;
}
