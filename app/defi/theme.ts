import { createContext, useContext } from "react";

export type DeFiTheme = "dark" | "light";
export const DeFiThemeContext = createContext<DeFiTheme>("dark");
export const useDeFiTheme = () => useContext(DeFiThemeContext);
