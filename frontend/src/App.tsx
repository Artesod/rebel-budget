import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Analytics from './pages/Analytics';
import Login from './pages/Login';
import { MascotProvider, useMascotContext } from './components/MascotContext';
import { AuthProvider, useAuth, ProtectedRoute } from './contexts/AuthContext';
import MascotDemo from './components/MascotDemo';
import aiIntegration from './services/aiIntegrationService';
import { PetUIProvider, usePetUI } from './components/pet/PetUIContext';
import { ButtonDeck, TopBar } from './components/pet/Shell';
import BootScreen from './components/pet/BootScreen';
import './index.css';
import './components/pet/pet.css';

const queryClient = new QueryClient();

// Inner App component that uses the mascot context
const AppContent = () => {
  const { closeChat, closeLog, booting, setBooting } = usePetUI();
  const mascot = useMascotContext();
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  
  // Register mascot controls with AI integration on mount
  useEffect(() => {
    aiIntegration.setMascotControls({
      showMessage: mascot.showMessage,
      changeEmotion: mascot.changeEmotion,
      changeState: mascot.changeState
    });
  }, [mascot.showMessage, mascot.changeEmotion, mascot.changeState]);

  // LOG and TALK live on the home LCD; leaving home closes them
  useEffect(() => {
    if (location.pathname !== '/') {
      closeLog();
      closeChat();
    }
  }, [location.pathname, closeLog, closeChat]);

  // Show minimal loading screen while checking authentication
  if (isLoading) {
    return <div className="pet-app" />;
  }

  // Show login screen if not authenticated
  if (!isAuthenticated) {
    return <Login />;
  }

  // A fresh sign-in boots the device before the app appears.
  if (booting) {
    return <BootScreen onDone={() => setBooting(false)} />;
  }
  
  return (
    <div className="pet-app">
      <TopBar />
      
      {/* Pocket Pet screens sit on the device; legacy pages keep their old frame until migrated. */}
      <main className={`pet-main ${['/', '/expenses', '/analytics'].includes(location.pathname) ? 'pet-main--home' : 'pet-main--page font-comic'}`}>
          <Routes>
            <Route path="/" element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            } />
            <Route path="/expenses" element={
              <ProtectedRoute>
                <Expenses />
              </ProtectedRoute>
            } />
            <Route path="/analytics" element={
              <ProtectedRoute>
                <Analytics />
              </ProtectedRoute>
            } />
            <Route path="/mascot-demo" element={
              <ProtectedRoute>
                <MascotDemo />
              </ProtectedRoute>
            } />
          </Routes>
      </main>

      <ButtonDeck />
    </div>
  );
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MascotProvider>
          <PetUIProvider>
            <Router>
              <AppContent />
            </Router>
          </PetUIProvider>
        </MascotProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App; 