import React, { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { Spin, Typography } from '@douyinfe/semi-ui';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import 'katex/dist/katex.min.css';

interface Props {
  content: string;
  emptyText?: string;
  className?: string;
}

const MarkdownView: React.FC<Props> = ({ content, emptyText = '暂无内容', className = '' }) => {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const normalized = useMemo(() => content.trim(), [content]);

  useEffect(() => {
    let active = true;
    if (!normalized) {
      setHtml('');
      return () => {
        active = false;
      };
    }
    setLoading(true);
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMath)
      .use(remarkRehype)
      .use(rehypeHighlight)
      .use(rehypeKatex)
      .use(rehypeStringify)
      .process(normalized)
      .then((file) => {
        if (active) {
          setHtml(DOMPurify.sanitize(String(file)));
        }
      })
      .catch(() => {
        if (active) {
          setHtml(`<pre>${escapeHtml(normalized)}</pre>`);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [normalized]);

  if (!normalized) {
    return (
      <Typography.Text type="tertiary" className="ai-markdown-empty">
        {emptyText}
      </Typography.Text>
    );
  }

  return (
    <Spin spinning={loading}>
      <article
        className={`ai-markdown ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </Spin>
  );
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export default MarkdownView;

