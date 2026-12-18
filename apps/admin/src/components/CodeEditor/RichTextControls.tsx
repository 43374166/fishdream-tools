// src/components/RichTextControls.tsx —— Markdown 快捷工具栏
import React from "react";
import * as monaco from "monaco-editor";
import "./RichTextEditor.scss";
import { Button } from "@douyinfe/semi-ui";

interface RichTextControlsProps {
  editorRef: React.RefObject<monaco.editor.IStandaloneCodeEditor>;
}

const RichTextControls: React.FC<RichTextControlsProps> = ({ editorRef }) => {
  // 插入文本到光标位置
  const insertText = (text: string) => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = editor.getSelection();
    const range = new monaco.Range(
      selection?.startLineNumber || 1,
      selection?.startColumn || 1,
      selection?.endLineNumber || 1,
      selection?.endColumn || 1
    );

    const id = { major: 1, minor: 1 };
    const op = {
      identifier: id,
      range,
      text,
      forceMoveMarkers: true,
    };

    editor.executeEdits("rich-text-controls", [op]);
    editor.focus();
  };

  // 块级插入：光标不在行首时先换行，保证标题/引用等从新行开始
  const insertBlock = (text: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = editor.getSelection();
    const column = selection?.startColumn ?? 1;
    insertText(`${column > 1 ? "\n" : ""}${text}`);
  };

  // 插入标题
  const insertHeading = (level: number) => {
    insertBlock("#".repeat(level) + " ");
  };

  // 插入格式文本：有选区则包裹选区，否则插入模板
  const insertFormat = (
    prefix: string,
    suffix: string = prefix,
    defaultText: string = "文本"
  ) => {
    const editor = editorRef.current;
    if (!editor) return;

    const selection = editor.getSelection();
    if (selection && !selection.isEmpty()) {
      const selected = editor.getModel()?.getValueInRange(selection) || "";
      const range = new monaco.Range(
        selection.startLineNumber,
        selection.startColumn,
        selection.endLineNumber,
        selection.endColumn
      );
      editor.executeEdits("rich-text-controls", [
        {
          range,
          text: `${prefix}${selected}${suffix}`,
          forceMoveMarkers: true,
        },
      ]);
      editor.focus();
      return;
    }

    insertText(`${prefix}${defaultText}${suffix}`);
  };

  return (
    <div className="rich-text-controls">
      {/* 标题下拉菜单 */}
      <div className="control-group">
        <select
          className="control-select"
          onChange={(e) => insertHeading(parseInt(e.target.value))}
          defaultValue=""
        >
          <option value="" disabled>
            标题
          </option>
          <option value="1">H1</option>
          <option value="2">H2</option>
          <option value="3">H3</option>
          <option value="4">H4</option>
          <option value="5">H5</option>
          <option value="6">H6</option>
        </select>
      </div>

      {/* 文本样式按钮（支持选区包裹） */}
      <div className="control-group">
        <Button onClick={() => insertFormat("**", "**")} title="加粗">
          <strong>B</strong>
        </Button>
        <Button onClick={() => insertFormat("*", "*")} title="斜体">
          <em>I</em>
        </Button>
        <Button onClick={() => insertFormat("~~", "~~")} title="删除线">
          <s>S</s>
        </Button>
        <Button onClick={() => insertFormat("`", "`")} title="行内代码">
          <code>{`</>`}</code>
        </Button>
      </div>

      {/* 列表、引用和链接 */}
      <div className="control-group">
        <Button onClick={() => insertBlock("- ")} title="无序列表">
          • List
        </Button>
        <Button onClick={() => insertBlock("1. ")} title="有序列表">
          1. List
        </Button>
        <Button onClick={() => insertBlock("- [ ] ")} title="任务列表">
          ☑ Task
        </Button>
        <Button onClick={() => insertBlock("> ")} title="引用">
          ❝ Quote
        </Button>
        <Button
          onClick={() => insertFormat("[", "](url)", "链接文本")}
          title="链接"
        >
          Link
        </Button>
        <Button
          onClick={() => insertFormat("![", "](url)", "图片描述")}
          title="图片"
        >
          Image
        </Button>
      </div>

      {/* 代码块 / 表格 / 分割线 */}
      <div className="control-group">
        <Button
          onClick={() => insertBlock("```\n\n```")}
          title="代码块"
        >
          Code
        </Button>
        <Button
          onClick={() =>
            insertBlock(
              "\n| Header | Header |\n| ------ | ------ |\n| Cell   | Cell   |\n"
            )
          }
          title="表格"
        >
          Table
        </Button>
        <Button onClick={() => insertBlock("\n---\n")} title="分割线">
          —
        </Button>
      </div>
    </div>
  );
};

export default RichTextControls;
