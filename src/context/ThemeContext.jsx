import React, { createContext, useContext, useEffect, useState } from 'react';
const ThemeContext = createContext({
    darkMode: false,
    toggleDarkMode: () => { },
});
export function ThemeProvider({ children }) {
    const [darkMode, setDarkMode] = useState(() => {
        return localStorage.getItem('studentconnect_theme') === 'dark';
    });
    useEffect(() => {
        const root = document.documentElement;
        if (darkMode) {
            root.classList.add('dark');
            localStorage.setItem('studentconnect_theme', 'dark');
        }
        else {
            root.classList.remove('dark');
            localStorage.setItem('studentconnect_theme', 'light');
        }
    }, [darkMode]);
    const toggleDarkMode = () => setDarkMode((prev) => !prev);
    return (<ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>);
}
export function useTheme() {
    return useContext(ThemeContext);
}
