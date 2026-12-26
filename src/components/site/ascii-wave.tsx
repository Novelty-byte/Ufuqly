/** Signs as narrow as the letters they stand in for, so none covers its neighbour. */
const NARROW = "!/|:;()[]";
const WIDE = "#$*+=?<>~";
/** The most a wave may take, and the most one letter waits for the one before it, in milliseconds. */
const WAVE = 665;
const STEP = 63;

/**
 * Words whose letters turn into ASCII signs one by one under the mouse, and back: a letter is itself again just before
 * the next but one turns (globals.css, "ASCII wave"). A screen reader can't read a word in pieces, so the link or button
 * around it needs the words as its aria-label.
 */
export function AsciiWave({ children }: { children: string }) {
  const count = children.replaceAll(" ", "").length;
  let n = 0;
  return (
    <span className="ascii" style={{ "--step": `${Math.min(STEP, Math.floor(WAVE / (count + 1)))}ms` } as React.CSSProperties}>
      {[...children].map((letter, i) => {
        if (letter === " ") return letter;
        const signs = /[fijlrtI]/.test(letter) ? NARROW : WIDE;
        return (
          <span key={i} data-sign={signs[(letter.charCodeAt(0) + i * 5) % signs.length]} style={{ "--n": n++ } as React.CSSProperties}>
            {letter}
          </span>
        );
      })}
    </span>
  );
}
