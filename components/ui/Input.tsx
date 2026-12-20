import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolateColor,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '../../constants/theme';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  error?: string | null;
  multiline?: boolean;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  helperText?: string;
  className?: string;
  containerClassName?: string;
  style?: StyleProp<ViewStyle>;
}

export const Input: React.FC<InputProps> = ({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  error,
  multiline = false,
  icon,
  rightIcon,
  helperText,
  className = '',
  containerClassName = '',
  style,
  onFocus,
  onBlur,
  ...props
}) => {
  const [isPasswordHidden, setIsPasswordHidden] = useState(secureTextEntry);
  const focusProgress = useSharedValue(0);

  const animatedContainerStyle = useAnimatedStyle(() => {
    const borderColor = error
      ? THEME.colors.danger
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          [THEME.colors.border, THEME.colors.brand]
        );

    return {
      borderColor,
    };
  });

  const handleFocus = (e: any) => {
    focusProgress.value = withTiming(1, { duration: 200 });
    if (onFocus) onFocus(e);
  };

  const handleBlur = (e: any) => {
    focusProgress.value = withTiming(0, { duration: 200 });
    if (onBlur) onBlur(e);
  };

  return (
    <View className={`w-full mb-4 ${containerClassName}`}>
      {label && (
        <Text className="text-[#A69096] text-[10.5px] font-semibold mb-1.5 ml-1 tracking-widest uppercase">
          {label}
        </Text>
      )}

      <Animated.View
        style={[animatedContainerStyle, style]}
        className={`flex-row items-center bg-[#F5E6EA] border rounded-xl px-3.5 ${
          multiline ? 'py-3 min-h-[100px] items-start' : 'py-2.5 min-h-[48px]'
        } ${className}`}
      >
        {icon && <View className="mr-3">{icon}</View>}

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={THEME.colors.inkMuted}
          secureTextEntry={secureTextEntry && isPasswordHidden}
          multiline={multiline}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className="flex-1 text-[#2A1C20] text-[14.5px] font-normal leading-relaxed"
          style={{ paddingVertical: 0 }}
          {...props}
        />

        {secureTextEntry && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setIsPasswordHidden((prev) => !prev)}
            className="p-1.5 ml-2"
          >
            <Ionicons
              name={isPasswordHidden ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={THEME.colors.inkSecondary}
            />
          </TouchableOpacity>
        )}

        {!secureTextEntry && rightIcon && (
          <View className="ml-2">{rightIcon}</View>
        )}
      </Animated.View>

      {error ? (
        <View className="flex-row items-center mt-1.5 ml-1">
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={THEME.colors.danger}
          />
          <Text className="text-[#B83B4A] text-xs font-medium ml-1.5">
            {error}
          </Text>
        </View>
      ) : helperText ? (
        <Text className="text-[#755E64] text-xs font-normal mt-1.5 ml-1">
          {helperText}
        </Text>
      ) : null}
    </View>
  );
};

export default Input;
