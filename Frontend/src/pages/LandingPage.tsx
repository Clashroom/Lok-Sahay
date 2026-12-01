import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import HeroSection from '../components/hero/HeroSection';
import KeyFeaturesSection from '../components/hero/KeyFeaturesSection';
import FaqSection from '../components/hero/FaqSection';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import { useApp } from '../context/AppContext';
import { LANDING_ROUTES } from '../config/landingConfig';

export default function LandingPage() {
  const { t } = useApp();
  const { hash } = useLocation();

  useEffect(() => {
    document.title = `${t.common.portalName} | ${t.common.portalTagline}`;
  }, [t.common.portalName, t.common.portalTagline]);

  useEffect(() => {
    if (hash === LANDING_ROUTES.faqsHash) {
      const el = document.getElementById('faqs');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [hash]);

  return (
    <div className="min-h-screen w-full bg-white flex flex-col justify-between font-sans selection:bg-orange-100 selection:text-orange-900 overflow-x-hidden">
      {/* 1. Official Government Top Header */}
      <TopGovBar />

      {/* 2. Main Brand Navbar with Global Modals */}
      <MainNavbar />

      {/* 3. Hero, Key Features & FAQs Sections */}
      <main id="main-content" className="w-full flex-1 flex flex-col min-h-0">
        <HeroSection />
        <KeyFeaturesSection />
        <FaqSection />
      </main>

      {/* 4. Official Civic Footer */}
      <BottomFooterStrip />
    </div>
  );
}
