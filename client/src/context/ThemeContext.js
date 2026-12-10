import React, { createContext, useContext, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

const ThemeContext = createContext({ darkMode: false, toggleDarkMode: () => {} });

export function ThemeProvider({ children }) {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem('freshpress_theme') === 'dark';
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    try {
      window.localStorage.setItem('freshpress_theme', darkMode ? 'dark' : 'light');
    } catch (e) {
      // Ignore storage failures
    }

    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: darkMode ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({
        color: darkMode ? '#0B1120' : '#0F2557',
      }).catch(() => {});
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
