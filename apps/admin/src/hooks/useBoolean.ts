import { useState } from 'react';

/**
 * Boolean
 *
 * @param initValue Init value
 */
export default function useBoolean(initValue = false) {
  const [bool, setBool] = useState<boolean>(initValue);

  function setTrue() {
    setBool(true);
  }
  function setFalse() {
    setBool(false);
  }
  function toggle() {
    setBool(!bool);
  }

  return {
    bool,
    setTrue,
    setFalse,
    toggle
  };
}
