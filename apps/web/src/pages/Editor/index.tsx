import React, { useRef, useState, useEffect } from "react";
import RichTextEditor from "@/components/CodeEditor/RichTextEditor";
import "./index.scss";
import "./warm.scss";
import {
  Button,
  Divider,
  Dropdown,
  Radio,
  RadioGroup,
  Toast,
  Layout,
  Nav,
  Typography
} from "@douyinfe/semi-ui";
import { IconToken } from "@douyinfe/semi-icons-lab";
import * as htmlToImage from "html-to-image";
import remarkGfm from "remark-gfm";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import rehypeHighlight from "rehype-highlight";
import DOMPurify from "dompurify";
import remarkMath from "remark-math"; // 解析数学公式
import rehypeKatex from "rehype-katex"; // 渲染公式为HTML
import "katex/dist/katex.min.css"; // 直接从 node_modules 导入
import { toggleTheme } from "@/utils/theme";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { IconEdit, IconEyeClosed, IconExport, IconMoon, IconSun, IconMenu, } from "@douyinfe/semi-icons";
import { clearMarkdown, updateMarkdown } from "@/store/markdownSlice";
// import HTMLtoDOCX from 'html-to-docx';
import HtmlToDocx from "@turbodocx/html-to-docx";

const { Header, Content } = Layout;
const { Title, Text } = Typography;

// 示例文档（用于快速体验各语法与导出效果）
const SAMPLE_MARKDOWN = `# Markdown 示例文档

这是一个支持 **加粗**、*斜体*、~~删除线~~ 与 \`行内代码\` 的编辑器。

> 引用：优化编辑器体验，导出 Word / 图片 / Markdown。

## 列表

- 支持 GFM 表格
- 支持任务列表
- [x] 边写边预览
- [ ] 导出 Word 文档

1. 第一步
2. 第二步
3. 第三步

## 表格

| 功能 | 状态 |
| ---- | ---- |
| 分屏预览 | ✅ |
| 导出 Word | ✅ |
| 导出图片 | ✅ |

## 代码块

\`\`\`js
const greeting = "Hello, md2card!";
console.log(greeting);
\`\`\`

## 数学公式

行内公式 $E = mc^2$，块级公式：

$$
\\int_{-\\infty}^{+\\infty} e^{-x^2} dx = \\sqrt{\\pi}
$$

## 图表（Mermaid）

\`\`\`mermaid
graph LR
  A[Markdown] --> B[HTML]
  B --> C[Word 文档]
\`\`\`

---

感谢使用！`;


const Editor: React.FC = () => {
  const previewRef = useRef<HTMLDivElement>(null);
  const markdown = useSelector((state: RootState) => state.markdown.content);
  const [currentMode, setCurrentMode] = useState<string>("1");
  const [loading, setLoading] = useState<boolean>(false);
  const [htmlContent, setHtmlContent] = useState<string>("");
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'both' | 'edit' | 'preview'>('both');
  const [mobileMenuVisible, setMobileMenuVisible] = useState<boolean>(false);
  const dispatch = useDispatch();
  const theme = useSelector((state: RootState) => state.theme.theme);

  // 使用媒体查询钩子
  const isSmallScreen = useMediaQuery('(max-width: 768px)');

  useEffect(() => {
    setIsMobile(isSmallScreen);
    // 在移动端默认只显示编辑器
    if (isSmallScreen) {
      setViewMode('edit');
    }
  }, [isSmallScreen]);

  const copyAsImage = async () => {
    if (!previewRef.current) return;

    setLoading(true);

    try {
      const clone = previewRef.current.cloneNode(true) as HTMLElement;

      const container = document.createElement("div");
      Object.assign(container.style, {
        position: "fixed",
        top: "-9999px",
        left: "0",
        width: isMobile ? "100%" : `${previewRef.current.scrollWidth}px`,
        zIndex: "-9999",
      });

      container.appendChild(clone);
      document.body.appendChild(container);

      const dataUrl = await htmlToImage.toPng(clone, {
        pixelRatio: isMobile ? 2 : 3,
        cacheBust: true,
        skipFonts: false,
        skipAutoScale: false,
        width: isMobile ? 375 : clone.scrollWidth,
      });

      const blob = await (await fetch(dataUrl)).blob();

      if (!navigator.clipboard || !window.ClipboardItem) {
        throw new Error("当前浏览器不支持图片复制功能");
      }

      await navigator.clipboard.write([
        new window.ClipboardItem({
          [blob.type]: blob,
        }),
      ]);

      Toast.success("已复制为图片，可直接粘贴");
    } catch (error) {
      console.error("复制失败:", error);
      Toast.error(`复制失败: ${(error as Error).message}`);
    } finally {
      const container = document.querySelector("body > div[style*='-9999px']");
      if (container) container.remove();
      setLoading(false);
    }
  };

  const exportAsImage = async (type: "PNG" | "JPG" | "SVG") => {
    if (!previewRef.current) return;

    setLoading(true);

    try {
      const original = previewRef.current;

      const clone = original.cloneNode(true) as HTMLElement;

      const container = document.createElement("div");
      Object.assign(container.style, {
        position: "fixed",
        top: "-9999px",
        left: "0",
        width: isMobile ? "100%" : `${original.scrollWidth}px`,
        zIndex: "-9999",
      });

      container.appendChild(clone);
      document.body.appendChild(container);

      const commonOptions = {
        pixelRatio: isMobile ? 2 : 3,
        cacheBust: true,
        skipFonts: false,
        skipAutoScale: false,
        width: isMobile ? 375 : clone.scrollWidth,
      };

      let dataUrl: string;
      let filename: string;

      switch (type) {
        case "PNG":
          dataUrl = await htmlToImage.toPng(clone, {
            ...commonOptions,
            quality: 1,
          });
          filename = "markdown-preview.png";
          break;
        case "JPG":
          dataUrl = await htmlToImage.toJpeg(clone, {
            ...commonOptions,
            quality: 0.95,
            backgroundColor: "#ffffff",
          });
          filename = "markdown-preview.jpg";
          break;
        case "SVG":
          dataUrl = await htmlToImage.toSvg(clone, {
            ...commonOptions,
            filter: (node) => {
              return !(
                node instanceof HTMLElement &&
                node.classList.contains("no-export")
              );
            },
          });
          filename = "markdown-preview.svg";
          break;
      }

      const blob = await (await fetch(dataUrl)).blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();

      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 100);
    } catch (error) {
      console.error("导出失败:", error);
      Toast.error(`导出失败: ${(error as Error).message}`);
    } finally {
      const container = document.querySelector("body > div[style*='-9999px']");
      if (container) container.remove();
      setLoading(false);
    }
  };

  const renderMermaidBlocks = (html: string) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    const mermaidPreElements = doc.querySelectorAll(
      "pre code.language-mermaid"
    );

    mermaidPreElements.forEach((codeBlock) => {
      const container = doc.createElement("div");
      container.className = "mermaid";
      container.textContent = codeBlock.textContent || "";
      codeBlock.parentElement?.replaceWith(container);
    });

    return doc.body.innerHTML;
  };

  // 在 useEffect 中初始化 Mermaid
  useEffect(() => {
    if (typeof window === "undefined") return;

    const initMermaid = async () => {
      const { default: mermaid } = await import("mermaid");
      mermaid.initialize({
        theme: "default",
        startOnLoad: true,
        securityLevel: "loose",
        fontFamily: '"Open Sans", sans-serif',
        themeCSS: `
          .mermaid {
            background-color: transparent !important;
          }
          color: #000 !important;
          text {
            fill: #000 !important;
            color: #000 !important;
          }
          .node text,
          .label,
          .edgeLabel,
          .cluster-label {
            fill: #000 !important;
            color: #000 !important;
          }
          p {
            fill: #000 !important;
            color: #000 !important;
          }
        `,
      });

      const containers = document.querySelectorAll(".mermaid");
      if (containers.length > 0) {
        mermaid.run({
          nodes: Array.from(containers).filter(
            (node): node is HTMLElement => node instanceof HTMLElement
          ),
        });
      }
    };

    initMermaid();
  }, [htmlContent]);

  const processMarkdown = async (content: string) => {
    try {
      const processed = await unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMath)
        .use(remarkRehype)
        .use(rehypeHighlight)
        .use(rehypeKatex)
        .use(rehypeStringify)
        .process(content);

      const rawHtml = processed.toString();
      const htmlWithMermaid = renderMermaidBlocks(rawHtml);

      return DOMPurify.sanitize(htmlWithMermaid);
    } catch (error) {
      console.error("Markdown转换失败:", error);
      Toast.error("Markdown转换失败");
      return "<p>内容渲染失败</p>";
    }
  };

  useEffect(() => {
    if (markdown) {
      processMarkdown(markdown).then(setHtmlContent);
    } else {
      setHtmlContent("");
    }
  }, [markdown]);

  const handleChangeType = (type: string) => {
    setCurrentMode(type);
  };

  const handleViewModeChange = (mode: 'both' | 'edit' | 'preview') => {
    setViewMode(mode);
    if (mode === 'both' && isMobile) {
      // 在移动端如果选择双栏模式，提示用户
      Toast.info("移动端双栏显示可能体验不佳，建议单栏操作");
    }
  };

  // 通用 Blob 下载
  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);
  };

  // 导出 Markdown 源文件
  const exportAsMarkdown = () => {
    if (!markdown) {
      Toast.warning("暂无内容可导出");
      return;
    }
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    downloadBlob(blob, "markdown.md");
    Toast.success("Markdown 源文件已导出");
  };

  // 导出 Word（.docx）：预览 HTML -> html-to-docx
  const exportAsWord = async () => {
    if (!previewRef.current) return;

    setLoading(true);
    try {
      // 动态加载（约 700KB）：点击导出时才引入，不拖累编辑器页面加载
      // const { default: HTMLtoDOCX } = await import("html-to-docx");

      const source = previewRef.current.querySelector(".markdown-preview");
      if (!source) throw new Error("没有可导出的内容");

      const clone = source.cloneNode(true) as HTMLElement;

      // Mermaid 图表 Word 无法渲染，替换为提示文本
      clone.querySelectorAll(".mermaid").forEach((el) => {
        const p = document.createElement("p");
        p.textContent = "[Mermaid 图表，请回到编辑器查看图表]";
        p.style.color = "#999999";
        el.replaceWith(p);
      });

      // html-to-docx 按语义标签 + 内联样式转换，逐类补样式
      clone.querySelectorAll("pre").forEach((el) => {
        (el as HTMLElement).setAttribute(
          "style",
          "background:#f5f5f5;padding:8px;font-family:Consolas,monospace;font-size:9pt;white-space:pre-wrap;"
        );
      });
      clone.querySelectorAll("blockquote").forEach((el) => {
        (el as HTMLElement).setAttribute(
          "style",
          "border-left:3px solid #cccccc;padding-left:10px;color:#666666;margin:8px 0;"
        );
      });
      clone.querySelectorAll("img").forEach((el) => {
        (el as HTMLElement).setAttribute("style", "max-width:100%;");
      });
      clone.querySelectorAll("table").forEach((el) => {
        const table = el as HTMLElement;
        table.setAttribute("border", "1");
        table.setAttribute("style", "border-collapse:collapse;width:100%;");
      });
      clone.querySelectorAll("hr").forEach((el) => {
        (el as HTMLElement).setAttribute(
          "style",
          "border:none;border-top:1px solid #dddddd;margin:12px 0;"
        );
      });

      const htmlString = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Markdown 文档</title></head><body>${clone.innerHTML}</body></html>`;

      const blob = (await HtmlToDocx(htmlString, null, {
        orientation: "portrait",
        margins: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
        fontSize: 22, // half-points -> 11pt
        pageNumber: false,
        table: { row: { cantSplit: true } },
        creator: "md2card",
        description: "由 md2card Markdown 编辑器导出",
      })) as Blob;

      const date = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `markdown-${date}.docx`);
      Toast.success("Word 文档导出成功");
    } catch (error) {
      console.error("Word导出失败:", error);
      Toast.error(`Word 导出失败: ${(error as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  // 载入示例文档 / 清空
  const loadSample = () => {
    dispatch(updateMarkdown(SAMPLE_MARKDOWN));
    Toast.success("已载入示例文档");
  };

  const handleClear = () => {
    dispatch(clearMarkdown());
    Toast.success("已清空，恢复初始内容");
  };

  const mobileNavItems = [
    {
      itemKey: 'edit',
      text: '编辑',
      icon: <IconEdit />,
      onClick: () => handleViewModeChange('edit'),
    },
    {
      itemKey: 'preview',
      text: '预览',
      icon: <IconEyeClosed />,
      onClick: () => handleViewModeChange('preview'),
    },
    {
      itemKey: 'both',
      text: '分屏',
      icon: <IconExport />,
      onClick: () => handleViewModeChange('both'),
    }
  ];

  return (
    <Layout className="editor-container">
      {/* 桌面端头部 */}
      {/* {!isMobile && (
        <Header className="editor-header desktop-header">
          <div className="header-left">
            <Title heading={4} className="title">
              Markdown Editor
            </Title>
          </div>
          <div className="header-right">
            <Button
              onClick={() => toggleTheme(theme, dispatch)}
              icon={theme === 'light' ? <IconMoon /> : <IconSun />}
            >
              {theme === 'light' ? '暗色' : '亮色'}
            </Button>
            <Dropdown
              trigger="click"
              position="bottomLeft"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={() => exportAsImage("PNG")}>
                    导出PNG
                  </Dropdown.Item>
                  <Dropdown.Item onClick={() => exportAsImage("JPG")}>
                    导出JPG
                  </Dropdown.Item>
                  <Dropdown.Item onClick={() => exportAsImage("SVG")}>
                    导出SVG
                  </Dropdown.Item>
                  <Dropdown.Item onClick={copyAsImage}>
                    复制PNG
                  </Dropdown.Item>
                  <Dropdown.Divider />
                  <Dropdown.Item onClick={exportAsWord}>
                    导出 Word (.docx)
                  </Dropdown.Item>
                  <Dropdown.Item onClick={exportAsMarkdown}>
                    导出 Markdown (.md)
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button
                loading={loading}
                theme="outline"
                type="tertiary"
                icon={<IconToken />}
              >
                导出
              </Button>
            </Dropdown>
          </div>
        </Header>
      )} */}

      {/* 移动端头部 */}
      {isMobile && (
        <Header className="editor-header mobile-header">
          <div className="mobile-header-left">
            <Button
              theme="borderless"
              icon={<IconMenu />}
              onClick={() => setMobileMenuVisible(true)}
            />
            <Title heading={5} className="mobile-title">
              {viewMode === 'edit' ? '编辑模式' :
               viewMode === 'preview' ? '预览模式' : '分屏模式'}
            </Title>
          </div>
          <Button
            onClick={() => toggleTheme(theme, dispatch)}
            icon={theme === 'light' ? <IconMoon /> : <IconSun />}
            theme="borderless"
          />
        </Header>
      )}

      <Content className="main">
        {/* 移动端导航抽屉 */}
        {isMobile && (
          <Nav
            bodyStyle={{ padding: 0 }}
            items={mobileNavItems}
            selectedKeys={[viewMode]}
            onSelect={({ itemKey }) => {
              const item = mobileNavItems.find(nav => nav.itemKey === itemKey);
              if (item) item.onClick();
              setMobileMenuVisible(false);
            }}
            open={mobileMenuVisible}
            onOpenChange={() => setMobileMenuVisible}
          />
        )}

        {/* 移动端视图切换按钮 */}
        {isMobile && (
          <div className="mobile-view-switcher">
            <div className="switcher-tabs">
              {[
                { key: 'edit', label: '编辑', icon: <IconEdit /> },
                { key: 'preview', label: '预览', icon: <IconEyeClosed /> },
                { key: 'both', label: '分屏', icon: <IconExport /> },
              ].map(({ key, label, icon }) => (
                <Button
                  key={key}
                  className={`switcher-tab ${viewMode === key ? 'active' : ''}`}
                  onClick={() => handleViewModeChange(key as any)}
                  theme={viewMode === key ? 'solid' : 'borderless'}
                  size="small"
                >
                  {icon}
                  <span className="tab-label">{label}</span>
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* 主要内容区域 */}
        <div className={`content-wrapper ${viewMode}`}>
          {/* 编辑器区域 */}
          {(viewMode === 'edit' || viewMode === 'both') && (
            <div className={`editor-section ${viewMode}`}>
              <div className="section-header">
                <Title heading={isMobile ? 5 : 6}>编辑器</Title>
                <div className="header-actions">
                  <Text type="tertiary" size="small" className="word-count">
                    {markdown.length} 字符 · {markdown.split("\n").length} 行
                  </Text>
                  <Button size="small" onClick={loadSample}>
                    示例
                  </Button>
                  <Button
                    size="small"
                    theme="borderless"
                    type="danger"
                    onClick={handleClear}
                  >
                    清空
                  </Button>
                </div>
              </div>
              <div className="editor-content">
                <RichTextEditor />
              </div>
            </div>
          )}

          {/* 预览区域 */}
          {(viewMode === 'preview' || viewMode === 'both') && (
            <div className={`preview-section ${viewMode}`}>
              <div className="section-header">
                <Title heading={isMobile ? 5 : 6}>预览</Title>
                <div className="header-actions">
                  <Button
                    size="small"
                    onClick={copyAsImage}
                    loading={loading}
                  >
                    复制图片
                  </Button>
                  <Dropdown
                    trigger="click"
                    position="bottomRight"
                    render={
                      <Dropdown.Menu>
                        <Dropdown.Item onClick={() => exportAsImage("PNG")}>
                          导出PNG
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => exportAsImage("JPG")}>
                          导出JPG
                        </Dropdown.Item>
                        <Dropdown.Item onClick={() => exportAsImage("SVG")}>
                          导出SVG
                        </Dropdown.Item>
                        <Dropdown.Item onClick={copyAsImage}>
                          复制PNG
                        </Dropdown.Item>
                        <Dropdown.Divider />
                        <Dropdown.Item onClick={exportAsWord}>
                          导出 Word (.docx)
                        </Dropdown.Item>
                        <Dropdown.Item onClick={exportAsMarkdown}>
                          导出 Markdown (.md)
                        </Dropdown.Item>
                      </Dropdown.Menu>
                    }
                  >
                    <Button
                      className={isMobile ? 'mobile-export-button' : ''}
                      loading={loading}
                      theme="outline"
                      type="tertiary"
                      icon={<IconToken />}
                      size="small"
                    >
                      导出
                    </Button>
                  </Dropdown>
                </div>
              </div>
              <div className="preview-content">
                {markdown ? (
                  <div ref={previewRef} className="preview-container flex justify-center ">
                    <div
                      style={{
                        width: "360px",
                      }}
                      className={[
                        "markdown-preview",
                        currentMode === "1" ? "warm" : "dark",
                      ].join(" ")}
                      dangerouslySetInnerHTML={{ __html: htmlContent }}
                    />
                  </div>
                ) : (
                  <div className="empty-preview">
                    <Title heading={6} type="secondary">
                      开始输入内容以查看预览
                    </Title>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 控制面板 - 只在桌面端显示 */}
          {!isMobile && (
            <div className="controls-section">
              <div className="section-header">
                <Title heading={6}>设置</Title>
              </div>

              <Divider margin="12px" align="center">
                推送模式
              </Divider>

              <div className="control-group">
                <RadioGroup
                  type="button"
                  buttonSize="small"
                  defaultValue={1}
                  name="demo-radio-large"
                  className="radio-group"
                >
                  <Radio value={1}>即时推送</Radio>
                  <Radio value={2}>定时推送</Radio>
                  <Radio value={3}>动态推送</Radio>
                </RadioGroup>
              </div>

              <Divider margin="12px" align="center">
                主题模式
              </Divider>

              <div className="control-group">
                <div className="mode-selector">
                  {["1", "2"].map((item) => (
                    <div
                      onClick={() => handleChangeType(item)}
                      className={`mode-item ${item === currentMode ? 'active' : ''}`}
                      key={item}
                    >
                      {item === "1" ? "温暖" : "深色"}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </Content>
    </Layout>
  );
};

export default Editor;
