import React, { useEffect } from 'react';
import { useStudioStore } from './store/useStudioStore';
import { LockScreen, OnboardingWizard } from './components/OnboardingWizard';
import { Shell } from './components/Shell';
import { DashboardView } from './components/modules/DashboardView';
import { DesignStudioView } from './components/modules/DesignStudioView';
import { CarouselStudioView } from './components/modules/CarouselStudioView';
import { TemplateLibraryView } from './components/modules/TemplateLibraryView';
import { BrandKitView } from './components/modules/BrandKitView';
import { InspirationStudioView } from './components/modules/InspirationStudioView';
import { ContentStudioView } from './components/modules/ContentStudioView';
import { ProjectManagerView } from './components/modules/ProjectManagerView';
import { AssetLibraryView } from './components/modules/AssetLibraryView';
import { AutomationCenterView } from './components/modules/AutomationCenterView';
import { AiAssistantView } from './components/modules/AiAssistantView';
import { SettingsView } from './components/modules/SettingsView';
import { ImportCenterView } from './components/modules/ImportCenterView';
import { ReconstructionStudioView } from './components/modules/ReconstructionStudioView';
import { CreativeProductionView } from './components/modules/CreativeProductionView';
import { PersonalizationCenterView } from './components/modules/PersonalizationCenterView';

export default function App() {
  const { db, activeRoute, isLocked, setConnectivity } = useStudioStore();
  const personalization = db.personalization;

  // Synchronise le thème clair / sombre / système et les préférences d’échelle
  useEffect(() => {
    const root = document.documentElement;
    const preset = personalization?.themePreset;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const shouldDark =
      preset === 'dark' ||
      (preset === 'system' && prefersDark) ||
      (!preset && db.settings.theme === 'dark') ||
      (preset !== 'light' && preset !== 'custom' && preset !== 'system' && db.settings.theme === 'dark');

    if (shouldDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // Échelle d’interface
    const scale = personalization?.interfaceScale || 'normal';
    root.style.fontSize = scale === 'compact' ? '14.5px' : scale === 'comfortable' ? '17px' : '16px';

    // Couleur d’accent personnalisée (repli propre sur #4F0000)
    const accent =
      preset === 'custom' && personalization?.customAccent
        ? personalization.customAccent
        : '#4f0000';
    root.style.setProperty('--color-dm-burgundy', accent);
  }, [db.settings.theme, personalization?.themePreset, personalization?.interfaceScale, personalization?.customAccent]);

  // Gestionnaire central de connectivité (En ligne / Hors ligne / Reconnexion)
  useEffect(() => {
    const handleOffline = () => setConnectivity('offline');
    const handleOnline = () => {
      setConnectivity('reconnecting');
      setTimeout(() => {
        setConnectivity(navigator.onLine ? 'online' : 'offline');
      }, 900);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    setConnectivity(navigator.onLine ? 'online' : 'offline');

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [setConnectivity]);

  if (!db.workspace.onboardingCompleted) {
    return <OnboardingWizard />;
  }

  if (isLocked) {
    return <LockScreen />;
  }

  const renderActiveModule = () => {
    switch (activeRoute) {
      case 'dashboard':
        return <DashboardView />;
      case 'design':
        return <DesignStudioView />;
      case 'carousel':
        return <CarouselStudioView />;
      case 'production':
        return <CreativeProductionView />;
      case 'import':
        return <ImportCenterView />;
      case 'reconstruct':
        return <ReconstructionStudioView />;
      case 'templates':
        return <TemplateLibraryView />;
      case 'brand':
        return <BrandKitView />;
      case 'inspiration':
        return <InspirationStudioView />;
      case 'content':
        return <ContentStudioView />;
      case 'projects':
        return <ProjectManagerView />;
      case 'assets':
        return <AssetLibraryView />;
      case 'automation':
        return <AutomationCenterView />;
      case 'ai':
        return <AiAssistantView />;
      case 'personalize':
        return <PersonalizationCenterView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return <Shell>{renderActiveModule()}</Shell>;
}
