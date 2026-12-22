import { createContext } from 'react';

/** Opens the page for one app (provided by App, used anywhere an app is listed). */
export const OpenApp = createContext<(pkg: string) => void>(() => {});
