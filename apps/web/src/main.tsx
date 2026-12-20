import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/plus-jakarta-sans';
import './estilos.css';
import { App } from './App';
import { AuthProvider } from './auth';
import { AvisosProvider } from './ui/Avisos';

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter><AvisosProvider><AuthProvider><App /></AuthProvider></AvisosProvider></BrowserRouter></StrictMode>
);
