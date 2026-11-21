import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import TopGovBar from '../components/common/TopGovBar';
import MainNavbar from '../components/common/MainNavbar';
import {
  PencilEditGovIcon,
  MicrophoneGovIcon,
  DocumentGovIcon,
  ArrowRightGovIcon,
  ShieldGovIcon,
  PhoneCallGovIcon,
  CheckCircleGovIcon,
  PlayGovIcon,
  PauseGovIcon,
} from '../components/icons/GovIcons';

export default function IntakePage() {
  useEffect(() => {
    document.title = 'File a Grievance | Lok Sahay';
  }, []);

  // Language Selection: 'en' | 'hi' | 'mr'
  const [selectedLang, setSelectedLang] = useState<'en' | 'hi' | 'mr'>('en');

  // Input Mode: 'type' | 'voice'
  const [inputMode, setInputMode] = useState<'type' | 'voice'>('type');

  // Form Fields
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState('Pune');
  const [ward, setWard] = useState('');
  const [landmark, setLandmark] = useState('');
  const [category, setCategory] = useState('');
  const [urgency, setUrgency] = useState('Medium');
  const [isConfirmed, setIsConfirmed] = useState(false);

  // Voice recording simulation states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [hasVoiceRecording, setHasVoiceRecording] = useState(false);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  // Anonymous mode & Modals
  const [isAnonymousMode, setIsAnonymousMode] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [showDraftSavedToast, setShowDraftSavedToast] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [generatedTicketId, setGeneratedTicketId] = useState('');

  // Recording timer simulation
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const handleToggleVoiceRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      setHasVoiceRecording(true);
      if (!description) {
        if (selectedLang === 'mr') {
          setDescription('ध्वनी संदेश: प्रभात रोडवर मुख्य पाण्याची पाईपलाईन फुटल्याने पाणी वाया जात आहे.');
        } else if (selectedLang === 'hi') {
          setDescription('वॉयस संदेश: गांधी चौक मुख्य सड़क पर गहरे गड्ढे हैं, तुरंत मरम्मत कराएं।');
        } else {
          setDescription('Voice Note: Main water distribution pipeline burst on Prabhat Road causing water outage.');
        }
      }
    } else {
      setIsRecording(true);
      setRecordingSeconds(0);
      setHasVoiceRecording(false);
    }
  };

  const handleSaveDraft = () => {
    setShowDraftSavedToast(true);
    setTimeout(() => setShowDraftSavedToast(false), 3000);
  };

  const handleFinalSubmit = () => {
    const newId = `LOK-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    setGeneratedTicketId(newId);
    setShowReviewModal(false);
    setSubmissionSuccess(true);
  };

  // UI Translation strings
  const content = {
    en: {
      title: 'File a Grievance',
      subtitle: "Let us know your concern. We'll help you get it resolved.",
      langLabel: 'Select Language',
      typeTab: 'Type Your Complaint',
      voiceTab: 'Record a Voice Note',
      descPlaceholder: 'Describe your issue in detail...',
      districtLabel: 'District',
      wardLabel: 'Ward/Area',
      wardPlaceholder: 'e.g. Ward 12 - Shivaji Nagar',
      landmarkLabel: 'Landmark',
      landmarkPlaceholder: 'e.g. Near Hotel Vaishali, Prabhat Road',
      categoryLabel: 'Category',
      categoryDefault: 'Select Grievance Category',
      urgencyLabel: 'Urgency',
      confirmText: 'I confirm that the information provided is accurate to the best of my knowledge.',
      continueBtn: 'Continue to Review',
      saveDraftBtn: 'Save as Draft',
      sensitiveTitle: 'Sensitive Issue?',
      sensitiveText: 'File an anonymous grievance if you wish to keep your identity confidential.',
      anonymousBtn: 'File Anonymous Grievance',
      helpTitle: 'Other Ways to Get Help',
      helpText: 'Need help? Contact our support team.',
      contactBtn: 'Contact Us',
    },
    hi: {
      title: 'शिकायत दर्ज करें (File a Grievance)',
      subtitle: 'अपनी समस्या हमें बताएं। हम इसके त्वरित समाधान में आपकी मदद करेंगे।',
      langLabel: 'भाषा चुनें (Select Language)',
      typeTab: 'शिकायत लिखकर दर्ज करें',
      voiceTab: 'आवाज रिकॉर्ड करें (Voice Note)',
      descPlaceholder: 'अपनी समस्या का विस्तार से वर्णन करें...',
      districtLabel: 'जिला (District)',
      wardLabel: 'वार्ड / क्षेत्र (Ward/Area)',
      wardPlaceholder: 'उदा. वार्ड ४ - गांधी चौक',
      landmarkLabel: 'निकटतम स्थान (Landmark)',
      landmarkPlaceholder: 'उदा. मुख्य बस स्टैंड के सामने',
      categoryLabel: 'शिकायत की श्रेणी (Category)',
      categoryDefault: 'श्रेणी चुनें',
      urgencyLabel: 'प्राथमिकता / तात्कालिकता (Urgency)',
      confirmText: 'मैं पुष्टि करता/करती हूँ कि दी गई जानकारी मेरे ज्ञान के अनुसार सही है।',
      continueBtn: 'समीक्षा के लिए आगे बढ़ें (Review)',
      saveDraftBtn: 'प्रारूप सहेजें (Save as Draft)',
      sensitiveTitle: 'संवेदनशील मामला? (Sensitive Issue?)',
      sensitiveText: 'यदि आप अपनी पहचान गोपनीय रखना चाहते हैं तो गुमनाम शिकायत दर्ज करें।',
      anonymousBtn: 'गुमनाम शिकायत दर्ज करें',
      helpTitle: 'सहायता के अन्य माध्यम',
      helpText: 'मदद चाहिए? हमारी सहायता टीम से संपर्क करें।',
      contactBtn: 'संपर्क करें (Contact Us)',
    },
    mr: {
      title: 'तक्रार दाखल करा (File a Grievance)',
      subtitle: 'आपली समस्या आम्हाला सांगा. आम्ही त्याचे वेळेत निवारण करू.',
      langLabel: 'भाषा निवडा (Select Language)',
      typeTab: 'तक्रार टाईप करा',
      voiceTab: 'आवाज रेकॉर्ड करा (Voice Note)',
      descPlaceholder: 'तुमच्या समस्येचे सविस्तर वर्णन येथे लिहा...',
      districtLabel: 'जिल्हा (District)',
      wardLabel: 'प्रभाग / क्षेत्र (Ward/Area)',
      wardPlaceholder: 'उदा. प्रभाग १२ - शिवाजी नगर',
      landmarkLabel: 'जवळची खूण (Landmark)',
      landmarkPlaceholder: 'उदा. हॉटेल वैशाली समोर, प्रभात रोड',
      categoryLabel: 'तक्रारीचा प्रकार (Category)',
      categoryDefault: 'तक्रारीचा प्रकार निवडा',
      urgencyLabel: 'तातडीची पातळी (Urgency)',
      confirmText: 'मी खात्री देतो/देते की दिलेली माहिती माझ्या माहितीनुसार खरी व बिनचूक आहे.',
      continueBtn: 'तपासणीसाठी पुढे जा (Review)',
      saveDraftBtn: 'मसुदा सेव्ह करा (Save as Draft)',
      sensitiveTitle: 'संवेदनशील तक्रार? (Sensitive Issue?)',
      sensitiveText: 'आपली ओळख गुप्त ठेवायची असल्यास गोपनीय/निनावी तक्रार दाखल करा.',
      anonymousBtn: 'गोपनीय तक्रार दाखल करा',
      helpTitle: 'मदतीचे इतर पर्याय',
      helpText: 'मदत हवी आहे? आमच्या सपोर्ट टीमशी थेट संपर्क साधा.',
      contactBtn: 'आमच्याशी संपर्क साधा (Contact Us)',
    },
  }[selectedLang];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 selection:bg-orange-100 selection:text-orange-900">
      {/* Official Government Top Header */}
      <TopGovBar />

      {/* Main Brand Navbar with Dual Orange Borders & Lok Sahay Logos */}
      <MainNavbar />

      {/* Main Content Area */}
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
        
        {/* Toast: Saved as Draft */}
        {showDraftSavedToast && (
          <div className="fixed top-24 right-6 z-50 bg-[#102E54] text-white px-5 py-3 rounded-xl shadow-lg border border-slate-700 flex items-center space-x-2 text-sm animate-fade-in">
            <CheckCircleGovIcon className="w-5 h-5 text-emerald-400" />
            <span>Draft saved successfully! (मसुदा जतन केला आहे)</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          
          {/* ========================================================
              LEFT COLUMN (Items 1 to 12): Main Grievance Form
             ======================================================== */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-7 space-y-6">
            
            {/* 1. Header Section */}
            <div className="border-b border-slate-200 pb-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#16284F] tracking-tight">
                    {content.title}
                  </h1>
                  <p className="mt-1 text-sm sm:text-base text-slate-600 font-normal">
                    {content.subtitle}
                  </p>
                </div>

                {/* 1. Select Language Buttons */}
                <div className="flex items-center space-x-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-center border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase px-2 hidden sm:inline">
                    {content.langLabel}:
                  </span>
                  {(['en', 'hi', 'mr'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setSelectedLang(lang)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        selectedLang === lang
                          ? 'bg-[#102E54] text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/70'
                      }`}
                    >
                      {lang === 'en' ? 'English' : lang === 'hi' ? 'हिन्दी' : 'मराठी'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Anonymous Mode Active Indicator */}
              {isAnonymousMode && (
                <div className="mt-3.5 px-3.5 py-2 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between text-xs text-purple-900">
                  <span className="flex items-center space-x-2 font-bold">
                    <ShieldGovIcon className="w-4 h-4 text-purple-700" />
                    <span>Anonymous / Confidential Filing Active (गोपनीय मोड सुरू)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAnonymousMode(false)}
                    className="text-[11px] font-semibold text-purple-700 hover:underline"
                  >
                    Switch to Regular
                  </button>
                </div>
              )}
            </div>

            {/* 2 & 3. Input Mode Toggle Buttons */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => setInputMode('type')}
                className={`flex-1 flex items-center justify-center space-x-2 py-3 px-4 rounded-xl border text-sm font-bold transition-all duration-150 ${
                  inputMode === 'type'
                    ? 'border-[#102E54] bg-[#102E54] text-white shadow-xs'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <PencilEditGovIcon className="w-4 h-4" />
                <span>{content.typeTab}</span>
              </button>

              <button
                type="button"
                onClick={() => setInputMode('voice')}
                className={`flex-1 flex items-center justify-center space-x-2 py-3 px-4 rounded-xl border text-sm font-bold transition-all duration-150 ${
                  inputMode === 'voice'
                    ? 'border-[#EA580C] bg-[#EA580C] text-white shadow-xs'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <MicrophoneGovIcon className="w-4 h-4" />
                <span>{content.voiceTab}</span>
              </button>
            </div>

            {/* Voice Recording Box (When Voice Tab Selected) */}
            {inputMode === 'voice' && (
              <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-orange-900 flex items-center space-x-1.5">
                    <MicrophoneGovIcon className="w-4 h-4 text-orange-600" />
                    <span>Voice Intake in {selectedLang === 'mr' ? 'मराठी' : selectedLang === 'hi' ? 'हिन्दी' : 'English'}</span>
                  </span>
                  {isRecording && (
                    <span className="text-xs font-mono font-bold text-red-600 animate-pulse">
                      🔴 0:{recordingSeconds < 10 ? '0' : ''}{recordingSeconds}
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-3">
                  <button
                    type="button"
                    onClick={handleToggleVoiceRecording}
                    className={`px-4 py-2 rounded-full font-bold text-xs flex items-center space-x-2 transition-all ${
                      isRecording
                        ? 'bg-red-600 text-white animate-bounce'
                        : 'bg-[#102E54] text-white hover:bg-[#1b3d6b]'
                    }`}
                  >
                    <span>{isRecording ? '⏹ Stop Recording' : '🎤 Click to Speak'}</span>
                  </button>

                  {hasVoiceRecording && (
                    <div className="flex-1 flex items-center space-x-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setIsPlayingVoice(!isPlayingVoice)}
                        className="text-slate-700 hover:text-slate-900"
                        title="Play"
                      >
                        {isPlayingVoice ? <PauseGovIcon className="w-3.5 h-3.5" /> : <PlayGovIcon className="w-3.5 h-3.5" />}
                      </button>
                      <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div className="w-2/3 h-full bg-orange-500 rounded-full" />
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 font-bold">0:14</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 4. Describe your issue in detail [text_input] + Character counter 0 / 1000 */}
            <div className="space-y-1.5">
              <label htmlFor="grievance-desc" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Complaint Description
              </label>
              <textarea
                id="grievance-desc"
                rows={5}
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={content.descPlaceholder}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white transition-all resize-none"
              />
              <div className="flex justify-end">
                <span className="text-[11px] font-mono font-medium text-slate-500">
                  {description.length} / 1000
                </span>
              </div>
            </div>

            {/* Location Section: 5. District [dropdown], 6. Ward/Area [text_input], 7. Landmark [text_input] */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              
              {/* 5. District [dropdown] */}
              <div className="space-y-1.5">
                <label htmlFor="district-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {content.districtLabel}
                </label>
                <div className="relative">
                  <select
                    id="district-select"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white appearance-none cursor-pointer"
                  >
                    <option value="Pune">Pune (पुणे)</option>
                    <option value="Mumbai City">Mumbai City (मुंबई शहर)</option>
                    <option value="Mumbai Suburban">Mumbai Suburban (मुंबई उपनगर)</option>
                    <option value="Thane">Thane (ठाणे)</option>
                    <option value="Nagpur">Nagpur (नागपूर)</option>
                    <option value="Nashik">Nashik (नाशिक)</option>
                    <option value="Chhatrapati Sambhajinagar">Chhatrapati Sambhajinagar</option>
                    <option value="Solapur">Solapur (सोलापूर)</option>
                    <option value="Kolhapur">Kolhapur (कोल्हापूर)</option>
                    <option value="Amravati">Amravati (अमरावती)</option>
                  </select>
                  <span className="absolute right-3.5 top-3 pointer-events-none text-xs text-slate-400">▼</span>
                </div>
              </div>

              {/* 6. Ward/Area [text_input] */}
              <div className="space-y-1.5">
                <label htmlFor="ward-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {content.wardLabel}
                </label>
                <input
                  id="ward-input"
                  type="text"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  placeholder={content.wardPlaceholder}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white transition-all"
                />
              </div>

              {/* 7. Landmark [text_input] */}
              <div className="space-y-1.5">
                <label htmlFor="landmark-input" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {content.landmarkLabel}
                </label>
                <input
                  id="landmark-input"
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder={content.landmarkPlaceholder}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white transition-all"
                />
              </div>

            </div>

            {/* Categorization & Urgency: 8. Category [dropdown], 9. Urgency [dropdown] */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              {/* 8. Category [dropdown] */}
              <div className="space-y-1.5">
                <label htmlFor="category-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {content.categoryLabel}
                </label>
                <div className="relative">
                  <select
                    id="category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white appearance-none cursor-pointer"
                  >
                    <option value="">{content.categoryDefault}</option>
                    <option value="Water Supply">Water Supply & Main Pipeline Leaks (पाणी पुरवठा)</option>
                    <option value="Roads & Potholes">Roads, Potholes & Footpaths (रस्ते व खड्डे)</option>
                    <option value="Garbage & Waste">Garbage Collection & Solid Waste (कचरा व्यवस्थापन)</option>
                    <option value="Street Lighting">Street Lights & Electricity (पथदिवे)</option>
                    <option value="Drainage & Sewage">Drainage & Sewage Overflow (गटारे व सांडपाणी)</option>
                    <option value="Public Health">Public Health & Dengue Fogging (सार्वजनिक आरोग्य)</option>
                    <option value="Encroachment">Building Approvals & Encroachment (अतिक्रमण)</option>
                    <option value="Vigilance & Harassment">Vigilance, Bribes & Harassment (दक्षता व छळ)</option>
                  </select>
                  <span className="absolute right-3.5 top-3 pointer-events-none text-xs text-slate-400">▼</span>
                </div>
              </div>

              {/* 9. Urgency [dropdown] */}
              <div className="space-y-1.5">
                <label htmlFor="urgency-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {content.urgencyLabel}
                </label>
                <div className="relative">
                  <select
                    id="urgency-select"
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#102E54] focus:bg-white appearance-none cursor-pointer"
                  >
                    <option value="Low">Low (सामान्य / 7 days resolution)</option>
                    <option value="Medium">Medium (मध्यम / 48 hours resolution)</option>
                    <option value="High">High (तातडीचे / 24 hours resolution)</option>
                    <option value="Critical">Critical (अत्यंत तातडीचे / 12 hours resolution)</option>
                  </select>
                  <span className="absolute right-3.5 top-3 pointer-events-none text-xs text-slate-400">▼</span>
                </div>
              </div>

            </div>

            {/* 10. Confirmation Checkbox */}
            <div className="pt-2">
              <label className="flex items-start space-x-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isConfirmed}
                  onChange={(e) => setIsConfirmed(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded text-[#102E54] focus:ring-[#102E54] border-slate-300"
                />
                <span className="text-xs sm:text-sm text-slate-600 leading-normal">
                  {content.confirmText}
                </span>
              </label>
            </div>

            {/* 11 & 12. Action Buttons */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center gap-3">
              
              {/* 11. Continue to Review (arrow) [button] */}
              <button
                type="button"
                onClick={() => setShowReviewModal(true)}
                disabled={!isConfirmed || !description.trim()}
                className="w-full sm:flex-1 py-3 px-6 rounded-full bg-[#102E54] hover:bg-[#16355C] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md hover:shadow-lg transition-all duration-150 flex items-center justify-center space-x-2"
              >
                <span>{content.continueBtn}</span>
                <ArrowRightGovIcon className="w-4 h-4" />
              </button>

              {/* 12. Save as Draft (doc) [button] */}
              <button
                type="button"
                onClick={handleSaveDraft}
                className="w-full sm:w-auto py-3 px-6 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold text-sm transition-all duration-150 flex items-center justify-center space-x-2"
              >
                <DocumentGovIcon className="w-4 h-4 text-slate-500" />
                <span>{content.saveDraftBtn}</span>
              </button>

            </div>

          </div>

          {/* ========================================================
              RIGHT COLUMN (Items 12 TOP to 15): Sidebar Cards
             ======================================================== */}
          <div className="lg:col-span-4 space-y-6">
            
            {/* 12 TOP. Sensitive Issue? & 13. File Anonymous Grievance (arrow) [button] */}
            <div className="bg-white rounded-2xl border border-purple-200 shadow-xs p-5 space-y-4 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-24 h-24 bg-purple-50 rounded-bl-full pointer-events-none -mr-4 -mt-4" />
              
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <ShieldGovIcon className="w-5 h-5" />
                </div>
                <h2 className="text-base font-bold text-purple-950">
                  {content.sensitiveTitle}
                </h2>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {content.sensitiveText}
              </p>

              {/* 13. File Anonymous Grievance (arrow) [button] */}
              <button
                type="button"
                onClick={() => {
                  setIsAnonymousMode(true);
                  setCategory('Vigilance & Harassment');
                  setUrgency('Critical');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-300 text-purple-900 font-bold text-xs transition-all flex items-center justify-center space-x-2 shadow-2xs"
              >
                <span>{content.anonymousBtn}</span>
                <ArrowRightGovIcon className="w-3.5 h-3.5 text-purple-700" />
              </button>
            </div>

            {/* 14. Other Ways to Get Help & 15. Contact Us (arrow) [button] */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <PhoneCallGovIcon className="w-4.5 h-4.5" />
                </div>
                <h2 className="text-base font-bold text-[#16284F]">
                  {content.helpTitle}
                </h2>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {content.helpText}
              </p>

              {/* 15. Contact Us (arrow) [button] */}
              <button
                type="button"
                onClick={() => setShowContactModal(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs transition-all flex items-center justify-center space-x-2 shadow-2xs"
              >
                <span>{content.contactBtn}</span>
                <ArrowRightGovIcon className="w-3.5 h-3.5 text-slate-500" />
              </button>
            </div>

            {/* Quick Demo Pre-Fill Assistance Card */}
            <div className="p-4 rounded-2xl bg-slate-100/70 border border-slate-200 text-xs text-slate-600 space-y-2">
              <span className="font-bold text-slate-700 block uppercase text-[10px] tracking-wider">
                💡 Quick Demo Pre-fill Scenarios:
              </span>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLang('mr');
                    setDescription('वार्ड १२ मध्ये प्रभात रोडवर गल्ली क्र. ४ समोर मुख्य पाण्याची पाईपलाईन फुटल्याने रस्त्यावर पाणी वाहत आहे.');
                    setDistrict('Pune');
                    setWard('Ward 12 - Shivaji Nagar');
                    setLandmark('प्रभात रोड, हॉटेल वैशाली समोर');
                    setCategory('Water Supply');
                    setUrgency('High');
                    setIsConfirmed(true);
                  }}
                  className="text-left px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-900 transition-colors"
                >
                  💧 Ward 12 Water Main Burst (मराठी)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedLang('hi');
                    setDescription('गांधी चौक मुख्य बाजार मार्ग पर गहरे गड्ढे हैं जिससे बाइक सवार गिर रहे हैं।');
                    setDistrict('Pune');
                    setWard('Ward 4 - Gandhi Chowk');
                    setLandmark('पुराना बस स्टैंड के पास');
                    setCategory('Roads & Potholes');
                    setUrgency('Medium');
                    setIsConfirmed(true);
                  }}
                  className="text-left px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-blue-400 hover:text-blue-900 transition-colors"
                >
                  🛣️ Ward 4 Road Pothole (हिंदी)
                </button>
              </div>
            </div>

          </div>

        </div>

      </main>

      {/* ========================================================
          REVIEW MODAL (Triggered by 11. Continue to Review)
         ======================================================== */}
      {showReviewModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
            
            <div className="border-b border-slate-200 pb-3">
              <span className="text-[11px] font-bold text-orange-600 uppercase tracking-wider block">
                Review Your Grievance Details
              </span>
              <h3 className="text-xl font-extrabold text-[#16284F]">
                Confirm & Submit Grievance
              </h3>
            </div>

            {/* Summary Data Card */}
            <div className="space-y-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <span className="text-slate-500 font-bold block text-[10px] uppercase">Description</span>
                <p className="text-slate-800 font-medium mt-0.5 whitespace-pre-line">{description}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">District & Ward</span>
                  <p className="text-slate-800 font-medium">{district} • {ward || 'Not specified'}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">Landmark</span>
                  <p className="text-slate-800 font-medium">{landmark || 'None provided'}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">Category</span>
                  <p className="text-[#16284F] font-bold">{category || 'General Civic Grievance'}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block text-[10px] uppercase">Urgency</span>
                  <span className="font-bold text-orange-700">● {urgency} Priority</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                <span className="text-slate-500 font-semibold">Filing Identity Mode:</span>
                <span className="font-bold text-purple-900 bg-purple-100 px-2 py-0.5 rounded-md">
                  {isAnonymousMode ? 'Anonymous (Identity Encrypted)' : 'Standard Citizen Account'}
                </span>
              </div>
            </div>

            {/* Modal Action Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleFinalSubmit}
                className="w-full sm:flex-1 py-3 rounded-full bg-[#EA580C] hover:bg-[#D44D07] text-white font-bold text-sm shadow-md transition-all flex items-center justify-center space-x-2"
              >
                <span>Confirm & Submit to Municipal Office</span>
                <ArrowRightGovIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="w-full sm:w-auto px-5 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs sm:text-sm transition-all"
              >
                Edit Form
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================
          SUBMISSION SUCCESS MODAL
         ======================================================== */}
      {submissionSuccess && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 text-center space-y-4">
            
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircleGovIcon className="w-8 h-8" />
            </div>

            <div>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                Grievance Submitted Successfully
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold text-[#16284F] mt-2">
                तक्रार यशस्वीरित्या नोंदवली गेली!
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Your ticket has been officially dispatched to {district} Municipal Redressal Unit.
              </p>
            </div>

            {/* Generated Ticket Reference Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                Official Tracking Ticket Number
              </span>
              <span className="text-2xl font-mono font-black text-[#102E54] tracking-wider block select-all">
                {generatedTicketId}
              </span>
              <span className="text-[11px] text-emerald-700 font-medium">
                Resolution Target: {urgency === 'Critical' ? '12 Hours' : urgency === 'High' ? '24 Hours' : '48 Hours'}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <Link
                to={`/tracker?id=${generatedTicketId}`}
                className="w-full sm:flex-1 py-3 rounded-full bg-[#102E54] hover:bg-[#1b3d6b] text-white font-bold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center space-x-2"
              >
                <span>Track Grievance Status →</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setSubmissionSuccess(false);
                  setDescription('');
                  setWard('');
                  setLandmark('');
                  setIsConfirmed(false);
                }}
                className="w-full sm:w-auto px-5 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs sm:text-sm transition-all"
              >
                File Another
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================
          14 & 15. CONTACT SUPPORT MODAL
         ======================================================== */}
      {showContactModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 text-left">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="text-lg font-bold text-[#16284F] flex items-center space-x-2">
                <PhoneCallGovIcon className="w-5 h-5 text-blue-700" />
                <span>Contact Citizen Helpdesk</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Reach our 24x7 municipal grievance assistance desk through any of the channels below:
            </p>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 block">Toll-Free Helpline</span>
                  <span className="text-slate-500 font-mono text-[11px]">Mon-Sun • 24x7</span>
                </div>
                <span className="font-bold font-mono text-[#102E54] text-sm">1800-233-0244</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 block">WhatsApp Grievance Bot</span>
                  <span className="text-slate-500 text-[11px]">Send text or voice note</span>
                </div>
                <span className="font-bold font-mono text-emerald-700 text-xs">+91 91522-89244</span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 block">Email Support</span>
                  <span className="text-slate-500 text-[11px]">Official escalation</span>
                </div>
                <span className="font-bold text-blue-700 text-xs">support@loksahay.gov.in</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowContactModal(false)}
              className="w-full py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
