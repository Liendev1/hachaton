import React, { useMemo } from 'react';
import { ArenaPage } from './components/ArenaPage';
import { WatchRunPage } from './components/WatchRunPage';
import { SolanaWalletProvider } from './solana/SolanaWalletProvider';

function detectWatchRunId(): string | null {
  if (typeof window === 'undefined') return null;

  const pathMatch = window.location.pathname.match(/^\/watch\/([^/]+)\/?$/);
  if (pathMatch && pathMatch[1]) {
    return decodeURIComponent(pathMatch[1]);
  }

  const params = new URLSearchParams(window.location.search);
  const queryRun = params.get('runId') || params.get('watch');
  return queryRun ? queryRun.trim() : null;
}

export const App: React.FC = () => {
  const watchRunId = useMemo(() => detectWatchRunId(), []);

  if (watchRunId) {
    return <WatchRunPage runId={watchRunId} />;
  }

  return (
    <SolanaWalletProvider>
      <ArenaPage />
    </SolanaWalletProvider>
  );
};

export default App;
