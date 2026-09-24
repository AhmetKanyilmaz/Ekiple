import type { PropsWithChildren } from "react";
import { useEffect, useState } from "react";
import { Animated, type StyleProp, type ViewStyle } from "react-native";

import { getMotionTiming } from "./motion";
import { useReduceMotion } from "./use-reduce-motion";

export function MotionView({
  children,
  motionKey,
  style,
}: PropsWithChildren<{ motionKey: string; style?: StyleProp<ViewStyle> }>) {
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const timing = getMotionTiming(reduceMotion);
    opacity.setValue(timing.duration ? 0 : 1);
    translateY.setValue(timing.offset);
    Animated.parallel([
      Animated.timing(opacity, {
        duration: timing.duration,
        toValue: 1,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        duration: timing.duration,
        toValue: 0,
        useNativeDriver: true,
      }),
    ]).start();
  }, [motionKey, opacity, reduceMotion, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
