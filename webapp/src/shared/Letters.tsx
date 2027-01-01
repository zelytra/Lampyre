import styles from './Letters.module.css';

/** The code of an expedition, in letter tiles. */
export function Letters({ children }: { children: string }) {
  return (
    <output className={styles.letters} aria-label={children}>
      {[...children].map((letter, index) => (
        <span key={index} aria-hidden="true">
          {letter}
        </span>
      ))}
    </output>
  );
}

export const CODE_LENGTH = 6;

interface LetterFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

/** A rack with a place for each letter of a code: what is typed shows there, one tile a letter. */
export function LetterField({ id, value, onChange }: LetterFieldProps) {
  return (
    <span className={styles.rack}>
      {Array.from({ length: CODE_LENGTH }, (_, index) => (
        <span key={index} data-next={index === value.length} aria-hidden="true">
          {value[index] && <span>{value[index]}</span>}
        </span>
      ))}
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={CODE_LENGTH}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        required
      />
    </span>
  );
}
