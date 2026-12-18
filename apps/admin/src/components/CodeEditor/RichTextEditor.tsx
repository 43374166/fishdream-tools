// src/components/MarkdownEditor.tsx
import { useEffect, useRef } from "react";
import * as monaco from "monaco-editor";
import { marked } from "marked";
import "./RichTextEditor.scss";
import { useDispatch, useSelector } from "react-redux";
import { updateMarkdown } from "@/store/markdownSlice";
import { debounce } from "lodash";
import type { RootState } from "@/store/store";
import { toggleTheme } from "@/utils/theme";
import {
  registerMarkdownLanguage,
  defineEditorThemes,
  getEditorDefaultOptions,
  setupMonacoFonts,
} from "@/utils/monaco-loader";
import RichTextControls from "./RichTextControls";
import React from "react";

marked.setOptions({
  breaks: true,
  gfm: true,
});

const MarkdownEditor: React.FC = () => {
  const dispatch = useDispatch();
  const editorRef = useRef<HTMLDivElement>(null);
  const editorInstance = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const theme = useSelector((state: RootState) => state.theme.theme);

  const markdownContent = useSelector((state: RootState) => state.markdown.content);
  const debouncedUpdate = debounce((content: string) => {
    dispatch(updateMarkdown(content));
  }, 100);

  useEffect(() => {
    if (editorRef.current && !editorInstance.current) {
      setupMonacoFonts();
      registerMarkdownLanguage();
      defineEditorThemes();

      editorInstance.current = monaco.editor.create(
        editorRef.current,
        {
          value: markdownContent,
          ...getEditorDefaultOptions(theme),
        }
      );

      editorInstance.current.onDidChangeModelContent(() => {
        const newValue = editorInstance.current?.getValue() || "";
        debouncedUpdate(newValue);
      });

      const resizeObserver = new ResizeObserver(() => {
        editorInstance.current?.layout();
      });
      resizeObserver.observe(editorRef.current);

      return () => {
        editorInstance.current?.dispose();
        editorInstance.current = null;
        resizeObserver.disconnect();
      };
    }
  }, [dispatch]);

  useEffect(() => {
    if (editorInstance.current) {
      monaco.editor.setTheme(`markdown-${theme}-theme`);
    }
  }, [theme]);

  useEffect(() => {
    if (editorInstance.current && editorInstance.current.getValue() !== markdownContent) {
      editorInstance.current.setValue(markdownContent);
      const lineCount = editorInstance.current.getModel()?.getLineCount() || 1;
      editorInstance.current.revealLineInCenter(lineCount);
    }
  }, [markdownContent]);

  return (
    <div className="markdown-editor">
      <div className="header-container">
        <RichTextControls editorRef={editorInstance} />
        <button onClick={() => toggleTheme(theme, dispatch)} className="theme-toggle">
          {theme === "light" ? "🌞" : "🌙"}
        </button>
      </div>
      <div className="editor">
        <div ref={editorRef} className="editor-container"></div>
      </div>
    </div>
  );
};

export default MarkdownEditor;
