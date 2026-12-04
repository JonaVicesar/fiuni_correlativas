import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { Nieve } from "./components/Navidad";
import "./styles/main.css";
//import "./styles/responsive.css"; no usamos este archivo, todo se movio a main.css

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Nieve />
    <App />
  </React.StrictMode>,
);
