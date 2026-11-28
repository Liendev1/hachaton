import React from 'react';
import { ArenaPage } from './components/ArenaPage';
import { SolanaWalletProvider } from './solana/SolanaWalletProvider';

export const App: React.FC = () => {
  return (
    <SolanaWalletProvider>
      <ArenaPage />
    </SolanaWalletProvider>
  );
};

export default App;
