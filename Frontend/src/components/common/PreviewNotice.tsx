import { ENABLE_BACKEND_API } from '../../config/siteConfig';
import { filingCopy } from '../../config/filingCopy';
import { useApp } from '../../context/AppContext';

export default function PreviewNotice() {
  const { language } = useApp();
  if (ENABLE_BACKEND_API) return null;
  return (
    <p className="bg-amber-100 text-amber-950 text-center px-3 py-1.5 text-xs leading-5 font-semibold">
      {filingCopy[language].preview}
    </p>
  );
}
