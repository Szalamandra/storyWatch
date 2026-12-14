import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import App from './app/App.jsx';
import { openLibrary } from './library/useLibrary.js';

// The loading page from index.html is on screen meanwhile.
const library = await openLibrary();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App openedLibrary={library} />
  </StrictMode>,
);
