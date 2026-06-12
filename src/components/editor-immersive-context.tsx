"use client";
import * as React from "react";

type Ctx = {
  immersive: boolean;
  setImmersive: (v: boolean) => void;
};

const EditorImmersiveContext = React.createContext<Ctx>({
  immersive: false,
  setImmersive: () => {},
});

export function EditorImmersiveProvider({ children }: { children: React.ReactNode }) {
  const [immersive, setImmersive] = React.useState(false);
  const value = React.useMemo(() => ({ immersive, setImmersive }), [immersive]);
  return (
    <EditorImmersiveContext.Provider value={value}>{children}</EditorImmersiveContext.Provider>
  );
}

export function useEditorImmersive() {
  return React.useContext(EditorImmersiveContext);
}
