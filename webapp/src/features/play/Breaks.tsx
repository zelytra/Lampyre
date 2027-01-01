import { useTranslation } from 'react-i18next';
import { DieFace } from '../../shared/Die';

/** The faces of the die that bring a fault down. */
export function Breaks({ faces }: { faces: [number, number] | null }) {
  const { t } = useTranslation();
  if (!faces) return null;
  return (
    <span>
      {t('turn.breaks')}
      {faces.map((face) => (
        <DieFace key={face} face={face} />
      ))}
    </span>
  );
}
