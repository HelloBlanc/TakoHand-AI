import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

interface DataContextType {
  refreshKey: number;
  triggerRefresh: () => void;
  themeRefreshKey: number;
  triggerThemeRefresh: () => void;
}

const DataContext = createContext<DataContextType>({
  refreshKey: 0,
  triggerRefresh: () => {},
  themeRefreshKey: 0,
  triggerThemeRefresh: () => {},
});

export function DataProvider({ children }: { children: ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [themeRefreshKey, setThemeRefreshKey] = useState(0);
  const triggerRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);
  const triggerThemeRefresh = useCallback(() => setThemeRefreshKey((k) => k + 1), []);
  return (
    <DataContext.Provider value={{ refreshKey, triggerRefresh, themeRefreshKey, triggerThemeRefresh }}>
      {children}
    </DataContext.Provider>
  );
}

export function useDataRefresh() {
  return useContext(DataContext);
}
