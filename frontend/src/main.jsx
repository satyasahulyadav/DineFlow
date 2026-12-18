import React from 'react';

import { createRoot } from 'react-dom/client';

import App from './App.jsx';

import './style.css';

// Render React application
createRoot(document.getElementById('root')).render(
    <App />
);