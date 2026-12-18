import React, { useEffect, useState } from 'react';
import { resolveAssetDisplayURL } from '../offlineStore';

interface Props {
  src?: string;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}

const AssetImage: React.FC<Props> = ({ src, alt, className, fallback = null }) => {
  const [display, setDisplay] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let revoke: (() => void) | undefined;
    setFailed(false);
    if (!src) {
      setDisplay('');
      return;
    }
    void resolveAssetDisplayURL(src).then((result) => {
      if (!alive) {
        result.revoke?.();
        return;
      }
      revoke = result.revoke;
      setDisplay(result.url);
      if (!result.url) setFailed(true);
    });
    return () => {
      alive = false;
      revoke?.();
    };
  }, [src]);

  if (!src || failed || !display) {
    return <>{fallback}</>;
  }
  return (
    <img
      className={className}
      src={display}
      alt={alt}
      onError={() => setFailed(true)}
    />
  );
};

export default AssetImage;
