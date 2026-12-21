import React from 'react';
import { useNavigate } from 'react-router-dom';
import { IconFile, IconImage } from '@douyinfe/semi-icons';
import type { PlanMarkdownImportState } from '@/common/planMarkdown';
import { useLoginGuard } from '@/hooks/useLoginGuard';

interface Props {
  markdown: string;
  sourceLabel: string;
  onBeforeImport?: () => boolean;
}

const PlanMarkdownImportActions: React.FC<Props> = ({
  markdown,
  sourceLabel,
  onBeforeImport,
}) => {
  const navigate = useNavigate();
  const { requireLogin } = useLoginGuard();

  const importTo = (path: '/markdown-image' | '/markdown-document') => {
    if (onBeforeImport) {
      if (!onBeforeImport()) return;
    } else if (!requireLogin('导出策划内容')) {
      return;
    }
    const state: PlanMarkdownImportState = {
      importedMarkdown: markdown,
      importedSource: sourceLabel,
      importedAt: Date.now(),
    };
    navigate(path, { state });
  };

  return (
    <div
      className="pp-import-actions"
      role="group"
      aria-label="一键导入 Markdown 工具"
    >
      <button
        type="button"
        className="pp-import-btn"
        title="一键导入到 MD 转图"
        aria-label="一键导入到 MD 转图"
        onClick={() => importTo('/markdown-image')}
      >
        <IconImage size="small" />
        <span className="pp-import-label">MD 转图</span>
      </button>
      <button
        type="button"
        className="pp-import-btn"
        title="一键导入到 MD 转文档"
        aria-label="一键导入到 MD 转文档"
        onClick={() => importTo('/markdown-document')}
      >
        <IconFile size="small" />
        <span className="pp-import-label">转文档</span>
      </button>
    </div>
  );
};

export default PlanMarkdownImportActions;
