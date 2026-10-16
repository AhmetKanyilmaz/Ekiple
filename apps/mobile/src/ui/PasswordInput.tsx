import { useState } from "react";
import {
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

import { Icon } from "./Icon";
import { PressableSurface } from "./PressableSurface";
import { colors, fonts } from "./tokens";

type PasswordInputProps = Omit<TextInputProps, "secureTextEntry"> & {
  containerStyle?: StyleProp<ViewStyle>;
};

export function PasswordInput({
  containerStyle,
  editable = true,
  style,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={[styles.frame, containerStyle]}>
      <Icon color={colors.muted} name="lock-keyhole" size={19} />
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        {...props}
        editable={editable}
        secureTextEntry={!visible}
        style={[styles.input, style]}
      />
      <PressableSurface
        accessibilityLabel={visible ? "Şifreyi gizle" : "Şifreyi göster"}
        accessibilityHint={props.accessibilityLabel}
        accessibilityState={{ disabled: !editable, selected: visible }}
        disabled={!editable}
        onPress={() => setVisible((current) => !current)}
        style={styles.toggle}
      >
        <Icon
          color={colors.muted}
          name={visible ? "eye-off" : "eye"}
          size={20}
        />
      </PressableSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 50,
    paddingLeft: 14,
  },
  input: {
    color: colors.ink,
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 16,
    minHeight: 48,
    paddingVertical: 10,
  },
  toggle: { alignItems: "center", justifyContent: "center" },
});
