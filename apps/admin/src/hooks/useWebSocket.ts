import { useState, useEffect, useRef } from 'react';

interface WebSocketOptions {
  onMessage?: (event: MessageEvent) => void;
  onOpen?: (event: Event) => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
  reconnectAttempts?: number;
  reconnectInterval?: number;
}

interface WebSocketState {
  readyState: number;
  lastMessage: MessageEvent | null;
  error: Event | null;
}

const useWebSocket = (url: string, options: WebSocketOptions = {}) => {
  const {
    onMessage,
    onOpen,
    onClose,
    onError,
    reconnectAttempts = 5,
    reconnectInterval = 3000
  } = options;

  const [state, setState] = useState<WebSocketState>({
    readyState: WebSocket.CONNECTING,
    lastMessage: null,
    error: null
  });

  const ws = useRef<WebSocket | null>(null);
  const reconnectCount = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  const connect = () => {
    try {
      ws.current = new WebSocket(url);

      ws.current.onopen = (event) => {
        setState(prev => ({ ...prev, readyState: WebSocket.OPEN, error: null }));
        reconnectCount.current = 0;
        onOpen?.(event);
      };

      ws.current.onmessage = (event) => {
        setState(prev => ({ ...prev, lastMessage: event }));
        onMessage?.(event);
      };

      ws.current.onclose = (event) => {
        setState(prev => ({ ...prev, readyState: WebSocket.CLOSED }));
        onClose?.(event);

        // 自动重连
        if (reconnectCount.current < reconnectAttempts) {
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectCount.current++;
            connect();
          }, reconnectInterval);
        }
      };

      ws.current.onerror = (event) => {
        setState(prev => ({ ...prev, error: event }));
        onError?.(event);
      };
    } catch (error) {
      console.error('WebSocket连接失败:', error);
      setState(prev => ({ ...prev, error: error as Event }));
    }
  };

  const sendMessage = (data: any) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(typeof data === 'string' ? data : JSON.stringify(data));
    }
  };

  const disconnect = () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
    if (ws.current) {
      ws.current.close();
    }
  };

  useEffect(() => {
    connect();

    return () => {
      disconnect();
    };
  }, [url]);

  return {
    sendMessage,
    disconnect,
    readyState: state.readyState,
    lastMessage: state.lastMessage,
    error: state.error
  };
};

export default useWebSocket;
