"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";

type Section = "design" | "planning";
type Navigate = (view: string) => void;
type Handler = { projectId: number; navigate: Navigate };
type Registry = {
  register: (section: Section, handler: Handler) => () => void;
  get: (section: Section) => Handler | undefined;
};

const ViewNavigation = createContext<Registry | null>(null);

export function ProjectViewNavigation({ children }: { children: ReactNode }) {
  const registry = useMemo<Registry>(() => {
    const handlers = new Map<Section, Handler>();
    return {
      register(section, handler) {
        handlers.set(section, handler);
        return () => {
          if (handlers.get(section) === handler) handlers.delete(section);
        };
      },
      get: (section) => handlers.get(section),
    };
  }, []);
  return (
    <ViewNavigation.Provider value={registry}>
      {children}
    </ViewNavigation.Provider>
  );
}

export function useProjectViewNavigation() {
  return useContext(ViewNavigation);
}

export function useRegisterProjectView(
  projectId: number,
  section: Section,
  navigate: Navigate,
) {
  const registry = useProjectViewNavigation();
  useEffect(
    () => registry?.register(section, { projectId, navigate }),
    [navigate, projectId, registry, section],
  );
}
