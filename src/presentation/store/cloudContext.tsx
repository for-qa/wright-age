import type { ReactNode } from 'react';
import { CloudSessionContext, useCloudSession } from '../hooks/useCloudSession';

export function CloudSessionProvider({ children }: { readonly children: ReactNode }) {
  const value = useCloudSession();
  return <CloudSessionContext.Provider value={value}>{children}</CloudSessionContext.Provider>;
}
