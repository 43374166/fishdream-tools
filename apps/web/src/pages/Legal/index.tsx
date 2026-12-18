import React, { useEffect } from 'react';
import { Button } from '@douyinfe/semi-ui';
import { IconArrowLeft, IconMoon, IconSun } from '@douyinfe/semi-icons';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import LegalDocumentContent, {
  LEGAL_DOCUMENTS,
  LEGAL_DOC_LIST,
  type LegalDocType,
} from '@/components/LegalDocument';
import type { AppDispatch, RootState } from '@/store/store';
import {
  applyThemeModeWithTransition,
  getNextThemeMode,
} from '@/utils/theme';
import './index.scss';

const APP_TITLE = import.meta.env.VITE_APP_TITLE || '鱼梦工具';

const FishMark: React.FC = () => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path
      d="M8.8 31.6c6.5-11.8 19.2-16.8 31.5-13.6 5 1.3 9 4.2 11.9 8.2l7.5-6.5-2.2 11.9 2.2 11.9-7.5-6.5c-2.9 4-6.9 6.9-11.9 8.2-12.3 3.2-25-1.8-31.5-13.6Z"
      fill="currentColor"
    />
    <circle cx="42.5" cy="28.8" r="2.3" fill="currentColor" opacity=".38" />
  </svg>
);

const LegalPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const themeMode = useSelector((state: RootState) => state.theme.mode);
  const activeType: LegalDocType = location.pathname.includes('/privacy')
    ? 'privacy'
    : 'terms';
  const activeDoc = LEGAL_DOCUMENTS[activeType];
  const themeIcon = themeMode === 'dark' ? <IconMoon /> : <IconSun />;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${activeDoc.title} - ${APP_TITLE}`;
    return () => {
      document.title = previousTitle;
    };
  }, [activeDoc.title]);

  const goBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate('/auth/login');
  };

  return (
    <div className="legal-page">
      <header className="legal-topbar">
        <Link className="legal-brand" to="/auth/login" aria-label={`${APP_TITLE} 登录页`}>
          <span className="legal-brand__mark">
            <FishMark />
          </span>
          <span className="legal-brand__text">
            <strong>{APP_TITLE}</strong>
            <small>FISH DREAM</small>
          </span>
        </Link>

        <div className="legal-topbar__actions">
          <Button
            theme="borderless"
            type="tertiary"
            icon={themeIcon}
            aria-label="切换主题"
            onClick={(event) =>
              applyThemeModeWithTransition(getNextThemeMode(themeMode), dispatch, {
                x: event.clientX,
                y: event.clientY,
              })
            }
          />
          <Button
            className="legal-back"
            theme="borderless"
            type="tertiary"
            icon={<IconArrowLeft />}
            onClick={goBack}
          >
            返回
          </Button>
        </div>
      </header>

      <main className="legal-shell">
        <aside className="legal-side" aria-label="协议文档导航">
          <span className="legal-side__label">法律文档</span>
          <nav className="legal-nav">
            {LEGAL_DOC_LIST.map((item) => (
              <Link
                key={item.type}
                to={item.path}
                className={`legal-nav__item ${
                  item.type === activeType ? 'is-active' : ''
                }`}
                aria-current={item.type === activeType ? 'page' : undefined}
              >
                <strong>{item.title}</strong>
                <span>{item.description}</span>
              </Link>
            ))}
          </nav>

          <div className="legal-side__note">
            <strong>说明</strong>
            <p>
              本页面提供鱼梦工具用户协议与隐私政策全文。我们会根据法律法规和功能变化及时更新。
            </p>
          </div>
        </aside>

        <div className="legal-paper">
          <LegalDocumentContent type={activeType} />
        </div>
      </main>

      <footer className="legal-copyright">
        © {new Date().getFullYear()} {APP_TITLE}
      </footer>
    </div>
  );
};

export default LegalPage;
