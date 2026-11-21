import { useEffect } from 'react';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import HeroSection from '../components/hero/HeroSection';
import KeyFeaturesSection from '../components/hero/KeyFeaturesSection';

export default function LandingPage() {
  useEffect(() => {
    document.title = 'Lok Sahay | Grievance Redressal Portal';
  }, []);

  return (
    <div className="h-screen max-h-screen w-full bg-white flex flex-col justify-between font-sans selection:bg-orange-100 selection:text-orange-900 overflow-x-hidden overflow-y-auto lg:overflow-y-hidden">
      {/* 1. Official Government Top Header */}
      <TopGovBar />

      {/* 2. Main Brand Navbar with Lion Capital Emblem */}
      <MainNavbar />

      {/* 3. Hero & Key Features Sections (Filling vertical viewport proportionally) */}
      <main id="main-content" className="w-full flex-1 flex flex-col justify-between min-h-0">
        <HeroSection />

        {/* 4. Key Features Pills Section */}
        <KeyFeaturesSection />
      </main>

      {/* Note: BottomFooterStrip hidden as requested, will be redesigned later */}
    </div>
  );
}
