export interface NavLink {
  label: string;
  href: string;
  active?: boolean;
}

export interface FeatureCard {
  id: string;
  title: string;
  description: string;
  icon: 'document' | 'search' | 'handshake';
  badge?: string;
  href?: string;
}

export interface HeroConfig {
  topBar: {
    countryNameHindi: string;
    countryNameEnglish: string;
    skipToContentText: string;
    fontSizes: string[];
    currentLanguage: string;
    languages: string[];
  };
  brand: {
    portalTitle: string;
    portalSubtitle: string;
    emblemAlt: string;
  };
  navigation: {
    links: NavLink[];
    loginButtonText: string;
  };
  hero: {
    headlinePrefix: string;
    headlineHighlight: string;
    subtitle: string;
    primaryCta: {
      text: string;
      href: string;
    };
    secondaryCta: {
      text: string;
      href: string;
    };
  };
  keyFeatures: {
    sectionTitle: string;
    items: FeatureCard[];
  };
  footer: {
    slogan: string;
    showTricolorWave: boolean;
    showMonumentsSilhouette: boolean;
  };
}

export const heroConfig: HeroConfig = {
  topBar: {
    countryNameHindi: "",
    countryNameEnglish: "Clashroom",
    skipToContentText: "Skip to Main Content",
    fontSizes: ["A+", "A", "A-"],
    currentLanguage: "English",
    languages: ["English", "हिंदी (Hindi)", "मराठी (Marathi)"],
  },
  brand: {
    portalTitle: "Lok Sahay",
    portalSubtitle: "Agentic AI Grievance Portal",
    emblemAlt: "State Emblem of India",
  },
  navigation: {
    links: [
      { label: "Home", href: "/", active: true },
      { label: "File a Grievance", href: "/intake" },
      { label: "Track Status", href: "/tracker" },
      { label: "FAQs", href: "#faqs" },
      { label: "Contact Us", href: "#contact" },
    ],
    loginButtonText: "Login",
  },
  hero: {
    headlinePrefix: "Your Voice, ",
    headlineHighlight: "Our Priority",
    subtitle:
      "File your grievances and track their status with ease. Let's build a more responsive and accountable government together.",
    primaryCta: {
      text: "File a Grievance",
      href: "/intake",
    },
    secondaryCta: {
      text: "Track Your Grievance",
      href: "/tracker",
    },
  },
  keyFeatures: {
    sectionTitle: "Key Features",
    items: [
      {
        id: "file-grievance",
        title: "File Your Grievance",
        description: "Submit your complaint in just a few simple steps.",
        icon: "document",
        href: "/intake",
      },
      {
        id: "track-complaint",
        title: "Track Your Complaint",
        description: "Check the status of your grievance anytime, anywhere.",
        icon: "search",
        href: "/tracker",
      },
      {
        id: "responsive-india",
        title: "Be a Part of a Responsive India",
        description: "Help us improve public services for a better tomorrow.",
        icon: "handshake",
        href: "#participate",
      },
    ],
  },
  footer: {
    slogan: "Sabka Saath, Sabka Vikas, Sabka Vishwas",
    showTricolorWave: true,
    showMonumentsSilhouette: true,
  },
};
