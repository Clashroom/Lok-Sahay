import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'motion/react';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import LandingPreloader from '../components/hero/LandingPreloader';
import HeroSection from '../components/hero/HeroSection';
import KeyFeaturesSection from '../components/hero/KeyFeaturesSection';
import CivicMetricsAndFlowSection from '../components/hero/CivicMetricsAndFlowSection';
import FaqSection from '../components/hero/FaqSection';
import ContactSection from '../components/hero/ContactSection';
import BottomFooterStrip from '../components/common/BottomFooterStrip';
import { useApp } from '../context/AppContext';
import { LANDING_ROUTES } from '../config/landingConfig';

export default function LandingPage() {
  const { t } = useApp();
  const { hash } = useLocation();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    document.title = `${t.common.portalName} | ${t.common.portalTagline}`;
  }, [t.common.portalName, t.common.portalTagline]);

  useEffect(() => {
    const targetId =
      hash === LANDING_ROUTES.faqsHash
        ? 'faqs'
        : hash === LANDING_ROUTES.contactHash
          ? 'contact'
          : null;

    if (targetId) {
      const timer = window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [hash]);

  return (
    <div className="min-h-screen w-full bg-white flex flex-col justify-between font-sans selection:bg-orange-100 selection:text-orange-900 overflow-x-clip">
      <LandingPreloader />

      {/* Scroll-linked civic reading progress hairline */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-gradient-to-r from-[#0B2545] via-[#C2410C] to-[#047857] origin-left pointer-events-none"
      />

      {/* 1. Official Government Top Header */}
      <TopGovBar />

      {/* 2. Main Brand Navbar */}
      <MainNavbar />

      {/* 3. Hero, Key Features, Civic Scope & Pipeline, FAQs, Contact Helpdesk */}
      <main id="main-content" className="w-full flex-1 flex flex-col min-h-0">
        <HeroSection />
        <KeyFeaturesSection />
        <CivicMetricsAndFlowSection />
        <FaqSection />
        <ContactSection />
      </main>

      {/* 4. Official Civic Footer */}
      <BottomFooterStrip />
    </div>
  );
}
