import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Button,
  Dropdown,
  Empty,
  Input,
  Popconfirm,
  Space,
  Tag,
  TextArea,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconArrowDown,
  IconArrowRight,
  IconDelete,
  IconDownload,
  IconEdit,
  IconExpand,
  IconGridRectangle,
  IconLink,
  IconMaximize,
  IconMinimize,
  IconMinus,
  IconPlus,
  IconRedo,
  IconSearch,
  IconShare,
  IconText,
  IconTick,
  IconUndo,
} from '@douyinfe/semi-icons';
import { toPng } from 'html-to-image';
import { useLocation, useNavigate } from 'react-router-dom';
import { JwtHelper } from '@/utils/jwt';
import { getToken } from '@/utils/storage';

const { Text } = Typography;

type NodeShape = 'rounded' | 'pill' | 'rect';
type LayoutMode = 'balanced' | 'right';

interface MindMapNode {
  id: string;
  text: string;
  note: string;
  link: string;
  color: string;
  shape: NodeShape;
  collapsed: boolean;
  children: MindMapNode[];
}

interface MindMapDocument {
  id: string;
  title: string;
  root: MindMapNode;
  createdAt: number;
  updatedAt: number;
}

interface MindMapStore {
  version: 2;
  activeId: string;
  maps: MindMapDocument[];
}

interface PositionedNode {
  node: MindMapNode;
  x: number;
  y: number;
  width: number;
  height: number;
  side: 'root' | 'left' | 'right';
  depth: number;
  branchIndex: number;
}

interface MindMapEdge {
  id: string;
  from: PositionedNode;
  to: PositionedNode;
  path: string;
}

const STORAGE_PREFIX = 'fishdream:mind-map:v2:';
const NODE_COLORS = [
  '#4f7df3',
  '#69bf91',
  '#a88bfa',
  '#f2b45d',
  '#f07979',
  '#7c8aa5',
];
const ROOT_WIDTH = 306;
const ROOT_HEIGHT = 92;
const NODE_WIDTH = 184;
const NODE_HEIGHT = 46;
const HORIZONTAL_GAP = 64;
const VERTICAL_GAP = 18;
const CANVAS_PADDING = 76;

const MindMapPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isFullscreen =
    new URLSearchParams(location.search).get('fullscreen') === '1';
  const [store, setStore] = useState<MindMapStore>(loadMindMapStore);
  const [selectedId, setSelectedId] = useState(() =>
    store.maps.find((map) => map.id === store.activeId)?.root.id ?? ''
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('balanced');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [search, setSearch] = useState('');
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const undoStack = useRef<MindMapDocument[]>([]);
  const redoStack = useRef<MindMapDocument[]>([]);
  const commitLock = useRef(false);
  const importRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const panGesture = useRef({
    active: false,
    pointerId: 0,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
  });

  const activeMap = useMemo(
    () => store.maps.find((map) => map.id === store.activeId) ?? store.maps[0],
    [store]
  );
  const layout = useMemo(
    () =>
      activeMap
        ? layoutMindMap(activeMap.root, layoutMode)
        : {
            nodes: [] as PositionedNode[],
            edges: [] as MindMapEdge[],
            width: 800,
            height: 600,
          },
    [activeMap, layoutMode]
  );
  const selectedNode = useMemo(
    () =>
      activeMap && selectedId
        ? findNode(activeMap.root, selectedId)
        : null,
    [activeMap, selectedId]
  );
  const selectedLayout = useMemo(
    () => layout.nodes.find((item) => item.node.id === selectedId),
    [layout.nodes, selectedId]
  );
  const searchMatches = useMemo(() => {
    if (!activeMap || !search.trim()) return [];
    const keyword = search.trim().toLowerCase();
    return flattenNodes(activeMap.root)
      .filter(
        (node) =>
          node.text.toLowerCase().includes(keyword) ||
          node.note.toLowerCase().includes(keyword)
      )
      .slice(0, 8);
  }, [activeMap, search]);

  useEffect(() => {
    saveMindMapStore(store);
  }, [store]);

  useEffect(() => {
    if (!activeMap) return;
    if (!findNode(activeMap.root, selectedId)) {
      setSelectedId(activeMap.root.id);
    }
  }, [activeMap, selectedId]);

  useEffect(() => {
    const timer = window.setTimeout(fitCanvas, 80);
    return () => window.clearTimeout(timer);
    // Re-fit when switching documents or layout style, not on every node edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.activeId, layoutMode]);

  const updateActiveMap = (
    updater: (map: MindMapDocument) => MindMapDocument,
    record = true
  ) => {
    setStore((current) => {
      const index = current.maps.findIndex(
        (map) => map.id === current.activeId
      );
      if (index < 0) return current;
      const currentMap = current.maps[index];
      if (record) {
        undoStack.current.push(cloneValue(currentMap));
        if (undoStack.current.length > 80) undoStack.current.shift();
        redoStack.current = [];
      }
      const nextMap = {
        ...updater(currentMap),
        updatedAt: Date.now(),
      };
      const maps = [...current.maps];
      maps[index] = nextMap;
      return { ...current, maps };
    });
  };

  const selectMap = (id: string) => {
    const map = store.maps.find((item) => item.id === id);
    if (!map) return;
    setStore((current) => ({ ...current, activeId: id }));
    setSelectedId(map.root.id);
    setEditingId(null);
    setSearch('');
    undoStack.current = [];
    redoStack.current = [];
  };

  const createMap = () => {
    const map = createBlankMap('未命名导图');
    setStore((current) => ({
      ...current,
      activeId: map.id,
      maps: [map, ...current.maps],
    }));
    setSelectedId(map.root.id);
    undoStack.current = [];
    redoStack.current = [];
  };

  const createFromTemplate = (kind: 'project' | 'meeting' | 'study') => {
    const map = createTemplateMap(kind);
    setStore((current) => ({
      ...current,
      activeId: map.id,
      maps: [map, ...current.maps],
    }));
    setSelectedId(map.root.id);
    undoStack.current = [];
    redoStack.current = [];
  };

  const deleteMap = (id: string) => {
    const remaining = store.maps.filter((map) => map.id !== id);
    if (remaining.length === 0) {
      const replacement = createBlankMap('我的思维导图');
      setStore({
        version: 2,
        activeId: replacement.id,
        maps: [replacement],
      });
      setSelectedId(replacement.root.id);
    } else {
      const nextActive =
        store.activeId === id ? remaining[0].id : store.activeId;
      const active = remaining.find((map) => map.id === nextActive)!;
      setStore((current) => ({
        ...current,
        activeId: nextActive,
        maps: remaining,
      }));
      setSelectedId(active.root.id);
    }
    undoStack.current = [];
    redoStack.current = [];
  };

  const addChild = (parentId = selectedId) => {
    if (!activeMap || !parentId) return;
    const parentLayout = layout.nodes.find(
      (item) => item.node.id === parentId
    );
    const node = createNode('新分支', [], {
      color: parentLayout ? effectiveNodeColor(parentLayout) : NODE_COLORS[0],
    });
    updateActiveMap((map) => ({
      ...map,
      root: updateNode(map.root, parentId, (current) => ({
        ...current,
        collapsed: false,
        children: [...current.children, node],
      })),
    }));
    setSelectedId(node.id);
    startEditing(node.id, node.text);
  };

  const addSibling = () => {
    if (!activeMap || !selectedId) return;
    if (selectedId === activeMap.root.id) {
      addChild(activeMap.root.id);
      return;
    }
    const parent = findParent(activeMap.root, selectedId);
    if (!parent) return;
    const parentLayout = layout.nodes.find(
      (item) => item.node.id === parent.id
    );
    const node = createNode('新分支', [], {
      color: parentLayout ? effectiveNodeColor(parentLayout) : NODE_COLORS[0],
    });
    updateActiveMap((map) => ({
      ...map,
      root: updateNode(map.root, parent.id, (current) => {
        const index = current.children.findIndex(
          (child) => child.id === selectedId
        );
        const children = [...current.children];
        children.splice(index + 1, 0, node);
        return { ...current, children };
      }),
    }));
    setSelectedId(node.id);
    startEditing(node.id, node.text);
  };

  const deleteSelected = () => {
    if (!activeMap || !selectedId || selectedId === activeMap.root.id) return;
    const parent = findParent(activeMap.root, selectedId);
    if (!parent) return;
    updateActiveMap((map) => ({
      ...map,
      root: updateNode(map.root, parent.id, (current) => ({
        ...current,
        children: current.children.filter(
          (child) => child.id !== selectedId
        ),
      })),
    }));
    setSelectedId(parent.id);
    setEditingId(null);
  };

  const toggleCollapsed = (id = selectedId) => {
    if (!activeMap || !id) return;
    updateActiveMap((map) => ({
      ...map,
      root: updateNode(map.root, id, (current) => ({
        ...current,
        collapsed: !current.collapsed,
      })),
    }));
  };

  const updateSelected = (
    updater: (node: MindMapNode) => MindMapNode,
    record = true
  ) => {
    if (!selectedId) return;
    updateActiveMap(
      (map) => ({
        ...map,
        root: updateNode(map.root, selectedId, updater),
      }),
      record
    );
  };

  const startEditing = (id: string, text: string) => {
    setEditingId(id);
    setEditingText(text);
  };

  const commitEdit = () => {
    if (!editingId || commitLock.current) return;
    commitLock.current = true;
    const nextText = editingText.trim() || '未命名主题';
    updateActiveMap((map) => ({
      ...map,
      root: updateNode(map.root, editingId, (current) => ({
        ...current,
        text: nextText,
      })),
    }));
    setEditingId(null);
    window.setTimeout(() => {
      commitLock.current = false;
    }, 0);
  };

  const replaceActiveMap = (map: MindMapDocument) => {
    setStore((current) => ({
      ...current,
      maps: current.maps.map((item) =>
        item.id === current.activeId ? map : item
      ),
    }));
    if (!findNode(map.root, selectedId)) setSelectedId(map.root.id);
  };

  const undo = () => {
    if (!activeMap) return;
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(cloneValue(activeMap));
    replaceActiveMap(previous);
  };

  const redo = () => {
    if (!activeMap) return;
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(cloneValue(activeMap));
    replaceActiveMap(next);
  };

  const updateTitle = (title: string) => {
    updateActiveMap(
      (map) => ({
        ...map,
        title,
      }),
      false
    );
  };

  const moveNode = (sourceId: string, targetId: string) => {
    if (!activeMap || sourceId === targetId) return;
    if (sourceId === activeMap.root.id) return;
    const sourceNode = findNode(activeMap.root, sourceId);
    const targetNode = findNode(activeMap.root, targetId);
    if (!sourceNode || !targetNode) return;
    if (containsNode(sourceNode, targetId)) {
      Toast.warning('不能把主题移动到自己的子主题中');
      return;
    }
    const detached = detachNode(activeMap.root, sourceId);
    if (!detached) return;
    const nextRoot = updateNode(detached.root, targetId, (node) => ({
      ...node,
      collapsed: false,
      children: [...node.children, detached.node],
    }));
    updateActiveMap((map) => ({ ...map, root: nextRoot }));
    setSelectedId(sourceId);
  };

  const fitCanvas = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const nextZoom = Math.min(
      1.15,
      Math.max(
        0.45,
        Math.min(
          (viewport.clientWidth - 70) / layout.width,
          (viewport.clientHeight - 70) / layout.height
        )
      )
    );
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  };

  const exportJson = () => {
    if (!activeMap) return;
    downloadFile(
      `${safeFileName(activeMap.title)}.json`,
      JSON.stringify(activeMap, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const exportMarkdown = () => {
    if (!activeMap) return;
    downloadFile(
      `${safeFileName(activeMap.title)}.md`,
      mindMapToMarkdown(activeMap.root),
      'text/markdown;charset=utf-8'
    );
  };

  const exportPng = async () => {
    if (!exportRef.current || !activeMap) return;
    setEditingId(null);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    try {
      const backgroundColor = viewportRef.current
        ? getComputedStyle(viewportRef.current).backgroundColor
        : '#f8fafc';
      const dataUrl = await toPng(exportRef.current, {
        backgroundColor,
        pixelRatio: 2,
        cacheBust: true,
        filter: (node) =>
          !(
            node instanceof HTMLElement &&
            node.classList.contains('no-export')
          ),
      });
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `${safeFileName(activeMap.title)}.png`;
      anchor.click();
    } catch (error) {
      Toast.error(errorMessage(error));
    }
  };

  const importJson = async (file: File) => {
    try {
      const normalized = normalizeDocument(JSON.parse(await file.text()));
      if (!normalized) {
        throw new Error('不是有效的思维导图 JSON 文件');
      }
      const imported: MindMapDocument = {
        ...normalized,
        id: newId(),
        title:
          normalized.title || file.name.replace(/\.json$/i, '') || '导入导图',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setStore((current) => ({
        ...current,
        activeId: imported.id,
        maps: [imported, ...current.maps],
      }));
      setSelectedId(imported.root.id);
      Toast.success('思维导图已导入');
    } catch (error) {
      Toast.error(errorMessage(error));
    }
  };

  const saveNow = () => {
    saveMindMapStore(store);
    Toast.success('思维导图已保存到本地');
  };

  const shareMap = async () => {
    if (!activeMap) return;
    const shareData = {
      title: activeMap.title,
      text: `查看思维导图：${activeMap.title}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        Toast.success('导图链接已复制');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      Toast.error('分享失败，请复制浏览器地址');
    }
  };

  const toggleFullscreen = () => {
    const params = new URLSearchParams(location.search);
    if (isFullscreen) params.delete('fullscreen');
    else params.set('fullscreen', '1');
    const search = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : '',
      },
      { replace: true }
    );
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveNow();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        addChild();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        addSibling();
      } else if (event.key === 'F2' && selectedNode) {
        event.preventDefault();
        startEditing(selectedNode.id, selectedNode.text);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedId !== activeMap?.root.id
      ) {
        event.preventDefault();
        deleteSelected();
      } else if (event.key === ' ') {
        event.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!activeMap) return <Empty title="暂无思维导图" />;

  return (
    <div className="mindmap-workspace">
      <aside className="mindmap-sidebar">
        <div className="mindmap-brand">
          <span className="mindmap-brand__mark">M</span>
          <div>
            <strong>MindSpace</strong>
            <span>思维导图工作台</span>
          </div>
        </div>
        <Button block type="primary" onClick={createMap}>
          新建思维导图
        </Button>
        <div className="mindmap-template-row">
          <span>快速模板</span>
          <div>
            <button type="button" onClick={() => createFromTemplate('project')}>
              项目规划
            </button>
            <button type="button" onClick={() => createFromTemplate('meeting')}>
              会议纪要
            </button>
            <button type="button" onClick={() => createFromTemplate('study')}>
              学习笔记
            </button>
          </div>
        </div>
        <div className="mindmap-list-title">
          <span>我的导图</span>
          <Tag size="small">{store.maps.length}</Tag>
        </div>
        <div className="mindmap-map-list">
          {store.maps.map((map) => (
            <button
              type="button"
              key={map.id}
              className={`mindmap-map-item ${
                map.id === activeMap.id ? 'is-active' : ''
              }`}
              onClick={() => selectMap(map.id)}
            >
              <span>{map.title || '未命名导图'}</span>
              <small>{countNodes(map.root)} 个主题</small>
            </button>
          ))}
        </div>
        <Popconfirm
          title="确认删除当前思维导图？"
          onConfirm={() => deleteMap(activeMap.id)}
        >
          <Button block theme="borderless" type="danger" icon={<IconDelete />}>
            删除当前导图
          </Button>
        </Popconfirm>
        <div className="mindmap-sidebar__hint">
          <strong>快捷键</strong>
          <span>Tab 添加子主题</span>
          <span>Enter 添加同级</span>
          <span>Space 折叠 / 展开</span>
          <span>Ctrl + Z 撤销</span>
        </div>
      </aside>

      <main className="mindmap-main">
        <header className="mindmap-topbar">
          <div className="mindmap-title-box">
            <div className="mindmap-breadcrumb">
              <span>工作台</span>
              <IconArrowRight />
              <strong>思维导图</strong>
            </div>
            <div className="mindmap-title-row">
              <input
                value={activeMap.title}
                onChange={(event) => updateTitle(event.target.value)}
                aria-label="导图标题"
              />
              <Dropdown
                trigger="click"
                position="bottomLeft"
                render={
                  <Dropdown.Menu>
                    {store.maps.map((map) => (
                      <Dropdown.Item
                        key={map.id}
                        active={map.id === activeMap.id}
                        onClick={() => selectMap(map.id)}
                      >
                        {map.title || '未命名导图'}
                      </Dropdown.Item>
                    ))}
                    <Dropdown.Divider />
                    <Dropdown.Item onClick={createMap}>
                      新建空白导图
                    </Dropdown.Item>
                    <Dropdown.Item
                      onClick={() => createFromTemplate('project')}
                    >
                      项目规划模板
                    </Dropdown.Item>
                    <Dropdown.Item
                      onClick={() => createFromTemplate('meeting')}
                    >
                      会议纪要模板
                    </Dropdown.Item>
                    <Dropdown.Item
                      onClick={() => createFromTemplate('study')}
                    >
                      学习笔记模板
                    </Dropdown.Item>
                    <Dropdown.Divider />
                    <Dropdown.Item onClick={() => importRef.current?.click()}>
                      导入 JSON
                    </Dropdown.Item>
                  </Dropdown.Menu>
                }
              >
                <button
                  type="button"
                  className="mindmap-document-switcher"
                  aria-label="切换思维导图"
                >
                  <IconArrowDown />
                </button>
              </Dropdown>
            </div>
            <Text type="tertiary" size="small">
              {countNodes(activeMap.root)} 个主题 · 自动保存
            </Text>
          </div>
          <div className="mindmap-search">
            <Input
              prefix={<IconSearch />}
              value={search}
              onChange={setSearch}
              placeholder="搜索主题或备注"
              showClear
            />
            {search.trim() ? (
              <div className="mindmap-search-results">
                {searchMatches.length ? (
                  searchMatches.map((node) => (
                    <button
                      type="button"
                      key={node.id}
                      onClick={() => {
                        setSelectedId(node.id);
                        setSearch('');
                      }}
                    >
                      <span>{node.text}</span>
                      {node.note ? <small>{node.note}</small> : null}
                    </button>
                  ))
                ) : (
                  <span className="mindmap-search-empty">没有匹配的主题</span>
                )}
              </div>
            ) : null}
          </div>
          <div className="mindmap-topbar__actions">
            <span className="mindmap-save-state">
              <IconTick />
              已保存
            </span>
            <Button
              size="small"
              theme="borderless"
              icon={<IconUndo />}
              disabled={undoStack.current.length === 0}
              onClick={undo}
            >
              撤销
            </Button>
            <Button
              size="small"
              theme="borderless"
              icon={<IconRedo />}
              disabled={redoStack.current.length === 0}
              onClick={redo}
            >
              重做
            </Button>
            <Dropdown
              trigger="click"
              position="bottomRight"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={exportPng}>
                    导出 PNG
                  </Dropdown.Item>
                  <Dropdown.Item onClick={exportJson}>
                    导出 JSON
                  </Dropdown.Item>
                  <Dropdown.Item onClick={exportMarkdown}>
                    导出 Markdown
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <Button size="small" icon={<IconDownload />}>
                导出
              </Button>
            </Dropdown>
            <Button
              size="small"
              icon={<IconShare />}
              onClick={() => void shareMap()}
            >
              分享
            </Button>
            <Button
              size="small"
              type="primary"
              icon={isFullscreen ? <IconMinimize /> : <IconMaximize />}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? '退出全屏' : '全屏'}
            </Button>
          </div>
        </header>

        <div className="mindmap-commandbar">
          <Space wrap className="mindmap-tool-group mindmap-tool-group--primary">
            <Button
              size="small"
              icon={<IconPlus />}
              onClick={() => addChild()}
            >
              子主题
            </Button>
            <Button
              size="small"
              icon={<IconText />}
              disabled={selectedId === activeMap.root.id}
              onClick={addSibling}
            >
              同级主题
            </Button>
            <Button
              size="small"
              icon={<IconEdit />}
              onClick={() =>
                selectedNode &&
                startEditing(selectedNode.id, selectedNode.text)
              }
            >
              编辑
            </Button>
            <Button
              size="small"
              icon={<IconLink />}
              onClick={() => {
                if (selectedNode?.link) openExternalLink(selectedNode.link);
                else Toast.info('可在右侧主题属性中添加关联链接');
              }}
            >
              链接
            </Button>
            <Dropdown
              trigger="click"
              position="bottomLeft"
              render={
                <Dropdown.Menu>
                  {[
                    ['rounded', '圆角'],
                    ['pill', '胶囊'],
                    ['rect', '方形'],
                  ].map(([shape, label]) => (
                    <Dropdown.Item
                      key={shape}
                      onClick={() =>
                        updateSelected((node) => ({
                          ...node,
                          shape: shape as NodeShape,
                        }))
                      }
                    >
                      {label}
                    </Dropdown.Item>
                  ))}
                </Dropdown.Menu>
              }
            >
              <Button size="small" icon={<IconGridRectangle />}>
                形状
              </Button>
            </Dropdown>
            <Dropdown
              trigger="click"
              position="bottomLeft"
              render={
                <Dropdown.Menu>
                  {NODE_COLORS.map((color, index) => (
                    <Dropdown.Item
                      key={color}
                      onClick={() =>
                        updateSelected((node) => ({ ...node, color }))
                      }
                    >
                      <span
                        className="mindmap-color-menu-dot"
                        style={{ background: color }}
                      />
                      强调色 {index + 1}
                    </Dropdown.Item>
                  ))}
                </Dropdown.Menu>
              }
            >
              <Button
                size="small"
                icon={<span className="mindmap-color-tool" />}
              >
                颜色
              </Button>
            </Dropdown>
            <Button
              size="small"
              disabled={!selectedNode}
              onClick={() => selectedNode && toggleCollapsed(selectedNode.id)}
            >
              {selectedNode?.collapsed ? '展开分支' : '折叠分支'}
            </Button>
            <Popconfirm
              title="确认删除这个主题及其子主题？"
              onConfirm={deleteSelected}
            >
              <Button
                size="small"
                type="danger"
                theme="borderless"
                disabled={selectedId === activeMap.root.id}
                icon={<IconDelete />}
              />
            </Popconfirm>
          </Space>
          <Space wrap className="mindmap-tool-group">
            <span className="mindmap-command-label">布局</span>
            <Button
              size="small"
              theme={layoutMode === 'balanced' ? 'solid' : 'borderless'}
              type={layoutMode === 'balanced' ? 'primary' : 'tertiary'}
              onClick={() => setLayoutMode('balanced')}
            >
              双向
            </Button>
            <Button
              size="small"
              theme={layoutMode === 'right' ? 'solid' : 'borderless'}
              type={layoutMode === 'right' ? 'primary' : 'tertiary'}
              onClick={() => setLayoutMode('right')}
            >
              向右
            </Button>
          </Space>
          <input
            ref={importRef}
            hidden
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importJson(file);
              event.target.value = '';
            }}
          />
        </div>

        <div className="mindmap-content">
          <div
            ref={viewportRef}
            className={`mindmap-viewport ${panning ? 'is-panning' : ''}`}
            onPointerDown={(event) => {
              if (
                (event.target as HTMLElement).closest(
                  '.mindmap-node, .mindmap-collapse'
                )
              ) {
                return;
              }
              panGesture.current = {
                active: true,
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                originX: pan.x,
                originY: pan.y,
              };
              event.currentTarget.setPointerCapture(event.pointerId);
              setPanning(true);
            }}
            onPointerMove={(event) => {
              const gesture = panGesture.current;
              if (!gesture.active || gesture.pointerId !== event.pointerId) {
                return;
              }
              setPan({
                x: gesture.originX + event.clientX - gesture.startX,
                y: gesture.originY + event.clientY - gesture.startY,
              });
            }}
            onPointerUp={(event) => {
              panGesture.current.active = false;
              setPanning(false);
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                event.currentTarget.releasePointerCapture(event.pointerId);
              }
            }}
            onPointerCancel={() => {
              panGesture.current.active = false;
              setPanning(false);
            }}
            onWheel={(event) => {
              event.preventDefault();
              const factor = event.deltaY > 0 ? 0.92 : 1.08;
              setZoom((value) =>
                Math.min(2, Math.max(0.35, value * factor))
              );
            }}
          >
            <div
              className="mindmap-world"
              style={{
                transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
              }}
            >
              <div
                ref={exportRef}
                className="mindmap-world__content"
                style={{ width: layout.width, height: layout.height }}
              >
                <svg
                  className="mindmap-edges"
                  viewBox={`0 0 ${layout.width} ${layout.height}`}
                  preserveAspectRatio="none"
                >
                  {layout.edges.map((edge) => (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={effectiveNodeColor(edge.to)}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  ))}
                </svg>
                {layout.nodes.map((item) => (
                  <MindNodeCard
                    key={item.node.id}
                    item={item}
                    selectedId={selectedId}
                    editingId={editingId}
                    editingText={editingText}
                    dragOverId={dragOverId}
                    onSelect={setSelectedId}
                    onEdit={startEditing}
                    onEditingText={setEditingText}
                    onCommit={commitEdit}
                    onCancel={() => setEditingId(null)}
                    onToggle={toggleCollapsed}
                    onDragStart={(id) => setDragOverId(id)}
                    onDragOver={setDragOverId}
                    onDragEnd={() => setDragOverId(null)}
                    onDrop={(sourceId, targetId) =>
                      moveNode(sourceId, targetId)
                    }
                  />
                ))}
              </div>
            </div>
            <div className="mindmap-zoom-dock">
              <button
                type="button"
                onClick={() =>
                  setZoom((value) => Math.max(0.35, value - 0.1))
                }
                aria-label="缩小"
              >
                <IconMinus />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() =>
                  setZoom((value) => Math.min(2, value + 0.1))
                }
                aria-label="放大"
              >
                <IconPlus />
              </button>
              <i />
              <button
                type="button"
                onClick={fitCanvas}
                aria-label="适应画布"
                title="适应画布"
              >
                <IconExpand />
              </button>
            </div>
            <div className="mindmap-minimap">
              <svg
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                preserveAspectRatio="xMidYMid meet"
              >
                {layout.nodes.map((item) => (
                  <rect
                    key={item.node.id}
                    x={item.x}
                    y={item.y}
                    width={item.width}
                    height={item.height}
                    rx={8}
                    fill={effectiveNodeColor(item)}
                    opacity={item.node.id === selectedId ? 1 : 0.35}
                  />
                ))}
              </svg>
            </div>
            <div className="mindmap-canvas-hint">
              拖动空白处平移 · 滚轮缩放 · 拖动主题可调整父级
            </div>
          </div>

          <aside className="mindmap-inspector">
            {selectedNode ? (
              <>
                <div className="mindmap-inspector__head">
                  <div>
                    <span className="mindmap-eyebrow">NODE</span>
                    <strong>{selectedLayout?.depth === 0 ? '中心主题' : '主题属性'}</strong>
                  </div>
                  <Tag color="blue">
                    {selectedLayout?.depth === 0
                      ? 'Root'
                      : `第 ${selectedLayout?.depth ?? 0} 层`}
                  </Tag>
                </div>
                <label className="mindmap-field">
                  <span>主题文字</span>
                  <Input
                    value={selectedNode.text}
                    onChange={(text) =>
                      updateSelected(
                        (node) => ({ ...node, text }),
                        false
                      )
                    }
                  />
                </label>
                <label className="mindmap-field">
                  <span>节点备注</span>
                  <TextArea
                    value={selectedNode.note}
                    onChange={(note) =>
                      updateSelected(
                        (node) => ({ ...node, note }),
                        false
                      )
                    }
                    placeholder="添加补充说明..."
                    autosize={{ minRows: 3, maxRows: 8 }}
                  />
                </label>
                <label className="mindmap-field">
                  <span>关联链接</span>
                  <Input
                    value={selectedNode.link}
                    onChange={(link) =>
                      updateSelected(
                        (node) => ({ ...node, link }),
                        false
                      )
                    }
                    placeholder="https://..."
                  />
                </label>
                <div className="mindmap-field">
                  <span>节点形状</span>
                  <div className="mindmap-shape-list">
                    {([
                      ['rounded', '圆角'],
                      ['pill', '胶囊'],
                      ['rect', '方形'],
                    ] as const).map(([shape, label]) => (
                      <button
                        key={shape}
                        type="button"
                        className={
                          selectedNode.shape === shape ? 'is-active' : ''
                        }
                        onClick={() =>
                          updateSelected((node) => ({ ...node, shape }))
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mindmap-field">
                  <span>强调色</span>
                  <div className="mindmap-color-list">
                    {NODE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={`mindmap-color ${
                          selectedNode.color === color ? 'is-active' : ''
                        }`}
                        style={{ background: color }}
                        aria-label={color}
                        onClick={() =>
                          updateSelected((node) => ({ ...node, color }))
                        }
                      />
                    ))}
                  </div>
                </div>
                <div className="mindmap-inspector__actions">
                  <Button block onClick={() => addChild()}>
                    添加子主题
                  </Button>
                  <Button
                    block
                    disabled={selectedId === activeMap.root.id}
                    onClick={addSibling}
                  >
                    添加同级
                  </Button>
                  {selectedNode.link ? (
                    <Button
                      block
                      theme="borderless"
                      onClick={() => openExternalLink(selectedNode.link)}
                    >
                      打开关联链接
                    </Button>
                  ) : null}
                </div>
                <div className="mindmap-inspector__meta">
                  <span>子主题 {selectedNode.children.length}</span>
                  <span>创建于 {new Date(activeMap.createdAt).toLocaleString()}</span>
                </div>
              </>
            ) : (
              <Empty title="选择一个主题" description="点击画布中的主题查看属性。" />
            )}
          </aside>
        </div>
      </main>
    </div>
  );
};

function effectiveNodeColor(item: PositionedNode) {
  if (item.depth === 0) return item.node.color;
  if (
    item.node.color === NODE_COLORS[0] &&
    item.branchIndex >= 0
  ) {
    return NODE_COLORS[item.branchIndex % NODE_COLORS.length];
  }
  return item.node.color;
}

function nodeGlyph(item: PositionedNode) {
  if (item.depth === 0) return '💡';
  if (item.depth > 1) return '';
  const glyphs: Record<string, string> = {
    产品目标: '🚀',
    核心功能: '📦',
    用户群体: '👥',
    发展规划: '📈',
    目标与机会: '🎯',
    行动方案: '🛠️',
    资源与风险: '⚖️',
    关键成果: '🏁',
    执行计划: '🗓️',
    资源需求: '🧩',
    风险控制: '🛡️',
    核心结论: '📌',
    待办事项: '✅',
    待确认问题: '❓',
    下次会议: '📅',
    核心概念: '📚',
    知识结构: '🧭',
    案例与实践: '🧪',
    疑问与总结: '💭',
  };
  return glyphs[item.node.text] || '✦';
}

interface MindNodeCardProps {
  item: PositionedNode;
  selectedId: string;
  editingId: string | null;
  editingText: string;
  dragOverId: string | null;
  onSelect: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onEditingText: (text: string) => void;
  onCommit: () => void;
  onCancel: () => void;
  onToggle: (id: string) => void;
  onDragStart: (id: string | null) => void;
  onDragOver: (id: string | null) => void;
  onDragEnd: () => void;
  onDrop: (sourceId: string, targetId: string) => void;
}

const MindNodeCard: React.FC<MindNodeCardProps> = ({
  item,
  selectedId,
  editingId,
  editingText,
  dragOverId,
  onSelect,
  onEdit,
  onEditingText,
  onCommit,
  onCancel,
  onToggle,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDrop,
}) => {
  const { node } = item;
  const accent = effectiveNodeColor(item);
  const glyph = nodeGlyph(item);
  return (
    <div
      className={`mindmap-node-position mindmap-node-position--${item.side}`}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        '--node-accent': accent,
      } as React.CSSProperties}
    >
      {editingId === node.id ? (
        <input
          autoFocus
          className="mindmap-node-input"
          value={editingText}
          onChange={(event) => onEditingText(event.target.value)}
          onBlur={onCommit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onCommit();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              onCancel();
            }
          }}
        />
      ) : (
        <button
          type="button"
          draggable={item.depth > 0}
          className={`mindmap-node mindmap-node--${node.shape} ${
            selectedId === node.id ? 'is-selected' : ''
          } ${dragOverId === node.id ? 'is-drop-target' : ''} ${
            item.depth === 0 ? 'is-root' : ''
          }`}
          onClick={() => onSelect(node.id)}
          onDoubleClick={() => onEdit(node.id, node.text)}
          onDragStart={(event) => {
            event.dataTransfer.setData('text/mindmap-node', node.id);
            event.dataTransfer.effectAllowed = 'move';
            onDragStart(node.id);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            onDragOver(node.id);
          }}
          onDragLeave={() => onDragOver(null)}
          onDrop={(event) => {
            event.preventDefault();
            const sourceId = event.dataTransfer.getData('text/mindmap-node');
            if (sourceId) onDrop(sourceId, node.id);
            onDragEnd();
          }}
          onDragEnd={onDragEnd}
        >
          {glyph ? <span className="mindmap-node__glyph">{glyph}</span> : null}
          <span className="mindmap-node__copy">
            <span className="mindmap-node__text">{node.text}</span>
            {item.depth === 0 && node.note ? (
              <span className="mindmap-node__subtitle">{node.note}</span>
            ) : null}
          </span>
          <span className="mindmap-node__badges">
            {node.note ? <span title="有备注">●</span> : null}
            {node.link ? <span title="有关联链接">↗</span> : null}
          </span>
        </button>
      )}
      {node.children.length > 0 ? (
        <button
          type="button"
          className={`mindmap-collapse no-export ${
            node.collapsed ? 'is-collapsed' : ''
          }`}
          onClick={() => onToggle(node.id)}
          aria-label={node.collapsed ? '展开节点' : '折叠节点'}
        >
          {node.collapsed ? node.children.length : '−'}
        </button>
      ) : null}
    </div>
  );
};

function layoutMindMap(root: MindMapNode, mode: LayoutMode) {
  const positioned: PositionedNode[] = [];
  const rootWidth = ROOT_WIDTH;
  const rootHeight = ROOT_HEIGHT;
  const rootPosition: PositionedNode = {
    node: root,
    x: -rootWidth / 2,
    y: -rootHeight / 2,
    width: rootWidth,
    height: rootHeight,
    side: 'root',
    depth: 0,
    branchIndex: -1,
  };
  positioned.push(rootPosition);

  const rightChildren: Array<{ node: MindMapNode; branchIndex: number }> = [];
  const leftChildren: Array<{ node: MindMapNode; branchIndex: number }> = [];
  const indexedChildren = root.children.map((node, branchIndex) => ({
    node,
    branchIndex,
  }));
  if (mode === 'right') {
    rightChildren.push(...indexedChildren);
  } else {
    let leftMass = 0;
    let rightMass = 0;
    for (const child of indexedChildren) {
      const mass = subtreeHeight(child.node);
      if (leftMass <= rightMass) {
        leftChildren.push(child);
        leftMass += mass;
      } else {
        rightChildren.push(child);
        rightMass += mass;
      }
    }
  }

  placeChildGroup(rootPosition, leftChildren, 'left', 1, positioned);
  placeChildGroup(rootPosition, rightChildren, 'right', 1, positioned);

  const minX = Math.min(...positioned.map((item) => item.x));
  const minY = Math.min(...positioned.map((item) => item.y));
  const maxX = Math.max(...positioned.map((item) => item.x + item.width));
  const maxY = Math.max(...positioned.map((item) => item.y + item.height));
  const offsetX = CANVAS_PADDING - minX;
  const offsetY = CANVAS_PADDING - minY;
  const positions = new Map<string, PositionedNode>();
  positioned.forEach((item) => {
    item.x += offsetX;
    item.y += offsetY;
    positions.set(item.node.id, item);
  });

  const edges: MindMapEdge[] = [];
  const addEdges = (node: MindMapNode) => {
    if (node.collapsed) return;
    const parent = positions.get(node.id);
    if (!parent) return;
    node.children.forEach((child) => {
      const target = positions.get(child.id);
      if (!target) return;
      const fromRight = target.x > parent.x;
      const startX = fromRight ? parent.x + parent.width : parent.x;
      const endX = fromRight ? target.x : target.x + target.width;
      const startY = parent.y + parent.height / 2;
      const endY = target.y + target.height / 2;
      const bend = (startX + endX) / 2;
      edges.push({
        id: `${node.id}-${child.id}`,
        from: parent,
        to: target,
        path: `M ${startX} ${startY} C ${bend} ${startY}, ${bend} ${endY}, ${endX} ${endY}`,
      });
      addEdges(child);
    });
  };
  addEdges(root);

  return {
    nodes: positioned,
    edges,
    width: Math.max(760, maxX - minX + CANVAS_PADDING * 2),
    height: Math.max(520, maxY - minY + CANVAS_PADDING * 2),
  };
}

function placeChildGroup(
  parent: PositionedNode,
  children: Array<{ node: MindMapNode; branchIndex: number }>,
  side: 'left' | 'right',
  depth: number,
  positioned: PositionedNode[]
) {
  if (children.length === 0) return;
  const totalHeight =
    children.reduce(
      (total, child) => total + subtreeHeight(child.node),
      0
    ) +
    VERTICAL_GAP * (children.length - 1);
  const parentCenterY = parent.y + parent.height / 2;
  let cursor = parentCenterY - totalHeight / 2;
  for (const child of children) {
    const node = child.node;
    const height = NODE_HEIGHT;
    const childHeight = subtreeHeight(node);
    const y = cursor + childHeight / 2 - height / 2;
    const x =
      side === 'right'
        ? parent.x + parent.width + HORIZONTAL_GAP
        : parent.x - HORIZONTAL_GAP - NODE_WIDTH;
    const childPosition: PositionedNode = {
      node,
      x,
      y,
      width: NODE_WIDTH,
      height,
      side,
      depth,
      branchIndex: child.branchIndex,
    };
    positioned.push(childPosition);
    if (!node.collapsed) {
      placeChildGroup(
        childPosition,
        node.children.map((nested) => ({
          node: nested,
          branchIndex: child.branchIndex,
        })),
        side,
        depth + 1,
        positioned
      );
    }
    cursor += childHeight + VERTICAL_GAP;
  }
}

function subtreeHeight(node: MindMapNode): number {
  if (node.collapsed || node.children.length === 0) return NODE_HEIGHT;
  return (
    node.children.reduce((total, child) => total + subtreeHeight(child), 0) +
    VERTICAL_GAP * (node.children.length - 1)
  );
}

function createNode(
  text: string,
  children: MindMapNode[] = [],
  options: Partial<Pick<MindMapNode, 'note' | 'color' | 'shape'>> = {}
): MindMapNode {
  return {
    id: newId(),
    text,
    note: options.note ?? '',
    link: '',
    color: options.color ?? NODE_COLORS[0],
    shape: options.shape ?? 'pill',
    collapsed: false,
    children,
  };
}

function createDefaultMap(title: string): MindMapDocument {
  const now = Date.now();
  const root = createNode(
    '项目规划',
    [
      createColoredBranch(
        '产品目标',
        ['提升用户体验', '拓展 AI 能力', '构建开放生态'],
        0
      ),
      createColoredBranch(
        '核心功能',
        ['合同审计', '思维导图', 'Markdown 工具', '更多 AI 应用'],
        1
      ),
      createColoredBranch('用户群体', ['企业用户', '个人用户', '开发者'], 2),
      createColoredBranch(
        '发展规划',
        ['完善产品功能', '提升服务性能', '拓展海外市场'],
        3
      ),
    ],
    {
      note: '打造更智能的 AI 平台',
      color: NODE_COLORS[0],
    }
  );
  return {
    id: newId(),
    title,
    createdAt: now,
    updatedAt: now,
    root,
  };
}

function createBlankMap(title: string): MindMapDocument {
  const now = Date.now();
  return {
    id: newId(),
    title,
    createdAt: now,
    updatedAt: now,
    root: createNode(
      '中心主题',
      [],
      {
        note: '开始构建你的想法',
        color: NODE_COLORS[0],
      }
    ),
  };
}

function createTemplateMap(
  kind: 'project' | 'meeting' | 'study'
): MindMapDocument {
  const templates = {
    project: {
      title: '项目规划',
      root: '项目规划',
      branches: [
        ['产品目标', ['提升用户体验', '拓展 AI 能力', '构建开放生态']],
        ['核心功能', ['合同审计', '思维导图', 'Markdown 工具']],
        ['用户群体', ['企业用户', '个人用户', '开发者']],
        ['发展规划', ['完善产品功能', '提升服务性能', '拓展海外市场']],
      ],
    },
    meeting: {
      title: '会议纪要',
      root: '会议主题',
      branches: [
        ['核心结论', ['结论 1', '结论 2']],
        ['待办事项', ['负责人', '截止时间']],
        ['待确认问题', ['问题 1']],
        ['下次会议', ['时间与议题']],
      ],
    },
    study: {
      title: '学习笔记',
      root: '学习主题',
      branches: [
        ['核心概念', ['定义', '关键特征']],
        ['知识结构', ['模块 1', '模块 2']],
        ['案例与实践', ['示例 1', '练习']],
        ['疑问与总结', ['待解决问题']],
      ],
    },
  } as const;
  const template = templates[kind];
  const now = Date.now();
  return {
    id: newId(),
    title: template.title,
    createdAt: now,
    updatedAt: now,
    root: createNode(
      template.root,
      template.branches.map(([branch, children], index) =>
        createColoredBranch(branch, children, index)
      )
    ),
  };
}

function createColoredBranch(
  text: string,
  children: readonly string[],
  branchIndex: number
) {
  const color = NODE_COLORS[branchIndex % NODE_COLORS.length];
  const tintNodes = (items: readonly string[]): MindMapNode[] =>
    items.map((item) => createNode(item, [], { color, shape: 'pill' }));
  return createNode(text, tintNodes(children), { color, shape: 'pill' });
}

function createDefaultStore(): MindMapStore {
  const map = createDefaultMap('我的思维导图');
  return { version: 2, activeId: map.id, maps: [map] };
}

function storageKey() {
  const token = getToken();
  if (!token) return `${STORAGE_PREFIX}anonymous`;
  try {
    const payload = JwtHelper.decode(token.replace(/^Bearer\s+/i, ''));
    return `${STORAGE_PREFIX}${String(payload.userId ?? payload.sub ?? 'anonymous')}`;
  } catch {
    return `${STORAGE_PREFIX}anonymous`;
  }
}

function loadMindMapStore(): MindMapStore {
  try {
    const current = localStorage.getItem(storageKey());
    const legacy = localStorage.getItem(
      storageKey().replace(':v2:', ':v1:')
    );
    const raw = current || legacy;
    if (!raw) return createDefaultStore();
    const parsed = JSON.parse(raw) as Partial<MindMapStore>;
    if (!Array.isArray(parsed.maps) || parsed.maps.length === 0) {
      return createDefaultStore();
    }
    const maps = parsed.maps
      .map(normalizeDocument)
      .filter(Boolean) as MindMapDocument[];
    if (maps.length === 0) return createDefaultStore();
    const activeId = maps.some((map) => map.id === parsed.activeId)
      ? String(parsed.activeId)
      : maps[0].id;
    return { version: 2, activeId, maps };
  } catch {
    return createDefaultStore();
  }
}

function saveMindMapStore(store: MindMapStore) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(store));
  } catch {
    // Editing remains available even if local storage is full.
  }
}

function normalizeDocument(value: unknown): MindMapDocument | null {
  if (!value || typeof value !== 'object') return null;
  const map = value as Partial<MindMapDocument>;
  const root = normalizeNode(map.root);
  if (!root) return null;
  return {
    id: typeof map.id === 'string' ? map.id : newId(),
    title: typeof map.title === 'string' ? map.title : '导入导图',
    root,
    createdAt: Number(map.createdAt) || Date.now(),
    updatedAt: Number(map.updatedAt) || Date.now(),
  };
}

function normalizeNode(value: unknown): MindMapNode | null {
  if (!value || typeof value !== 'object') return null;
  const node = value as Partial<MindMapNode>;
  if (typeof node.text !== 'string') return null;
  const children = Array.isArray(node.children)
    ? node.children
        .map(normalizeNode)
        .filter(Boolean) as MindMapNode[]
    : [];
  return {
    id: typeof node.id === 'string' ? node.id : newId(),
    text: node.text,
    note: typeof node.note === 'string' ? node.note : '',
    link: typeof node.link === 'string' ? node.link : '',
    color: NODE_COLORS.includes(String(node.color))
      ? String(node.color)
      : NODE_COLORS[0],
    shape:
      node.shape === 'pill' || node.shape === 'rect'
        ? node.shape
        : 'rounded',
    collapsed: Boolean(node.collapsed),
    children,
  };
}

function findNode(node: MindMapNode, id: string): MindMapNode | null {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function findParent(node: MindMapNode, id: string): MindMapNode | null {
  if (node.children.some((child) => child.id === id)) return node;
  for (const child of node.children) {
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

function containsNode(node: MindMapNode, id: string): boolean {
  return Boolean(findNode(node, id));
}

function updateNode(
  node: MindMapNode,
  id: string,
  updater: (node: MindMapNode) => MindMapNode
): MindMapNode {
  if (node.id === id) return updater(node);
  return {
    ...node,
    children: node.children.map((child) =>
      updateNode(child, id, updater)
    ),
  };
}

function detachNode(
  node: MindMapNode,
  id: string
): { root: MindMapNode; node: MindMapNode } | null {
  const index = node.children.findIndex((child) => child.id === id);
  if (index >= 0) {
    const children = [...node.children];
    const [detached] = children.splice(index, 1);
    return { root: { ...node, children }, node: detached };
  }
  for (let childIndex = 0; childIndex < node.children.length; childIndex += 1) {
    const result = detachNode(node.children[childIndex], id);
    if (result) {
      const children = [...node.children];
      children[childIndex] = result.root;
      return { root: { ...node, children }, node: result.node };
    }
  }
  return null;
}

function flattenNodes(node: MindMapNode): MindMapNode[] {
  return [node, ...node.children.flatMap(flattenNodes)];
}

function countNodes(node: MindMapNode): number {
  return flattenNodes(node).length;
}

function mindMapToMarkdown(node: MindMapNode, depth = 0): string {
  const prefix = depth === 0 ? '# ' : `${'  '.repeat(depth - 1)}- `;
  const note = node.note ? `\n${'  '.repeat(depth)}  > ${node.note}` : '';
  const current = `${prefix}${node.text}${note}\n`;
  return (
    current +
    node.children.map((child) => mindMapToMarkdown(child, depth + 1)).join('')
  );
}

function newId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function downloadFile(fileName: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

function safeFileName(value: string) {
  return (value.trim() || 'mind-map').replace(/[\\/:*?"<>|]/g, '-');
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败';
}

function openExternalLink(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      Toast.warning('仅支持打开 HTTP 或 HTTPS 链接');
      return;
    }
    window.open(url.href, '_blank', 'noopener,noreferrer');
  } catch {
    Toast.warning('请输入有效的链接地址');
  }
}

export default MindMapPage;
