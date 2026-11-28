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
import { Colors } from '../../constants/colors';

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
      ? '#EF4444'
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          ['#FED7D7', Colors.primary[500]]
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
      {/* Label */}
      {label && (
        <Text className="text-stone-300 text-xs font-semibold mb-2 ml-1 tracking-wider uppercase">
          {label}
        </Text>
      )}

      {/* Input Box */}
      <Animated.View
        style={[animatedContainerStyle, style]}
        className={`flex-row items-center bg-[#F9F9F9] border rounded-2xl px-4 ${
          multiline ? 'py-3 min-h-[100px] items-start' : 'py-3 min-h-[50px]'
        } ${className}`}
      >
        {/* Left Icon */}
        {icon && <View className="mr-3">{icon}</View>}

        {/* Text Input */}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#6A6267"
          secureTextEntry={secureTextEntry && isPasswordHidden}
          multiline={multiline}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className="flex-1 text-[#1A1A1A] text-base font-normal leading-relaxed"
          style={{ paddingVertical: 0 }}
          {...props}
        />

        {/* Password Eye Toggle */}
        {secureTextEntry && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setIsPasswordHidden((prev) => !prev)}
            className="p-1.5 ml-2"
          >
            <Ionicons
              name={isPasswordHidden ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color="#9E9599"
            />
          </TouchableOpacity>
        )}

        {/* Custom Right Icon */}
        {!secureTextEntry && rightIcon && (
          <View className="ml-2">{rightIcon}</View>
        )}
      </Animated.View>

      {/* Error Message */}
      {error ? (
        <View className="flex-row items-center mt-1.5 ml-1">
          <Ionicons name="alert-circle-outline" size={14} color="#EF4444" />
          <Text className="text-[#EF4444] text-xs font-medium ml-1.5">
            {error}
          </Text>
        </View>
      ) : helperText ? (
        <Text className="text-stone-400 text-xs font-normal mt-1.5 ml-1">
          {helperText}
        </Text>
      ) : null}
    </View>
  );
};

export default Input;
