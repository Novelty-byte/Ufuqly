/** The most a wave may take, and the most one letter adds to it, in milliseconds. */
const WAVE = 320;
const STEP = 30;

/**
 * Words with a pulse that runs through them from the first letter to the last under the mouse: each letter rises, swells
 * and settles (globals.css, "Pulse wave"). A screen reader can't read a word in pieces, so the link or button around it
 * needs the words as its aria-label.
 */
export function PulseWave({ children }: { children: string }) {
  const count = children.replaceAll(" ", "").length;
  let n = 0;
  return (
    <span className="pulse" style={{ "--wave": `${Math.min(STEP * (count + 1), WAVE)}ms` } as React.CSSProperties}>
      {children.split(" ").map((word, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span className="pulse-word">
            {[...word].map((letter, j) => (
              <span key={j} style={{ "--at": n++ / Math.max(1, count - 1) } as React.CSSProperties}>
                {letter}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
