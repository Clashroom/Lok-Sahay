import { Link, useLocation } from 'react-router-dom';
import { DocumentGovIcon, SearchGovIcon, HandshakeGovIcon } from '../icons/GovIcons';
import { useApp } from '../../context/AppContext';
import { LANDING_ROUTES } from '../../config/landingConfig';

export default function KeyFeaturesSection() {
  const { pathname } = useLocation();
  const { t, openModal } = useApp();
  const { hero } = t;

  const handleParticipateClick = () => {
    if (pathname === '/') {
      document.getElementById('faqs')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      openModal('faqs');
    }
  };

  const cards = [
    {
      id: 'file-grievance',
      title: hero.features.file.title,
      description: hero.features.file.description,
      icon: 'document' as const,
      to: LANDING_ROUTES.intake,
    },
    {
      id: 'track-complaint',
      title: hero.features.track.title,
      description: hero.features.track.description,
      icon: 'search' as const,
      to: LANDING_ROUTES.tracker,
    },
    {
      id: 'responsive-india',
      title: hero.features.participate.title,
      description: hero.features.participate.description,
      icon: 'handshake' as const,
      onClick: handleParticipateClick,
    },
  ];

  const renderIcon = (icon: 'document' | 'search' | 'handshake') => {
    switch (icon) {
      case 'document':
        return <DocumentGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#1D4ED8]" />;
      case 'search':
        return <SearchGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#1D4ED8]" />;
      case 'handshake':
        return <HandshakeGovIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#1D4ED8]" />;
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 xl:px-12 py-5 sm:py-6 shrink-0 bg-white">
      <div className="w-full">
        {/* Section Header with Clean Divider Lines */}
        <div className="flex items-center justify-center mb-3.5 sm:mb-4">
          <div className="h-[1px] bg-slate-300 w-16 sm:w-28 md:w-36 rounded-full" />
          <h2 className="mx-3.5 sm:mx-4 text-sm sm:text-base font-bold tracking-tight text-[#0B2545]">
            {hero.keyFeaturesTitle}
          </h2>
          <div className="h-[1px] bg-slate-300 w-16 sm:w-28 md:w-36 rounded-full" />
        </div>

        {/* 3 Key Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 lg:gap-6">
          {cards.map((card) => {
            const innerContent = (
              <>
                <div className="w-11 h-11 lg:w-12 lg:h-12 rounded-xl sm:rounded-2xl bg-[#EAF2FB] flex items-center justify-center shrink-0">
                  {renderIcon(card.icon)}
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="text-sm lg:text-[15px] font-bold text-[#0B2545] leading-tight">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-normal line-clamp-2">
                    {card.description}
                  </p>
                </div>
              </>
            );

            const sharedClass =
              'min-h-[44px] bg-white rounded-xl sm:rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-md hover:border-blue-400 transition-all duration-200 flex items-center space-x-3 sm:space-x-4 text-left w-full';

            if (card.to) {
              return (
                <Link key={card.id} to={card.to} className={sharedClass}>
                  {innerContent}
                </Link>
              );
            }

            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className={`${sharedClass} cursor-pointer`}
              >
                {innerContent}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
