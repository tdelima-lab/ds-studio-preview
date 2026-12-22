import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles.css';
import { StudioProvider } from './lib/store.jsx';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<StudioProvider><App /></StudioProvider>);
