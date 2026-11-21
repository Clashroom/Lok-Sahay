import { heroConfig, type FeatureCard } from '../../config/heroConfig';
import { DocumentGovIcon, SearchGovIcon, HandshakeGovIcon } from '../icons/GovIcons';

export default function KeyFeaturesSection() {
  const { keyFeatures } = heroConfig;

  const renderIcon = (icon: FeatureCard['icon']) => {
    switch (icon) {
      case 'document':
        return <DocumentGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2563EB]" />;
      case 'search':
        return <SearchGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2563EB]" />;
      case 'handshake':
        return <HandshakeGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2563EB]" />;
      default:
        return <DocumentGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2563EB]" />;
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-2 sm:py-3 lg:py-3.5 shrink-0 bg-white">
      <div className="w-full">
        
        {/* Section Header with Clean Divider Lines (Matching Government Reference) */}
        <div className="flex items-center justify-center mb-2.5 sm:mb-3 lg:mb-3.5">
          <div className="h-[1px] bg-slate-300 w-16 sm:w-28 md:w-36 rounded-full" />
          <h2 className="mx-3.5 sm:mx-4 text-xs sm:text-sm lg:text-[15px] font-bold tracking-tight text-[#16284F]">
            {keyFeatures.sectionTitle}
          </h2>
          <div className="h-[1px] bg-slate-300 w-16 sm:w-28 md:w-36 rounded-full" />
        </div>

        {/* 3 Key Feature Cards (Clean Elevated Pills) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {keyFeatures.items.map((card) => (
            <div
              key={card.id}
              className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-3.5 lg:p-4 border border-slate-200/90 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-md hover:border-blue-300 transition-all duration-200 flex items-center space-x-3 sm:space-x-4"
            >
              {/* Soft Blue Circular Container */}
              <div className="w-10 h-10 sm:w-11 sm:h-11 lg:w-12 lg:h-12 rounded-xl sm:rounded-2xl bg-[#EAF2FB] flex items-center justify-center shrink-0">
                {renderIcon(card.icon)}
              </div>

              {/* Card Text */}
              <div className="flex-1 min-w-0">
                <h3 className="text-xs sm:text-sm lg:text-[15px] font-bold text-[#16284F] leading-tight">
                  {card.title}
                </h3>
                <p className="mt-0.5 text-[11px] sm:text-xs text-slate-600 leading-normal line-clamp-2">
                  {card.description}
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
