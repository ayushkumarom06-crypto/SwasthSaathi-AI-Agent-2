import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { ToastContainer } from './components/ui/Primitives.jsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.jsx';
import { OnboardingWizard } from './components/ui/OnboardingWizard.jsx';
import { AuthScreen } from './components/ui/AuthScreen.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { AskPage } from './pages/AskPage.jsx';
import { MyReportsPage } from './pages/MyReportsPage.jsx';
import { CareNavigatorPage } from './pages/CareNavigatorPage.jsx';
import { MedicineTrackerPage } from './pages/MedicineTrackerPage.jsx';
import { FirstAidPage } from './pages/FirstAidPage.jsx';
import { BrainBoostPage } from './pages/BrainBoostPage.jsx';
import { MyDataPage } from './pages/MyDataPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { FloatingCompanion } from './components/companion/FloatingCompanion.jsx';
import { CompanionCustomizerModal } from './components/companion/CompanionCustomizerModal.jsx';

function SwasthSaathiApp() {
  const { authReady, session, localPreviewMode, isSupabaseConfigured, profile, reduceMotion } = useApp();
  const [activeTab, setActiveTab] = useState('home');
  const [askPreset, setAskPreset] = useState('');
  const [customizerOpen, setCustomizerOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="font-heading text-2xl font-extrabold heading-gradient animate-pulse">
          SwasthSaathi...
        </div>
      </div>
    );
  }

  if (isSupabaseConfigured && !session && !localPreviewMode) {
    return (
      <>
        <AuthScreen />
        <ToastContainer />
      </>
    );
  }

  const handleStartAskPreset = (prefix) => {
    setAskPreset(prefix);
    setActiveTab('ask');
  };

  return (
    <>
      <AppShell activeTab={activeTab} onNavigate={setActiveTab}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            {activeTab === 'home' && (
              <HomePage
                onNavigate={setActiveTab}
                onStartAskPreset={handleStartAskPreset}
                onOpenCustomizer={() => setCustomizerOpen(true)}
              />
            )}
            {activeTab === 'ask' && <AskPage initialPrompt={askPreset} />}
            {activeTab === 'reports' && <MyReportsPage onGoAsk={() => setActiveTab('ask')} />}
            {activeTab === 'care' && <CareNavigatorPage />}
            {activeTab === 'medicines' && <MedicineTrackerPage />}
            {activeTab === 'first-aid' && <FirstAidPage />}
            {activeTab === 'brain-boost' && <BrainBoostPage />}
            {activeTab === 'my-data' && <MyDataPage />}
            {activeTab === 'settings' && <SettingsPage onOpenCustomizer={() => setCustomizerOpen(true)} />}
          </motion.div>
        </AnimatePresence>
      </AppShell>

      <FloatingCompanion onOpenCustomizer={() => setCustomizerOpen(true)} />
      <CompanionCustomizerModal open={customizerOpen} onClose={() => setCustomizerOpen(false)} />
      {!profile.onboarding_completed && <OnboardingWizard />}
      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <SwasthSaathiApp />
      </AppProvider>
    </ErrorBoundary>
  );
}
