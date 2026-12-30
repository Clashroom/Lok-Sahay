import { createContext, useContext } from 'react';

export const WorkspaceVersion = createContext(0);
export const useWorkspaceVersion = () => useContext(WorkspaceVersion);
