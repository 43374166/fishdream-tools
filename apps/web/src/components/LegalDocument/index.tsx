import React from 'react';
import { LEGAL_DOCUMENTS, type LegalDocType } from './content';
import './index.scss';

interface LegalDocumentContentProps {
  type: LegalDocType;
  compact?: boolean;
}

const LegalDocumentContent: React.FC<LegalDocumentContentProps> = ({
  type,
  compact = false,
}) => {
  const doc = LEGAL_DOCUMENTS[type];

  return (
    <article className={`legal-doc ${compact ? 'legal-doc--compact' : ''}`}>
      {!compact ? (
        <header className="legal-doc__header">
          <span className="legal-doc__eyebrow">FISH DREAM · LEGAL</span>
          <h1>{doc.title}</h1>
          <p className="legal-doc__subtitle">{doc.subtitle}</p>
        </header>
      ) : null}

      <div className="legal-doc__meta">
        <span>更新日期：{doc.updatedAt}</span>
        <span>生效日期：{doc.effectiveAt}</span>
      </div>

      <div className="legal-doc__intro">
        {doc.intro.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      {doc.sections.map((section) => (
        <section key={section.id} id={section.id} className="legal-doc__section">
          <h2>{section.title}</h2>
          {section.paragraphs?.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {section.items?.length ? (
            <ul>
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ))}

      <footer className="legal-doc__footer">
        <span>鱼梦工具</span>
        <span>感谢您的信任与使用</span>
      </footer>
    </article>
  );
};

export { LEGAL_DOCUMENTS, LEGAL_DOC_LIST, type LegalDocType } from './content';
export default LegalDocumentContent;
