import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** 系统是否开了「减弱动态效果」;读到之前按开着算,避免先动一下 */
export function useReduceMotion() {
  const [still, setStill] = useState(true);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  return still;
}
