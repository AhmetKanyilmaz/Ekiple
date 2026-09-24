export function getMotionTiming(reduceMotion: boolean) {
  return reduceMotion
    ? { duration: 0, offset: 0 }
    : { duration: 180, offset: 8 };
}
