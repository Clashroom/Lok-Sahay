import { APP_MODE } from '../../config/siteConfig';
import { filingCopy } from '../../config/filingCopy';
import { useApp } from '../../context/AppContext';

export default function PreviewNotice() {
  const { language } = useApp();
  if (APP_MODE === 'local' || APP_MODE === 'connected') return null;
  return (
    <p
      role="status"
      className="bg-amber-100 text-amber-950 text-center px-3 py-1.5 text-xs leading-5 font-semibold"
    >
      {filingCopy[language].preview}
    </p>
  );
}
