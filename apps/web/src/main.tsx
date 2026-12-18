import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.scss';
import './styles/textile.scss';
import './styles/machines.scss';
import './features/ai/ai.scss';
import './pages/MindMap/mindmap.scss';
import './pages/MarkdownImage/markdown-image.scss';
import './pages/MarkdownDocument/markdown-document.scss';
import { Provider } from 'react-redux';
import { store } from './store/store';
import 'virtual:uno.css';
import './utils/objectExtensions'
import 'prop-for-that/auto';
import PreloadStrategy from './components/Performance/PreloadStrategy';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <PreloadStrategy />
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);
