import type { PropsWithChildren } from "react";
import { Pressable, type PressableProps, StyleSheet } from "react-native";

export function PressableSurface({
  accessibilityRole = "button",
  children,
  disabled,
  style,
  ...props
}: PropsWithChildren<PressableProps>) {
  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      disabled={disabled}
      style={(state) => [
        styles.target,
        typeof style === "function" ? style(state) : style,
        !disabled && state.pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: 44, minWidth: 44 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.45 },
});
